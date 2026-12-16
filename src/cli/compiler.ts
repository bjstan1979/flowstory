import { compilePlan } from '../shared/director';
import { DATA_SCRIPT_PLACEHOLDER, playerHtml } from '../shared/html';
export { escapeJsonForHtml } from '../shared/html';

import { withAutoScenes } from '../schema/actions';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type ExplainerBundle,
  type ExplainerSpec,
  type ValidationIssue,
  validateExplainerSpec,
} from '../schema/explainer';
import { DEFAULT_VOICE, synthesizeSpecAudio, type TtsProvider } from './tts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUNDLED_TEMPLATE_PATH = path.join(__dirname, 'player-template.html');
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const DEV_TEMPLATE_PATH = path.join(PROJECT_ROOT, 'dist', 'player-template.html');
const DEFAULT_TEMPLATE_PATH = existsSync(BUNDLED_TEMPLATE_PATH) ? BUNDLED_TEMPLATE_PATH : DEV_TEMPLATE_PATH;

export class SpecValidationError extends Error {
  readonly issues: ValidationIssue[];

  constructor(issues: ValidationIssue[]) {
    const summary = issues.map((i) => `- [${i.path}] ${i.message}`).join('\n');
    super(`Invalid explainer spec:\n${summary}`);
    this.name = 'SpecValidationError';
    this.issues = issues;
  }
}

export async function loadAndValidateSpec(inputPath: string): Promise<ExplainerSpec> {
  const raw = await fs.readFile(inputPath, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Failed to parse JSON in "${inputPath}": ${msg}`);
  }

  if (
    parsed &&
    typeof parsed === 'object' &&
    'format' in parsed &&
    parsed.format === 'FlowStory-Director-1'
  )
    return compilePlan(parsed);
  const result = validateExplainerSpec(parsed);
  if (!result.ok) {
    throw new SpecValidationError(result.errors);
  }
  return result.data;
}

export interface CompileOptions {
  inputPath: string;
  outputPath: string;
  templatePath?: string;
  noAudio?: boolean;
  autoScenes?: boolean;
  voice?: string;
  ttsProvider?: TtsProvider;
  cacheDir?: string;
  onAudioProgress?: (done: number, total: number, key: string) => void;
}

export interface CompileResult {
  outputPath: string;
  acts: number;
  steps: number;
  audioClips: number;
  bytes: number;
  voice?: string;
}

export async function compileExplainer(options: CompileOptions): Promise<CompileResult> {
  const input = await loadAndValidateSpec(options.inputPath);
  const spec = options.autoScenes ? withAutoScenes(input) : input;
  const templatePath = options.templatePath ?? DEFAULT_TEMPLATE_PATH;

  let templateHtml: string;
  try {
    templateHtml = await fs.readFile(templatePath, 'utf8');
  } catch {
    throw new Error(
      `Player template not found at "${templatePath}". Please run "npm run build:player" first.`,
    );
  }

  if (!templateHtml.includes(DATA_SCRIPT_PLACEHOLDER)) {
    throw new Error(
      `Player template "${templatePath}" is missing the "${DATA_SCRIPT_PLACEHOLDER}" placeholder.`,
    );
  }

  let audioMap: Record<string, string> = {};
  let usedVoice: string | undefined;

  if (!options.noAudio) {
    const synthesized = await synthesizeSpecAudio({
      spec,
      voice: options.voice,
      provider: options.ttsProvider,
      cacheDir: options.cacheDir,
      onProgress: options.onAudioProgress,
    });
    audioMap = synthesized.audioMap;
    usedVoice = synthesized.voice;
  } else {
    usedVoice = options.voice ?? spec.project.voice ?? DEFAULT_VOICE;
  }

  const bundle: ExplainerBundle = {
    spec,
    audioMap,
    meta: {
      generatedAt: new Date().toISOString(),
      voice: usedVoice,
      hasAudio: !options.noAudio && Object.keys(audioMap).length > 0,
    },
  };

  const finalHtml = playerHtml(templateHtml, bundle);
  await fs.mkdir(path.dirname(path.resolve(options.outputPath)), { recursive: true });
  await fs.writeFile(options.outputPath, finalHtml, 'utf8');

  const stepsCount = spec.acts.reduce((sum, act) => sum + act.steps.length, 0);
  return {
    outputPath: path.resolve(options.outputPath),
    acts: spec.acts.length,
    steps: stepsCount,
    audioClips: Object.keys(audioMap).length,
    bytes: Buffer.byteLength(finalHtml, 'utf8'),
    voice: bundle.meta.hasAudio ? usedVoice : undefined,
  };
}
