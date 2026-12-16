import { expect, it } from 'vitest';
import { keyAt, pose, type Actor } from '../src/schema/motion';
import { compilePlan } from '../src/shared/director';
import { classifyDiagramNodes } from '../src/player/diagram';
import { readFileSync } from 'node:fs';
const plan = JSON.parse(readFileSync('examples/director-plan.json', 'utf8'));

it('interpolates from the base pose and replaces a key at the same time', () => {
  const actor: Actor = { x: 150, y: 100, icon: 'brain', color: 'blue' };
  keyAt(actor, 800, { x: 350, size: 0.5 });
  expect(pose(actor, 400)).toMatchObject({ x: 250, size: 0.75 });
  keyAt(actor, 800, { x: 450 });
  expect(actor.keys).toHaveLength(1);
  expect(pose(actor, 1000)).toMatchObject({ x: 450, size: 0.5 });
});
it('validates multi-file director references and link targets', () => {
  expect(() => compilePlan(plan, [])).toThrow(/源码引用/);
  expect(() => compilePlan({ ...plan, links: [{ ...plan.links[0], to: 99 }] })).toThrow();
  const act = compilePlan(plan).acts[0];
  expect(act.steps[1].animation?.direction?.actors).toHaveLength(3);
  act.edges = [act.edges[0], act.edges[2], { ...act.edges[2], id: 'duplicate' }];
  const nodes = classifyDiagramNodes(act);
  expect(nodes['station-2'].kind).toBe('process');
  expect(nodes['station-4'].kind).toBe('process');
});
