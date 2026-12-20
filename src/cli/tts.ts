import { detectSpecLang } from '../shared/language';
import { randomUUID } from 'node:crypto';
import { narrationJobs } from '../shared/narration';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type { ExplainerSpec } from '../schema/explainer';

const execFileAsync = promisify(execFile);

export const DEFAULT_VOICE = 'zh-CN-XiaoxiaoNeural';

export function storyVoice(spec: ExplainerSpec) {
  return spec.project.voice ?? (detectSpecLang(spec) === 'en' ? 'en-US-AriaNeural' : DEFAULT_VOICE);
}

export interface TtsProvider {
  synthesizeToBuffer(text: string, voice: string): Promise<Buffer>;
}

async function resolveEdgeTtsBin(): Promise<string> {
  if (process.env.EDGE_TTS_BIN) {
    return process.env.EDGE_TTS_BIN;
  }
  const localBin = path.join(os.homedir(), '.local', 'bin', 'edge-tts');
  try {
    await fs.access(localBin);
    return localBin;
  } catch {
    return 'edge-tts';
  }
}

export class EdgeTtsProvider implements TtsProvider {
  private readonly cacheDir: string;
  private readonly inflight = new Map<string, Promise<Buffer>>();

  constructor(cacheDir: string) {
    this.cacheDir = cacheDir;
  }

  async synthesizeToBuffer(text: string, voice: string): Promise<Buffer> {
    await fs.mkdir(this.cacheDir, { recursive: true });
    const hash = createHash('sha256').update(`${voice}\n${text}`).digest('hex').slice(0, 24);
    const existing = this.inflight.get(hash);
    if (existing) return existing;

    const pending = this.synthesizeUncached(text, voice, hash).finally(() => {
      this.inflight.delete(hash);
    });
    this.inflight.set(hash, pending);
    return pending;
  }

  private async synthesizeUncached(text: string, voice: string, hash: string): Promise<Buffer> {
    const cachedFile = path.join(this.cacheDir, `${hash}.mp3`);

    try {
      const cached = await fs.readFile(cachedFile);
      if (cached.length > 0) {
        return cached;
      }
    } catch {
      // cache miss
    }

    const bin = await resolveEdgeTtsBin();
    const tmpFile = `${cachedFile}.tmp-${randomUUID()}`;

    try {
      await execFileAsync(bin, [`--voice=${voice}`, `--text=${text}`, `--write-media=${tmpFile}`], {
        timeout: 30_000,
      });
      const buf = await fs.readFile(tmpFile);
      if (buf.length === 0) {
        throw new Error('edge-tts produced an empty audio file');
      }
      await fs.rename(tmpFile, cachedFile);
      return buf;
    } catch (err) {
      await fs.rm(tmpFile, { force: true }).catch(() => {});
      const message = err instanceof Error ? err.message : String(err);
      const upgradeHint =
        message.includes('403') || message.includes('WSServerHandshakeError')
          ? ' Tip: upgrade edge-tts (`pip install -U edge-tts`), as older versions are rejected with 403 by Microsoft.'
          : '';
      throw new Error(
        `TTS synthesis failed for voice "${voice}". You can retry or pass --no-audio for silent mode.${upgradeHint} Detail: ${message}`,
      );
    }
  }
}

export interface SynthesizeSpecOptions {
  spec: ExplainerSpec;
  voice?: string;
  provider?: TtsProvider;
  cacheDir?: string;
  concurrency?: number;
  onProgress?: (done: number, total: number, key: string) => void;
}

export async function synthesizeSpecAudio(
  options: SynthesizeSpecOptions,
): Promise<{ audioMap: Record<string, string>; voice: string }> {
  const voice = options.voice ?? storyVoice(options.spec);
  const cacheDir = options.cacheDir ?? path.resolve(process.cwd(), '.flowstory-cache');
  const provider = options.provider ?? new EdgeTtsProvider(cacheDir);
  const concurrency = Math.max(1, options.concurrency ?? 3);

  const jobs = narrationJobs(options.spec);
  const audioMap: Record<string, string> = {};
  const inflight = new Map<string, Promise<Buffer>>();
  let cursor = 0;
  let completed = 0;

  async function synthesizeOnce(text: string): Promise<Buffer> {
    const cacheKey = `${voice}\n${text}`;
    let pending = inflight.get(cacheKey);
    if (!pending) {
      pending = provider.synthesizeToBuffer(text, voice);
      inflight.set(cacheKey, pending);
    }
    return pending;
  }

  async function worker(): Promise<void> {
    while (cursor < jobs.length) {
      const idx = cursor++;
      const job = jobs[idx];
      const mp3Buffer = await synthesizeOnce(job.text);
      audioMap[job.key] = `data:audio/mpeg;base64,${mp3Buffer.toString('base64')}`;
      completed += 1;
      options.onProgress?.(completed, jobs.length, job.key);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, jobs.length) }, () => worker());
  await Promise.all(workers);

  return { audioMap, voice };
}
