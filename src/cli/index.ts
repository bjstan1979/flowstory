import { captureReview, checkReview } from './review';
import { copy, type Lang } from '../shared/language';
import { audit } from './audit';
import { compilePlan, directorPrompt } from '../shared/director';
import { storyboard } from '../shared/storyboard';
import fs from 'node:fs/promises';
import { withAutoScenes } from '../schema/actions';
import path from 'node:path';
import { compileExplainer, loadAndValidateSpec, SpecValidationError } from './compiler';
import {
  createTypeSafeCaller,
  findTypeSafeApiKey,
  formatPrecheckReport,
  precheckSpec,
} from './precheck';
import { exportVideo } from './video';
import { analyzeCommand } from './analyze';

const COMMAND_HELP: Record<string, string> = {
  analyze: `Usage:
  flowstory analyze <project-root> -o <output.html> [--lang en|zh] [--force]

Break a whole project down without a script or a model. Writes three files:
  <output>.html         Interactive breakdown that works offline
  <output>.story.json   Editable story for Studio, the agent command or video
  <output>.report.md    Modules, links, wide-reach files, cycles and open questions

Reads JS, TS, Vue, Svelte, Python, Go, Rust, Java, Kotlin, C, C++ and Ruby.
Analysis runs locally. Project code is never executed or uploaded.

Options:
  -o, --output <path>   Output HTML path
  --lang <en|zh>        Story language (default: zh)
  --force               Replace existing HTML, story and report files
  -h, --help            Show help`,
  agent: `Usage:
  flowstory agent <project-root> <story.json> -o <output.html> [--audio] [--capture] [--no-precheck]

Options:
  -o, --output <path>   Output HTML path
  --audio               Synthesize offline voice narration in agent mode
  --capture             Capture desktop/mobile review evidence in Chrome
  --no-precheck         Skip default TypeSafe Jev semantic precheck before build
  -h, --help            Show help`,
  review: `Usage:
  flowstory review <project-root> <output.html> <review.json>

Options:
  -h, --help            Show help`,
  precheck: `Usage:
  flowstory precheck <story.json> [--json]

Options:
  --json                Output machine-readable JSON report
  -h, --help            Show help`,
  direct: `Usage:
  flowstory direct [--lang en|zh] <files...> -o <output.json>

Options:
  -o, --output <path>   Output JSON path
  --lang <en|zh>        Story language (default: zh)
  -h, --help            Show help`,
  storyboard: `Usage:
  flowstory storyboard [--lang en|zh] <file.ts> [file.js ...] -o <output.json>

Options:
  -o, --output <path>   Output JSON path
  --lang <en|zh>        Story language (default: zh)
  -h, --help            Show help`,
  validate: `Usage:
  flowstory validate <input.json>

Options:
  -h, --help            Show help`,
  animate: `Usage:
  flowstory animate <input.json> -o <animated.json>

Options:
  -o, --output <path>   Output JSON path
  -h, --help            Show help`,
  build: `Usage:
  flowstory build <input.json> [-o <output.html>] [--auto-scenes] [--no-audio] [--voice <voiceName>]

Options:
  -o, --output <path>   Output HTML path (default: dist/<name>.html)
  --auto-scenes         Auto-populate animations for steps without custom scenes
  --no-audio            Skip TTS audio synthesis
  --voice <name>        edge-tts voice (e.g. en-US-AriaNeural, zh-CN-XiaoxiaoNeural)
  -h, --help            Show help`,
  video: `Usage:
  flowstory video <input.html|input.json> [-o <output.mp4>] [--fps 24] [--width 1280] [--height 720] [--act <0-based>] [--no-audio] [--clean]

Options:
  -o, --output <path>   Output MP4 path (default: dist/<name>.mp4)
  --fps <n>             Video framerate (default: 24)
  --width <n>           Video width in pixels (default: 1280)
  --height <n>          Video height in pixels (default: 720)
  --act <index>         Export only a single 0-based act to video
  --no-audio            Export silent video
  --clean               Record picture and captions only, without the player controls
  -h, --help            Show help`,
};

function printUsage(): void {
  console.log(`FlowStory CLI — Turn complex codebases into interactive stories & videos

Usage:
  flowstory analyze <project-root> -o <output.html> [--lang en|zh] [--force]
  flowstory agent <project-root> <story.json> -o <output.html> [--audio] [--capture] [--no-precheck]
  flowstory precheck <story.json> [--json]
  flowstory review <project-root> <output.html> <review.json>
  flowstory direct [--lang en|zh] <files...> -o <output.json>
  flowstory storyboard [--lang en|zh] <file.ts> [file.js ...] -o <output.json>
  flowstory validate <input.json>
  flowstory animate <input.json> -o <animated.json>
  flowstory build <input.json> [-o <output.html>] [--auto-scenes] [--no-audio] [--voice <voiceName>]
  flowstory video <input.html|input.json> [-o <output.mp4>] [--fps 24] [--width 1280] [--height 720] [--act <0-based>] [--no-audio] [--clean]

Options:
  -o, --output <path>   Output path (default: dist/<name>.html or dist/<name>.mp4)
  --lang <en|zh>        Story language for analyze, storyboard and direct (default: zh)
  --auto-scenes         Auto-populate animations for steps without custom scenes
  --capture             Capture desktop/mobile review evidence in Chrome
  --no-precheck         Skip default TypeSafe Jev semantic precheck in agent mode
  --audio               Synthesize offline voice narration in agent mode
  --no-audio            Skip TTS audio / export silent video
  --voice <name>        edge-tts voice (e.g. en-US-AriaNeural, zh-CN-XiaoxiaoNeural)
  --fps <n>             Video framerate (default: 24)
  --width <n>           Video width in pixels (default: 1280)
  --height <n>          Video height in pixels (default: 720)
  --act <index>         Export only a single 0-based act to video
  --clean               Export video without the player controls
  -h, --help            Show help
`);
}

function parseBuildArgs(args: string[]): {
  inputPath?: string;
  outputPath?: string;
  autoScenes: boolean;
  noAudio: boolean;
  voice?: string;
} {
  let inputPath: string | undefined;
  let outputPath: string | undefined;
  let noAudio = false;
  let autoScenes = false;
  let voice: string | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (
      ['-o', '--output', '--voice'].includes(arg) &&
      (!args[i + 1] || args[i + 1].startsWith('-'))
    ) {
      throw new Error(`Missing value for ${arg}`);
    }
    if (arg === '--auto-scenes') autoScenes = true;
    else if (arg === '--no-audio') {
      noAudio = true;
    } else if (arg === '-o' || arg === '--output') {
      outputPath = args[++i];
    } else if (arg === '--voice') {
      voice = args[++i];
    } else if (!arg.startsWith('-') && !inputPath) {
      inputPath = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { inputPath, outputPath, noAudio, voice, autoScenes };
}

async function generateStory(files: Parameters<typeof directorPrompt>[0], lang: Lang) {
  const tr = copy(lang);
  const { FLOWSTORY_CHAT_URL: url, FLOWSTORY_MODEL: model, FLOWSTORY_API_KEY: key } = process.env;
  if (!url || !model)
    throw Error(
      tr(
        '请设置 FLOWSTORY_CHAT_URL 为 Chat Completions 完整地址，并设置 FLOWSTORY_MODEL。所选文件内容将发送到该地址。',
        'Set FLOWSTORY_CHAT_URL to the full Chat Completions URL and set FLOWSTORY_MODEL. Selected source files will be sent to that address.',
      ),
    );
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(120000),
    headers: {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: 'Bearer ' + key } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: directorPrompt(files, lang) }],
    }),
  });
  if (!response.ok)
    throw Error(tr('模型请求失败 HTTP ', 'Model request failed with HTTP ') + response.status);
  const answer = (await response.json()).choices?.[0]?.message?.content;
  if (typeof answer !== 'string')
    throw Error(tr('模型返回的内容为空', 'The model returned no content.'));
  return compilePlan(
    JSON.parse(answer.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '')),
    files,
    lang,
  );
}

const VALUE_FLAGS = new Set([
  '-o',
  '--output',
  '--voice',
  '--lang',
  '--width',
  '--height',
  '--fps',
  '--act',
]);

function hasHelpFlag(rest: string[]): boolean {
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i];
    if (arg === '-h' || arg === '--help') return true;
    if (VALUE_FLAGS.has(arg)) {
      const next = rest[i + 1];
      if (!next || (next.startsWith('-') && !/^-\d/.test(next))) return false;
      i++;
    }
  }
  return false;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === '-h' || command === '--help') {
    printUsage();
    return;
  }

  if (Object.hasOwn(COMMAND_HELP, command) && hasHelpFlag(args.slice(1))) {
    console.log(COMMAND_HELP[command]);
    return;
  }

  if (command === 'analyze') {
    await analyzeCommand(args.slice(1));
    return;
  }
  if (command === 'review') {
    if (args.length !== 4)
      throw Error('Usage: flowstory review <project-root> <output.html> <review.json>');
    await checkReview(args[1], args[2], args[3]);
    return;
  }
  if (command === 'precheck') {
    const rest = args.slice(1);
    const positional: string[] = [];
    let asJson = false;
    for (const arg of rest) {
      if (arg === '--json') asJson = true;
      else if (!arg.startsWith('-')) positional.push(arg);
      else throw Error('Unknown argument: ' + arg);
    }
    const [inputPath] = positional;
    if (!inputPath || positional.length > 1)
      throw Error('Usage: flowstory precheck <story.json> [--json]');
    const spec = await loadAndValidateSpec(inputPath);
    const report = await precheckSpec(spec);
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(formatPrecheckReport(report));
    }
    if (!report.passed) {
      throw Error('Precheck found semantic blockers. Fix them before capturing screenshots.');
    }
    return;
  }
  if (command === 'agent') {
    const rest = args.slice(1);
    const positional: string[] = [];
    let outputPath: string | undefined;
    let voiced = false;
    let capture = false;
    let runPrecheck = process.env.FLOWSTORY_NO_PRECHECK !== '1';
    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      if ((arg === '-o' || arg === '--output') && (!rest[i + 1] || rest[i + 1].startsWith('-'))) {
        throw Error('Missing value for ' + arg);
      }
      if (arg === '-o' || arg === '--output') outputPath = rest[++i];
      else if (arg === '--audio') voiced = true;
      else if (arg === '--capture') capture = true;
      else if (arg === '--no-precheck') runPrecheck = false;
      else if (!arg.startsWith('-')) positional.push(arg);
      else throw Error('Unknown argument: ' + arg);
    }
    const [root, inputPath] = positional;
    if (positional.length !== 2 || !outputPath?.endsWith('.html'))
      throw Error(
        'Usage: flowstory agent <project-root> <story.json> -o <output.html> [--audio] [--capture] [--no-precheck]',
      );
    const editable = outputPath.slice(0, -5) + '.editable.json';
    if (path.resolve(editable) === path.resolve(inputPath))
      throw Error('请选择新的输出文件名，以免覆盖输入剧本');
    const spec = await loadAndValidateSpec(inputPath);
    const report = await audit(spec, root);
    if (runPrecheck) {
      const apiKey = await findTypeSafeApiKey();
      if (apiKey) {
        const pre = await precheckSpec(spec, { call: createTypeSafeCaller({ apiKey }) });
        console.log(formatPrecheckReport(pre));
        if (!pre.passed) {
          throw Error(
            'Precheck found semantic blockers. Fix them before compiling HTML or capturing screenshots (pass --no-precheck to bypass).',
          );
        }
      } else {
        console.warn(
          '[precheck] Skipped: TYPESAFE_API_KEY not found (set TYPESAFE_API_KEY or ~/.config/environment.d/typesafe.conf; pass --no-precheck to silence).',
        );
      }
    }
    const result = await compileExplainer({
      inputPath,
      outputPath,
      noAudio: !voiced,
      autoScenes: true,
    });
    await fs.writeFile(editable, JSON.stringify(withAutoScenes(spec), null, 2) + '\n');
    console.log(
      '已生成 ' +
        result.outputPath +
        ' 和 ' +
        path.resolve(editable) +
        '，' +
        result.audioClips +
        ' 段音频',
    );
    console.log('PENDING · 待独立读者审核，编译成功不代表讲解合格。');
    if (capture) console.log('Review: ' + (await captureReview(outputPath, report)));
    else console.log('使用 --capture 生成双屏截图和评审表。');
    return;
  }
  if (command === 'storyboard' || command === 'direct') {
    const rest = args.slice(1);
    let lang: Lang = 'zh';
    let output: string | undefined;
    const inputs: string[] = [];
    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      if (
        ['--lang', '-o', '--output'].includes(arg) &&
        (!rest[i + 1] || rest[i + 1].startsWith('-'))
      ) {
        throw Error('Missing value for ' + arg);
      }
      if (arg === '--lang') {
        const val = rest[++i];
        if (val !== 'zh' && val !== 'en') throw Error('Expected --lang en or --lang zh');
        lang = val;
      } else if (arg === '-o' || arg === '--output') {
        output = rest[++i];
      } else if (!arg.startsWith('-')) {
        inputs.push(arg);
      } else {
        throw Error('Unknown argument: ' + arg);
      }
    }
    if (!inputs.length || !output)
      throw Error('Usage: flowstory ' + command + ' <files...> -o <output.json>');
    const files = await Promise.all(
      inputs.map(async (file) => {
        const rel = path.relative(process.cwd(), file);
        const name =
          command === 'direct'
            ? rel
            : rel && !rel.startsWith('..') && !path.isAbsolute(rel)
              ? rel
              : path.basename(file);
        return {
          name,
          source: await fs.readFile(file, 'utf8'),
        };
      }),
    );
    const spec = command === 'direct' ? await generateStory(files, lang) : storyboard(files, lang);
    await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await fs.writeFile(output, JSON.stringify(spec, null, 2) + '\n', { flag: 'wx' });
    console.log(
      lang === 'en'
        ? 'Generated source shots: ' + spec.acts[0].steps.length
        : '已生成 ' + spec.acts[0].steps.length + ' 个源码镜头',
    );
    return;
  }
  if (command === 'animate') {
    const rest = args.slice(1);
    const positional: string[] = [];
    let output: string | undefined;
    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      if ((arg === '-o' || arg === '--output') && (!rest[i + 1] || rest[i + 1].startsWith('-'))) {
        throw new Error('Missing value for ' + arg);
      }
      if (arg === '-o' || arg === '--output') output = rest[++i];
      else if (!arg.startsWith('-')) positional.push(arg);
      else throw new Error('Unknown argument: ' + arg);
    }
    const [input] = positional;
    if (positional.length !== 1 || !output)
      throw new Error('Usage: flowstory animate <input.json> -o <animated.json>');
    const spec = withAutoScenes(await loadAndValidateSpec(input));
    await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await fs.writeFile(output, JSON.stringify(spec, null, 2) + '\n', { flag: 'wx' });
    console.log('✓ 已生成可编辑动画剧本 ' + path.resolve(output));
    return;
  }

  if (command === 'validate') {
    const rest = args.slice(1);
    const positional: string[] = [];
    for (const arg of rest) {
      if (arg.startsWith('-')) throw new Error(`Unknown argument: ${arg}`);
      positional.push(arg);
    }
    if (positional.length === 0) {
      throw new Error('Missing <input.json> path for validate command.');
    }
    if (positional.length > 1) {
      throw new Error(`Unexpected extra argument: ${positional[1]}`);
    }
    const [inputPath] = positional;
    const spec = await loadAndValidateSpec(inputPath);
    const totalSteps = spec.acts.reduce((sum, a) => sum + a.steps.length, 0);
    const totalStations = spec.acts.reduce((sum, a) => sum + a.stations.length, 0);
    console.log(
      `✓ Valid explainer spec: "${spec.project.title}" (${spec.acts.length} acts, ${totalStations} stations, ${totalSteps} steps)`,
    );
    return;
  }

  if (command === 'build') {
    const parsed = parseBuildArgs(args.slice(1));
    if (!parsed.inputPath) {
      throw new Error('Missing <input.json> path for build command.');
    }
    const baseName = path.basename(parsed.inputPath, path.extname(parsed.inputPath));
    const outputPath = parsed.outputPath ?? path.join('dist', `${baseName}.html`);

    console.log(`正在校验并编译 ${parsed.inputPath}...`);
    const res = await compileExplainer({
      inputPath: parsed.inputPath,
      outputPath,
      autoScenes: parsed.autoScenes,
      noAudio: parsed.noAudio,
      voice: parsed.voice,
      onAudioProgress: (done, total, key) => {
        console.log(`  [TTS ${done}/${total}] 已合成 ${key}`);
      },
    });

    const sizeKb = (res.bytes / 1024).toFixed(1);
    console.log(
      `✓ 已生成独立交互网页: ${res.outputPath} (${res.acts} 幕, ${res.steps} 步, ${res.audioClips} 段音频, ${sizeKb} KB)`,
    );
    return;
  }

  if (command === 'video') {
    const rest = args.slice(1);
    let inputPath: string | undefined;
    let outputPath: string | undefined;
    let fps: number | undefined;
    let width: number | undefined;
    let height: number | undefined;
    let actIndex: number | undefined;
    let noAudio = false;
    let clean = false;

    for (let i = 0; i < rest.length; i++) {
      const arg = rest[i];
      const next = rest[i + 1];
      if ((arg === '-o' || arg === '--output') && (!next || next.startsWith('-')))
        throw Error('Missing value for ' + arg);
      if (
        ['--width', '--height', '--fps', '--act'].includes(arg) &&
        (!next || (next.startsWith('-') && !/^-\d/.test(next)))
      )
        throw Error('Missing value for ' + arg);
      if (arg === '-o' || arg === '--output') outputPath = rest[++i];
      else if (arg === '--fps') fps = Number(rest[++i]);
      else if (arg === '--width') width = Number(rest[++i]);
      else if (arg === '--height') height = Number(rest[++i]);
      else if (arg === '--act') actIndex = Number(rest[++i]);
      else if (arg === '--no-audio') noAudio = true;
      else if (arg === '--clean') clean = true;
      else if (!arg.startsWith('-') && !inputPath) inputPath = arg;
      else throw new Error(`Unknown argument for video: ${arg}`);
    }

    if (!inputPath) {
      throw new Error('Missing <input.html|input.json> path for video command.');
    }
    const baseName = path.basename(inputPath, path.extname(inputPath));
    const target = outputPath ?? path.join('dist', `${baseName}.mp4`);

    console.log(`Exporting MP4 video from ${inputPath}...`);
    const res = await exportVideo({
      inputPath,
      outputPath: target,
      fps,
      width,
      height,
      actIndex,
      noAudio,
      clean,
    });
    const sizeMb = (res.bytes / (1024 * 1024)).toFixed(2);
    console.log(
      `✓ Exported MP4 video: ${res.outputPath} (${res.durationSec.toFixed(1)}s, ${res.frames} frames, ${sizeMb} MB)`,
    );
    return;
  }

  throw new Error(`Unknown command "${command}". Run with --help for usage.`);
}

main().catch((err) => {
  if (err instanceof SpecValidationError) {
    console.error(err.message);
  } else {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
  process.exit(1);
});
