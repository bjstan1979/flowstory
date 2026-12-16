import { expect, it } from 'vitest';
import { audit, findJargonHits } from '../src/cli/audit';
import { presentationRisks } from '../src/cli/presentation';
import { loadAndValidateSpec } from '../src/cli/compiler';
import { reviewTemplate, verifyVerdict } from '../src/cli/review';

const example = () => loadAndValidateSpec('examples/director-plan.json');

it('flags empty storytelling even when no jargon is present', async () => {
  const spec = await example();
  const act = spec.acts[0];
  const first = spec.guide!.steps[0];
  first.why = first.after;
  const station = act.stations[0];
  Object.assign(act.stations[1], { icon: station.icon, color: station.color });
  const a = act.steps[1].animation!;
  a.beats[0].title = '起点';
  a.beats[2].title = '送往下一站';
  act.steps[2].animation = structuredClone(a);
  expect(findJargonHits(spec)).toEqual([]);
  const flags = presentationRisks(spec).map((r) => r.path);
  expect(flags).toEqual(
    expect.arrayContaining([
      'guide.steps[0].why',
      'story/station-2.icon',
      'story/shot-1.beats[0].title',
      'story/shot-1.beats[2].title',
      'story/shot-2.animation',
    ]),
  );
});

it('rejects disguised identical alternatives and catches terms in keyframe labels', async () => {
  const spec = await example();
  const g = spec.guide!;
  g.quiz.choices = ['继续播放', '继续播放！'];
  const stage = spec.acts[0].steps.find((t) => t.animation?.stage)!.animation!.stage!;
  stage.objects[0].keys = [{ at: 500, label: '缓存标识' }];
  expect(findJargonHits(spec).some((h) => h.path.endsWith('keys[0].label'))).toBe(true);
  await expect(audit(spec, '.')).rejects.toThrow(/issues/);
});

it('requires blind prediction, grounded visual observations and a matching artifact', async () => {
  const spec = await example();
  const report = await audit(spec, '.');
  const form = reviewTemplate('html', spec, report);
  const verify = (data: unknown) => verifyVerdict('html', spec, report, data);
  expect(() => verify(form)).toThrow();
  const filled = {
    ...form,
    reviewer: 'test-reader',
    verdict: 'PASS',
    firstLook: {
      guessed: false,
      ruleStep: 3,
      problem: '展台不能联网',
      changeAndCause: '画面和录音一起装进文件',
      result: '一份网页就能演示',
      prediction: spec.guide!.quiz.correct,
      reasonBeforeReveal: '纯字幕按字数留时间',
      newCondition: '有录音时只播到一半',
      predictedEffect: '画面也到一半',
    },
    checks: form.checks.map((c) => ({ ...c, evidence: 'test fixture ' + c.check })),
  };
  expect(() => verify(filled)).not.toThrow();
  for (const patch of [
    { guessed: true },
    { prediction: 1 - filled.firstLook.prediction },
    { ruleStep: 9 },
    { reasonBeforeReveal: '' },
  ]) {
    expect(() => verify({ ...filled, firstLook: { ...filled.firstLook, ...patch } })).toThrow();
  }
  for (const patch of [
    { verdict: 'REJECT' },
    { blockers: ['overlap'] },
    { htmlSha256: 'old' },
    { checks: filled.checks.slice(1) },
    { checks: filled.checks.map((c) => ({ ...c, evidence: 'same note' })) },
  ]) {
    expect(() => verify({ ...filled, ...patch })).toThrow();
  }
});
