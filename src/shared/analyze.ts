import { parse } from '@babel/parser';
import type { Node } from '@babel/types';
import { findCycles, reach } from './graph';

/**
 * Static project breakdown. Pure functions only, so the CLI and Studio share one implementation.
 * Everything here is read from source text: no project code is executed, and no code is copied out.
 */
export type SourceFile = { name: string; source: string };
export type Role =
  | 'ui'
  | 'cli'
  | 'api'
  | 'data'
  | 'schema'
  | 'util'
  | 'config'
  | 'core'
  | 'other';
export interface SymbolInfo {
  name: string;
  line: number;
  exported: boolean;
}
export interface ImportInfo {
  spec: string;
  line: number;
  names: string[];
  /** Type-only or lazy: it does not run while the file loads, so it cannot form a load cycle. */
  deferred: boolean;
}
export interface FileInfo {
  path: string;
  lang: string;
  lines: number;
  /** Tests, examples, docs and benchmarks: counted, but kept out of the structure. */
  support: boolean;
  doc?: string;
  symbols: SymbolInfo[];
  imports: ImportInfo[];
  entry: boolean;
  /** False when the parser gave up; the file is counted but its links are unknown. */
  parsed: boolean;
}
export interface ModuleInfo {
  id: string;
  path: string;
  name: string;
  role: Role;
  files: string[];
  lines: number;
}
export interface Link {
  from: string;
  to: string;
  count: number;
  /** The first import statement that proves this link. */
  evidence: { file: string; line: number; target: string; names: string[] };
}
export interface ProjectAnalysis {
  title: string;
  description?: string;
  files: FileInfo[];
  modules: ModuleInfo[];
  moduleLinks: Link[];
  fileLinks: Link[];
  /** Runtime import cycles. Type-only imports are excluded. */
  cycles: string[][];
  entries: string[];
  externals: { name: string; files: number }[];
  unresolved: { file: string; spec: string; line: number }[];
  isolated: string[];
  /** Languages that are counted, but whose imports are not followed. */
  unlinkedLanguages: string[];
}

const LANGUAGES: [RegExp, string][] = [
  [/\.[cm]?tsx?$/i, 'TypeScript'],
  [/\.[cm]?jsx?$/i, 'JavaScript'],
  [/\.vue$/i, 'Vue'],
  [/\.svelte$/i, 'Svelte'],
  [/\.py$/i, 'Python'],
  [/\.go$/i, 'Go'],
  [/\.rs$/i, 'Rust'],
  [/\.java$/i, 'Java'],
  [/\.kts?$/i, 'Kotlin'],
  [/\.(?:c|h|cc|cpp|cxx|hpp|hh)$/i, 'C/C++'],
  [/\.rb$/i, 'Ruby'],
  [/\.cs$/i, 'C#'],
  [/\.php$/i, 'PHP'],
  [/\.swift$/i, 'Swift'],
];
const NOT_LINKED = new Set(['C#', 'PHP', 'Swift']);
/** Files in one folder see each other without an import statement. */
const SHARED_SCOPE = new Set(['Go', 'Java', 'Kotlin']);
const MANIFEST = /(?:^|\/)(?:package\.json|tsconfig[^/]*\.json|jsconfig\.json|go\.mod|pyproject\.toml|Cargo\.toml|README(?:\.[\w-]+)?\.md)$/i;

export const languageOf = (name: string) => LANGUAGES.find(([re]) => re.test(name))?.[1];
export const isSourceFile = (name: string) => !!languageOf(name) && !/\.d\.[cm]?ts$|\.min\.js$/i.test(name);
export const isAnalyzable = (name: string) => isSourceFile(name) || MANIFEST.test(name);
export const PROJECT_INPUT_LIMITS = { maxFiles: 6000, maxFileBytes: 1_000_000, maxTotalBytes: 32_000_000 };
/** Generated or third-party folders that would drown out the project itself. */
export const IGNORED_DIR =
  /(?:^|\/)(?:\.[^/]+|node_modules|bower_components|dist|build|out|vendor|third_party|target|coverage|__pycache__|venv|site-packages)(?:\/|$)/i;

const SUPPORT_FILE =
  /(?:^|\/)(?:tests?|__tests__|spec|specs|e2e|testdata|fixtures|examples?|samples?|demos?|docs|dev-docs|benches|benchmarks?|fuzz)\/|(?:[._-](?:test|spec)\.[^/]+$)|(?:^|\/)(?:test_[^/]+\.py|conftest\.py)$|_test\.(?:go|py|rb)$|Tests?\.(?:java|kt|cs)$/i;

const dirname = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const stem = (p: string) => basename(p).replace(/\.[^.]+$/, '');
function join(base: string, rel: string) {
  const out: string[] = base ? base.split('/') : [];
  for (const part of rel.split('/')) {
    if (part === '..') {
      if (!out.length) return null;
      out.pop();
    } else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}
const lineAt = (source: string, index: number) => {
  let line = 1;
  for (let i = 0; i < index; i++) if (source.charCodeAt(i) === 10) line++;
  return line;
};

/** First sentence of the file's opening comment, if it describes something. */
function openingDoc(source: string): string | undefined {
  const head = source.replace(/^\uFEFF?(?:#!.*\n)?\s*/, '').slice(0, 1600);
  const block =
    /^\/\*\*?([\s\S]*?)\*\//.exec(head)?.[1] ??
    /^(?:"""|''')([\s\S]*?)(?:"""|''')/.exec(head)?.[1] ??
    /^((?:(?:\/\/|#(?!include|!|\[)).*\n)+)/.exec(head)?.[1];
  if (!block) return;
  const text = block
    .split('\n')
    .map((l) => l.replace(/^\s*(?:\*|\/\/[/!]?|#)?\s?/, '').trim())
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (
    text.length < 8 ||
    /copyright|licen[sc]e|eslint|prettier|@ts-|SPDX|coding[:=]|generated|^@|^-\*-/i.test(text)
  )
    return;
  const sentence = /^.*?(?:[。！？]|[.!?](?=\s|$))/.exec(text)?.[0] ?? text;
  return sentence.length > 120 ? sentence.slice(0, 118).trimEnd() + '…' : sentence;
}

type Raw = { symbols: SymbolInfo[]; imports: ImportInfo[]; main?: boolean };

function readScript(name: string, source: string): Raw {
  const ts = /\.(?:[cm]?tsx?|vue|svelte)$/i.test(name);
  const tree = parse(source, {
    sourceType: 'unambiguous',
    errorRecovery: true,
    allowReturnOutsideFunction: true,
    plugins: [
      ...(ts ? ['typescript' as const] : []),
      ...(/\.[cm]?ts$/i.test(name) ? [] : ['jsx' as const]),
      'decorators-legacy',
    ],
  });
  const symbols: SymbolInfo[] = [];
  const imports: ImportInfo[] = [];
  const declare = (n: Node | null | undefined, exported: boolean) => {
    if (!n) return;
    if (n.type === 'VariableDeclaration') {
      for (const v of n.declarations)
        if (v.id.type === 'Identifier')
          symbols.push({ name: v.id.name, line: v.loc!.start.line, exported });
    } else if ('id' in n && n.id && n.id.type === 'Identifier')
      symbols.push({ name: n.id.name, line: n.loc!.start.line, exported });
  };
  const local = new Set<string>();
  for (const n of tree.program.body) {
    if (n.type === 'ImportDeclaration')
      imports.push({
        spec: n.source.value,
        line: n.loc!.start.line,
        names: n.specifiers.map((s) =>
          s.type === 'ImportSpecifier' && s.imported.type === 'Identifier'
            ? s.imported.name
            : s.local.name,
        ),
        deferred:
          n.importKind === 'type' ||
          (n.specifiers.length > 0 &&
            n.specifiers.every((s) => s.type === 'ImportSpecifier' && s.importKind === 'type')),
      });
    else if (n.type === 'ExportNamedDeclaration') {
      declare(n.declaration, true);
      if (n.source)
        imports.push({
          spec: n.source.value,
          line: n.loc!.start.line,
          names: n.specifiers.flatMap((s) => (s.type === 'ExportSpecifier' ? [s.local.name] : [])),
          deferred:
            n.exportKind === 'type' ||
            (n.specifiers.length > 0 &&
              n.specifiers.every((s) => s.type === 'ExportSpecifier' && s.exportKind === 'type')),
        });
      else for (const s of n.specifiers) if (s.type === 'ExportSpecifier') local.add(s.local.name);
    } else if (n.type === 'ExportAllDeclaration')
      imports.push({
        spec: n.source.value,
        line: n.loc!.start.line,
        names: [],
        deferred: n.exportKind === 'type',
      });
    else if (n.type === 'ExportDefaultDeclaration') {
      if (n.declaration.type === 'Identifier') local.add(n.declaration.name);
      else declare(n.declaration, true);
    } else declare(n, false);
  }
  for (const s of symbols) if (local.has(s.name)) s.exported = true;
  // require() and import() can sit anywhere in the tree.
  const visit = (n: Node) => {
    if (n.type === 'CallExpression') {
      const arg = n.arguments[0];
      const dynamic =
        n.callee.type === 'Import' ||
        (n.callee.type === 'Identifier' && n.callee.name === 'require');
      if (dynamic && arg?.type === 'StringLiteral')
        imports.push({
          spec: arg.value,
          line: n.loc!.start.line,
          names: [],
          deferred: n.callee.type === 'Import',
        });
    }
    for (const [key, value] of Object.entries(n)) {
      if (key === 'loc' || key.endsWith('Comments')) continue;
      for (const child of Array.isArray(value) ? value : [value])
        if (child && typeof child === 'object' && typeof child.type === 'string') visit(child);
    }
  };
  tree.program.body.forEach(visit);
  return { symbols, imports };
}

function scan(source: string, re: RegExp, each: (m: RegExpExecArray, line: number) => void) {
  re.lastIndex = 0;
  for (let m = re.exec(source); m; m = re.exec(source))
    each(m, lineAt(source, m.index + (/^\s*/.exec(m[0])?.[0].length ?? 0)));
}
const names = (text = '') =>
  text
    .replace(/#.*$/gm, '')
    .split(',')
    .map((s) => s.trim().split(/\s+as\s+/)[0])
    .filter((s) => /^[\w$]+$/.test(s));

function readText(lang: string, source: string): Raw {
  const symbols: SymbolInfo[] = [];
  const imports: ImportInfo[] = [];
  const add = (spec: string, line: number, list: string[] = []) =>
    imports.push({ spec, line, names: list, deferred: false });
  let main = false;
  if (lang === 'Python') {
    scan(source, /^(?:async\s+)?(?:def|class)\s+(\w+)/gm, (m, line) =>
      symbols.push({ name: m[1], line, exported: !m[1].startsWith('_') }),
    );
    const rows = source.split('\n');
    const lazy = (line: number) => {
      const indent = (row: string) => /^\s*/.exec(row)![0].length;
      let depth = indent(rows[line - 1]);
      for (let i = line - 2; i >= 0 && depth; i--) {
        const row = rows[i];
        if (!row.trim() || indent(row) >= depth) continue;
        depth = indent(row);
        if (/^\s*(?:async\s+def|def|if\s+.*TYPE_CHECKING)\b/.test(row)) return true;
      }
      return false;
    };
    scan(source, /^[ \t]*from[ \t]+([.\w]+)[ \t]+import[ \t]+(?:\(([^)]*)\)|([^\n]+))/gm, (m, line) =>
      add(m[1], line, names(m[2] ?? m[3])),
    );
    scan(source, /^[ \t]*import[ \t]+([^\n#]+)/gm, (m, line) => {
      for (const part of m[1].split(',')) {
        const spec = part.trim().split(/\s+as\s+/)[0];
        if (/^[\w.]+$/.test(spec)) add(spec, line);
      }
    });
    for (const item of imports) item.deferred = lazy(item.line);
    main = /^if\s+__name__\s*==\s*['"]__main__['"]/m.test(source);
  } else if (lang === 'Go') {
    scan(source, /^(?:func|type)\s+(\w+)/gm, (m, line) =>
      symbols.push({ name: m[1], line, exported: /^[A-Z]/.test(m[1]) }),
    );
    scan(source, /^import\s+(?:[\w.]+\s+)?"([^"]+)"/gm, (m, line) => add(m[1], line));
    scan(source, /^import\s*\(([\s\S]*?)\)/gm, (m) =>
      scan(m[1], /"([^"]+)"/g, (inner) =>
        add(inner[1], lineAt(source, m.index + m[0].indexOf(m[1]) + inner.index)),
      ),
    );
    main = /^package\s+main\b/m.test(source) && /^func\s+main\s*\(/m.test(source);
  } else if (lang === 'Rust') {
    scan(source, /^(pub(?:\([^)]*\))?\s+)?(?:async\s+)?(?:fn|struct|enum|trait)\s+(\w+)/gm, (m, line) =>
      symbols.push({ name: m[2], line, exported: !!m[1] }),
    );
    scan(source, /^\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(\w+)\s*;/gm, (m, line) => add('mod ' + m[1], line));
    scan(source, /^\s*(?:pub(?:\([^)]*\))?\s+)?use\s+([\w:]+)/gm, (m, line) => add(m[1], line));
    main = /^(?:pub\s+)?(?:async\s+)?fn\s+main\s*\(/m.test(source);
  } else if (lang === 'Java' || lang === 'Kotlin') {
    scan(
      source,
      /^(?:(?:public|protected|private|abstract|final|sealed|data|open|static|internal)\s+)*(?:class|interface|@interface|enum|record|object)\s+(\w+)/gm,
      (m, line) => symbols.push({ name: m[1], line, exported: !/\bprivate\b/.test(m[0]) }),
    );
    scan(source, /^\s*import\s+(?:static\s+)?([\w.]+)(\.\*)?/gm, (m, line) =>
      add(m[1] + (m[2] ?? ''), line, m[2] ? [] : [m[1].split('.').at(-1)!]),
    );
    main = /public\s+static\s+void\s+main\s*\(|^fun\s+main\s*\(/m.test(source);
  } else if (lang === 'C/C++') {
    scan(source, /^\s*#\s*include\s+"([^"]+)"/gm, (m, line) => add(m[1], line));
    scan(source, /^(?:class|struct)\s+(\w+)[^;{]*\{/gm, (m, line) =>
      symbols.push({ name: m[1], line, exported: true }),
    );
    scan(source, /^(?!else|return|typedef|static)[A-Za-z_][\w\s*&:<>]*?\b(\w+)\s*\([^;{}]*\)\s*(?:const\s*)?\{/gm, (m, line) =>
      symbols.push({ name: m[1], line, exported: true }),
    );
    main = /^\s*int\s+main\s*\(/m.test(source);
  } else if (lang === 'Ruby') {
    scan(source, /^\s*(?:class|module|def)\s+(?:self\.)?([\w:]+[?!]?)/gm, (m, line) =>
      symbols.push({ name: m[1], line, exported: true }),
    );
    scan(source, /^\s*require_relative\s+['"]([^'"]+)['"]/gm, (m, line) => add('./' + m[1], line));
    scan(source, /^\s*require\s+['"]([^'"]+)['"]/gm, (m, line) => add(m[1], line));
  } else {
    scan(
      source,
      /^\s*(?:(?:public|private|internal|protected|static|abstract|final|open|sealed|partial)\s+)*(?:class|interface|struct|enum|trait|protocol|function|func)\s+(\w+)/gm,
      (m, line) => symbols.push({ name: m[1], line, exported: !/\bprivate\b/.test(m[0]) }),
    );
  }
  return { symbols, imports, main };
}

function readFile({ name, source }: SourceFile): FileInfo {
  const lang = languageOf(name)!;
  let raw: Raw = { symbols: [], imports: [] };
  let parsed = true;
  try {
    if (lang === 'Vue' || lang === 'Svelte') {
      const m = /<script[^>]*>([\s\S]*?)<\/script>/i.exec(source);
      // Keep line numbers intact by padding the lines above the script block.
      if (m) {
        const start = m.index + m[0].indexOf('>') + 1;
        raw = readScript(name, source.slice(0, start).replace(/[^\n]/g, ' ') + m[1]);
      }
    } else
      raw = /Script$/.test(lang) ? readScript(name, source) : readText(lang, source);
  } catch {
    parsed = false;
  }
  const seen = new Set<string>();
  return {
    path: name,
    lang,
    lines: source.split('\n').filter((l) => l.trim()).length,
    support: SUPPORT_FILE.test(name),
    doc: openingDoc(source),
    symbols: raw.symbols.filter((s) => !seen.has(s.name) && !!seen.add(s.name)),
    imports: raw.imports,
    entry:
      (!!raw.main && (lang !== 'Rust' || /(?:^|\/)(?:main\.rs|bin\/[^/]+\.rs)$/.test(name))) ||
      source.startsWith('#!'),
    parsed,
  };
}

const LOADS_IN_ORDER = /Script$|^(?:Vue|Svelte|Python|Ruby|C\/C\+\+)$/;
const JS_EXT = ['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.svelte'];

function relaxedJson(text: string): Record<string, any> {
  // tsconfig files allow comments and trailing commas. Strings are matched first, so
  // a path pattern such as "@/*" is never mistaken for the start of a comment.
  const clean = text
    .replace(/("(?:\\.|[^"\\])*")|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (_, s) => s ?? '')
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, s) => s ?? '');
  try {
    const value = JSON.parse(clean);
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

function resolver(all: SourceFile[], files: FileInfo[]) {
  const known = new Set(files.map((f) => f.path));
  const suffix = new Map<string, string[]>();
  for (const { path } of files) {
    const key = basename(path);
    suffix.set(key, [...(suffix.get(key) ?? []), path]);
  }
  /** A unique file whose path ends in `tail`; ambiguous matches stay unresolved. */
  const byTail = (tail: string) => {
    const found = (suffix.get(basename(tail)) ?? []).filter(
      (p) => p === tail || p.endsWith('/' + tail),
    );
    return found.length === 1 ? found[0] : undefined;
  };
  const js = (base: string | null) => {
    if (base === null) return;
    if (known.has(base)) return base;
    const bare = base.replace(/\.[cm]?jsx?$/, '');
    for (const candidate of [base, bare])
      for (const ext of JS_EXT) if (known.has(candidate + ext)) return candidate + ext;
    for (const ext of JS_EXT) {
      const index = (base ? base + '/' : '') + 'index' + ext;
      if (known.has(index)) return index;
    }
  };
  const aliases: { scope: string; pattern: string; bases: string[] }[] = [];
  const packages: { name: string; dir: string; main?: string }[] = [];
  const goModules: { name: string; dir: string }[] = [];
  const crates = new Map<string, string>();
  for (const { name, source } of all) {
    const dir = dirname(name);
    if (/(?:^|\/)[jt]sconfig[^/]*\.json$/.test(name)) {
      const options = relaxedJson(source).compilerOptions ?? {};
      const root = join(dir, String(options.baseUrl ?? '.'));
      if (root === null) continue;
      for (const [pattern, to] of Object.entries(options.paths ?? {}))
        if (Array.isArray(to))
          aliases.push({
            scope: dir,
            pattern,
            bases: to.flatMap((t) => join(root, String(t)) ?? []),
          });
      if (options.baseUrl) aliases.push({ scope: dir, pattern: '*', bases: [join(root, '*')!] });
    } else if (/(?:^|\/)package\.json$/.test(name)) {
      const pkg = relaxedJson(source);
      if (typeof pkg.name === 'string')
        packages.push({ name: pkg.name, dir, main: pkg.source ?? pkg.module ?? pkg.main });
    } else if (/(?:^|\/)go\.mod$/.test(name)) {
      const m = /^module\s+(\S+)/m.exec(source);
      if (m) goModules.push({ name: m[1], dir });
    } else if (/(?:^|\/)Cargo\.toml$/.test(name)) {
      const m = /^\[package\][^[]*?^name\s*=\s*"([^"]+)"/ms.exec(source);
      const root = ['src/lib.rs', 'lib.rs'].map((f) => join(dir, f)!).find((f) => known.has(f));
      if (m && root) crates.set(m[1].replaceAll('-', '_'), root);
    }
  }
  aliases.sort((a, b) => b.scope.length - a.scope.length || b.pattern.length - a.pattern.length);
  packages.sort((a, b) => b.name.length - a.name.length);
  goModules.sort((a, b) => b.name.length - a.name.length);
  /** Languages that import folders point at one representative file inside. */
  const representative = (dir: string, ext: string) => {
    const inside = files.filter((f) => dirname(f.path) === dir && f.path.endsWith(ext) && !f.support);
    return (
      inside.find((f) => stem(f.path) === basename(dir)) ??
      [...inside].sort((a, b) => b.lines - a.lines)[0]
    )?.path;
  };
  const relative = (spec: string) => /^\.{1,2}(?:\/|$)/.test(spec);

  type Found = { target?: string; external?: string; missing?: boolean };
  const one = (file: FileInfo, item: ImportInfo): Found => {
    const dir = dirname(file.path);
    const { lang } = file;
    if (/Script$|^Vue$|^Svelte$/.test(lang)) {
      const spec = item.spec.replace(/[?#].*$/, '');
      if (relative(spec)) {
        const target = js(join(dir, spec));
        // Styles, images and JSON are real files this breakdown does not follow.
        return target ? { target } : { missing: !/\.(?!vue|svelte|[cm]?[jt]sx?$)\w+$/i.test(spec) };
      }
      for (const { scope, pattern, bases } of aliases) {
        if (scope && !file.path.startsWith(scope + '/')) continue;
        const [head, tail = ''] = pattern.split('*');
        const exact = !pattern.includes('*');
        if (exact ? spec !== pattern : !(spec.startsWith(head) && spec.endsWith(tail))) continue;
        const rest = exact ? '' : spec.slice(head.length, spec.length - tail.length);
        for (const base of bases) {
          const target = js(base.replace('*', rest));
          if (target) return { target };
        }
      }
      for (const pkg of packages) {
        if (spec !== pkg.name && !spec.startsWith(pkg.name + '/')) continue;
        const rest = spec.slice(pkg.name.length + 1);
        const target = rest
          ? (js(join(pkg.dir, rest)) ?? js(join(pkg.dir, 'src/' + rest)))
          : ((pkg.main && js(join(pkg.dir, pkg.main))) ?? js(join(pkg.dir, 'src')) ?? js(pkg.dir));
        if (target && target !== file.path) return { target };
      }
      if (spec.startsWith('/')) return {};
      const external = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
      return { external };
    }
    if (lang === 'Python') {
      const dots = /^\.*/.exec(item.spec)![0].length;
      const parts = item.spec.slice(dots).split('.').filter(Boolean).join('/');
      const find = (base: string | null) => {
        if (base === null) return;
        for (const p of [base + '.py', (base ? base + '/' : '') + '__init__.py'])
          if (known.has(p)) return p;
      };
      const bases: (string | null)[] = [];
      if (dots) {
        const from = join(dir, '../'.repeat(dots - 1));
        bases.push(from === null ? null : join(from, parts));
      } else for (let d: string | null = dir; d !== null; d = d ? dirname(d) : null) {
        bases.push(join(d, parts), join(d, 'src/' + parts));
      }
      for (const base of bases) {
        // `from package import module` names the module, not a symbol.
        const child = base !== null && item.names.length ? find(base + '/' + item.names[0]) : undefined;
        const target = child ?? find(base);
        if (target && target !== file.path) return { target };
      }
      return dots ? { missing: true } : { external: item.spec.split('.')[0] };
    }
    if (lang === 'Go') {
      for (const mod of goModules)
        if (item.spec === mod.name || item.spec.startsWith(mod.name + '/')) {
          const target = representative(join(mod.dir, item.spec.slice(mod.name.length)) ?? '', '.go');
          return target ? { target } : { missing: true };
        }
      return { external: item.spec.includes('.') ? item.spec.split('/').slice(0, 3).join('/') : 'std/' + item.spec };
    }
    if (lang === 'Java' || lang === 'Kotlin') {
      const parts = item.spec.replace(/\.\*$/, '').split('.');
      // A static import ends in a member, so also try one level up.
      for (const n of [parts.length, parts.length - 1])
        for (const ext of ['.java', '.kt']) {
          const target = n > 0 && byTail(parts.slice(0, n).join('/') + ext);
          if (target && target !== file.path) return { target };
        }
      return { external: parts.slice(0, 2).join('.') };
    }
    if (lang === 'Rust') {
      const root = /^(?:mod|lib|main)$/.test(stem(file.path));
      const home = root ? dir : join(dir, stem(file.path))!;
      const find = (base: string | null) =>
        base === null ? undefined : [base + '.rs', base + '/mod.rs'].find((p) => known.has(p));
      if (item.spec.startsWith('mod ')) {
        // Each file under tests/ or examples/ is its own crate root.
        const target = find(join(home, item.spec.slice(4))) ?? find(join(dir, item.spec.slice(4)));
        return target ? { target } : { missing: true };
      }
      const parts = item.spec.split('::').filter(Boolean);
      if (!['crate', 'super', 'self'].includes(parts[0])) {
        const target = crates.get(parts[0]);
        return target && target !== file.path ? { target } : { external: parts[0] };
      }
      let base: string | null = home;
      if (parts[0] === 'crate')
        for (base = dir; base && !known.has(base + '/lib.rs') && !known.has(base + '/main.rs'); )
          base = dirname(base);
      while (parts[0] === 'super') {
        base = base === null ? null : join(base, '..');
        parts.shift();
      }
      const rest = parts.filter((p) => p !== 'crate' && p !== 'self');
      for (let n = rest.length; n > 0; n--) {
        const target = find(base === null ? null : join(base, rest.slice(0, n).join('/')));
        if (target && target !== file.path) return { target };
      }
      return {};
    }
    if (lang === 'C/C++') {
      const near = join(dir, item.spec);
      const target = near && known.has(near) ? near : byTail(item.spec);
      return target ? { target } : { external: item.spec };
    }
    if (lang === 'Ruby') {
      if (relative(item.spec)) {
        const target = join(dir, item.spec);
        return target && known.has(target + '.rb') ? { target: target + '.rb' } : { missing: true };
      }
      const target = byTail(item.spec + '.rb');
      return target ? { target } : { external: item.spec.split('/')[0] };
    }
    return {};
  };
  return (file: FileInfo, item: ImportInfo): (Found & { names: string[] })[] => {
    // `from package import a, b` can name several modules at once.
    if (file.lang !== 'Python' || item.names.length < 2) return [{ ...one(file, item), names: item.names }];
    const found = new Map<string, Found & { names: string[] }>();
    for (const name of item.names) {
      const hit = one(file, { ...item, names: [name] });
      const key = hit.target ?? hit.external ?? '';
      const same = found.get(key);
      if (same) same.names.push(name);
      else found.set(key, { ...hit, names: [name] });
    }
    return [...found.values()];
  };
}

/**
 * Go, Java and Kotlin files use their neighbours without importing them.
 * Link a file to the sibling that is the only one declaring a name it mentions.
 */
function neighbourLinks(files: FileInfo[], sources: Map<string, string>) {
  const links: { from: string; to: string; line: number; name: string }[] = [];
  const folders = new Map<string, FileInfo[]>();
  for (const f of files)
    if (SHARED_SCOPE.has(f.lang) && !f.support)
      folders.set(dirname(f.path), [...(folders.get(dirname(f.path)) ?? []), f]);
  for (const group of folders.values()) {
    if (group.length < 2) continue;
    const owner = new Map<string, FileInfo | null>();
    for (const f of group)
      for (const s of f.symbols)
        if (s.name.length > 2 && s.name !== 'main' && s.name !== 'init')
          owner.set(s.name, owner.has(s.name) ? null : f);
    for (const f of group) {
      const code = sources
        .get(f.path)!
        .replace(/"(?:\\.|[^"\\\n])*"|`[^`]*`|'(?:\\.|[^'\\\n])*'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) =>
          m.replace(/[^\n]/g, ' '),
        );
      const seen = new Set<string>();
      code.split('\n').forEach((row, i) => {
        if (/^\s*(?:import|package)\b/.test(row)) return;
        // Skip `value.Name`: that is a member, not the sibling's top-level name.
        for (const m of row.matchAll(/(?<![\w.])[A-Za-z_]\w+/g)) {
          const to = owner.get(m[0]);
          if (!to || to === f || seen.has(m[0])) continue;
          seen.add(m[0]);
          links.push({ from: f.path, to: to.path, line: i + 1, name: m[0] });
        }
      });
    }
  }
  return links;
}

const ROLES: [RegExp, Role][] = [
  [/^(?:schemas?|types?|interfaces?|proto|contracts?|validators?)$/i, 'schema'],
  [/^(?:db|database|data|models?|store|stores|storage|repositor(?:y|ies)|entit(?:y|ies)|dao|migrations?|cache|state)$/i, 'data'],
  [/^(?:api|server|routes?|routers?|controllers?|handlers?|endpoints?|gateway|web|http|rpc|middlewares?)$/i, 'api'],
  [/^(?:cli|cmd|bin|commands?|scripts?|tools?)$/i, 'cli'],
  [/^(?:ui|components?|pages?|views?|screens?|layouts?|widgets?|frontend|client|player|studio|app|site|renderer|styles?|themes?|hooks?)$/i, 'ui'],
  [/^(?:utils?|helpers?|common|shared|lib|libs|support|internal)$/i, 'util'],
  [/^(?:config|configs|settings|conf|env)$/i, 'config'],
  [/^(?:core|engine|services?|domain|logic|kernel|runtime|modules?)$/i, 'core'],
];
export function roleOf(path: string): Role {
  for (const part of path.split('/').reverse()) {
    const hit = ROLES.find(([re]) => re.test(part));
    if (hit) return hit[1];
  }
  return 'other';
}

/** Split the tree until it reads as a handful of comparable parts. */
function groupModules(files: FileInfo[]): ModuleInfo[] {
  const MAX = 10;
  type Group = { path: string; files: FileInfo[]; own?: boolean };
  const split = (g: Group): Group[] => {
    const buckets = new Map<string, Group>();
    for (const f of g.files) {
      const rest = g.path ? f.path.slice(g.path.length + 1) : f.path;
      const deeper = rest.includes('/');
      const path = deeper ? (g.path ? g.path + '/' : '') + rest.split('/')[0] : g.path;
      const key = path + (deeper ? '/' : '');
      const bucket = buckets.get(key) ?? { path, files: [], own: !deeper };
      bucket.files.push(f);
      buckets.set(key, bucket);
    }
    return [...buckets.values()];
  };
  const total = files.length;
  let groups: Group[] = [{ path: '', files }];
  for (;;) {
    // Keep going while there are too few parts, or while one part hides most of the project.
    const target = groups
      .filter((g) => !g.own && (groups.length < 4 || g.files.length > total * 0.4))
      .sort((a, b) => b.files.length - a.files.length)
      .find((g) => split(g).some((part) => !part.own));
    if (!target) break;
    groups = groups.flatMap((g) => (g === target ? split(g) : [g]));
  }
  groups.sort((a, b) => b.files.length - a.files.length || a.path.localeCompare(b.path));
  if (groups.length > MAX) {
    const rest = groups.splice(MAX - 1);
    groups.push({ path: '*', files: rest.flatMap((g) => g.files), own: true });
  }
  const last = new Map<string, number>();
  for (const g of groups) last.set(basename(g.path), (last.get(basename(g.path)) ?? 0) + 1);
  return groups.map((g) => ({
    id: g.path || '.',
    path: g.path,
    name:
      g.path === '' || g.path === '*'
        ? g.path || '/'
        : last.get(basename(g.path))! > 1 && g.path.includes('/')
          ? g.path.split('/').slice(-2).join('/')
          : basename(g.path),
    role: roleOf(g.path),
    files: g.files.map((f) => f.path),
    lines: g.files.reduce((n, f) => n + f.lines, 0),
  }));
}

function describeProject(all: SourceFile[], fallback: string) {
  const root = (re: RegExp) =>
    all
      .filter((f) => re.test(basename(f.name)))
      .sort((a, b) => a.name.split('/').length - b.name.split('/').length)[0]?.source;
  const pkg = relaxedJson(root(/^package\.json$/) ?? '');
  const toml = root(/^(?:pyproject|Cargo)\.toml$/) ?? '';
  const pick = (key: string) => new RegExp('^' + key + '\\s*=\\s*"([^"\\n]+)"', 'm').exec(toml)?.[1];
  const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  let description = text(pkg.description) ?? pick('description');
  if (!description) {
    const readme = root(/^README(?:\.[\w-]+)?\.md$/i) ?? '';
    description = readme
      .replace(/```[\s\S]*?```|<!--[\s\S]*?-->/g, '')
      .replace(/^.*\n(?:=+|-{3,})\s*$/gm, '')
      .split(/\n\s*\n/)
      // A row of links is navigation, not a description.
      .filter((p) => {
        const linked = [...p.matchAll(/<a\b[\s\S]*?<\/a>|\[[^\]]*\]\([^)]*\)/g)].join('').length;
        return linked < p.length * 0.6;
      })
      .map((p) =>
        p
          .replace(/!\[[^\]]*\]\([^)]*\)|<[^>]+>/g, '')
          .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/[*_`]/g, '')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .find((p) => p.length > 15 && !/^[#>|\-=\d[]/.test(p));
  }
  if (description && description.length > 160) description = description.slice(0, 158).trimEnd() + '…';
  return { title: text(pkg.name) ?? pick('name') ?? fallback, description };
}

export function analyzeProject(all: SourceFile[], fallbackTitle = 'project'): ProjectAnalysis {
  all = all.map((f) => ({ ...f, name: f.name.replaceAll('\\', '/').replace(/^\.\//, '') }));
  const files = all
    .filter((f) => isSourceFile(f.name))
    .map(readFile)
    .sort((a, b) => a.path.localeCompare(b.path));
  const own = files.filter((f) => !f.support);
  // A repository made only of examples or tests is still worth showing.
  const production = own.length ? own : files;
  const inside = new Set(production.map((f) => f.path));
  const resolve = resolver(all, files);
  const externals = new Map<string, Set<string>>();
  const unresolved: ProjectAnalysis['unresolved'] = [];
  const links = new Map<string, Link>();
  const runtime: { from: string; to: string }[] = [];
  const connect = (from: string, target: string, line: number, names: string[]) => {
    const key = from + '\n' + target;
    const link = links.get(key);
    if (link) {
      link.count++;
      link.evidence.names = [...new Set([...link.evidence.names, ...names])];
    } else
      links.set(key, {
        from,
        to: target,
        count: 1,
        evidence: { file: from, line, target, names: [...names] },
      });
  };
  for (const file of files)
    for (const item of file.imports)
      for (const { target, external, missing, names } of resolve(file, item)) {
        if (external && !file.support)
          externals.set(external, (externals.get(external) ?? new Set()).add(file.path));
        if (missing) unresolved.push({ file: file.path, spec: item.spec, line: item.line });
        if (!target || target === file.path) continue;
        if (!inside.has(file.path) || !inside.has(target)) continue;
        if (!item.deferred && LOADS_IN_ORDER.test(file.lang))
          runtime.push({ from: file.path, to: target });
        connect(file.path, target, item.line, names);
      }
  const sources = new Map(all.map((f) => [f.name, f.source]));
  for (const l of neighbourLinks(files, sources))
    if (inside.has(l.from) && inside.has(l.to)) connect(l.from, l.to, l.line, [l.name]);
  const fileLinks = [...links.values()];
  const modules = groupModules(production);
  const home = new Map(modules.flatMap((m) => m.files.map((f) => [f, m.id] as const)));
  const grouped = new Map<string, Link>();
  for (const l of fileLinks) {
    const from = home.get(l.from)!;
    const to = home.get(l.to)!;
    if (from === to) continue;
    const key = from + '\n' + to;
    const link = grouped.get(key);
    if (link) link.count++;
    else grouped.set(key, { from, to, count: 1, evidence: l.evidence });
  }
  const used = new Set(fileLinks.map((l) => l.to));
  const uses = new Set(fileLinks.map((l) => l.from));
  const named = /^(?:main|index|app|server|cli|__main__|manage|run|start|bootstrap|program)$/i;
  const entries = production
    .filter((f) => f.entry || (!used.has(f.path) && uses.has(f.path) && named.test(stem(f.path))))
    .sort(
      (a, b) =>
        reach(b.path, fileLinks, 'down').size - reach(a.path, fileLinks, 'down').size ||
        a.path.localeCompare(b.path),
    )
    .map((f) => f.path);
  return {
    ...describeProject(all, fallbackTitle),
    files,
    modules,
    moduleLinks: [...grouped.values()].sort((a, b) => b.count - a.count),
    fileLinks,
    cycles: findCycles(
      production.map((f) => f.path),
      runtime,
    ),
    entries,
    externals: [...externals]
      .map(([name, set]) => ({ name, files: set.size }))
      .sort((a, b) => b.files - a.files || a.name.localeCompare(b.name)),
    unresolved,
    isolated: production
      .filter(
        (f) =>
          !used.has(f.path) &&
          !uses.has(f.path) &&
          !entries.includes(f.path) &&
          !NOT_LINKED.has(f.lang) &&
          f.parsed,
      )
      .map((f) => f.path),
    unlinkedLanguages: [...new Set(production.map((f) => f.lang).filter((l) => NOT_LINKED.has(l)))],
  };
}
