import { execFile } from 'node:child_process';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  analyzeProject,
  IGNORED_DIR,
  isAnalyzable,
  PROJECT_INPUT_LIMITS,
  type SourceFile,
} from '../shared/analyze';
import { breakdownReport, breakdownStory } from '../shared/breakdown';
import { copy, type Lang } from '../shared/language';
import { compileExplainer } from './compiler';

const { maxFiles, maxFileBytes, maxTotalBytes } = PROJECT_INPUT_LIMITS;

/** Prefer git's own file list so that .gitignore is respected. */
async function listFiles(root: string): Promise<string[]> {
  try {
    const { stdout } = await promisify(execFile)(
      'git',
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: root, maxBuffer: 256 * 1024 * 1024 },
    );
    return [...new Set(stdout.split('\0').filter(Boolean))];
  } catch {
    // Not a git checkout, or git is unavailable.
  }
  const names: string[] = [];
  const walk = async (dir: string) => {
    for (const entry of await fs.readdir(path.join(root, dir), { withFileTypes: true })) {
      const name = dir ? dir + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        if (!IGNORED_DIR.test(name)) await walk(name);
      } else if (entry.isFile()) names.push(name);
    }
  };
  await walk('');
  return names;
}

export async function readProject(project: string) {
  const root = await fs.realpath(project);
  if (!(await fs.stat(root)).isDirectory()) throw Error('Not a directory: ' + project);
  const names = (await listFiles(root)).filter((n) => isAnalyzable(n) && !IGNORED_DIR.test(n)).sort();
  const files: SourceFile[] = [];
  const skipped: string[] = [];
  let bytes = 0;
  for (const name of names) {
    const file = path.join(root, name);
    // A tracked file can still be listed after its parent was replaced by a link.
    if ((await fs.realpath(file).catch(() => null)) !== file) continue;
    const stat = await fs.lstat(file).catch(() => null);
    if (!stat?.isFile()) continue;
    if (stat.size > maxFileBytes || files.length >= maxFiles || bytes + stat.size > maxTotalBytes) {
      skipped.push(name);
      continue;
    }
    const source = await fs.readFile(file, 'utf8');
    bytes += stat.size;
    files.push({ name, source });
  }
  return { files, skipped, title: path.basename(root) };
}

export async function analyzeCommand(args: string[]) {
  let lang: Lang = 'zh';
  let output: string | undefined;
  let force = false;
  const inputs: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (['--lang', '-o', '--output'].includes(arg) && (!args[i + 1] || args[i + 1].startsWith('-')))
      throw Error('Missing value for ' + arg);
    if (arg === '--lang') {
      const value = args[++i];
      if (value !== 'zh' && value !== 'en') throw Error('Expected --lang en or --lang zh');
      lang = value;
    } else if (arg === '-o' || arg === '--output') output = args[++i];
    else if (arg === '--force') force = true;
    else if (!arg.startsWith('-')) inputs.push(arg);
    else throw Error('Unknown argument: ' + arg);
  }
  if (inputs.length !== 1 || !output?.endsWith('.html'))
    throw Error('Usage: flowstory analyze <project-root> -o <output.html> [--lang en|zh] [--force]');
  const tr = copy(lang);
  const base = output.slice(0, -5);
  const storyPath = base + '.story.json';
  const reportPath = base + '.report.md';
  const paths = [storyPath, reportPath, output];
  const exists = (file: string) =>
    Error(tr(
      `${file} 已存在。换一个输出名，或加 --force 覆盖。`,
      `${file} already exists. Choose another name or pass --force.`,
    ));
  if (!force) {
    for (const file of paths) {
      try {
        await fs.lstat(file);
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw e;
      }
      throw exists(file);
    }
  }
  const { files, skipped, title } = await readProject(inputs[0]);
  const analysis = analyzeProject(files, title);
  const story = breakdownStory(analysis, lang);
  const parent = path.dirname(path.resolve(output));
  await fs.mkdir(parent, { recursive: true });
  // Finish compilation before publishing any files, so a compilation failure
  // does not leave a partial result or replace an existing tour.
  const tmp = await fs.mkdtemp(path.join(parent, '.flowstory-analyze-'));
  try {
    const draft = path.join(tmp, 'story.json');
    const report = path.join(tmp, 'report.md');
    const html = path.join(tmp, 'tour.html');
    await fs.writeFile(draft, JSON.stringify(story, null, 2) + '\n');
    await fs.writeFile(report, breakdownReport(analysis, lang));
    await compileExplainer({ inputPath: draft, outputPath: html, noAudio: true, autoScenes: true });
    for (const [i, from] of [draft, report, html].entries()) {
      if (force) await fs.rename(from, paths[i]);
      else {
        try {
          await fs.copyFile(from, paths[i], constants.COPYFILE_EXCL);
        } catch (e) {
          if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw exists(paths[i]);
          throw e;
        }
      }
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
  const shots = story.acts.reduce((n, a) => n + a.steps.length, 0);
  console.log(
    tr(
      `✓ 已拆解 ${analysis.title}：${analysis.modules.length} 个模块，${analysis.fileLinks.length} 条引用，${story.acts.length} 幕 ${shots} 个镜头`,
      `✓ Broke down ${analysis.title}: ${analysis.modules.length} modules, ${analysis.fileLinks.length} links, ${story.acts.length} acts, ${shots} shots`,
    ),
  );
  for (const file of [output, storyPath, reportPath]) console.log('  ' + path.resolve(file));
  if (skipped.length)
    console.warn(
      tr(
        `已跳过 ${skipped.length} 个过大或超出读取上限的文件，例如 ${skipped[0]}`,
        `Skipped ${skipped.length} files that are too large or over the limit, such as ${skipped[0]}`,
      ),
    );
}
