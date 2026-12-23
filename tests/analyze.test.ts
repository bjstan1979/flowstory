import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyzeCommand, readProject } from '../src/cli/analyze';
import { audit } from '../src/cli/audit';
import { validateExplainerSpec } from '../src/schema/explainer';
import { analyzeProject, type SourceFile } from '../src/shared/analyze';
import { breakdownReport, breakdownStory } from '../src/shared/breakdown';
import { findCycles, reach } from '../src/shared/graph';

const files = (map: Record<string, string>): SourceFile[] =>
  Object.entries(map).map(([name, source]) => ({ name, source }));
const links = (map: Record<string, string>) =>
  analyzeProject(files(map)).fileLinks.map((l) => l.from + ' > ' + l.to).sort();

const shop = {
  'package.json': '{"name":"shop","description":"A small shop."}',
  'tsconfig.json': '{ // aliases\n "compilerOptions": {"baseUrl": ".", "paths": {"@/*": ["src/*"],}, } }',
  'src/main.ts': "import { page } from '@/ui/page';\nimport './style.css';\npage();\n",
  'src/ui/page.tsx':
    "/** Draws the shop window. */\nimport { load } from '../data/store';\nimport type { Item } from '../types/item';\nexport const page = () => <b>{load().map((i: Item) => i.name)}</b>;\n",
  'src/ui/cart.tsx': "import { load } from '../data/store.js';\nexport const cart = () => load();\n",
  'src/data/store.ts': "import type { Item } from '../types/item';\nexport function load(): Item[] {\n  return [];\n}\n",
  'src/types/item.ts': "import type { load } from '../data/store';\nexport interface Item { name: string; from?: typeof load }\n",
  'tests/store.test.ts': "import { load } from '../src/data/store';\nload();\n",
};

describe('project breakdown', () => {
  it('follows aliases, extension rewrites and type imports, and leaves tests out', () => {
    const a = analyzeProject(files(shop));
    expect(a.title).toBe('shop');
    expect(a.fileLinks.map((l) => l.from + ' > ' + l.to).sort()).toEqual([
      'src/data/store.ts > src/types/item.ts',
      'src/main.ts > src/ui/page.tsx',
      'src/types/item.ts > src/data/store.ts',
      'src/ui/cart.tsx > src/data/store.ts',
      'src/ui/page.tsx > src/data/store.ts',
      'src/ui/page.tsx > src/types/item.ts',
    ]);
    // Type-only imports never run, so store and item are not a load cycle.
    expect(a.cycles).toEqual([]);
    expect(a.entries).toEqual(['src/main.ts']);
    expect(a.unresolved).toEqual([]);
    const page = a.files.find((f) => f.path === 'src/ui/page.tsx')!;
    expect(page.doc).toBe('Draws the shop window.');
    expect(page.symbols[0]).toMatchObject({ name: 'page', line: 4, exported: true });
  });

  it('resolves imports in the other languages it claims to support', () => {
    expect(
      links({
        'app/__init__.py': '',
        'app/main.py': 'from . import util, web\nfrom app.db import (\n  save,  # keep\n  load,\n)\n',
        'app/util.py': '',
        'app/web.py': '',
        'app/db.py': 'def save(): pass\ndef load(): pass\n',
      }),
    ).toEqual(['app/main.py > app/db.py', 'app/main.py > app/util.py', 'app/main.py > app/web.py']);
    expect(
      links({
        'go.mod': 'module example.com/x\n',
        'main.go': 'package main\nimport (\n\t"fmt"\n\t"example.com/x/store"\n)\nfunc main() { fmt.Println(helper(), "Unused") }\n',
        'helper.go': 'package main\nfunc helper() int { return 1 }\n',
        'unused.go': 'package main\ntype Unused struct{}\n',
        'store/store.go': 'package store\nfunc Open() {}\n',
      }),
    ).toEqual(['main.go > helper.go', 'main.go > store/store.go']);
    expect(
      links({
        'crates/a/Cargo.toml': '[package]\nname = "my-core"\n',
        'crates/a/src/lib.rs': 'pub mod parse;\n',
        'crates/a/src/parse.rs': 'pub fn run() {}\n',
        'crates/b/Cargo.toml': '[package]\nname = "app"\n',
        'crates/b/src/main.rs': 'mod args;\nuse my_core::parse;\nfn main() {}\n',
        'crates/b/src/args.rs': 'use crate::args::x;\n',
      }),
    ).toEqual([
      'crates/a/src/lib.rs > crates/a/src/parse.rs',
      'crates/b/src/main.rs > crates/a/src/lib.rs',
      'crates/b/src/main.rs > crates/b/src/args.rs',
    ]);
    expect(
      links({
        'src/a/App.java': 'package a;\nimport b.Tool;\npublic class App { Tool t; Near n; }\n',
        'src/a/Near.java': 'package a;\nclass Near {}\n',
        'src/b/Tool.java': 'package b;\npublic class Tool {}\n',
        'c/main.c': '#include "util.h"\nint main(void) { return 0; }\n',
        'c/util.h': 'int f(void);\n',
        'r/app.rb': "require_relative 'lib/x'\n",
        'r/lib/x.rb': 'class X; end\n',
      }),
    ).toEqual([
      'c/main.c > c/util.h',
      'r/app.rb > r/lib/x.rb',
      'src/a/App.java > src/a/Near.java',
      'src/a/App.java > src/b/Tool.java',
    ]);
  });

  it('reports real cycles, but not lazy Python or type-checking imports', () => {
    const lazy = analyzeProject(
      files({
        'a.py': 'import b\n',
        'b.py': 'from typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    import a\ndef f():\n    import a\n',
      }),
    );
    expect(lazy.cycles).toEqual([]);
    expect(analyzeProject(files({ 'a.py': 'import b\n', 'b.py': 'import a\n' })).cycles).toHaveLength(1);
    expect(findCycles(['a', 'b', 'c'], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }, { from: 'b', to: 'c' }])).toEqual([['a', 'b']]);
    expect([...reach('c', [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }], 'up')]).toEqual([['b', 1], ['a', 2]]);
  });

  it('keeps inline type-only re-exports in the graph but out of runtime cycles', () => {
    const a = analyzeProject(files({
      'a.ts': "export { type Shape } from './b';",
      'b.ts': "import './a'; export type Shape = string;",
    }));
    expect(a.fileLinks).toHaveLength(2);
    expect(a.cycles).toEqual([]);
  });

  it('survives broken, empty and unsupported input', () => {
    const a = analyzeProject(files({ 'a.ts': 'export const = ;;; {', 'b.ts': '', 'c.cs': 'class C {}' }));
    expect(a.files).toHaveLength(3);
    expect(a.unlinkedLanguages).toEqual(['C#']);
    expect(validateExplainerSpec(breakdownStory(a)).ok).toBe(true);
    expect(() => breakdownStory(analyzeProject([]))).toThrow('没有找到可拆解的源码');
  });

  it('describes only what it counted', () => {
    const a = analyzeProject(files(shop));
    const zh = breakdownStory(a, 'zh');
    const store = zh.acts.flatMap((x) => x.stations).find((s) => s.metaphorTitle === 'store.ts')!;
    expect(store.detail.keyTakeaway).toContain('4 个文件');
    expect(zh.acts.every((x) => x.relation === 'dependency')).toBe(true);
    expect(JSON.stringify(breakdownStory(a, 'en'))).not.toMatch(/[\u4e00-\u9fff]/);
    expect(breakdownReport(a, 'en')).not.toMatch(/[\u4e00-\u9fff]/);
    expect(breakdownReport(a, 'zh')).toContain('`src/data/store.ts`');
  });
});

describe('analyze command', () => {
  let dir: string;
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstory-analyze-'));
    for (const [name, text] of Object.entries({
      ...shop,
      '.gitignore': 'secret.ts\n',
      'secret.ts': 'export const key = 1;\n',
      'node_modules/x/index.js': 'module.exports = 1;\n',
    })) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), text);
    }
  });
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('respects .gitignore, skips dependencies and never follows links out', async () => {
    fs.symlinkSync('/etc/hosts', path.join(dir, 'src/outside.ts'));
    execFileSync('git', ['init', '-q'], { cwd: dir });
    const names = (await readProject(dir)).files.map((f) => f.name);
    expect(names).toContain('src/main.ts');
    expect(names).not.toContain('secret.ts');
    expect(names).not.toContain('src/outside.ts');
    expect(names.some((n) => n.includes('node_modules'))).toBe(false);
    fs.unlinkSync(path.join(dir, 'src/outside.ts'));
  });

  it('does not scan ignored files when Git returns an empty list', async () => {
    const ignored = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstory-analyze-ignored-'));
    try {
      execFileSync('git', ['init', '-q'], { cwd: ignored });
      fs.writeFileSync(path.join(ignored, '.gitignore'), '*\n');
      fs.writeFileSync(path.join(ignored, 'hidden.ts'), 'export const hidden = 1;');
      expect((await readProject(ignored)).files).toEqual([]);
    } finally {
      fs.rmSync(ignored, { recursive: true, force: true });
    }
  });

  it('skips a tracked source when an ancestor is no longer a real directory', async () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'flowstory-analyze-fixture-'));
    const folder = path.join(dir, 'linked-fixture');
    try {
      fs.mkdirSync(folder);
      fs.writeFileSync(path.join(folder, 'sample.ts'), 'export const inside = 1;');
      fs.writeFileSync(path.join(outside, 'sample.ts'), 'export const outside = 1;');
      execFileSync('git', ['init', '-q'], { cwd: dir });
      execFileSync('git', ['add', 'linked-fixture/sample.ts'], { cwd: dir });
      expect((await readProject(dir)).files.map((f) => f.name)).toContain('linked-fixture/sample.ts');
      fs.rmSync(folder, { recursive: true });
      fs.symlinkSync(outside, folder, 'dir');
      expect((await readProject(dir)).files.map((f) => f.name)).not.toContain('linked-fixture/sample.ts');
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });

  it.each(['.html', '.story.json', '.report.md'])('protects an existing %s even on its own', async (ext) => {
    const base = path.join(dir, 'protected');
    const existing = base + ext;
    fs.writeFileSync(existing, 'keep my work');
    try {
      await expect(analyzeCommand([dir, '-o', base + '.html'])).rejects.toThrow('--force');
      expect(fs.readFileSync(existing, 'utf8')).toBe('keep my work');
      expect(fs.readdirSync(dir).filter((name) => name.startsWith('protected'))).toEqual([path.basename(existing)]);
    } finally {
      fs.unlinkSync(existing);
    }
  });

  it('writes three files whose references pass the audit, and protects an edited story', async () => {
    const out = path.join(dir, 'out/tour.html');
    await analyzeCommand([dir, '-o', out]);
    const story = JSON.parse(fs.readFileSync(path.join(dir, 'out/tour.story.json'), 'utf8'));
    const report = await audit(story, dir);
    expect(report.issues).toEqual([]);
    expect(fs.readFileSync(out, 'utf8')).toContain('flowstory-data');
    expect(fs.readFileSync(path.join(dir, 'out/tour.report.md'), 'utf8')).toContain('```mermaid');
    await expect(analyzeCommand([dir, '-o', out])).rejects.toThrow('--force');
    await analyzeCommand([dir, '-o', out, '--force', '--lang', 'en']);
    await expect(analyzeCommand([dir])).rejects.toThrow('Usage');
  });
});
