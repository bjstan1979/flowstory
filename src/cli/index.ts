import { storyboard } from '../shared/storyboard';
import fs from 'node:fs/promises';
import { withAutoScenes } from '../schema/actions';
import path from 'node:path';
import { compileExplainer, loadAndValidateSpec, SpecValidationError } from './compiler';

function printUsage(): void {
  console.log(`FlowStory CLI — 将复杂代码库转化为高中生也能看懂的交互式故事网页

用法:
  flowstory storyboard <file.ts> [file.js ...] -o <output.json>  从源码提取分镜
  flowstory validate <input.json>
  flowstory animate <input.json> -o <animated.json>  生成可编辑的动画剧本
  flowstory build <input.json> [-o <output.html>] [--auto-scenes] [--no-audio] [--voice <voiceName>]

选项:
  -o, --output <path>   输出单文件 HTML 路径 (默认: dist/<inputName>.html)
  --auto-scenes         为未指定场景的镜头自动配图和动作
  --no-audio            跳过 TTS 配音合成，生成纯字幕节奏模式网页
  --voice <name>        指定 edge-tts 语音 (默认: zh-CN-XiaoxiaoNeural)
  -h, --help            显示帮助信息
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

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const command = args[0];

  if (!command || command === '-h' || command === '--help') {
    printUsage();
    return;
  }

  if (command === 'storyboard') {
    const inputs = args.slice(1, -2);
    if (!inputs.length || args.at(-2) !== '-o')
      throw Error('Usage: flowstory storyboard <file.ts> ... -o <output.json>');
    const spec = storyboard(
      await Promise.all(
        inputs.map(async (file) => ({
          name: path.basename(file),
          source: await fs.readFile(file, 'utf8'),
        })),
      ),
    );
    const output = args.at(-1)!;
    await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await fs.writeFile(output, JSON.stringify(spec, null, 2) + '\n', { flag: 'wx' });
    console.log('已生成 ' + spec.acts[0].steps.length + ' 个源码镜头');
    return;
  }
  if (command === 'animate') {
    const [input, flag, output] = args.slice(1);
    if (!input || flag !== '-o' || !output || args.length !== 4)
      throw new Error('Usage: flowstory animate <input.json> -o <animated.json>');
    const spec = withAutoScenes(await loadAndValidateSpec(input));
    await fs.mkdir(path.dirname(path.resolve(output)), { recursive: true });
    await fs.writeFile(output, JSON.stringify(spec, null, 2) + '\n', { flag: 'wx' });
    console.log('✓ 已生成可编辑动画剧本 ' + path.resolve(output));
    return;
  }

  if (command === 'validate') {
    const inputPath = args[1];
    if (!inputPath) {
      throw new Error('Missing <input.json> path for validate command.');
    }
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
