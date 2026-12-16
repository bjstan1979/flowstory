import type { ExplainerSpec } from '../schema/explainer';

// Guide keys never contain the colon used by act:step tracks.
export const guideKey = (index: number) => '@guide/' + index;

export function narrationJobs(spec: ExplainerSpec) {
  const jobs = spec.acts.flatMap((act) =>
    act.steps.map((step) => ({
      key: act.id + ':' + step.id,
      text: step.narration,
    })),
  );
  const guide = spec.guide;
  if (guide) {
    const { steps, quiz } = guide;
    const lines = steps.map((step, i) => [
      ...(i ? [] : [guide.question, guide.situation]),
      step.title,
      step.before,
      step.after,
      step.why,
    ]);
    lines.push(
      [quiz.question, '选项一，' + quiz.choices[0], '选项二，' + quiz.choices[1]],
      [quiz.explanation, guide.takeaway],
    );
    lines.forEach((parts, i) =>
      jobs.push({
        key: guideKey(i),
        text: parts.map((s) => (/[。？！.!?]$/.test(s) ? s : s + '。')).join(' '),
      }),
    );
  }
  return jobs;
}
