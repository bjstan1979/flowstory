import { parse } from '@babel/parser';
import type {
  Node,
  FunctionDeclaration,
  FunctionExpression,
  ArrowFunctionExpression,
} from '@babel/types';
import type { Action } from '../schema/actions';
import { direct } from '../schema/direction';
import {
  validateExplainerSpec,
  type AnimationSpec,
  type StationSpec,
  type TourStepSpec,
} from '../schema/explainer';

type Fn = FunctionDeclaration | FunctionExpression | ArrowFunctionExpression;
type FileInput = { name: string; source: string };
type Beat = AnimationSpec['beats'][number];
type Event = { line: number; call: string; action: Action; title: string };
const operations: [RegExp, Action, string][] = [
  [/^(readFile(Sync)?|fetch|getItem)$/, 'retrieve', '读取数据'],
  [/^(writeFile(Sync)?|setItem|save)$/, 'store', '保存数据'],
  [/^(filter|find|some|every)$/, 'inspect', '筛选检查'],
  [/^(validate|check|test|safeParse)/i, 'inspect', '校验内容'],
  [/^(sort|toSorted)$/, 'rank', '重新排序'],
  [/^(concat|join|reduce|merge)$/, 'merge', '汇合数据'],
  [/^split$/, 'split', '拆分数据'],
  [/^(render|send|publish|postMessage)$/, 'publish', '发送或展示'],
  [/^(map|flatMap|parse|stringify|replace|replaceAll)$/, 'transform', '转换内容'],
];
const explanations = new Map(
  Object.entries({
    readFile: '读取文件，把内容交给程序',
    readFileSync: '等待文件内容读完再继续',
    fetch: '向指定地址请求数据',
    getItem: '按键名读取已保存的内容',
    writeFile: '把处理结果写入文件',
    writeFileSync: '写入文件后再继续',
    setItem: '按键名保存内容',
    filter: '只保留符合条件的成员',
    find: '找到第一个符合条件的成员',
    some: '检查是否至少有一个成员符合条件',
    every: '检查是否全部符合条件',
    sort: '按规则重新排列成员',
    toSorted: '生成一份排好序的副本',
    join: '把多个成员连接成字符串',
    reduce: '逐项处理并汇总结果',
    split: '按分隔规则拆开文本',
    map: '逐项转换，得到一组新结果',
    flatMap: '逐项转换，再展开一层',
    parse: '解析输入的内容',
    stringify: '将数据转换为文本',
    replace: '替换匹配的内容',
    replaceAll: '替换所有匹配项',
  }),
);
function describe(call: Event) {
  const description =
    explanations.get(call.call) ?? (call.action === 'inspect' ? '检查输入是否符合要求' : undefined);
  return description ? call.call + ' · ' + description : '第 ' + call.line + ' 行调用 ' + call.call;
}
function events(fn: Fn) {
  const found: Event[] = [];
  // Walk syntax only. Nested function bodies have independent control flow.
  function visit(n: Node) {
    if (
      [
        'FunctionDeclaration',
        'FunctionExpression',
        'ArrowFunctionExpression',
        'ObjectMethod',
        'ClassMethod',
      ].includes(n.type)
    )
      return;
    if (n.type === 'CallExpression' || n.type === 'OptionalCallExpression') {
      const c = n.callee;
      const name =
        c.type === 'Identifier'
          ? c.name
          : (c.type === 'MemberExpression' || c.type === 'OptionalMemberExpression') &&
              !c.computed &&
              c.property.type === 'Identifier'
            ? c.property.name
            : null;
      if (name) {
        const op = operations.find(([re]) => re.test(name));
        found.push({
          line: n.loc!.start.line,
          call: name,
          title: op?.[2] ?? '调用函数',
          action: op?.[1] ?? 'transform',
        });
      }
    }
    for (const value of Object.values(n)) {
      for (const child of Array.isArray(value) ? value : [value]) {
        if (child && typeof child.type === 'string') visit(child);
      }
    }
  }
  visit(fn.body);
  return found;
}
function functions({ name, source }: FileInput) {
  const tree = parse(source, {
    sourceType: 'unambiguous',
    plugins: [
      ...(/\.tsx?$/i.test(name) ? ['typescript' as const] : []),
      ...(/\.(?:jsx?|tsx|[mc]js)$/i.test(name) ? ['jsx' as const] : []),
    ],
  });
  const list: { file: string; symbol: string; fn: Fn }[] = [];
  for (const statement of tree.program.body) {
    const n =
      statement.type === 'ExportNamedDeclaration' || statement.type === 'ExportDefaultDeclaration'
        ? statement.declaration
        : statement;
    if (n?.type === 'FunctionDeclaration')
      list.push({ file: name, symbol: n.id?.name ?? 'default', fn: n });
    if (n?.type === 'VariableDeclaration')
      for (const v of n.declarations) {
        if (
          v.id.type === 'Identifier' &&
          (v.init?.type === 'ArrowFunctionExpression' || v.init?.type === 'FunctionExpression')
        )
          list.push({ file: name, symbol: v.id.name, fn: v.init });
      }
  }
  return list;
}
export function storyboard(files: FileInput[]) {
  const groups = files.map(functions);
  // Give each file a first scene before adding second functions.
  const all = groups.flat();
  const chosen = [...groups.flatMap((g) => g.slice(0, 1)), ...groups.flatMap((g) => g.slice(1))].slice(
    0,
    5,
  );
  if (!chosen.length) throw Error('没有找到顶层函数，请选择包含函数声明或箭头函数的 JS / TS 源码。');
  const steps: TourStepSpec[] = [];
  const stations: StationSpec[] = chosen.map(({ file, symbol, fn }, i) => {
    const start = fn.loc!.start.line,
      end = fn.loc!.end.line;
    const params = fn.params.map((p, j) => (p.type === 'Identifier' ? p.name : '参数 ' + (j + 1)));
    const input: Beat = {
      action: 'receive',
      title: '函数入口',
      caption: symbol + ' 声明了 ' + params.length + ' 个参数',
      items: params.length ? params.slice(0, 3) : ['无显式参数'],
    };
    const calls = events(fn);
    const focus = calls.find((c) => c.title !== '调用函数') ?? calls[0];
    const rest = calls
      .slice(calls.indexOf(focus) + 1)
      .filter((c) => c.call !== focus.call && c.line >= focus.line);
    const last = rest.filter((c) => c.title !== '调用函数').at(-1) ?? rest.at(-1);
    const eventBeat = (c: Event): Beat => ({
      action: c.action,
      title: c.title,
      caption: describe(c),
      items: [c.call + '()', file + ' · L' + c.line],
    });
    const middle: Beat = focus
      ? eventBeat(focus)
      : {
          action: 'transform',
          title: '查看函数体',
          caption:
            fn.body.type === 'BlockStatement'
              ? '函数体包含 ' + fn.body.body.length + ' 条顶层语句'
              : '箭头函数直接返回表达式',
          items: [symbol],
        };
    const final: Beat =
      last && last !== focus
        ? eventBeat(last)
        : {
            action: 'publish',
            title: '源码定位',
            caption: file + ' 的第 ' + start + ' 至 ' + end + ' 行',
            items: [file, symbol],
          };
    const animation: AnimationSpec = { title: symbol, beats: [input, middle, final] };
    animation.direction = direct(animation);
    const id = 'fn-' + (i + 1);
    const summary = middle.caption + '。' + final.caption + '。';
    steps.push({
      id: 'shot-' + i,
      focus: { type: 'station', stationId: id },
      scene: 'sequence',
      animation,
      narration: input.caption + '。' + summary,
    });
    return {
      id,
      metaphorTitle: symbol,
      roleBadge: middle.title,
      summary,
      icon: animation.direction.actors[1].icon,
      color: (['blue', 'orange', 'teal', 'purple', 'rose'] as const)[i],
      sourceRefs: [{ file, symbol, lines: start + '-' + end }],
      detail: {
        analogy: '把函数想成一个工作台。先看它接收什么，再看里面有哪些操作。',
        internalSteps: animation.beats.map((b) => ({ title: b.title, description: b.caption })),
        keyTakeaway: '按源码位置选取调用。图标由名称推断，分支是否执行取决于实际输入。',
      },
    };
  });
  const title = files.length === 1 ? files[0].name + ' · 函数导览' : files.length + ' 份源码 · 函数导览';
  const summary =
    '从 ' +
    all.length +
    ' 个顶层函数中选取 ' +
    chosen.length +
    ' 个，查看参数、调用和源码位置。图示根据语法与名称推断，不代表实际执行顺序。';
  const result = validateExplainerSpec({
    version: '1.0',
    project: { title, tagline: '源码分镜', audience: '项目读者', summary },
    overview: {
      headline: title,
      description: summary,
      stages: stations.map((s) => ({
        actId: 'code',
        stationId: s.id,
        title: s.metaphorTitle,
        caption: s.sourceRefs![0].file + ' · L' + s.sourceRefs![0].lines,
      })),
    },
    acts: [
      { id: 'code', title: '函数导览', summary, subtitle: '按源码位置浏览', stations, steps, edges: [] },
    ],
  });
  if (!result.ok) throw Error(result.errors[0].message);
  return result.data;
}
