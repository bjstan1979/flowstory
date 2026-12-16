import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { ExplainerBundle } from '../schema/explainer';
import { compileExplainer } from './compiler';

const execFileAsync = promisify(execFile);

export interface ExportVideoOptions {
  inputPath: string;
  outputPath: string;
  fps?: number;
  width?: number;
  height?: number;
  actIndex?: number;
  noAudio?: boolean;
  chromeBin?: string;
}

export interface ExportVideoResult {
  outputPath: string;
  durationSec: number;
  frames: number;
  bytes: number;
}

const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
].filter((p): p is string => Boolean(p));

function findChromeBin(override?: string): string {
  if (override && existsSync(override)) return override;
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    'Chrome/Chromium binary not found. Install Google Chrome or set CHROME_BIN=/path/to/chrome.',
  );
}

function estimateDurationSec(narration: string): number {
  const words = narration.trim().split(/\s+/).length;
  const cjk = (narration.match(/[\u4e00-\u9fff]/g) ?? []).length;
  const reading = cjk > 0 ? cjk / 4.2 : words / 2.4;
  return Math.max(3.2, Math.min(18, reading + 0.9));
}

async function probeAudioDuration(filePath: string): Promise<number> {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  const sec = Number.parseFloat(stdout.trim());
  if (!Number.isFinite(sec) || sec <= 0) {
    throw new Error(`Unable to read audio duration for ${filePath}`);
  }
  return sec;
}

function parseBundleFromHtml(html: string): ExplainerBundle {
  const match = html.match(
    /<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  if (!match) {
    throw new Error('Input HTML does not contain a FlowStory data bundle.');
  }
  return JSON.parse(match[1]) as ExplainerBundle;
}

class CdpClient {
  private ws: WebSocket;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (value: unknown) => void; reject: (reason: Error) => void }
  >();

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data)) as {
        id?: number;
        result?: unknown;
        error?: { message?: string };
      };
      if (msg.id && this.pending.has(msg.id)) {
        const entry = this.pending.get(msg.id)!;
        this.pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(msg.error.message ?? 'CDP command failed'));
        } else {
          entry.resolve(msg.result);
        }
      }
    });
  }

  static async connect(wsUrl: string): Promise<CdpClient> {
    const ws = new WebSocket(wsUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', () => reject(new Error(`Failed to connect to CDP: ${wsUrl}`)), {
        once: true,
      });
    });
    return new CdpClient(ws);
  }

  send<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}): Promise<T> {
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async evalJs<T = unknown>(expression: string): Promise<T> {
    const res = await this.send<{
      result?: { value?: T };
      exceptionDetails?: { text?: string; exception?: { description?: string } };
    }>('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? 'JS eval error',
      );
    }
    return res.result?.value as T;
  }

  close(): void {
    this.ws.close();
  }
}

async function launchChrome(chromeBin: string, userDataDir: string, width: number, height: number) {
  const proc = spawn(
    chromeBin,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--hide-scrollbars',
      '--mute-audio',
      `--window-size=${width},${height}`,
      `--user-data-dir=${userDataDir}`,
      '--remote-debugging-port=0',
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );

  const wsUrl = await new Promise<string>((resolve, reject) => {
    let stderr = '';
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for Chrome DevTools endpoint.\n${stderr}`));
    }, 15_000);

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timeout);
        resolve(m[1]);
      }
    });
    proc.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Chrome exited prematurely with code ${code}.\n${stderr}`));
    });
  });

  // Get first page target WebSocket URL
  const httpBase = wsUrl.replace(/^ws:\/\//, 'http://').replace(/\/devtools\/browser\/.*$/, '');
  const listRes = await fetch(`${httpBase}/json/list`);
  const targets = (await listRes.json()) as Array<{ type: string; webSocketDebuggerUrl?: string }>;
  const pageTarget = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  if (!pageTarget?.webSocketDebuggerUrl) {
    proc.kill('SIGKILL');
    throw new Error('Could not find a Chrome page target.');
  }

  return { proc, pageWsUrl: pageTarget.webSocketDebuggerUrl };
}

async function writeSilenceAudio(outPath: string, durationSec: number): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
    '-t',
    durationSec.toFixed(3),
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    outPath,
  ]);
}

async function transcodeToAac(inPath: string, outPath: string, durationSec: number): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-i',
    inPath,
    '-af',
    `apad=whole_dur=${durationSec.toFixed(3)}`,
    '-t',
    durationSec.toFixed(3),
    '-ar',
    '44100',
    '-ac',
    '2',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    outPath,
  ]);
}

export async function exportVideo(options: ExportVideoOptions): Promise<ExportVideoResult> {
  const fps = Math.max(8, Math.min(60, options.fps ?? 24));
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const chromeBin = findChromeBin(options.chromeBin);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flowstory-video-'));
  const chromeProfile = path.join(tmpDir, 'chrome-profile');
  await fs.mkdir(chromeProfile, { recursive: true });

  let chromeProc: ReturnType<typeof spawn> | undefined;
  let cdp: CdpClient | undefined;

  try {
    let htmlPath = path.resolve(options.inputPath);
    if (htmlPath.endsWith('.json')) {
      htmlPath = path.join(tmpDir, 'story.html');
      await compileExplainer({
        inputPath: options.inputPath,
        outputPath: htmlPath,
        autoScenes: true,
        noAudio: options.noAudio,
      });
    }

    const html = await fs.readFile(htmlPath, 'utf8');
    const bundle = parseBundleFromHtml(html);

    const actIndices =
      options.actIndex !== undefined
        ? [options.actIndex]
        : bundle.spec.acts.map((_, idx) => idx);

    for (const aIdx of actIndices) {
      if (aIdx < 0 || aIdx >= bundle.spec.acts.length) {
        throw new Error(
          `Act index ${aIdx} out of range (0..${bundle.spec.acts.length - 1}).`,
        );
      }
    }

    // Build per-step plan and audio segments
    const segments: Array<{
      actIndex: number;
      stepIndex: number;
      durationSec: number;
      audioSegmentPath: string;
    }> = [];

    let hasAnyAudio = false;
    let segCounter = 0;

    for (const actIndex of actIndices) {
      const act = bundle.spec.acts[actIndex];
      for (let stepIndex = 0; stepIndex < act.steps.length; stepIndex++) {
        const step = act.steps[stepIndex];
        const key = `${act.id}:${step.id}`;
        const dataUri = !options.noAudio ? bundle.audioMap[key] : undefined;
        const audioSegmentPath = path.join(tmpDir, `seg_${String(segCounter++).padStart(4, '0')}.m4a`);

        let durationSec: number;
        if (dataUri && dataUri.includes('base64,')) {
          hasAnyAudio = true;
          const rawMp3 = path.join(tmpDir, `raw_${segCounter}.mp3`);
          const base64 = dataUri.slice(dataUri.indexOf('base64,') + 7);
          await fs.writeFile(rawMp3, Buffer.from(base64, 'base64'));
          durationSec = (await probeAudioDuration(rawMp3)) + 0.25;
          await transcodeToAac(rawMp3, audioSegmentPath, durationSec);
        } else {
          durationSec = estimateDurationSec(step.narration);
          await writeSilenceAudio(audioSegmentPath, durationSec);
        }

        segments.push({ actIndex, stepIndex, durationSec, audioSegmentPath });
      }
    }

    // Concatenate audio track if audio is enabled
    let mergedAudioPath: string | undefined;
    if (hasAnyAudio) {
      const concatList = path.join(tmpDir, 'audio_concat.txt');
      await fs.writeFile(
        concatList,
        segments.map((s) => `file '${s.audioSegmentPath.replace(/'/g, "'\\''")}'`).join('\n') + '\n',
      );
      mergedAudioPath = path.join(tmpDir, 'merged_audio.m4a');
      await execFileAsync('ffmpeg', [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatList,
        '-c',
        'copy',
        mergedAudioPath,
      ]);
    }

    // Launch Chrome and open the standalone HTML story
    const launched = await launchChrome(chromeBin, chromeProfile, width, height);
    chromeProc = launched.proc;
    cdp = await CdpClient.connect(launched.pageWsUrl);

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: false,
    });

    await cdp.send('Page.navigate', { url: pathToFileURL(htmlPath).href });
    await new Promise((r) => setTimeout(r, 900));

    // Enter full tour mode and pause playback so scrubber drives every frame deterministically
    await cdp.evalJs(`(() => {
      const startBtn = document.querySelector('.fs-primary-cta') || document.querySelector('.begin');
      if (startBtn) startBtn.click();
    })()`);
    await new Promise((r) => setTimeout(r, 450));

    // If landed on guide/overview first, switch to overview and launch full tour
    const inPlayer = await cdp.evalJs<boolean>(`Boolean(document.querySelector('#fs-scrub'))`);
    if (!inPlayer) {
      await cdp.evalJs(`(() => {
        const tabs = [...document.querySelectorAll('.walk-tabs button')];
        if (tabs[1]) tabs[1].click();
      })()`);
      await new Promise((r) => setTimeout(r, 250));
      await cdp.evalJs(`(() => {
        const btn = document.querySelector('.fs-primary-cta');
        if (btn) btn.click();
      })()`);
      await new Promise((r) => setTimeout(r, 450));
    }

    // Ensure paused
    await cdp.evalJs(`(() => {
      const app = document.querySelector('.fs-app');
      if (app && !app.classList.contains('is-paused')) {
        const playBtn = document.querySelector('.fs-play-btn');
        if (playBtn) playBtn.click();
      }
    })()`);
    await new Promise((r) => setTimeout(r, 150));

    // Start ffmpeg encoder accepting JPEG frames on stdin
    const absOutput = path.resolve(options.outputPath);
    await fs.mkdir(path.dirname(absOutput), { recursive: true });

    const ffmpegArgs = [
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-framerate',
      String(fps),
      '-i',
      '-',
    ];
    if (mergedAudioPath) {
      ffmpegArgs.push('-i', mergedAudioPath);
    }
    ffmpegArgs.push(
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
    );
    if (mergedAudioPath) {
      ffmpegArgs.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
    } else {
      ffmpegArgs.push('-an');
    }
    ffmpegArgs.push(absOutput);

    const ffmpegProc = spawn('ffmpeg', ffmpegArgs, {
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let ffmpegStderr = '';
    ffmpegProc.stderr.on('data', (d: Buffer) => {
      ffmpegStderr += d.toString('utf8');
    });

    const ffmpegDone = new Promise<void>((resolve, reject) => {
      ffmpegProc.once('error', reject);
      ffmpegProc.once('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`ffmpeg exited with code ${code}:\n${ffmpegStderr.slice(-1000)}`));
      });
    });

    let totalFrames = 0;
    let totalDuration = 0;
    let currentAct = -1;

    for (let idx = 0; idx < segments.length; idx++) {
      const seg = segments[idx];
      if (seg.actIndex !== currentAct) {
        await cdp.evalJs(`(() => {
          const acts = document.querySelectorAll('.fs-act-tab');
          if (acts[${seg.actIndex}]) acts[${seg.actIndex}].click();
        })()`);
        await new Promise((r) => setTimeout(r, 250));
        currentAct = seg.actIndex;
      }

      // Jump to step and ensure paused
      await cdp.evalJs(`(() => {
        const segs = document.querySelectorAll('.fs-progress-segment');
        if (segs[${seg.stepIndex}]) segs[${seg.stepIndex}].click();
        const app = document.querySelector('.fs-app');
        if (app && !app.classList.contains('is-paused')) {
          const playBtn = document.querySelector('.fs-play-btn');
          if (playBtn) playBtn.click();
        }
      })()`);
      await new Promise((r) => setTimeout(r, 120));

      const frameCount = Math.max(2, Math.round(seg.durationSec * fps));
      totalDuration += seg.durationSec;

      for (let f = 0; f < frameCount; f++) {
        const scrubVal = Math.round((f / Math.max(1, frameCount - 1)) * 995);
        await cdp.evalJs(`(() => {
          const el = document.querySelector('#fs-scrub');
          if (!el) return;
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ${scrubVal});
          el.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        // Let React + SVG settle one paint frame
        await cdp.evalJs(`new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))`);

        const shot = await cdp.send<{ data: string }>('Page.captureScreenshot', {
          format: 'jpeg',
          quality: 92,
        });
        const buf = Buffer.from(shot.data, 'base64');
        if (!ffmpegProc.stdin.write(buf)) {
          await new Promise<void>((resolve) => ffmpegProc.stdin.once('drain', resolve));
        }
        totalFrames++;
      }

      console.log(
        `  [Video ${idx + 1}/${segments.length}] Act ${seg.actIndex + 1} Step ${seg.stepIndex + 1} (${seg.durationSec.toFixed(1)}s, ${frameCount} frames)`,
      );
    }

    ffmpegProc.stdin.end();
    await ffmpegDone;

    const stat = await fs.stat(absOutput);
    return {
      outputPath: absOutput,
      durationSec: totalDuration,
      frames: totalFrames,
      bytes: stat.size,
    };
  } finally {
    cdp?.close();
    chromeProc?.kill('SIGKILL');
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
