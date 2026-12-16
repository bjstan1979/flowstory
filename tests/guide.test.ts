import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateExplainerSpec } from '../src/schema/explainer';
import { importStory } from '../src/studio/project';
import { loadAndValidateSpec } from '../src/cli/compiler';
import { audit, findJargonHits } from '../src/cli/audit';

it('uses the same guide in the CLI and Studio and keeps the entire graph', async () => {
  const file = 'examples/director-plan.json';
  const spec = await loadAndValidateSpec(file);
  expect(importStory(readFileSync(file, 'utf8')).spec).toEqual(spec);
  expect(spec.guide?.steps).toHaveLength(3);
  expect(spec.acts[0].stations).toHaveLength(4);
  expect(spec.acts[0].edges).toHaveLength(4);
  spec.guide!.steps[0].stationId = 'missing';
  expect(validateExplainerSpec(spec).ok).toBe(false);
});
it('rejects unverified source locations and identical predictions', async () => {
  const spec = await loadAndValidateSpec('examples/director-plan.json');
  spec.acts[0].stations[0].sourceRefs![0].lines = '99999';
  spec.guide!.quiz.choices[1] = spec.guide!.quiz.choices[0];
  await expect(audit(spec, '.')).rejects.toThrow(/issues/);
});

it('keeps the authored mechanism on director scenes and falls back to the original camera', async () => {
  const plan = JSON.parse(readFileSync('examples/director-plan.json', 'utf8'));
  plan.scenes[0].visual = 'compose';
  const { spec } = importStory(JSON.stringify(plan));
  const [, first, second] = spec.acts[0].steps;
  expect(first.animation?.visual).toBe('compose');
  expect(first.animation?.direction).toBeUndefined();
  expect(second.animation?.direction).toBeDefined();
  plan.scenes[0].visual = 'unknown';
  expect(() => importStory(JSON.stringify(plan))).toThrow();
});

it('uses real neighbours and internal steps for automatically illustrated stations', async () => {
  const { withAutoScenes } = await import('../src/schema/actions');
  const spec = await loadAndValidateSpec('examples/director-plan.json');
  const act = spec.acts[0];
  const [start, mid, end] = act.stations;
  act.edges = [
    { id: 'a', from: start.id, to: mid.id, label: 'first', kind: 'normal' },
    { id: 'b', from: mid.id, to: end.id, label: 'second', kind: 'normal' },
  ];
  act.steps = [start, mid, end].map((s) => ({
    id: s.id,
    focus: { type: 'station', stationId: s.id },
    narration: s.summary,
  }));
  const out = withAutoScenes(spec);
  const [a, b, c] = out.acts[0].steps.map((s) => s.animation!);
  expect(a.beats[0].caption).toBe(start.detail.internalSteps[0].description);
  expect(b.visual).toBe('network');
  expect(b.beats.map((beat) => beat.title)).toEqual([start, mid, end].map((s) => s.metaphorTitle));
  expect(c.beats[2].title).toBe(end.detail.internalSteps.at(-1)!.title);
  expect(withAutoScenes(out)).toEqual(out);
});

it('flags repeated layouts for the agent without rejecting legitimate repetition', async () => {
  const spec = await loadAndValidateSpec('examples/director-plan.json');
  for (const step of spec.acts[0].steps.slice(1)) {
    delete step.scene;
    delete step.animation;
  }
  const report = await audit(spec, '.');
  expect(report.warnings.some((message) => message.includes('共用 network'))).toBe(true);
});

it('flags jargon above high-school level in viewer text while allowing it inside sourceRefs', async () => {
  const spec = await loadAndValidateSpec('examples/nanogpt.json');
  expect(findJargonHits(spec)).toEqual([]);

  const polluted = structuredClone(spec);
  polluted.acts[0].steps[0].narration = 'First we compute logits and run softmax via backpropagation.';
  polluted.acts[0].stations[0].summary = '通过中间件处理反向传播。';
  const hits = findJargonHits(polluted);
  expect(hits.map((h) => h.term.toLowerCase())).toEqual(
    expect.arrayContaining(['logits', 'softmax', 'backpropagation', '中间件', '反向传播']),
  );
});
