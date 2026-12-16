import fs from 'node:fs/promises';
import path from 'node:path';
import type { ExplainerSpec } from '../schema/explainer';

export async function audit(spec: ExplainerSpec, project: string) {
  const root = await fs.realpath(project);
  const read = new Map<string, string>();
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!spec.guide) issues.push('请填写 guide，包含问题、例子、前后变化和预测题。');
  const guide = spec.guide;
  if (guide) {
    if (guide.quiz.choices[0] === guide.quiz.choices[1]) issues.push('预测题两个选项相同');
    for (const step of guide.steps) {
      if (step.before === step.after) issues.push(step.title + ' 的前后状态相同');
      if (step.why.length > 65 || step.title.length > 12)
        warnings.push(step.title + ' 的说明较长，建议拆短');
    }
  }
  for (const act of spec.acts) {
    const layouts = new Map<string, string[]>();
    for (const step of act.steps) {
      if (step.focus.type === 'overview' || (step.scene && step.scene !== 'sequence')) continue;
      const anim = step.animation;
      if(anim?.stage) continue;
      const layout = anim?.direction
        ? anim.direction.actors.map((a) => a.icon).join('/')
        : (anim?.visual ?? anim?.beats.map((b) => b.action).join('/') ?? 'network');
      const group = layouts.get(layout) ?? [];
      group.push(step.id);
      layouts.set(layout, group);
    }
    for (const [layout, group] of layouts) {
      if (group.length >= 3)
        warnings.push(
          act.id +
            ' 的 ' +
            group.join('、') +
            ' 共用 ' +
            layout +
            '，请核对是否需要用不同的 visual 讲清各站机制',
        );
    }
    const connected = new Set(act.edges.flatMap((e) => [e.from, e.to]));
    for (const st of act.stations) {
      if (!st.sourceRefs?.length) issues.push(act.id + '/' + st.id + ' 缺少 sourceRefs');
      if (act.stations.length > 1 && !connected.has(st.id))
        warnings.push(act.id + '/' + st.id + ' 没有连线，核对是否为独立模块');
    }
    for (const step of act.steps)
      if (step.narration.length > 80) warnings.push(act.id + '/' + step.id + ' 的旁白超过 80 字');
    for (const item of [...act.stations, ...act.edges]) {
      for (const ref of item.sourceRefs ?? []) {
        const name = ref.file;
        const file = await fs.realpath(path.resolve(root, name)).catch(() => null);
        if (!file || !file.startsWith(root + path.sep) || !(await fs.stat(file)).isFile()) {
          issues.push(item.id + ' 文件不存在或超出项目目录 ' + name);
          continue;
        }
        const relative = path.relative(root, file);
        if (!read.has(relative)) read.set(relative, await fs.readFile(file, 'utf8'));
        if (ref.symbol && (!/[\p{L}_]{2}/u.test(ref.symbol) || ref.symbol.startsWith('<!doctype')))
          warnings.push(
            item.id +
              ' 请用真实函数或有意义的定位代替 ' +
              JSON.stringify(ref.symbol) +
              ' (' +
              name +
              ')',
          );
        if (!ref.symbol && !ref.lines && !ref.note)
          warnings.push(item.id + ' 仅有文件名，建议补充符号或位置 ' + name);
        const source = read.get(relative)!;
        let excerpt = source;
        if (ref.lines) {
          const range = /^L?(\d+)(?:-L?(\d+))?$/.exec(ref.lines);
          const lines = source.trimEnd().split('\n');
          const first = Number(range?.[1]),
            last = Number(range?.[2] ?? first);
          if (!range || first < 1 || last < first || last > lines.length) {
            issues.push(item.id + ' 行号无效 ' + name + ' ' + ref.lines);
            continue;
          }
          excerpt = lines.slice(first - 1, last).join('\n');
        }
        if (ref.symbol && !excerpt.includes(ref.symbol))
          issues.push(item.id + ' 未在引用范围内找到 ' + name + ' ' + ref.symbol);
      }
    }
  }
  const unreviewed: string[] = [];
  async function inventory(dir: string) {
    for (const entry of await fs.readdir(path.join(root, dir), { withFileTypes: true })) {
      if (
        entry.name.startsWith('.') ||
        ['node_modules', 'dist', 'build', 'vendor', 'target', '__pycache__'].includes(entry.name)
      )
        continue;
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) await inventory(file);
      else if (
        entry.isFile() &&
        /\.(?:[cm]?[jt]sx?|py|rs|go|java|kt|cpp|c|cs|rb|php|vue|swift|sh|sql|gd)$/i.test(
          entry.name,
        ) &&
        !read.has(file)
      )
        unreviewed.push(file);
    }
  }
  await inventory('');
  const report = {
    acts: spec.acts.length,
    stations: spec.acts.reduce((n, a) => n + a.stations.length, 0),
    edges: spec.acts.reduce((n, a) => n + a.edges.length, 0),
    guideSteps: guide?.steps.length ?? 0,
    referenced: [...read.keys()],
    unreferenced: unreviewed,
    warnings,
    issues,
  };
  console.log(JSON.stringify(report, null, 2));
  if (issues.length) throw Error('请修复报告中的 issues 再生成');
  return report;
}
