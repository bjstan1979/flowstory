import { validationCopy } from '../shared/validationCopy';
import { copy, type Lang, type Copy } from './language';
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
function operationsFor(tr: Copy): [RegExp, Action, string][] {
  return [
    [/^(readFile(Sync)?|fetch|getItem)$/, 'retrieve', tr('读取数据', 'Read data')],
    [/^(writeFile(Sync)?|setItem|save)$/, 'store', tr('保存数据', 'Save data')],
    [/^(filter|find|some|every)$/, 'inspect', tr('筛选检查', 'Filter and check')],
    [/^(validate|check|test|safeParse)/i, 'inspect', tr('校验内容', 'Validate content')],
    [/^(sort|toSorted)$/, 'rank', tr('重新排序', 'Sort items')],
    [/^(concat|join|reduce|merge)$/, 'merge', tr('汇合数据', 'Combine data')],
    [/^split$/, 'split', tr('拆分数据', 'Split data')],
    [/^(render|send|publish|postMessage)$/, 'publish', tr('发送或展示', 'Send or display')],
    [
      /^(map|flatMap|parse|stringify|replace|replaceAll)$/,
      'transform',
      tr('转换内容', 'Transform data'),
    ],
  ];
}
const explanationsFor = (tr: Copy) =>
  new Map(
    Object.entries({
      readFile: tr('读取文件，把内容交给程序', 'Read the file into the program'),
      readFileSync: tr('等待文件内容读完再继续', 'Wait until the file has been read'),
      fetch: tr('向指定地址请求数据', 'Request data from an address'),
      getItem: tr('按键名读取已保存的内容', 'Retrieve a saved value by key'),
      writeFile: tr('把处理结果写入文件', 'Write the result to a file'),
      writeFileSync: tr('写入文件后再继续', 'Finish writing before continuing'),
      setItem: tr('按键名保存内容', 'Save a value by key'),
      filter: tr('只保留符合条件的成员', 'Keep matching items'),
      find: tr('找到第一个符合条件的成员', 'Find the first match'),
      some: tr('检查是否至少有一个成员符合条件', 'Check whether any item matches'),
      every: tr('检查是否全部符合条件', 'Check whether every item matches'),
      sort: tr('按规则重新排列成员', 'Sort the items'),
      toSorted: tr('生成一份排好序的副本', 'Make a sorted copy'),
      join: tr('把多个成员连接成字符串', 'Join items into a string'),
      reduce: tr('逐项处理并汇总结果', 'Combine items into one result'),
      split: tr('按分隔规则拆开文本', 'Split text at a separator'),
      map: tr('逐项转换，得到一组新结果', 'Transform each item'),
      flatMap: tr('逐项转换，再展开一层', 'Transform items and flatten one level'),
      parse: tr('解析输入的内容', 'Parse the input'),
      stringify: tr('将数据转换为文本', 'Convert data to text'),
      replace: tr('替换匹配的内容', 'Replace a match'),
      replaceAll: tr('替换所有匹配项', 'Replace all matches'),
    }),
  );
function describe(call: Event, tr: Copy) {
  const explanations = explanationsFor(tr);
  const description =
    explanations.get(call.call) ??
    (call.action === 'inspect' ? tr('检查输入是否符合要求', 'Check the input') : undefined);
  return description
    ? call.call + ' · ' + description
    : tr('第 ', 'Line ') + call.line + tr(' 行调用 ', ' calls ') + call.call;
}
function events(fn: Fn, tr: Copy) {
  const operations = operationsFor(tr);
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
      for (const value of Object.values(n)) {
        for (const child of Array.isArray(value) ? value : [value]) {
          if (child && typeof child.type === 'string') visit(child);
        }
      }
      const c = n.callee;
      const memberProp =
        (c.type === 'MemberExpression' || c.type === 'OptionalMemberExpression') &&
        !c.computed &&
        c.property.type === 'Identifier'
          ? c.property
          : null;
      const name = c.type === 'Identifier' ? c.name : memberProp ? memberProp.name : null;
      if (name) {
        const op = operations.find(([re]) => re.test(name));
        found.push({
          line: memberProp?.loc?.start.line ?? n.loc!.start.line,
          call: name,
          title: op?.[2] ?? tr('调用函数', 'Function call'),
          action: op?.[1] ?? 'transform',
        });
      }
      return;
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
      ...(/\.(?:[mc]?ts|tsx)$/i.test(name) ? ['typescript' as const] : []),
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
    if (n?.type === 'ArrowFunctionExpression' || n?.type === 'FunctionExpression')
      list.push({
        file: name,
        symbol: n.type === 'FunctionExpression' ? (n.id?.name ?? 'default') : 'default',
        fn: n,
      });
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
export function storyboard(files: FileInput[], lang: Lang = 'zh') {
  const tr = copy(lang);
  const stop = tr('。', '. ');
  const groups = files.map((file) => {
    try {
      return functions(file);
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
      const loc = (error as SyntaxError & { loc?: { line: number; column: number } }).loc;
      throw Error(
        file.name +
          (loc ? ' (' + loc.line + ':' + loc.column + ')' : '') +
          tr(' · 无法解析，请检查源码语法。', ' · Could not parse this file. Check the syntax.'),
      );
    }
  });
  // Give each file a first scene before adding second functions.
  const all = groups.flat();
  const chosen = [
    ...groups.flatMap((g) => g.slice(0, 1)),
    ...groups.flatMap((g) => g.slice(1)),
  ].slice(0, 5);
  if (!chosen.length)
    throw Error(
      tr(
        '没有找到顶层函数，请选择包含函数声明或箭头函数的 JS / TS 源码。',
        'No top-level functions found. Choose JS or TS with function declarations or arrow functions.',
      ),
    );
  const steps: TourStepSpec[] = [];
  const stations: StationSpec[] = chosen.map(({ file, symbol, fn }, i) => {
    const start = fn.loc!.start.line,
      end = fn.loc!.end.line;
    const params = fn.params.map((p, j) =>
      p.type === 'Identifier' ? p.name : tr('参数 ', 'Parameter ') + (j + 1),
    );
    const input: Beat = {
      action: 'receive',
      title: tr('函数入口', 'Function entry'),
      caption:
        symbol +
        tr(' 声明了 ', ' declares ') +
        params.length +
        tr(' 个参数', params.length === 1 ? ' parameter' : ' parameters'),
      items: params.length ? params.slice(0, 3) : [tr('无显式参数', 'No explicit parameters')],
    };
    const calls = events(fn, tr);
    const focus = calls.find((c) => c.title !== tr('调用函数', 'Function call')) ?? calls[0];
    const rest = calls
      .slice(calls.indexOf(focus) + 1)
      .filter((c) => c.call !== focus.call);
    const last =
      rest.filter((c) => c.title !== tr('调用函数', 'Function call')).at(-1) ?? rest.at(-1);
    const eventBeat = (c: Event): Beat => ({
      action: c.action,
      title: c.title,
      caption: describe(c, tr),
      items: [c.call + '()', file + ' · L' + c.line],
    });
    const middle: Beat = focus
      ? eventBeat(focus)
      : {
          action: 'transform',
          title: tr('查看函数体', 'Read the body'),
          caption:
            fn.body.type === 'BlockStatement'
              ? tr('函数体包含 ', 'Top-level statements: ') +
                fn.body.body.length +
                tr(' 条顶层语句', '')
              : tr('箭头函数直接返回表达式', 'The arrow function returns an expression'),
          items: [symbol],
        };
    const final: Beat =
      last && last !== focus
        ? eventBeat(last)
        : {
            action: 'publish',
            title: tr('源码定位', 'Source location'),
            caption:
              file + tr(' 的第 ', ' lines ') + start + tr(' 至 ', ' to ') + end + tr(' 行', ''),
            items: [file, symbol],
          };
    const animation: AnimationSpec = { title: symbol, beats: [input, middle, final] };
    animation.direction = direct(animation);
    const id = 'fn-' + (i + 1);
    const summary = middle.caption + stop + final.caption + stop.trimEnd();
    steps.push({
      id: 'shot-' + i,
      focus: { type: 'station', stationId: id },
      scene: 'sequence',
      animation,
      narration: input.caption + stop + summary,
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
        analogy: tr(
          '把函数想成一个工作台。先看它接收什么，再看里面有哪些操作。',
          'Think of a function as a workbench. What goes in, and what happens to it?',
        ),
        internalSteps: animation.beats.map((b) => ({ title: b.title, description: b.caption })),
        keyTakeaway: tr(
          '按源码位置选取调用。图标由名称推断，分支是否执行取决于实际输入。',
          'Calls appear in source order. Icons reflect names. The input determines which branches run.',
        ),
      },
    };
  });
  const title =
    files.length === 1
      ? files[0].name + tr(' · 函数导览', ' · Function tour')
      : files.length + tr(' 份源码 · 函数导览', ' files · Function tour');
  const summary =
    lang === 'en'
      ? 'Explore ' +
        chosen.length +
        ' of ' +
        all.length +
        ' top-level functions, their parameters, calls and locations. The diagram follows source order. Actual execution depends on the input.'
      : '从 ' +
        all.length +
        ' 个顶层函数中选取 ' +
        chosen.length +
        ' 个，查看参数、调用和源码位置。图示根据语法与名称推断，不代表实际执行顺序。';
  const result = validateExplainerSpec({
    version: '1.0',
    project: {
      lang,
      title,
      tagline: tr('源码分镜', 'Source storyboard'),
      audience: tr('项目读者', 'Project readers'),
      summary,
    },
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
      {
        id: 'code',
        title: tr('函数导览', 'Function tour'),
        summary,
        subtitle: tr('按源码位置浏览', 'Browse in source order'),
        stations,
        steps,
        edges: [],
      },
    ],
  });
  if (!result.ok) throw Error(validationCopy(result.errors[0].message, lang));
  return result.data;
}
