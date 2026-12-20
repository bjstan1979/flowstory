import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileExplainer, escapeJsonForHtml, loadAndValidateSpec } from '../src/cli/compiler';
import { computeActLayout } from '../src/player/layout';
import { SourceRefSchema, validateExplainerSpec } from '../src/schema/explainer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const EXAMPLE_JSON = path.join(ROOT, 'examples', 'flowstory-self.json');
const TEMPLATE_HTML = path.join(ROOT, 'dist', 'player-template.html');

describe('FlowStory Schema & Validator', () => {
  it('validates examples/flowstory-self.json cleanly', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    expect(spec.version).toBe('1.0');
    expect(spec.acts.length).toBe(2);
    expect(spec.acts[0].stations.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps explicitly authored source excerpts, and accepts older reference-only stories', async () => {
    const ref = { file: 'example.ts', lines: '2-3' };
    expect(SourceRefSchema.parse(ref)).toEqual(ref);
    expect(SourceRefSchema.safeParse({ ...ref, excerpt: { revision: 'v1', code: '  ' } }).success).toBe(false);
    expect(SourceRefSchema.safeParse({ ...ref, excerpt: { revision: '', code: 'return 1;' } }).success).toBe(false);
    expect(SourceRefSchema.safeParse({ ...ref, excerpt: { revision: 'v1', code: 'x'.repeat(6001) } }).success).toBe(false);
    const demo = await loadAndValidateSpec(path.join(ROOT, 'examples/nanogpt.json'));
    const excerpt = demo.acts
      .flatMap((act) => act.stations)
      .find((station) => station.id === 'creativity_dial')?.sourceRefs?.[0].excerpt;
    expect(excerpt?.code).toContain('F.softmax');
    expect(excerpt?.code).toContain('torch.multinomial');
    expect(excerpt?.revision).toMatch(/^[0-9a-f]{40}$/);
  });

  it('rejects dangling edge targets, invalid step focus, duplicate IDs, and empty acts', async () => {
    const valid = await loadAndValidateSpec(EXAMPLE_JSON);

    // Empty acts
    const emptyActs = { ...valid, acts: [] };
    expect(validateExplainerSpec(emptyActs).ok).toBe(false);

    // Dangling edge.to
    const badEdge = structuredClone(valid);
    badEdge.acts[0].edges[0].to = 'non-existent-station';
    const resBadEdge = validateExplainerSpec(badEdge);
    expect(resBadEdge.ok).toBe(false);
    if (!resBadEdge.ok) {
      expect(resBadEdge.errors.some((e) => e.message.includes('non-existent-station'))).toBe(true);
    }

    // Invalid step.focus.stationId
    const badFocus = structuredClone(valid);
    badFocus.acts[0].steps[3].focus = { type: 'zoom_station', stationId: 'missing-station' };
    const resBadFocus = validateExplainerSpec(badFocus);
    expect(resBadFocus.ok).toBe(false);
    if (!resBadFocus.ok) {
      expect(resBadFocus.errors.some((e) => e.message.includes('missing-station'))).toBe(true);
    }

    // Duplicate station ID
    const dupStation = structuredClone(valid);
    dupStation.acts[0].stations[1].id = dupStation.acts[0].stations[0].id;
    const resDup = validateExplainerSpec(dupStation);
    expect(resDup.ok).toBe(false);
  });
});

describe('FlowStory Layout Engine', () => {
  it('computes finite, non-overlapping bounding boxes for all stations', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);

    for (const act of spec.acts) {
      const layout = computeActLayout(act);
      expect(Number.isFinite(layout.width)).toBe(true);
      expect(Number.isFinite(layout.height)).toBe(true);
      expect(layout.stations.length).toBe(act.stations.length);
      expect(layout.edges.length).toBe(act.edges.length);

      for (let i = 0; i < layout.stations.length; i++) {
        const a = layout.stations[i];
        expect(Number.isFinite(a.x)).toBe(true);
        expect(Number.isFinite(a.y)).toBe(true);
        for (let j = i + 1; j < layout.stations.length; j++) {
          const b = layout.stations[j];
          const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
          const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
          expect(overlapX && overlapY).toBe(false);
        }
      }
    }
  });
});

describe('FlowStory Compiler', () => {
  it('escapes HTML-unsafe sequences and dollar-patterns safely', () => {
    const encoded = escapeJsonForHtml({ text: '</script> $& $1 >' });
    expect(encoded).not.toContain('</script>');
    expect(encoded).toContain('\\u003c/script\\u003e');
  });

  it('compiles a self-contained single-file HTML in --no-audio mode with zero external CDN URLs', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flowstory-test-'));
    const outFile = path.join(tmpDir, 'out.html');

    try {
      const result = await compileExplainer({
        inputPath: EXAMPLE_JSON,
        outputPath: outFile,
        templatePath: TEMPLATE_HTML,
        noAudio: true,
      });

      expect(result.acts).toBe(2);
      expect(result.audioClips).toBe(0);

      const html = await fs.readFile(outFile, 'utf8');
      expect(html.toLowerCase()).toContain('<!doctype html>');
      expect(html).not.toContain('__FLOWSTORY_DATA__');
      expect(html).toContain('FlowStory：把复杂代码变成会讲故事的动画片');
      // No external script/stylesheet links
      expect(html).not.toMatch(/<script[^>]+src=["']https?:\/\//i);
      expect(html).not.toMatch(/<link[^>]+href=["']https?:\/\//i);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('embeds base64 audio payloads for every step when TTS provider succeeds', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'flowstory-tts-test-'));
    const outFile = path.join(tmpDir, 'voiced.html');

    try {
      const mockProvider = {
        async synthesizeToBuffer(text: string): Promise<Buffer> {
          return Buffer.from(`MOCK_MP3:${text}`);
        },
      };

      const result = await compileExplainer({
        inputPath: EXAMPLE_JSON,
        outputPath: outFile,
        templatePath: TEMPLATE_HTML,
        noAudio: false,
        ttsProvider: mockProvider,
      });

      const { guide } = await loadAndValidateSpec(EXAMPLE_JSON);
      expect(result.audioClips).toBe(result.steps + guide!.steps.length + 2);
      const html = await fs.readFile(outFile, 'utf8');
      expect(html).toContain('data:audio/mpeg;base64,');
      expect(html).toContain('"hasAudio":true');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('Illustrated tour layout', () => {
  it.each(['scene', 'portrait'] as const)('fits stations and routes in %s mode', async (mode) => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    for (const act of spec.acts) {
      const layout = computeActLayout(act, mode);
      expect(layout.stations).toHaveLength(act.stations.length);
      expect(layout.edges).toHaveLength(act.edges.length);
      for (const node of layout.stations) {
        expect(Math.min(node.x, node.y)).toBeGreaterThanOrEqual(0);
        expect(node.x + node.width).toBeLessThanOrEqual(layout.width);
        expect(node.y + node.height).toBeLessThanOrEqual(layout.height);
      }
      for (const { edge, points } of layout.edges) {
        const a = layout.stationMap[edge.from];
        const b = layout.stationMap[edge.to];
        const start = points[0];
        const end = points.at(-1)!;
        expect(Math.hypot(start.x - a.cx, start.y - a.cy)).toBeGreaterThan(30);
        expect(Math.hypot(end.x - b.cx, end.y - b.cy)).toBeGreaterThan(30);
        expect(mode === 'portrait' ? b.cy - a.cy : b.cx - a.cx).toBeGreaterThan(0);
      }
    }
  });
});

describe('Illustrated homepage', () => {
  it('supports scripts without an overview', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    expect(validateExplainerSpec({ ...spec, overview: undefined }).ok).toBe(true);
  });
  it('checks that each stage links to a station in the specified act', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    const stage = spec.overview!.stages[0];
    stage.actId = spec.acts[1].id;
    const result = validateExplainerSpec(spec);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0].path).toBe('overview.stages[0].stationId');
  });
});

describe('HTML packing sequence', () => {
  it('keeps legacy tours valid without a scene preset', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    for (const act of spec.acts) for (const step of act.steps) delete step.scene;
    expect(validateExplainerSpec(spec).ok).toBe(true);
  });
  it('rejects missing or unrelated output shots', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    const act = spec.acts[0];
    const index = act.steps.findIndex((step) => step.scene === 'pack_html');
    expect(index).toBeGreaterThanOrEqual(0);
    const output = act.steps[index + 1];
    expect(output.scene).toBe('open_html');
    output.focus.edgeId = act.edges.find((e) => e.from !== act.steps[index].focus.stationId)!.id;
    expect(validateExplainerSpec(spec).ok).toBe(false);
    delete output.scene;
    expect(validateExplainerSpec(spec).ok).toBe(false);
  });
});

describe('Animated tour', () => {
  it('maps each demo station to the beginning of a playable lesson', async () => {
    const { sceneForStation } = await import('../src/schema/lessons');
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    for (const act of spec.acts)
      for (const station of act.stations) {
        const i = sceneForStation(act, station.id);
        expect(act.steps[i]?.scene).toBeDefined();
        expect(act.steps[i]?.scene).not.toBe('open_html');
      }
  });
  it('rejects incompatible lesson focus', async () => {
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    spec.acts[0].steps[0].scene = 'validate';
    expect(validateExplainerSpec(spec).ok).toBe(false);
  });
});

describe('Reusable action library', () => {
  const news = path.join(ROOT, 'examples/news-dashboard.json');
  it('fills missing shots without changing authored animations or the original', async () => {
    const { withAutoScenes } = await import('../src/schema/actions');
    const input = await loadAndValidateSpec(news);
    const result = withAutoScenes(input);
    expect(input.acts[0].steps[0].scene).toBeUndefined();
    expect(result.acts[0].steps[0].scene).toBe('arrange');
    expect(result.acts[0].steps.slice(1)).toEqual(input.acts[0].steps.slice(1));
    expect(withAutoScenes(result)).toEqual(result);
    expect(validateExplainerSpec(result).ok).toBe(true);
  });
  it('builds an independent sequence from a legacy edge and its destination', async () => {
    const { withAutoScenes } = await import('../src/schema/actions');
    const spec = await loadAndValidateSpec(EXAMPLE_JSON);
    const act = spec.acts[0];
    for (const s of act.steps) delete s.scene;
    const out = withAutoScenes(spec);
    const shot = out.acts[0].steps[1];
    expect(shot.animation?.beats[0].items).toContain(act.edges[0].packetLabel ?? act.edges[0].label);
    expect(shot.animation?.beats[1].caption).toBe(act.stations[1].summary);
    expect(shot.narration).toBe(act.steps[1].narration);
    expect(validateExplainerSpec(out).ok).toBe(true);
  });
  it('rejects incomplete, misplaced and unrecognized instructions', async () => {
    const spec = await loadAndValidateSpec(news);
    const shot = spec.acts[0].steps[1];
    shot.focus = { type: 'overview' };
    expect(validateExplainerSpec(spec).ok).toBe(false);
    shot.focus = { type: 'station', stationId: 'feeds' };
    const beat = shot.animation!.beats[0];
    expect(validateExplainerSpec(spec).ok).toBe(true);
    Object.assign(beat, { action: 'invent' });
    expect(validateExplainerSpec(spec).ok).toBe(false);
    beat.action = 'receive';
    shot.animation!.beats.pop();
    expect(validateExplainerSpec(spec).ok).toBe(false);
    delete shot.animation;
    expect(validateExplainerSpec(spec).ok).toBe(false);
  });
});

describe('Semantic diagram layout', () => {
  it('assigns varied semantic node kinds and non-overlapping boxes in diagram mode', async () => {
    const news = path.join(ROOT, 'examples/news-dashboard.json');
    for (const file of [EXAMPLE_JSON, news]) {
      const spec = await loadAndValidateSpec(file);
      const kinds = new Set<string>();
      for (const act of spec.acts) {
        const layout = computeActLayout(act, 'diagram');
        expect(layout.stations).toHaveLength(act.stations.length);
        for (let i = 0; i < layout.stations.length; i++) {
          const a = layout.stations[i];
          expect(a.diagramMeta).toBeDefined();
          kinds.add(a.diagramMeta!.kind);
          expect(Number.isFinite(a.x)).toBe(true);
          expect(Number.isFinite(a.y)).toBe(true);
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.y).toBeGreaterThanOrEqual(0);
          expect(a.x + a.width).toBeLessThanOrEqual(layout.width);
          expect(a.y + a.height).toBeLessThanOrEqual(layout.height);
          for (let j = i + 1; j < layout.stations.length; j++) {
            const b = layout.stations[j];
            const overlapX = a.x < b.x + b.width && a.x + a.width > b.x;
            const overlapY = a.y < b.y + b.height && a.y + a.height > b.y;
            expect(overlapX && overlapY).toBe(false);
          }
        }
      }
      expect(kinds.has('start')).toBe(true);
      expect(kinds.has('end')).toBe(true);
      expect(kinds.has('decision')).toBe(true);
      if (file === news) {
        expect(kinds.has('storage')).toBe(true);
      } else {
        expect(kinds.has('process')).toBe(true);
      }
    }
  });
});
