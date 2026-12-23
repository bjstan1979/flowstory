import {
  basename,
  roleOf,
  type FileInfo,
  type Link,
  type ProjectAnalysis,
  type Role,
} from './analyze';
import { reach } from './graph';
import { copy, type Copy, type Lang } from './language';
import { validationCopy } from './validationCopy';
import {
  validateExplainerSpec,
  type AccentColor,
  type ActSpec,
  type EdgeSpec,
  type ExplainerSpec,
  type MetaphorIconName,
  type StationSpec,
  type TourStepSpec,
} from '../schema/explainer';

/**
 * Turns a static breakdown into a story that plays, and into a Markdown report.
 * Every sentence states something counted in the source. Roles are guesses from
 * folder names, and the wording says so.
 */
const roles = (tr: Copy): Record<Role, { badge: string; icon: MetaphorIconName; like: string }> => ({
  ui: { badge: tr('界面', 'Interface'), icon: 'megaphone', like: tr('店面的橱窗，客人看到和碰到的都在这里', 'a shop window: what visitors see and touch') },
  cli: { badge: tr('命令入口', 'Commands'), icon: 'switchboard', like: tr('总机台，听到指令后转给对应的人', 'a switchboard that passes each request to the right desk') },
  api: { badge: tr('对外接口', 'Interface API'), icon: 'mailroom', like: tr('收发室，外面的请求从这里进出', 'a mailroom where outside requests arrive and leave') },
  data: { badge: tr('数据存取', 'Data'), icon: 'warehouse', like: tr('仓库，负责存进去和取出来', 'a warehouse: things are stored and fetched here') },
  schema: { badge: tr('数据规格', 'Formats'), icon: 'security-gate', like: tr('一套统一的表格，大家照同一个格式填写', 'a shared form that everyone fills in the same way') },
  util: { badge: tr('公共工具', 'Shared tools'), icon: 'key', like: tr('公用工具箱，谁需要谁来拿', 'a shared toolbox that anyone can borrow from') },
  config: { badge: tr('配置', 'Settings'), icon: 'sorting-desk', like: tr('控制面板，开关和参数集中在这里', 'a control panel that holds the switches') },
  core: { badge: tr('核心逻辑', 'Core'), icon: 'brain', like: tr('指挥中心，主要的判断在这里完成', 'the control room where the main decisions are made') },
  other: { badge: tr('模块', 'Module'), icon: 'assembly-line', like: tr('车间里的一条产线，完成一类固定的工作', 'one production line, doing one kind of work') },
});
const COLORS: AccentColor[] = ['blue', 'orange', 'teal', 'purple', 'amber', 'rose'];
const ICONS: MetaphorIconName[] = ['compass', 'book', 'filter', 'truck', 'shield', 'bell', 'clock'];
/** Chinese text drops the space that separates it from an inserted name when the name ends in Chinese. */
const wording = (lang: Lang): Copy => {
  const tr = copy(lang);
  return (zh, en) => tr(zh.replace(/([\u4e00-\u9fff，。、]) (?=[\u4e00-\u9fff，。、])/g, '$1'), en);
};
const clip = (text: string, max: number) =>
  Array.from(text).length > max ? Array.from(text).slice(0, max - 1).join('') + '…' : text;
const slug = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'root';

function listed(items: string[], tr: Copy, max = 3, unit = '') {
  const shown = items.slice(0, max).join(tr('、', ', '));
  return items.length > max
    ? shown + tr(` 等 ${items.length} 个${unit}`, ` and ${items.length - max} more`)
    : shown;
}

function facts(a: ProjectAnalysis, tr: Copy) {
  const file = new Map(a.files.map((f) => [f.path, f]));
  const production = a.modules.flatMap((m) => m.files);
  // The shortest path ending that tells files apart. Generic names always keep their folder.
  const endings = new Map<string, number>();
  const ending = (p: string, n: number) => p.split('/').slice(-n).join('/');
  for (const p of production)
    for (let n = 1; n <= p.split('/').length; n++)
      endings.set(ending(p, n), (endings.get(ending(p, n)) ?? 0) + 1);
  const labels = new Map(
    production.map((p) => {
      const depth = p.split('/').length;
      let n = /^(?:index|main|mod|lib|__init__|__main__)\./.test(basename(p)) ? 2 : 1;
      while (n < depth && endings.get(ending(p, n))! > 1) n++;
      const label = ending(p, n);
      // crates/regex/src/lib.rs says no more than regex/…/lib.rs
      return [p, n > 3 ? label.split('/')[0] + '/…/' + basename(p) : label] as const;
    }),
  );
  const upstream = new Map<string, Map<string, number>>();
  const usedBy = new Map<string, Link[]>();
  const uses = new Map<string, Link[]>();
  for (const l of a.fileLinks) {
    usedBy.set(l.to, [...(usedBy.get(l.to) ?? []), l]);
    uses.set(l.from, [...(uses.get(l.from) ?? []), l]);
  }
  return {
    file,
    production,
    lines: a.modules.reduce((n, m) => n + m.lines, 0),
    usedBy: (p: string) => usedBy.get(p) ?? [],
    uses: (p: string) => uses.get(p) ?? [],
    degree: (p: string) => (usedBy.get(p)?.length ?? 0) + (uses.get(p)?.length ?? 0),
    /** Files that may need a second look when `p` changes. */
    impact(p: string) {
      if (!upstream.has(p)) upstream.set(p, reach(p, a.fileLinks, 'up'));
      return upstream.get(p)!;
    },
    fileName: (p: string) => labels.get(p) ?? basename(p),
    moduleName: (name: string) =>
      name === '/' ? tr('根目录', 'Root') : name === '*' ? tr('其他目录', 'Other folders') : name,
    list: (items: string[], max = 3, unit = '') => listed(items, tr, max, unit),
    hubs: [...production]
      .filter((p) => usedBy.has(p))
      .sort((x, y) => usedBy.get(y)!.length - usedBy.get(x)!.length || x.localeCompare(y)),
  };
}
type Facts = ReturnType<typeof facts>;

const mainSymbol = (f: FileInfo) => {
  const named = f.symbols.filter((s) => s.name.length > 1);
  return named.find((s) => s.exported) ?? named[0];
};
const refTo = (f: FileInfo, note?: string) => {
  const symbol = mainSymbol(f);
  return {
    file: f.path,
    ...(symbol ? { symbol: symbol.name, lines: String(symbol.line) } : {}),
    ...(note ? { note } : symbol ? {} : { note: f.lang }),
  };
};
const proof = (l: Link, tr: Copy) => {
  const { file, line, target, names } = l.evidence;
  return {
    file,
    lines: String(line),
    note:
      tr('引用 ', 'Uses ') + target + (names.length ? ' · ' + names.slice(0, 6).join(tr('、', ', ')) : ''),
  };
};

/** Keep a dense graph readable: the strongest links first, and at least one for every node. */
function mainLinks(ids: string[], links: Link[]) {
  const inside = links
    .filter((l) => ids.includes(l.from) && ids.includes(l.to))
    .sort((a, b) => b.count - a.count);
  const limit = Math.max(10, Math.round(ids.length * 2.4));
  if (inside.length <= limit) return { shown: inside, hidden: 0 };
  const chosen = new Set<Link>();
  for (const id of ids) {
    const link = inside.find((l) => l.from === id || l.to === id);
    if (link) chosen.add(link);
  }
  for (const l of inside) if (chosen.size < limit) chosen.add(l);
  return { shown: inside.filter((l) => chosen.has(l)), hidden: inside.length - chosen.size };
}

function looks(tr: Copy) {
  const table = roles(tr);
  const seen = new Set<string>();
  return (role: Role, i: number) => {
    let icon = table[role].icon;
    // The same picture twice reads as the same thing, so later twins get another one.
    if (seen.has(icon)) icon = ICONS.find((x) => !seen.has(x)) ?? icon;
    seen.add(icon);
    return { icon, color: COLORS[i % COLORS.length], ...{ badge: table[role].badge, like: table[role].like } };
  };
}

function relationShot(
  tr: Copy,
  station: StationSpec,
  before: string[],
  inside: string[],
  after: string[],
  narration: string,
  notes: string,
  highlightNote?: string,
): TourStepSpec {
  const short = (items: string[]) => items.slice(0, 3).map((x) => clip(x, 18));
  const none = tr('无', 'None');
  const list = (items: string[]) => listed(items, tr);
  return {
    id: 'see-' + station.id,
    focus: { type: 'station', stationId: station.id },
    narration,
    notes,
    ...(highlightNote ? { highlightNote } : {}),
    scene: 'sequence',
    animation: {
      title: clip(station.metaphorTitle, 24),
      visual: 'network',
      beats: [
        {
          action: before.length > 1 ? 'merge' : 'receive',
          title: tr('谁在用它', 'Who uses it'),
          caption: before.length
            ? clip(list(before), 44)
            : tr('没有别的部分引用它', 'Nothing else refers to it'),
          items: before.length ? short(before) : [none],
        },
        {
          action: 'transform',
          title: tr('里面有什么', 'What it holds'),
          caption: inside.length ? clip(list(inside), 44) : clip(station.summary, 44),
          items: inside.length ? short(inside) : [clip(station.metaphorTitle, 18)],
        },
        {
          action: after.length > 1 ? 'split' : 'publish',
          title: tr('它要用谁', 'What it uses'),
          caption: after.length
            ? clip(list(after), 44)
            : tr('不依赖项目里的其他部分', 'It needs nothing else in this project'),
          items: after.length ? short(after) : [none],
        },
      ],
    },
  };
}

function linkShot(tr: Copy, edge: EdgeSpec, l: Link, from: string, to: string, i: number): TourStepSpec {
  const { names, line, file, target } = l.evidence;
  const taken = names.slice(0, 3);
  return {
    id: 'link-' + (i + 1),
    focus: { type: 'edge', edgeId: edge.id },
    narration: taken.length
      ? tr(
          `${from} 在第 ${line} 行引用 ${to}，用到 ${taken.join('、')}。`,
          `${from} refers to ${to} on line ${line} and uses ${taken.join(', ')}.`,
        )
      : tr(`${from} 在第 ${line} 行引用 ${to}。`, `${from} refers to ${to} on line ${line}.`),
    notes: `${file}:${line} → ${target}`,
  };
}

function moduleStations(a: ProjectAnalysis) {
  const ids = new Map<string, string>();
  const taken = new Set<string>();
  for (const m of a.modules) {
    let id = 'm-' + slug(m.path === '*' ? 'other' : m.path);
    while (taken.has(id)) id += '-2';
    taken.add(id);
    ids.set(m.id, id);
  }
  return ids;
}

function moduleAct(a: ProjectAnalysis, f: Facts, tr: Copy): ActSpec {
  const look = looks(tr);
  const ids = a.modules.map((m) => m.id);
  const station = moduleStations(a);
  const name = (id: string) => f.moduleName(a.modules.find((m) => m.id === id)!.name);
  const into = (id: string) => a.moduleLinks.filter((l) => l.to === id);
  const outOf = (id: string) => a.moduleLinks.filter((l) => l.from === id);
  const top = (id: string) =>
    [...a.modules.find((m) => m.id === id)!.files].sort(
      (x, y) => f.degree(y) - f.degree(x) || f.file.get(y)!.lines - f.file.get(x)!.lines,
    );
  const touched = (id: string) => {
    const own = new Set(a.modules.find((m) => m.id === id)!.files);
    return new Set([...own].flatMap((p) => [...f.impact(p).keys()].filter((q) => !own.has(q)))).size;
  };
  const { shown, hidden } = mainLinks(ids, a.moduleLinks);
  const stations = a.modules.map((m, i): StationSpec => {
    const { icon, color, badge, like } = look(m.role, i);
    const users = into(m.id).length;
    const files = top(m.id);
    const affected = touched(m.id);
    return {
      id: station.get(m.id)!,
      metaphorTitle: f.moduleName(m.name),
      roleBadge: badge,
      icon,
      color,
      summary:
        tr(`${m.files.length} 个文件，约 ${m.lines} 行。`, `${m.files.length} files, about ${m.lines} lines. `) +
        (users
          ? tr(`被 ${users} 个模块使用。`, `Used by ${users} other module${users > 1 ? 's' : ''}.`)
          : outOf(m.id).length
            ? tr('处在最上层，没有别的模块引用它。', 'At the top: no other module refers to it.')
            : tr('和其他模块之间没有引用关系。', 'It has no links to other modules.')),
      detail: {
        analogy: tr(`按目录名推断，它像${like}。`, `Judging by its folder name, think of ${like}.`),
        internalSteps: files.slice(0, 4).map((p) => ({
          title: f.fileName(p),
          description: describeFile(f.file.get(p)!, f, tr),
        })),
        keyTakeaway: affected
          ? tr(
              `改动这个模块，外面最多有 ${affected} 个文件需要一起检查。`,
              `A change here could reach up to ${affected} files outside this module.`,
            )
          : tr('改动这里，不会沿着引用关系影响其他模块。', 'Changes here do not spread to other modules through imports.'),
      },
      sourceRefs: files.slice(0, 3).map((p) => refTo(f.file.get(p)!)),
    };
  });
  const edges = shown.map((l, i): EdgeSpec => ({
    id: 'uses-' + (i + 1),
    from: station.get(l.from)!,
    to: station.get(l.to)!,
    label: tr(`${l.count} 处引用`, `${l.count} link${l.count > 1 ? 's' : ''}`),
    kind: 'normal',
    sourceRefs: [proof(l, tr)],
  }));
  const weight = (id: string) => into(id).reduce((n, l) => n + l.count, 0);
  const important = [...a.modules]
    .sort((x, y) => weight(y.id) - weight(x.id) || y.lines - x.lines)
    .slice(0, 5);
  const steps: TourStepSpec[] = [
    {
      id: 'map',
      focus: { type: 'overview' },
      scene: 'arrange',
      narration: tr(
        `${f.production.length} 个源码文件归成 ${a.modules.length} 个模块。箭头从使用者指向被使用者。`,
        `${f.production.length} source files form ${a.modules.length} modules. Arrows point from the user to what it uses.`,
      ),
      notes: tr(`模块按目录划分，共 ${f.lines} 行。`, `Modules follow the folders. ${f.lines} lines in total.`),
    },
    ...important.map((m) => {
      const users = into(m.id).map((l) => name(l.from));
      const needs = outOf(m.id).map((l) => name(l.to));
      const files = top(m.id);
      const st = stations.find((s) => s.id === station.get(m.id))!;
      const lead = f.file.get(files[0])!;
      return relationShot(
        tr,
        st,
        users,
        files.map(f.fileName),
        needs,
        users.length
          ? tr(
              `${st.metaphorTitle} 被 ${f.list(users, 3, '模块')} 使用，里面联系最多的是 ${f.fileName(files[0])}。`,
              `${st.metaphorTitle} is used by ${f.list(users)}. Its best connected file is ${f.fileName(files[0])}.`,
            )
          : tr(
              `${st.metaphorTitle} 在最上层，它使用 ${f.list(needs, 3, '模块') || '自己内部的文件'}。`,
              `${st.metaphorTitle} sits at the top and uses ${f.list(needs) || 'only its own files'}.`,
            ),
        [st.summary, describeFile(lead, f, tr), st.detail.keyTakeaway].join('\n'),
      );
    }),
  ];
  const strongest = shown[0];
  if (strongest)
    steps.push(linkShot(tr, edges[0], strongest, f.fileName(strongest.evidence.file), f.fileName(strongest.evidence.target), 0));
  return {
    id: 'modules',
    title: tr('整体由哪些部分组成', 'What the project is made of'),
    subtitle: tr('模块与引用关系', 'Modules and links'),
    summary:
      tr(
        '按目录归成模块。箭头表示代码里的引用，从使用者指向被使用者。',
        'Folders become modules. Arrows are references in the code, from the user to what it uses.',
      ) +
      (hidden
        ? tr(
            `图中是较强的 ${shown.length} 条关系，另有 ${hidden} 条见拆解报告。`,
            ` The map shows the ${shown.length} strongest links. The report lists the other ${hidden}.`,
          )
        : ''),
    relation: 'dependency',
    stations,
    edges,
    steps,
  };
}

function describeFile(file: FileInfo, f: Facts, tr: Copy) {
  const exported = file.symbols.filter((s) => s.exported).map((s) => s.name);
  const offers = exported.length
    ? tr(`提供 ${f.list(exported)}`, `Provides ${f.list(exported)}`)
    : file.symbols.length
      ? tr(`内部定义 ${f.list(file.symbols.map((s) => s.name))}`, `Defines ${f.list(file.symbols.map((s) => s.name))}`)
      : tr(`${file.lines} 行 ${file.lang}`, `${file.lines} lines of ${file.lang}`);
  return file.doc ? file.doc : offers + tr('。', '.');
}

function fileStation(a: ProjectAnalysis, f: Facts, tr: Copy, look: ReturnType<typeof looks>, path: string, i: number, id: string): StationSpec {
  const file = f.file.get(path)!;
  const entry = a.entries.includes(path);
  const { icon, color, badge, like } = look(roleOf(path), i);
  const users = f.usedBy(path);
  const needs = f.uses(path);
  const exported = file.symbols.filter((s) => s.exported).map((s) => s.name);
  const affected = f.impact(path).size;
  const steps = [
    {
      title: tr('里面有什么', 'What it holds'),
      description: exported.length
        ? tr(`对外提供 ${f.list(exported, 5)}。`, `Provides ${f.list(exported, 5)}.`)
        : tr(`约 ${file.lines} 行 ${file.lang}，没有对外提供的名称。`, `About ${file.lines} lines of ${file.lang}, with nothing exported.`),
    },
    {
      title: tr('它要用谁', 'What it uses'),
      description: needs.length
        ? f.list(needs.map((l) => f.fileName(l.to)), 5) + tr('。', '.')
        : tr('不依赖项目里的其他文件。', 'No other file in this project.'),
    },
    {
      title: tr('谁在用它', 'Who uses it'),
      description: users.length
        ? f.list(users.map((l) => f.fileName(l.from)), 5) + tr('。', '.')
        : tr('没有别的文件引用它。', 'No other file refers to it.'),
    },
  ];
  return {
    id,
    metaphorTitle: f.fileName(path),
    roleBadge: entry ? tr('入口', 'Entry') : badge,
    icon: entry ? 'compass' : icon,
    color,
    summary: describeFile(file, f, tr),
    detail: {
      analogy: tr(`按路径推断，它像${like}。`, `Judging by its path, think of ${like}.`),
      internalSteps: steps,
      keyTakeaway: affected
        ? tr(`改动它，最多有 ${affected} 个文件需要一起检查。`, `A change here could reach up to ${affected} files.`)
        : tr('改动它，不会沿着引用关系影响别的文件。', 'Changes here do not spread through imports.'),
    },
    sourceRefs: [refTo(file)],
  };
}

function entryAct(a: ProjectAnalysis, f: Facts, tr: Copy): ActSpec | null {
  const start =
    a.entries[0] ??
    [...f.production].sort(
      (x, y) => reach(y, a.fileLinks, 'down').size - reach(x, a.fileLinks, 'down').size,
    )[0];
  if (!start || !f.uses(start).length) return null;
  const chain: Link[] = [];
  const seen = new Set([start]);
  for (let at = start; chain.length < 5; ) {
    const next = f
      .uses(at)
      .filter((l) => !seen.has(l.to))
      .sort(
        (x, y) =>
          reach(y.to, a.fileLinks, 'down').size - reach(x.to, a.fileLinks, 'down').size ||
          y.count - x.count,
      )[0];
    if (!next) break;
    chain.push(next);
    seen.add(next.to);
    at = next.to;
  }
  if (chain.length < 2) return null;
  const look = looks(tr);
  const path = [...seen];
  const stations = path.map((p, i) => fileStation(a, f, tr, look, p, i, 'e-' + (i + 1)));
  const edges = chain.map((l, i): EdgeSpec => ({
    id: 'step-' + (i + 1),
    from: 'e-' + (i + 1),
    to: 'e-' + (i + 2),
    label: tr(`第 ${l.evidence.line} 行引用`, `Line ${l.evidence.line}`),
    ...(l.evidence.names[0] ? { packetLabel: clip(l.evidence.names[0], 18) } : {}),
    kind: 'normal',
    sourceRefs: [proof(l, tr)],
  }));
  return {
    id: 'entry',
    title: a.entries.length
      ? tr('从入口往里走', 'Follow the entry point')
      : tr('沿着一条引用链走', 'Follow one chain of links'),
    subtitle: tr('一条引用链', 'One chain of links'),
    summary: tr(
      '从入口文件出发，每次走向牵涉文件最多的那个引用。这是代码里的引用链，不代表实际执行顺序。',
      'Start at the entry file and follow the reference that reaches the most files. This is a chain of references, not the order of execution.',
    ),
    relation: 'dependency',
    stations,
    edges,
    steps: [
      {
        id: 'start',
        focus: { type: 'overview' },
        scene: 'arrange',
        narration: tr(
          `从 ${f.fileName(start)} 出发，沿着引用往里走 ${chain.length} 步。`,
          `Start at ${f.fileName(start)} and follow ${chain.length} links inward.`,
        ),
        notes: tr(
          `${a.entries.length ? '入口候选：' + a.entries.slice(0, 5).join('、') : '没有识别到明确入口，选了牵涉文件最多的一个'}。\n这是静态引用，不等于执行顺序。`,
          `${a.entries.length ? 'Entry candidates: ' + a.entries.slice(0, 5).join(', ') : 'No clear entry was found, so this starts at the file that reaches the most others'}.\nThese are static references, not execution order.`,
        ),
      },
      ...chain.map((l, i) => linkShot(tr, edges[i], l, f.fileName(l.from), f.fileName(l.to), i)),
    ],
  };
}

function insideAct(a: ProjectAnalysis, f: Facts, tr: Copy, index: number): ActSpec {
  const m = a.modules[index];
  const inner = a.fileLinks.filter((l) => m.files.includes(l.from) && m.files.includes(l.to));
  const local = (p: string) => inner.filter((l) => l.from === p || l.to === p).length;
  const files = [...m.files]
    .sort(
      (x, y) =>
        local(y) - local(x) || f.degree(y) - f.degree(x) || f.file.get(y)!.lines - f.file.get(x)!.lines,
    )
    .slice(0, 9);
  const id = (p: string) => 'f-' + (files.indexOf(p) + 1);
  const look = looks(tr);
  const stations = files.map((p, i) => fileStation(a, f, tr, look, p, i, id(p)));
  const { shown, hidden } = mainLinks(files, inner);
  const edges = shown.map((l, i): EdgeSpec => ({
    id: 'uses-' + (i + 1),
    from: id(l.from),
    to: id(l.to),
    label: l.evidence.names[0] ? clip(l.evidence.names[0], 18) : tr('引用', 'Uses'),
    kind: 'normal',
    sourceRefs: [proof(l, tr)],
  }));
  const name = f.moduleName(m.name);
  return {
    id: 'inside-' + (index + 1),
    title: tr(`${name} 里面`, `Inside ${name}`),
    subtitle: tr('文件与引用关系', 'Files and links'),
    summary:
      (files.length < m.files.length
        ? tr(
            `${name} 共 ${m.files.length} 个文件，这里展示联系最多的 ${files.length} 个。`,
            `${name} has ${m.files.length} files. These are the ${files.length} best connected.`,
          )
        : tr(`${name} 的全部 ${files.length} 个文件。`, `All ${files.length} files in ${name}.`)) +
      (hidden ? tr(`图中省略了 ${hidden} 条关系。`, ` ${hidden} links are left out of the map.`) : ''),
    relation: 'dependency',
    stations,
    edges,
    steps: [
      {
        id: 'map',
        focus: { type: 'overview' },
        scene: 'arrange',
        narration: tr(
          `打开 ${name}，看看里面 ${files.length} 个主要文件怎么互相使用。`,
          `Open ${name} and see how its ${files.length} main files use each other.`,
        ),
        notes: (m.path && m.path !== '*' ? m.path + '/ · ' : '') + tr(`${m.lines} 行`, `${m.lines} lines`),
      },
      ...files.slice(0, 4).map((p, i) => {
        const st = stations[i];
        const users = f.usedBy(p).map((l) => f.fileName(l.from));
        const needs = f.uses(p).map((l) => f.fileName(l.to));
        const file = f.file.get(p)!;
        const exported = file.symbols.filter((s) => s.exported).map((s) => s.name);
        return relationShot(
          tr,
          st,
          users,
          exported.length ? exported : file.symbols.map((s) => s.name),
          needs,
          users.length
            ? tr(
                `${st.metaphorTitle} 被 ${users.length} 个文件使用${exported.length ? `，提供 ${f.list(exported)}` : ''}。`,
                `${st.metaphorTitle} is used by ${users.length} file${users.length > 1 ? 's' : ''}${exported.length ? ` and provides ${f.list(exported)}` : ''}.`,
              )
            : tr(
                `${st.metaphorTitle} 没有被别的文件引用，它使用 ${f.list(needs, 3, '文件') || '自己内部的代码'}。`,
                `No other file refers to ${st.metaphorTitle}. It uses ${f.list(needs) || 'only its own code'}.`,
              ),
          [p + ' · ' + tr(`${file.lines} 行`, `${file.lines} lines`), file.doc, st.detail.keyTakeaway]
            .filter(Boolean)
            .join('\n'),
        );
      }),
    ],
  };
}

/** A worked example whose every number comes from the graph: what does one change touch? */
function impactGuide(a: ProjectAnalysis, f: Facts, tr: Copy, acts: ActSpec[]): ExplainerSpec['guide'] {
  const hub = f.hubs[0];
  if (!hub) return;
  const direct = f.usedBy(hub).length;
  const all = f.impact(hub);
  const quiet = f.hubs.filter((p) => f.impact(p).size < all.size && p !== hub).at(-1);
  if (direct < 2 || !quiet) return;
  const home = new Map(a.modules.flatMap((m) => m.files.map((p) => [p, m] as const)));
  const count = new Map<string, number>();
  for (const p of all.keys()) {
    const { id } = home.get(p)!;
    count.set(id, (count.get(id) ?? 0) + 1);
  }
  const moduleIds = moduleStations(a);
  const whole = acts.some((act) => act.id === 'modules');
  // Show modules on a large project, and the files themselves on a small one.
  const place = (path: string) => {
    if (whole) return { actId: 'modules', stationId: moduleIds.get(home.get(path)!.id)! };
    for (const act of acts) {
      const st = act.stations.find((s) => s.sourceRefs?.[0].file === path);
      if (st) return { actId: act.id, stationId: st.id };
    }
  };
  const start = place(hub);
  if (!start) return;
  const others = [...all]
    .sort((x, y) => x[1] - y[1])
    .flatMap(([p]) => place(p) ?? [])
    .filter((p) => p.stationId !== start.stationId || p.actId !== start.actId);
  const second = others[0] ?? start;
  const third = others.find((p) => p.stationId !== second.stationId) ?? second;
  const name = f.fileName(hub);
  const quietName = f.fileName(quiet);
  const steps = [
    {
      ...start,
      title: tr('改动一处', 'One change'),
      before: tr('只改 1 个文件', '1 file edited'),
      after: tr(`${direct} 个文件直接用到它`, `${direct} files use it directly`),
      why: tr(`这 ${direct} 个文件里都用到了 ${name}。`, `Each of those ${direct} files uses ${name}.`),
    },
  ];
  if (all.size > direct)
    steps.push({
      ...second,
      title: tr('继续往外传', 'It spreads'),
      before: tr(`${direct} 个直接使用者`, `${direct} direct users`),
      after: tr(`最多牵连 ${all.size} 个文件`, `Up to ${all.size} files involved`),
      why: tr('使用者自己也被别人使用，影响会一层层往外传。', 'Those users are used by others, so it passes outward.'),
    });
  if (whole && count.size > 1)
    steps.push({
      ...third,
      title: tr('看清范围', 'The range'),
      before: tr(`${all.size} 个文件`, `${all.size} files`),
      after: tr(`分布在 ${count.size} 个模块`, `Spread over ${count.size} modules`),
      why: tr('知道范围，才知道改完以后该检查哪些地方。', 'Now you know what to check after the change.'),
    });
  return {
    question: tr(`改动 ${name}，会牵连到哪里？`, `What does a change to ${name} touch?`),
    situation: tr(
      '沿着代码里的引用关系，数一数一次改动能传多远。',
      'Follow the references in the code and count how far one change can travel.',
    ),
    steps,
    quiz: {
      question: tr('下面两个文件，改哪一个牵连更广？', 'Which of these two files would affect more of the project?'),
      choices: [quietName, name],
      correct: 1,
      explanation: tr(
        `${name} 最多牵连 ${all.size} 个文件，${quietName} 是 ${f.impact(quiet).size} 个。`,
        `${name} can reach ${all.size} files. ${quietName} can reach ${f.impact(quiet).size}.`,
      ),
    },
    takeaway: tr('动手之前，先看谁在用它。', 'Before you change something, look at who uses it.'),
  };
}

export function breakdownStory(a: ProjectAnalysis, lang: Lang = 'zh'): ExplainerSpec {
  const tr = wording(lang);
  if (!a.files.length)
    throw Error(
      tr(
        '没有找到可拆解的源码。支持 JS、TS、Vue、Svelte、Python、Go、Rust、Java、Kotlin、C、C++、Ruby。',
        'No source files found. Supported: JS, TS, Vue, Svelte, Python, Go, Rust, Java, Kotlin, C, C++ and Ruby.',
      ),
    );
  const f = facts(a, tr);
  const whole = a.modules.length >= 3;
  const deep = a.modules
    .map((m, i) => ({
      i,
      files: m.files.length,
      links: a.fileLinks.filter((l) => m.files.includes(l.from) && m.files.includes(l.to)).length,
    }))
    .filter((m) => m.files > 2 || !whole)
    .sort((x, y) => y.links - x.links || y.files - x.files)
    .slice(0, whole ? 3 : 2)
    .map(({ i }) => insideAct(a, f, tr, i));
  const entry = entryAct(a, f, tr);
  const acts = [...(whole ? [moduleAct(a, f, tr)] : []), ...(entry ? [entry] : []), ...deep];
  const size = tr(
    `${f.production.length} 个源码文件，${a.modules.length} 个模块，约 ${f.lines} 行`,
    `${f.production.length} source files, ${a.modules.length} modules, about ${f.lines} lines`,
  );
  const first = acts[0];
  const result = validateExplainerSpec({
    version: '1.0',
    guide: impactGuide(a, f, tr, acts),
    project: {
      lang,
      title: a.title,
      tagline: size,
      audience: tr('项目读者', 'Project readers'),
      summary: a.description ?? size,
    },
    overview: {
      headline: a.title,
      description: a.description ?? size,
      stages: first.steps
        .flatMap((s) => first.stations.find((st) => st.id === s.focus.stationId) ?? [])
        .concat(first.stations)
        .filter((st, i, all) => all.indexOf(st) === i)
        .slice(0, 5)
        .map((st) => ({
          actId: first.id,
          stationId: st.id,
          title: clip(st.metaphorTitle, 22),
          caption: st.roleBadge + ' · ' + clip(st.summary, 40),
        })),
    },
    acts,
  });
  if (!result.ok)
    throw Error(result.errors[0].path + ' · ' + validationCopy(result.errors[0].message, lang));
  return result.data;
}

export function breakdownReport(a: ProjectAnalysis, lang: Lang = 'zh'): string {
  const tr = wording(lang);
  const f = facts(a, tr);
  const cell = (s: string | number) => String(s).replaceAll('|', '\\|').replace(/\n/g, ' ');
  const table = (head: string[], rows: (string | number)[][]) =>
    rows.length
      ? [head, head.map(() => '---'), ...rows].map((r) => '| ' + r.map(cell).join(' | ') + ' |').join('\n')
      : tr('无。', 'None.');
  const languages = new Map<string, { files: number; lines: number }>();
  for (const x of f.production.map((p) => f.file.get(p)!)) {
    const l = languages.get(x.lang) ?? { files: 0, lines: 0 };
    languages.set(x.lang, { files: l.files + 1, lines: l.lines + x.lines });
  }
  const code = (s: string) => '`' + s + '`';
  const table2 = roles(tr);
  const name = (id: string) => f.moduleName(a.modules.find((m) => m.id === id)!.name);
  const node = new Map(a.modules.map((m, i) => [m.id, 'm' + i]));
  const failed = a.files.filter((x) => !x.parsed);
  const support = a.files.length - f.production.length;
  const part = (title: string, body: string, note = '') => `## ${title}\n\n${note ? note + '\n\n' : ''}${body}\n`;
  return [
    `# ${a.title} ${tr('拆解报告', 'breakdown')}\n`,
    (a.description ? a.description + '\n\n' : '') +
      tr(
        `${f.production.length} 个源码文件，约 ${f.lines} 行，${a.modules.length} 个模块，${a.fileLinks.length} 条文件引用。另有 ${support} 个测试、示例和文档文件未计入结构。`,
        `${f.production.length} source files, about ${f.lines} lines, ${a.modules.length} modules and ${a.fileLinks.length} file links. ${support} test, example and documentation files are left out of the structure.`,
      ) +
      '\n',
    part(
      tr('语言', 'Languages'),
      table(
        [tr('语言', 'Language'), tr('文件', 'Files'), tr('行数', 'Lines')],
        [...languages].sort((x, y) => y[1].lines - x[1].lines).map(([k, v]) => [k, v.files, v.lines]),
      ),
    ),
    part(
      tr('模块', 'Modules'),
      table(
        [tr('模块', 'Module'), tr('路径', 'Path'), tr('类型（按目录名推断）', 'Type (from folder name)'), tr('文件', 'Files'), tr('行数', 'Lines'), tr('被引用', 'Used by'), tr('引用', 'Uses')],
        a.modules.map((m) => [
          f.moduleName(m.name),
          m.path === '*' ? '—' : code(m.path || '.'),
          table2[m.role].badge,
          m.files.length,
          m.lines,
          a.moduleLinks.filter((l) => l.to === m.id).length,
          a.moduleLinks.filter((l) => l.from === m.id).length,
        ]),
      ),
    ),
    ...(a.moduleLinks.length
      ? [
          part(
            tr('模块关系', 'Module links'),
            [
              '```mermaid',
              'flowchart LR',
              ...a.modules.map((m) => `  ${node.get(m.id)}["${f.moduleName(m.name).replaceAll('"', "'")}"]`),
              ...a.moduleLinks.map((l) => `  ${node.get(l.from)} -->|${l.count}| ${node.get(l.to)}`),
              '```',
            ].join('\n'),
            tr('箭头从使用者指向被使用者，数字是文件之间的引用条数。', 'Arrows point from the user to what it uses. Numbers count file links.'),
          ),
          part(
            tr('模块关系的出处', 'Where each module link comes from'),
            table(
              [tr('使用者', 'User'), tr('被使用', 'Used'), tr('引用', 'Links'), tr('出处示例', 'Example')],
              a.moduleLinks.map((l) => [name(l.from), name(l.to), l.count, code(l.evidence.file + ':' + l.evidence.line)]),
            ),
          ),
        ]
      : []),
    part(
      tr('入口', 'Entry points'),
      a.entries.length ? a.entries.slice(0, 15).map((p) => '- ' + code(p)).join('\n') : tr('没有识别到明确入口。', 'No clear entry point found.'),
    ),
    part(
      tr('改动影响最大的文件', 'Files with the widest reach'),
      table(
        [tr('文件', 'File'), tr('直接使用者', 'Direct users'), tr('最多牵连', 'Could reach'), tr('行数', 'Lines')],
        [...f.hubs]
          .slice(0, 60)
          .sort((x, y) => f.impact(y).size - f.impact(x).size || f.usedBy(y).length - f.usedBy(x).length)
          .slice(0, 15)
          .map((p) => [code(p), f.usedBy(p).length, f.impact(p).size, f.file.get(p)!.lines]),
      ),
      tr('改动这些文件前，先查看使用者。', 'Check the users before changing these.'),
    ),
    part(
      tr('循环引用', 'Import cycles'),
      a.cycles.length
        ? a.cycles
            .slice(0, 10)
            .map((c) => `- ${tr(`${c.length} 个文件`, `${c.length} files`)}: ${c.slice(0, 6).map(code).join(', ')}${c.length > 6 ? ' …' : ''}`)
            .join('\n')
        : tr('没有发现。', 'None found.'),
      tr(
        '只统计加载时执行的引用，已排除仅类型引用和延迟引用。Go、Java、Kotlin、Rust 不统计。',
        'Counts references that run while files load. Type-only and lazy ones are excluded. Go, Java, Kotlin and Rust are not checked.',
      ),
    ),
    part(
      tr('最大的文件', 'Largest files'),
      table(
        [tr('文件', 'File'), tr('行数', 'Lines')],
        [...f.production].sort((x, y) => f.file.get(y)!.lines - f.file.get(x)!.lines).slice(0, 10).map((p) => [code(p), f.file.get(p)!.lines]),
      ),
    ),
    part(
      tr('外部依赖', 'External packages'),
      table([tr('名称', 'Name'), tr('使用的文件', 'Files')], a.externals.slice(0, 20).map((e) => [code(e.name), e.files])),
    ),
    part(
      tr('需要人工核对', 'Check by hand'),
      [
        a.isolated.length &&
          tr(`- ${a.isolated.length} 个文件没有引用关系，可能是配置、插件或闲置代码：`, `- ${a.isolated.length} files have no links. They may be settings, plugins or unused code: `) +
            a.isolated.slice(0, 12).map(code).join(', '),
        a.unresolved.length &&
          tr(`- ${a.unresolved.length} 处引用找不到目标：`, `- ${a.unresolved.length} references have no target: `) +
            a.unresolved.slice(0, 8).map((u) => code(`${u.file}:${u.line}`) + ' → ' + code(u.spec)).join(', '),
        failed.length &&
          tr(`- ${failed.length} 个文件无法解析，只计入数量：`, `- ${failed.length} files could not be parsed and are only counted: `) +
            failed.slice(0, 8).map((x) => code(x.path)).join(', '),
        a.unlinkedLanguages.length &&
          tr(`- ${a.unlinkedLanguages.join('、')} 只统计文件和名称，没有分析引用。`, `- ${a.unlinkedLanguages.join(', ')}: files and names are counted, links are not analyzed.`),
        tr(
          '- 结果来自静态分析。通过反射、依赖注入、字符串路径或网络发生的调用不会出现在图里，箭头也不代表执行顺序。',
          '- This is static analysis. Calls made through reflection, injection, string paths or the network do not appear, and arrows are not execution order.',
        ),
      ]
        .filter(Boolean)
        .join('\n'),
    ),
  ].join('\n');
}
