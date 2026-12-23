import { pipeline } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import { playerHtml } from '../shared/html';
import { validateExplainerSpec } from '../schema/explainer';
import { execFile, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import type { ExplainerBundle } from '../schema/explainer';
import { compileExplainer, DEFAULT_TEMPLATE_PATH, loadAndValidateSpec } from './compiler';

const execFileAsync = promisify(execFile);

export interface ExportVideoOptions {
  inputPath: string;
  outputPath: string;
  fps?: number;
  width?: number;
  height?: number;
  actIndex?: number;
  noAudio?: boolean;
  /** Record the presentation view: picture and captions, without the player's controls. */
  clean?: boolean;
  chromeBin?: string;
}

export interface ExportVideoResult {
  outputPath: string;
  durationSec: number;
  frames: number;
  bytes: number;
}

const CHROME_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export function findChromeBin(override?: string): string {
  const explicit = override ?? process.env.CHROME_BIN;
  if (explicit) {
    if (existsSync(explicit)) return explicit;
    throw new Error(`Configured Chrome binary not found at: ${explicit}`);
  }
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    'Chrome/Chromium binary not found. Install Google Chrome or set CHROME_BIN=/path/to/chrome.',
  );
}

export function chromeLaunchOptions(chromeBin: string): {
  executablePath: string;
  headless: true;
  chromiumSandbox?: boolean;
  args?: string[];
} {
  let noSandbox = process.env.CHROME_NO_SANDBOX === '1';
  if (!noSandbox && process.platform === 'linux') {
    if (existsSync('/.dockerenv') || existsSync('/run/.containerenv')) {
      noSandbox = true;
    } else {
      try {
        const cgroup = readFileSync('/proc/1/cgroup', 'utf8');
        if (/docker|containerd|kubepods|runc|gvisor|lxc/i.test(cgroup)) noSandbox = true;
      } catch {
        // ignore
      }
    }
  }
  return noSandbox
    ? {
        executablePath: chromeBin,
        headless: true,
        chromiumSandbox: false,
        args: ['--disable-dev-shm-usage'],
      }
    : { executablePath: chromeBin, headless: true };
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

export function parseBundleFromHtml(html: string): ExplainerBundle {
  const match = html.match(
    /<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/,
  );
  if (!match) {
    throw new Error('Input HTML does not contain a FlowStory data bundle.');
  }
  const data = JSON.parse(match[1]);
  const parsed = validateExplainerSpec(data?.spec);
  if (!parsed.ok) throw Error('Invalid FlowStory data: ' + parsed.errors[0].message);
  const audioMap: Record<string, string> = {};
  for (const [key, value] of Object.entries(data.audioMap ?? {})) {
    if (typeof value === 'string' && value.startsWith('data:audio/mpeg;base64,'))
      audioMap[key] = value;
  }
  return {
    spec: parsed.data,
    audioMap,
    meta: { generatedAt: new Date().toISOString(), hasAudio: Object.keys(audioMap).length > 0 },
  };
}

// pack_html and open_html share one scrubber across two separate narrations.
export function scrubValue(scene: string | undefined, frame: number, count: number) {
  const fraction = frame / count;
  if (scene === 'pack_html') return Math.min(499, Math.round(500 * fraction));
  if (scene === 'open_html') return 500 + Math.min(500, Math.round(500 * fraction));
  return Math.round(1000 * fraction);
}

export function videoSettings(options: ExportVideoOptions) {
  const { fps = 24, width = 1280, height = 720, actIndex } = options;
  if (!Number.isInteger(fps) || fps < 8 || fps > 60)
    throw Error('Expected an integer --fps from 8 to 60.');
  for (const n of [width, height])
    if (!Number.isInteger(n) || n <= 0 || n % 2)
      throw Error('Video dimensions must be positive even integers.');
  if (actIndex !== undefined && (!Number.isSafeInteger(actIndex) || actIndex < 0))
    throw Error('Expected a non-negative integer --act.');
  if (!/\.(html|json)$/i.test(options.inputPath) || !/\.mp4$/i.test(options.outputPath))
    throw Error('Expected .html or .json input and .mp4 output.');
  return { fps, width, height };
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
    'pcm_s16le',
    outPath,
  ]);
}

async function decodeAudio(inPath: string, outPath: string, durationSec: number): Promise<void> {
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
    'pcm_s16le',
    outPath,
  ]);
}

export async function exportVideo(options: ExportVideoOptions): Promise<ExportVideoResult> {
  const { fps, width, height } = videoSettings(options);
  const chromeBin = findChromeBin(options.chromeBin);
  await execFileAsync('ffmpeg', ['-version']).catch(() => {
    throw Error('FFmpeg is required for video export. Install ffmpeg and ffprobe on PATH.');
  });
  const { chromium } = await import('playwright-core');
  const absOutput = path.resolve(options.outputPath);
  const partial = path.join(path.dirname(absOutput), '.flowstory-' + randomUUID() + '.mp4');
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flowstory-video-'));
  let browser: import('playwright-core').Browser | undefined;

  try {
    let htmlPath = path.resolve(options.inputPath);
    if (htmlPath.toLowerCase().endsWith('.json')) {
      const spec = await loadAndValidateSpec(options.inputPath);
      if (
        options.actIndex !== undefined &&
        (options.actIndex < 0 || options.actIndex >= spec.acts.length)
      ) {
        throw new Error(`Act index ${options.actIndex} out of range (0..${spec.acts.length - 1}).`);
      }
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
      options.actIndex !== undefined ? [options.actIndex] : bundle.spec.acts.map((_, idx) => idx);

    for (const aIdx of actIndices) {
      if (aIdx < 0 || aIdx >= bundle.spec.acts.length) {
        throw new Error(`Act index ${aIdx} out of range (0..${bundle.spec.acts.length - 1}).`);
      }
    }

    // Build per-step plan and audio segments
    const segments: Array<{
      actIndex: number;
      stepIndex: number;
      durationSec: number;
      audioSegmentPath: string;
    }> = [];

    const hasAnyAudio =
      !options.noAudio &&
      actIndices.some((i) => {
        const act = bundle.spec.acts[i];
        return act.steps.some((step) => bundle.audioMap[act.id + ':' + step.id]);
      });
    if (hasAnyAudio)
      await execFileAsync('ffprobe', ['-version']).catch(() => {
        throw Error('ffprobe is required to measure narration duration.');
      });
    let segCounter = 0;

    for (const actIndex of actIndices) {
      const act = bundle.spec.acts[actIndex];
      for (let stepIndex = 0; stepIndex < act.steps.length; stepIndex++) {
        const step = act.steps[stepIndex];
        const key = `${act.id}:${step.id}`;
        const dataUri = !options.noAudio ? bundle.audioMap[key] : undefined;
        const audioSegmentPath = path.join(
          tmpDir,
          `seg_${String(segCounter++).padStart(4, '0')}.wav`,
        );

        let rawMp3: string | undefined;
        let seconds = estimateDurationSec(step.narration);
        if (dataUri) {
          rawMp3 = path.join(tmpDir, 'raw_' + segCounter + '.mp3');
          await fs.writeFile(rawMp3, Buffer.from(dataUri.split(',')[1], 'base64'));
          seconds = (await probeAudioDuration(rawMp3)) + 0.25;
        }
        // Align each PCM segment to an integral number of video frames. Encode AAC only once.
        const durationSec = Math.ceil(seconds * fps) / fps;
        if (rawMp3) await decodeAudio(rawMp3, audioSegmentPath, durationSec);
        else if (hasAnyAudio) await writeSilenceAudio(audioSegmentPath, durationSec);

        segments.push({ actIndex, stepIndex, durationSec, audioSegmentPath });
      }
    }

    // Concatenate audio track if audio is enabled
    let mergedAudioPath: string | undefined;
    if (hasAnyAudio) {
      const concatList = path.join(tmpDir, 'audio_concat.txt');
      await fs.writeFile(
        concatList,
        segments.map((s) => `file '${s.audioSegmentPath.replace(/'/g, "'\\''")}'`).join('\n') +
          '\n',
      );
      mergedAudioPath = path.join(tmpDir, 'merged_audio.wav');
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

    // Only render validated story data, never scripts from a supplied HTML page.
    const renderPath = path.join(tmpDir, 'render.html');
    const template = await fs.readFile(DEFAULT_TEMPLATE_PATH, 'utf8');
    await fs.writeFile(renderPath, playerHtml(template, bundle));
    browser = await chromium.launch(chromeLaunchOptions(chromeBin));
    const page = await browser.newPage({ offline: true, viewport: { width, height } });
    page.setDefaultTimeout(10000);
    await page.goto(pathToFileURL(renderPath).href + (options.clean ? '?present=1' : ''));
    if (bundle.spec.guide) await page.locator('.walk-tabs button').nth(1).click();
    await page.locator('.fs-primary-cta').click();
    await page.locator('.fs-app:not(.is-paused) .fs-play-btn').click();
    await page.locator('.fs-app.is-paused').waitFor();
    await page.addStyleTag({ content: '* { transition:none!important; }' });
    if (options.clean)
      await page.addStyleTag({
        content:
          '.fs-present-bar, .fs-controls-left, .fs-progress-track { display:none!important; }',
      });
    await page.evaluate(() => document.fonts.ready.then(() => true));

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
    ffmpegArgs.push(partial);

    const ffmpegProc = spawn('ffmpeg', ffmpegArgs, {
      stdio: ['pipe', 'ignore', 'pipe'],
    });
    let stderr = '';
    ffmpegProc.stderr.on('data', (d) => {
      stderr = (stderr + d).slice(-2000);
    });
    const done = new Promise<void>((resolve, reject) => {
      ffmpegProc.once('error', reject);
      ffmpegProc.once('close', (code) =>
        code === 0 ? resolve() : reject(Error('ffmpeg failed: ' + stderr)),
      );
    });
    let frames = 0;
    async function* capture() {
      let active = -1;
      for (const seg of segments) {
        if (active !== seg.actIndex) {
          active = seg.actIndex;
          await page
            .locator('.fs-act-tab')
            .nth(active)
            .evaluate((el: HTMLElement) => el.click());
          await page.waitForFunction(
            (i) => document.querySelectorAll('.fs-act-tab')[i]?.classList.contains('is-active'),
            active,
          );
        }
        const step = bundle.spec.acts[active].steps[seg.stepIndex];
        const button = page.locator('.fs-progress-segment').nth(seg.stepIndex);
        await button.evaluate((el: HTMLElement) => el.click());
        await page.waitForFunction(
          (i) =>
            document.querySelectorAll('.fs-progress-segment')[i]?.classList.contains('is-current'),
          seg.stepIndex,
        );
        const count = Math.round(seg.durationSec * fps);
        for (let f = 0; f < count; f++) {
          await page.evaluate(
            async (value) => {
              const input = document.querySelector<HTMLInputElement>('#fs-scrub');
              if (!input) throw Error('Player scrubber unavailable');
              Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
                input,
                value,
              );
              input.dispatchEvent(new Event('input', { bubbles: true }));
              await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
            },
            scrubValue(step.scene, f, count),
          );
          yield await page.screenshot({ type: 'jpeg', quality: 92 });
          frames++;
        }
        console.log(
          '  [Video] Act ' +
            (active + 1) +
            ' Step ' +
            (seg.stepIndex + 1) +
            ' · ' +
            count +
            ' frames',
        );
      }
    }
    try {
      await Promise.all([done, pipeline(capture(), ffmpegProc.stdin)]);
    } finally {
      if (ffmpegProc.exitCode === null) ffmpegProc.kill();
    }
    const stat = await fs.stat(partial);
    await fs.rename(partial, absOutput);
    return { outputPath: absOutput, durationSec: frames / fps, frames, bytes: stat.size };
  } finally {
    await browser?.close().catch(() => {});
    await fs.rm(partial, { force: true }).catch(() => {});
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}
