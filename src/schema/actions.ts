import { detectSpecLang, type Lang } from '../shared/language';
import type { ActSpec, ExplainerSpec, StationSpec, TourStepSpec } from './explainer';

export const ACTIONS = [
  'receive',
  'inspect',
  'transform',
  'split',
  'merge',
  'rank',
  'store',
  'retrieve',
  'publish',
  'retry',
  'reject',
] as const;
export type Action = (typeof ACTIONS)[number];

// Shape selection is visual only. Never synthesize behavior, narration or references.
const byIcon: Record<StationSpec['icon'], Action> = {
  'security-gate': 'inspect',
  'sorting-desk': 'split',
  warehouse: 'store',
  brain: 'transform',
  mailroom: 'receive',
  filter: 'inspect',
  'assembly-line': 'merge',
  clock: 'inspect',
  bell: 'publish',
  megaphone: 'publish',
  book: 'publish',
  shield: 'inspect',
  key: 'retrieve',
  truck: 'receive',
  switchboard: 'split',
  compass: 'transform',
};

export function sequenceFor(act: ActSpec, step: TourStepSpec, lang: Lang = 'zh'): TourStepSpec {
  if (step.scene) return step;
  if (step.focus.type === 'overview') return { ...step, scene: 'arrange' };
  const edge =
    step.focus.type === 'edge' ? act.edges.find((e) => e.id === step.focus.edgeId) : undefined;
  const station = act.stations.find((s) => s.id === (edge?.to ?? step.focus.stationId));
  if (!station) return step;
  const before = edge ? [edge] : act.edges.filter((e) => e.to === station.id);
  const after = act.edges.filter((e) => e.from === station.id);
  const separator = lang === 'en' ? ', ' : '、';
  const steps = station.detail.internalSteps;
  const input = before.map((e) => e.packetLabel ?? e.label);
  const output = after.map((e) => e.packetLabel ?? e.label);
  const name = (id: string) => act.stations.find((s) => s.id === id)?.metaphorTitle ?? id;
  const title = edge?.label ?? station.metaphorTitle;
  return {
    ...step,
    scene: 'sequence',
    animation: {
      title,
      visual: 'network',
      beats: [
        {
          action: input.length > 1 ? 'merge' : 'receive',
          title: input.length ? before.map((e) => name(e.from)).join(separator) : steps[0].title,
          caption: input.join(separator) || steps[0].description,
          items: input.length ? input.slice(0, 3) : [steps[0].title],
        },
        {
          action: byIcon[station.icon],
          title: station.metaphorTitle,
          caption: station.summary,
          items: steps.slice(0, 3).map((s) => s.title),
        },
        {
          action: output.length > 1 ? 'split' : 'publish',
          title: output.length ? after.map((e) => name(e.to)).join(separator) : steps.at(-1)!.title,
          caption:
            output.join(separator) || station.detail.keyTakeaway || steps.at(-1)!.description,
          items: output.length ? output.slice(0, 3) : [steps.at(-1)!.title],
        },
      ],
    },
  };
}

export function withAutoScenes(spec: ExplainerSpec): ExplainerSpec {
  const lang = detectSpecLang(spec);
  return {
    ...spec,
    acts: spec.acts.map((act) => ({
      ...act,
      steps: act.steps.map((step) => sequenceFor(act, step, lang)),
    })),
  };
}
