import { describe, expect, it } from 'vitest';
import orca from '../examples/orca.json';
import { validateExplainerSpec } from '../src/schema/explainer';
import { classifyDiagramNodes } from '../src/player/diagram';
import { findShot, searchStory, shotHash, shotTitle } from '../src/shared/steps';

const result = validateExplainerSpec(orca);
if (!result.ok) throw Error('orca.json is invalid');
const { acts } = result.data;

describe('outline, search and links', () => {
  it('opens every shot from its own link and ignores anything else', () => {
    acts.forEach((act, a) =>
      act.steps.forEach((step, s) => expect(findShot(acts, shotHash(act, step))).toEqual({ act: a, step: s })),
    );
    for (const bad of ['', '#', '#x', '#x/y', '#%E0%A4%A/y', shotHash(acts[0], acts[0].steps[0]) + '/z'])
      expect(findShot(acts, bad)).toBeNull();
  });
  it('requires every word, ranks names first and explains source matches', () => {
    expect(searchStory(acts, '  ')).toEqual([]);
    const board = acts[0].stations[2];
    expect(searchStory(acts, board.metaphorTitle)[0].title).toBe(board.metaphorTitle);
    const file = searchStory(acts, 'task-handlers.ts');
    expect(file.length).toBeGreaterThan(0);
    expect(file[0].text).toContain('task-handlers.ts');
    expect(file.some((hit) => hit.kind === 'shot')).toBe(true);
    expect(searchStory(acts, board.metaphorTitle + ' zzzz')).toEqual([]);
  });
  it('names shots by what they show', () => {
    const act = structuredClone(acts[0]);
    const edge = act.edges[0];
    const names = [edge.from, edge.to].map((id) => act.stations.find((s) => s.id === id)!.metaphorTitle);
    const step = { id: 'x', narration: 'n', focus: { type: 'edge' as const, edgeId: edge.id } };
    expect(shotTitle(act, step)).toBe(names.join(' → '));
    expect(shotTitle(act, { ...step, focus: { type: 'overview' } }, 'en')).toBe('Full map');
  });
  it('keeps process labels off dependency graphs', () => {
    const flow = Object.values(classifyDiagramNodes(acts[0]));
    expect(flow.some((n) => n.tag)).toBe(true);
    const depends = Object.values(classifyDiagramNodes({ ...acts[0], relation: 'dependency' }));
    expect(depends.every((n) => !n.tag && n.kind === 'process')).toBe(true);
  });
  it('accepts speaker notes and rejects oversized ones', () => {
    const spec = structuredClone(result.data);
    spec.acts[0].steps[0].notes = 'pause here';
    expect(validateExplainerSpec(spec).ok).toBe(true);
    spec.acts[0].steps[0].notes = 'x'.repeat(4001);
    expect(validateExplainerSpec(spec).ok).toBe(false);
  });
});
