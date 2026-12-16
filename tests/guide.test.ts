import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { validateExplainerSpec } from '../src/schema/explainer';
import { importStory } from '../src/studio/project';
import { loadAndValidateSpec } from '../src/cli/compiler';
import { audit } from '../src/cli/audit';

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
