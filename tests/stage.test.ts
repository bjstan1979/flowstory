import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { StageSchema, sampleObject, type Stage } from '../src/schema/stage';
import { importStory, bundleFor } from '../src/studio/project';
import { playerHtml, DATA_SCRIPT_PLACEHOLDER } from '../src/shared/html';
import { directorPrompt } from '../src/shared/director';

const objects: Stage['objects'] = [
  {
    id: 'first',
    x: 100,
    y: 60,
    shape: 'meter',
    label: '准备',
    keys: [
      { at: 250, x: 200, ease: 'linear' },
      { at: 500, label: '等待', color: 'rose' },
      { at: 750, progress: 1, ease: 'linear' },
      { at: 1000, x: 500, ease: 'hold', label: '完成' },
    ],
  },
  { id: 'last', x: 410, y: 122, shape: 'disc' },
];
const wire = { from: 'first', to: 'last', start: 500, end: 800 };
it('samples each property independently in either seek direction', () => {
  const before = sampleObject(objects[0], 125);
  expect(before.x).toBe(150);
  expect(before.progress).toBeCloseTo(1 / 6);
  expect(sampleObject(objects[0], 500)).toMatchObject({ label: '等待', color: 'rose', x: 200 });
  expect(sampleObject(objects[0], 999)).toMatchObject({ x: 200, progress: 1 });
  expect(sampleObject(objects[0], 1000)).toMatchObject({ x: 500, label: '完成' });
  expect(sampleObject(objects[0], 125)).toEqual(before);
});
it('rejects broken references, unsupported code, conflicting keys and invalid geometry', () => {
  for (const input of [
    { objects: [...objects, objects[0]] },
    { objects, links: [{ ...wire, to: 'missing' }] },
    { objects, links: [{ ...wire, end: 500 }] },
    { objects, links: [{ ...wire, via: [0, 700] }] },
    { objects, script: 'anything' },
    { objects: [{ ...objects[0], keys: [{ at: 9 }, { at: 9 }] }] },
    { objects: [{ ...objects[0], shape: 'polygon' }] },
    { objects: [{ ...objects[0], opacity: 2 }] },
  ])
    expect(StageSchema.safeParse(input).success).toBe(false);
  expect(StageSchema.safeParse({ objects, links: [wire] }).success).toBe(true);
});
it('preserves original stages in director, native, HTML and editor workflows', () => {
  const raw = readFileSync('examples/director-plan.json', 'utf8');
  const doc = importStory(raw);
  const anim = doc.spec.acts[0].steps[3].animation!;
  expect(anim.stage?.objects).toHaveLength(4);
  expect(anim.direction).toBeUndefined();
  expect(importStory(playerHtml(DATA_SCRIPT_PLACEHOLDER, bundleFor(doc)))).toEqual(doc);
  const invalid = JSON.parse(raw);
  invalid.scenes[2].visual = 'collect';
  expect(() => importStory(JSON.stringify(invalid))).toThrow();
  anim.visual = 'network';
  expect(() => importStory(JSON.stringify(doc.spec))).toThrow();
  expect(directorPrompt([{ name: 'a.ts', source: 'const a=1;' }])).toContain('stage.objects');
});
