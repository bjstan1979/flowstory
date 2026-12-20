import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { precheckSpec } from '../src/cli/precheck';
import { synthesizeSpecAudio } from '../src/cli/tts';
import { findChromeBin } from '../src/cli/video';
import { computeActLayout } from '../src/player/layout';
import { withAutoScenes } from '../src/schema/actions';
import { validateExplainerSpec } from '../src/schema/explainer';
import { pose, type Actor } from '../src/schema/motion';
import { storyboard } from '../src/shared/storyboard';

const tsxBin = path.resolve('node_modules/.bin/tsx');
const cliEntry = path.resolve('src/cli/index.ts');

describe('storyboard regressions', () => {
  it('emits chained method calls in execution order with property line numbers', () => {
    const spec = storyboard(
      [
        {
          name: 'pipe.ts',
          source: [
            'export function pipeline(rows: number[]) {',
            '  return rows',
            '    .filter((x) => x > 0)',
            '    .map((x) => x * 2)',
            '    .join(",");',
            '}',
          ].join('\n'),
        },
      ],
      'en',
    );
    const beats = spec.acts[0].steps[0].animation!.beats;
    expect(beats[1].items).toEqual(['filter()', 'pipe.ts · L3']);
    expect(beats[2].items).toEqual(['join()', 'pipe.ts · L5']);
  });

  it('parses .mts and .cts TypeScript modules', () => {
    const spec = storyboard(
      [
        { name: 'math.mts', source: 'export function add(a: number, b: number): number { return a + b; }' },
        { name: 'sub.cts', source: 'export function sub(a: number, b: number): number { return a - b; }' },
      ],
      'en',
    );
    expect(spec.acts[0].stations.map((s) => s.metaphorTitle)).toEqual(['add', 'sub']);
  });

  it('keeps outer calls in multi-line nested call expressions', () => {
    const spec = storyboard(
      [
        {
          name: 'config.ts',
          source: [
            'export function saveConfig(raw: string) {',
            '  return writeFileSync(',
            '    "config.json",',
            '    JSON.parse(raw),',
            '  );',
            '}',
          ].join('\n'),
        },
      ],
      'en',
    );
    const beats = spec.acts[0].steps[0].animation!.beats;
    expect(beats[1].items).toEqual(['parse()', 'config.ts · L4']);
    expect(beats[2].items).toEqual(['writeFileSync()', 'config.ts · L2']);
  });

  it('extracts export default arrow functions and function expressions', () => {
    const spec = storyboard(
      [
        {
          name: 'handler.ts',
          source: 'export default (items: string[]) => items.filter(Boolean).join(",");\n',
        },
        {
          name: 'legacy.js',
          source: 'export default function named(x) { return JSON.stringify(x); }\n',
        },
      ],
      'en',
    );
    expect(spec.acts[0].stations.map((s) => s.metaphorTitle)).toEqual(['default', 'named']);
  });
});

describe('motion pose regressions', () => {
  it('clamps negative times without NaN or unbounded extrapolation', () => {
    const actorAtZero: Actor = {
      x: 155,
      y: 205,
      size: 1,
      icon: 'mailroom',
      color: 'blue',
      keys: [
        { at: 0, x: 155, y: 205, size: 1 },
        { at: 500, x: 400, y: 150, size: 0.5 },
      ],
    };
    expect(pose(actorAtZero, -10)).toMatchObject({ x: 155, y: 205, size: 1 });

    const actorLater: Actor = {
      x: 155,
      y: 205,
      size: 1,
      icon: 'mailroom',
      color: 'blue',
      keys: [{ at: 100, x: 255, y: 205, size: 1 }],
    };
    expect(pose(actorLater, -100)).toMatchObject({ x: 155, y: 205, size: 1 });
  });
});

describe('schema validation regressions', () => {
  const baseSpec = () => ({
    version: '1.0',
    project: { title: 'Demo', tagline: 'Tag', audience: 'Devs', summary: 'Sum' },
    acts: [
      {
        id: 'act1',
        title: 'Act 1',
        subtitle: 'Sub',
        summary: 'Sum',
        stations: [
          {
            id: 's1',
            metaphorTitle: 'Station 1',
            roleBadge: 'Role',
            icon: 'brain',
            color: 'blue',
            summary: 'Summary',
            detail: { analogy: 'Analogy', internalSteps: [{ title: 'Step 1', description: 'Desc' }] },
          },
        ],
        edges: [],
        steps: [{ id: 'st1', narration: 'Hello', focus: { type: 'station', stationId: 's1' } }],
      },
    ],
  });

  it('rejects whitespace-only station/edge/step text so withAutoScenes stays valid', () => {
    const bad = baseSpec();
    bad.acts[0].stations[0].metaphorTitle = '   ';
    expect(validateExplainerSpec(bad).ok).toBe(false);

    const badTakeaway = baseSpec();
    (badTakeaway.acts[0].stations[0].detail as { keyTakeaway?: string }).keyTakeaway = '   ';
    expect(validateExplainerSpec(badTakeaway).ok).toBe(false);

    const badPacket = baseSpec();
    badPacket.acts[0].edges.push({
      id: 'e1',
      from: 's1',
      to: 's1',
      label: 'Loop',
      packetLabel: '   ',
      kind: 'normal',
    } as never);
    expect(validateExplainerSpec(badPacket).ok).toBe(false);

    const good = validateExplainerSpec(baseSpec());
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(validateExplainerSpec(withAutoScenes(good.data)).ok).toBe(true);
    }
  });

  it('rejects colons in act.id and step.id to prevent audioMap key collisions', () => {
    const badAct = baseSpec();
    badAct.acts[0].id = 'a:b';
    expect(validateExplainerSpec(badAct).ok).toBe(false);

    const badStep = baseSpec();
    badStep.acts[0].steps[0].id = 'b:c';
    expect(validateExplainerSpec(badStep).ok).toBe(false);
  });
});

describe('layout self-loop regression', () => {
  it('translates self-loop edge points by the station stagger offset in scene and portrait modes', () => {
    const mk = (id: string) => ({
      id,
      metaphorTitle: id,
      roleBadge: 'R',
      icon: 'brain' as const,
      color: 'blue' as const,
      summary: 'S',
      detail: { analogy: 'A', internalSteps: [{ title: 'T', description: 'D' }] },
    });
    const act = {
      id: 'a1',
      title: 'Act 1',
      subtitle: 'Sub',
      summary: 'Sum',
      stations: [mk('s1'), mk('s2'), mk('s3')],
      edges: [
        { id: 'e1', from: 's1', to: 's2', label: 'step 1', kind: 'normal' as const },
        { id: 'e_loop', from: 's2', to: 's2', label: 'retry', kind: 'fallback' as const },
        { id: 'e2', from: 's2', to: 's3', label: 'step 2', kind: 'normal' as const },
      ],
      steps: [{ id: 'st1', narration: 'Hi', focus: { type: 'overview' as const } }],
    };

    const sceneLayout = computeActLayout(act, 'scene');
    const s2Scene = sceneLayout.stationMap['s2'];
    const loopScene = sceneLayout.edgeMap['e_loop'];
    expect(Math.min(...loopScene.points.map((p) => p.y))).toBeGreaterThanOrEqual(s2Scene.y + s2Scene.height - 1);

    const portraitLayout = computeActLayout(act, 'portrait');
    const s2Port = portraitLayout.stationMap['s2'];
    const loopPort = portraitLayout.edgeMap['e_loop'];
    expect(Math.min(...loopPort.points.map((p) => p.x))).toBeGreaterThanOrEqual(s2Port.x + s2Port.width - 1);
  });
});

describe('CLI argument parsing & storyboard path regressions', () => {
  it('prints subcommand help for -h and --help across all subcommands', () => {
    for (const cmd of ['video', 'build', 'agent', 'precheck', 'review', 'direct', 'storyboard', 'validate', 'animate']) {
      const out = execFileSync(tsxBin, [cliEntry, cmd, '--help'], { encoding: 'utf8' });
      expect(out).toContain(`flowstory ${cmd}`);
    }
    const shortOut = execFileSync(tsxBin, [cliEntry, 'video', '-h'], { encoding: 'utf8' });
    expect(shortOut).toContain('--fps <n>');
  });

  it('rejects missing values for build -o and --voice', () => {
    expect(() =>
      execFileSync(tsxBin, [cliEntry, 'build', 'examples/news-dashboard.json', '-o', '--no-audio'], {
        stdio: 'pipe',
      }),
    ).toThrow(/Missing value for -o/);

    expect(() =>
      execFileSync(tsxBin, [cliEntry, 'build', 'examples/news-dashboard.json', '--voice', '--no-audio'], {
        stdio: 'pipe',
      }),
    ).toThrow(/Missing value for --voice/);
  });

  it('supports --lang after files, --output alias, and preserves relative paths in storyboard', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-cli-reg-'));
    try {
      const sbOut = path.join(tmpDir, 'sb.json');
      execFileSync(tsxBin, [cliEntry, 'storyboard', 'src/cli/index.ts', '--lang', 'en', '--output', sbOut], {
        stdio: 'pipe',
      });
      const spec = JSON.parse(await fs.readFile(sbOut, 'utf8'));
      expect(spec.project.lang).toBe('en');
      expect(spec.acts[0].stations[0].sourceRefs[0].file).toBe('src/cli/index.ts');
      await expect(fs.stat(path.resolve('.', spec.acts[0].stations[0].sourceRefs[0].file))).resolves.toBeTruthy();

      const animOut = path.join(tmpDir, 'anim.json');
      execFileSync(tsxBin, [cliEntry, 'animate', '--output', animOut, 'examples/news-dashboard.json'], {
        stdio: 'pipe',
      });
      const animSpec = JSON.parse(await fs.readFile(animOut, 'utf8'));
      expect(animSpec.acts.length).toBeGreaterThan(0);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('rejects prototype command names, option-value --help, invalid validate args, and negative video flags', () => {
    expect(() =>
      execFileSync(tsxBin, [cliEntry, 'toString', '--help'], { stdio: 'pipe' }),
    ).toThrow(/Unknown command/);

    expect(() =>
      execFileSync(tsxBin, [cliEntry, 'build', 'examples/news-dashboard.json', '-o', '--help'], {
        stdio: 'pipe',
      }),
    ).toThrow(/Missing value for -o/);

    expect(() =>
      execFileSync(tsxBin, [cliEntry, 'validate', '--bad-flag'], { stdio: 'pipe' }),
    ).toThrow(/Unknown argument: --bad-flag/);

    expect(() =>
      execFileSync(
        tsxBin,
        [cliEntry, 'validate', 'examples/news-dashboard.json', 'extra.json'],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Unexpected extra argument: extra\.json/);

    expect(() =>
      execFileSync(
        tsxBin,
        [cliEntry, 'video', 'examples/news-dashboard.json', '-o', '/tmp/out.mp4', '--fps', '-1'],
        { stdio: 'pipe' },
      ),
    ).toThrow(/Expected an integer --fps from 8 to 60/);

    expect(() =>
      execFileSync(
        tsxBin,
        [cliEntry, 'agent', '.', 'story.editable.json', '-o', 'story.html'],
        { stdio: 'pipe' },
      ),
    ).toThrow(/请选择新的输出文件名/);
  });
});

describe('CLI precheck, TTS, Chrome, and layout resilience regressions', () => {
  it('validates malformed TypeSafe API responses and preserves deterministic act order in precheckSpec', async () => {
    const raw = JSON.parse(await fs.readFile('examples/news-dashboard.json', 'utf8'));
    const validated = validateExplainerSpec(raw);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    await expect(
      precheckSpec(validated.data, {
        call: async () => ({ model: 'jev-test', answers: {} }),
      }),
    ).rejects.toThrow(/malformed/i);

    const spec = structuredClone(validated.data);
    spec.guide = undefined;
    spec.acts = [
      { ...spec.acts[0], id: 'act-first' },
      { ...spec.acts[0], id: 'act-second' },
    ];
    const report = await precheckSpec(spec, {
      call: async (state) => {
        const s = state as { act_title?: string };
        const isFirst = s.act_title === spec.acts[0].title;
        // Delay first call so second finishes earlier
        if (isFirst) await new Promise((r) => setTimeout(r, 25));
        return {
          model: 'jev-test',
          answers: {
            causal_clarity: { type: 'noul' as const, noul: 0.3 },
            unexplained_jargon: { type: 'noul' as const, noul: 0.1 },
            clarity_score: {
              type: 'score' as const,
              score: 1.8,
              confidence: 0.9,
              probabilities: { '2': 0.9 },
            },
          },
        };
      },
    });
    expect(report.acts.map((a) => a.actId)).toEqual(['act-first', 'act-second']);
    expect(report.findings.map((f) => f.area)).toEqual(['act-first', 'act-second']);
  });

  it('deduplicates concurrent identical TTS narration jobs', async () => {
    const raw = JSON.parse(await fs.readFile('examples/news-dashboard.json', 'utf8'));
    const validated = validateExplainerSpec(raw);
    expect(validated.ok).toBe(true);
    if (!validated.ok) return;

    const spec = structuredClone(validated.data);
    spec.guide = undefined;
    spec.acts = [spec.acts[0]];
    spec.acts[0].steps = [
      { ...spec.acts[0].steps[0], id: 'step-a', narration: 'Same narration text' },
      { ...spec.acts[0].steps[0], id: 'step-b', narration: 'Same narration text' },
    ];

    let calls = 0;
    const { audioMap } = await synthesizeSpecAudio({
      spec,
      concurrency: 2,
      provider: {
        async synthesizeToBuffer() {
          calls++;
          await new Promise((r) => setTimeout(r, 15));
          return Buffer.from('mp3-bytes');
        },
      },
    });
    expect(calls).toBe(1);
    expect(Object.keys(audioMap).length).toBe(2);
  });

  it('throws when explicit findChromeBin override does not exist', () => {
    expect(() => findChromeBin('/nonexistent/chrome-binary-12345')).toThrow(
      /Configured Chrome binary not found/,
    );
  });

  it('does not crash computeActLayout or withAutoScenes on dangling edge station references', () => {
    const act = {
      id: 'a1',
      title: 'Act 1',
      subtitle: 'Sub',
      summary: 'Sum',
      stations: [
        {
          id: 's1',
          metaphorTitle: 'Station 1',
          roleBadge: 'R',
          icon: 'brain' as const,
          color: 'blue' as const,
          summary: 'S',
          detail: { analogy: 'A', internalSteps: [{ title: 'T', description: 'D' }] },
        },
      ],
      edges: [{ id: 'e1', from: 's1', to: 'missing-station', label: 'next', kind: 'normal' as const }],
      steps: [{ id: 'st1', narration: 'Hi', focus: { type: 'station' as const, stationId: 's1' } }],
    };

    const sceneLayout = computeActLayout(act, 'scene');
    expect(sceneLayout.edges).toHaveLength(1);
    const diagramLayout = computeActLayout(act, 'diagram');
    expect(diagramLayout.edges).toHaveLength(1);

    const auto = withAutoScenes({
      version: '1.0',
      project: { title: 'Demo', tagline: 'Tag', audience: 'Devs', summary: 'Sum' },
      acts: [act],
    });
    expect(auto.acts[0].steps[0].animation?.beats[2].title).toBe('missing-station');
  });
});
