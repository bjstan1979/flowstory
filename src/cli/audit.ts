import { plain, presentationRisks } from './presentation';
import { withAutoScenes } from '../schema/actions';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { ExplainerSpec } from '../schema/explainer';

const EN_JARGON_RE =
  /\b(json|api|sdk|cache|async|callback|dependency injection|logits?|softmax|cross[- ]entropy|backprop(?:agation)?|autoregress(?:ion|ive)|longtensor|memmap|gelu|layernorm|adamw|tiktoken|bpe|pytorch|cuda|ast|middleware|idempotent|mutex|semaphore|webhook|grpc|orm|kubernetes|k8s|jwt|oauth|ddl|dml|polymorphism|coroutine|serialization|deserialization)\b/gi;
const ZH_JARGON_RE =
  /(缓存|解耦|异步|回调|接口调用|并发|编译器|反向传播|交叉熵|梯度下降|张量|幂等|中间件|序列化|反序列化|抽象语法树|并发锁|互斥锁|协程|依赖注入|多态|回调函数|微服务网关)/g;

export interface JargonHit {
  path: string;
  term: string;
}

/**
 * Scans all viewer-facing story fields (excluding technical X-Ray sourceRefs)
 * for engineering/ML jargon that exceeds a high-school reading level.
 */
export function findJargonHits(spec: ExplainerSpec): JargonHit[] {
  const hits: JargonHit[] = [];
  const check = (loc: string, text?: string) => {
    if (!text) return;
    const seen = new Set<string>();
    for (const re of [EN_JARGON_RE, ZH_JARGON_RE]) {
      re.lastIndex = 0;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        const term = m[0];
        const key = term.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          hits.push({ path: loc, term });
        }
      }
    }
  };

  check('project.audience', spec.project.audience);
  check('project.title', spec.project.title);
  check('project.tagline', spec.project.tagline);
  check('project.summary', spec.project.summary);
  if (spec.guide) {
    check('guide.question', spec.guide.question);
    check('guide.situation', spec.guide.situation);
    check('guide.takeaway', spec.guide.takeaway);
    check('guide.quiz.question', spec.guide.quiz.question);
    check('guide.quiz.choices[0]', spec.guide.quiz.choices[0]);
    check('guide.quiz.choices[1]', spec.guide.quiz.choices[1]);
    check('guide.quiz.explanation', spec.guide.quiz.explanation);
    spec.guide.steps.forEach((s, i) => {
      check(`guide.steps[${i}].title`, s.title);
      check(`guide.steps[${i}].before`, s.before);
      check(`guide.steps[${i}].after`, s.after);
      check(`guide.steps[${i}].why`, s.why);
    });
  }
  if (spec.overview) {
    check('overview.headline', spec.overview.headline);
    check('overview.description', spec.overview.description);
    spec.overview.stages.forEach((st, i) => {
      check(`overview.stages[${i}].title`, st.title);
      check(`overview.stages[${i}].caption`, st.caption);
    });
  }
  for (const act of spec.acts) {
    act.lanes?.forEach((l) => check(`${act.id}/${l.id}.label`, l.label));
    check(`${act.id}.title`, act.title);
    check(`${act.id}.subtitle`, act.subtitle);
    check(`${act.id}.summary`, act.summary);
    for (const st of act.stations) {
      check(`${act.id}/${st.id}.metaphorTitle`, st.metaphorTitle);
      check(`${act.id}/${st.id}.roleBadge`, st.roleBadge);
      check(`${act.id}/${st.id}.summary`, st.summary);
      check(`${act.id}/${st.id}.detail.analogy`, st.detail.analogy);
      check(`${act.id}/${st.id}.detail.keyTakeaway`, st.detail.keyTakeaway);
      st.detail.internalSteps.forEach((is, i) => {
        check(`${act.id}/${st.id}.internalSteps[${i}].title`, is.title);
        check(`${act.id}/${st.id}.internalSteps[${i}].description`, is.description);
      });
    }
    for (const edge of act.edges) {
      check(`${act.id}/${edge.id}.label`, edge.label);
      check(`${act.id}/${edge.id}.packetLabel`, edge.packetLabel);
    }
    for (const step of act.steps) {
      check(`${act.id}/${step.id}.narration`, step.narration);
      check(`${act.id}/${step.id}.packetText`, step.packetText);
      check(`${act.id}/${step.id}.highlightNote`, step.highlightNote);
      if (step.animation) {
        check(`${act.id}/${step.id}.animation.title`, step.animation.title);
        step.animation.beats.forEach((b, i) => {
          check(`${act.id}/${step.id}.beats[${i}].title`, b.title);
          check(`${act.id}/${step.id}.beats[${i}].caption`, b.caption);
          b.items.forEach((item, j) => check(`${act.id}/${step.id}.beats[${i}].items[${j}]`, item));
        });
        step.animation.stage?.objects.forEach((o) => {
          check(`${act.id}/${step.id}.stage.${o.id}.label`, o.label);
          o.keys?.forEach((k, i) =>
            check(`${act.id}/${step.id}.stage.${o.id}.keys[${i}].label`, k.label),
          );
        });
        step.animation.stage?.links?.forEach((l, i) => {
          check(`${act.id}/${step.id}.stage.links[${i}].label`, l.label);
        });
      }
    }
  }
  return hits;
}

export async function audit(spec: ExplainerSpec, project: string) {
  spec = withAutoScenes(spec);
  const root = await fs.realpath(project);
  const read = new Map<string, string>();
  const issues: string[] = [];
  const warnings: string[] = [];
  if (!spec.guide) issues.push('请填写 guide，包含问题、例子、前后变化和预测题。');
  const guide = spec.guide;
  if (guide) {
    const required = [
      guide.question,
      guide.situation,
      guide.takeaway,
      guide.quiz.question,
      ...guide.quiz.choices,
      guide.quiz.explanation,
      ...guide.steps.flatMap((s) => [s.title, s.before, s.after, s.why]),
    ];
    if (required.some((t) => !plain(t))) issues.push('例子和预测题不能只填空白或标点');
    if (plain(guide.quiz.choices[0]) === plain(guide.quiz.choices[1]))
      issues.push('预测题两个选项相同');
    for (const step of guide.steps) {
      if (plain(step.before) === plain(step.after)) issues.push(step.title + ' 的前后状态相同');
      if (step.why.length > 65 || step.title.length > 12)
        warnings.push(step.title + ' 的说明较长，建议拆短');
    }
  }
  for (const act of spec.acts) {
    const layouts = new Map<string, string[]>();
    for (const step of act.steps) {
      if (step.focus.type === 'overview' || (step.scene && step.scene !== 'sequence')) continue;
      const anim = step.animation;
      if (anim?.stage) continue;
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
          const range = /^L?(\d+)(?:[-–]L?(\d+))?$/.exec(ref.lines.trim());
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
  const jargonHits = findJargonHits(spec);
  for (const hit of jargonHits) {
    warnings.push(
      `${hit.path} 含待核对术语 "${hit.term}"，请核对首次出现时是否已讲清含义，必要时改用生活语言或移入技术透视`,
    );
  }
  const report = {
    acts: spec.acts.length,
    stations: spec.acts.reduce((n, a) => n + a.stations.length, 0),
    edges: spec.acts.reduce((n, a) => n + a.edges.length, 0),
    guideSteps: guide?.steps.length ?? 0,
    referenced: [...read.keys()],
    unreferenced: unreviewed,
    jargonHits,
    presentationRisks: presentationRisks(spec),
    warnings,
    issues,
  };
  console.log(JSON.stringify(report, null, 2));
  if (issues.length) throw Error('请修复报告中的 issues 再生成');
  return report;
}
