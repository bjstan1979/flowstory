import { ACCENT_COLORS, StageSchema } from './stage';
import { ACTIONS } from './actions';
import { LESSONS, type Lesson } from './lessons';
import { z } from 'zod';

export const METAPHOR_ICONS = [
  'security-gate',
  'sorting-desk',
  'warehouse',
  'brain',
  'mailroom',
  'filter',
  'assembly-line',
  'clock',
  'bell',
  'megaphone',
  'book',
  'shield',
  'key',
  'truck',
  'switchboard',
  'compass',
] as const;

export type MetaphorIconName = (typeof METAPHOR_ICONS)[number];

export { ACCENT_COLORS };

export type AccentColor = (typeof ACCENT_COLORS)[number];

export const SourceRefSchema = z.object({
  file: z.string().min(1),
  symbol: z.string().min(1).optional(),
  lines: z.string().min(1).optional(),
  note: z.string().min(1).optional(),
  // Explicitly authored only; never read arbitrary repository files into an export.
  excerpt: z
    .object({
      revision: z.string().trim().min(1).max(120),
      code: z
        .string()
        .max(6000)
        .refine((value) => value.trim().length > 0, 'Excerpt must contain code'),
      attribution: z.string().min(1).max(4000).optional(),
    })
    .optional(),
});

export const InternalStepSchema = z.object({
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
});

export const StationDetailSchema = z.object({
  analogy: z.string().min(1),
  internalSteps: z.array(InternalStepSchema).min(1),
  keyTakeaway: z.string().trim().min(1).optional(),
});

export const StationSchema = z.object({
  id: z.string().min(1),
  metaphorTitle: z.string().trim().min(1),
  roleBadge: z.string().trim().min(1),
  icon: z.enum(METAPHOR_ICONS),
  color: z.enum(ACCENT_COLORS),
  summary: z.string().trim().min(1),
  laneId: z.string().min(1).optional(),
  detail: StationDetailSchema,
  sourceRefs: z.array(SourceRefSchema).optional(),
});

export const EdgeSchema = z.object({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().trim().min(1),
  packetLabel: z.string().trim().min(1).optional(),
  kind: z.enum(['normal', 'fallback', 'async']).default('normal'),
  sourceRefs: z.array(SourceRefSchema).optional(),
});

export const LaneSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  color: z.enum(ACCENT_COLORS),
});

export const StepFocusSchema = z.object({
  type: z.enum(['overview', 'station', 'edge', 'zoom_station']),
  stationId: z.string().min(1).optional(),
  edgeId: z.string().min(1).optional(),
});

const label = z.string().trim().min(1);
const BeatSchema = z.object({
  action: z.enum(ACTIONS),
  title: label,
  caption: label,
  items: z.array(label).min(1).max(3),
});
const PositionSchema = z.object({
  x: z.number().min(105).max(795),
  y: z.number().min(98).max(248),
});
const size = z.number().min(0.25).max(1);
const ActorSchema = PositionSchema.extend({
  size: size.optional(),
  keys: z
    .array(PositionSchema.extend({ at: z.number().int().min(0).max(1000), size }))
    .refine((keys) => keys.every((k, i) => i === 0 || keys[i - 1].at < k.at), '关键帧时间必须递增')
    .optional(),
  icon: z.enum(METAPHOR_ICONS),
  color: z.enum(ACCENT_COLORS),
});
export const DirectionSchema = z.object({
  camera: z.enum(['wide', 'follow', 'push', 'pull']),
  zoom: z.number().min(1).max(2),
  layers: z.array(ActorSchema.extend({ name: label })).optional(),
  actors: z.tuple([ActorSchema, ActorSchema, ActorSchema]),
});
export type Direction = z.infer<typeof DirectionSchema>;
export const VISUALS = [
  'network',
  'compose',
  'divide',
  'dependency',
  'parallel',
  'collect',
  'dialogue',
  'approval',
  'monitor',
  'review',
  'release',
  'bot',
  'remote',
  'notify',
  'schedule',
  'manual',
] as const;

export const AnimationSchema = z.object({
  stage: StageSchema.optional(),
  visual: z.enum(VISUALS).optional(),
  title: label,
  direction: DirectionSchema.optional(),
  beats: z.tuple([BeatSchema, BeatSchema, BeatSchema]),
});
export type AnimationSpec = z.infer<typeof AnimationSchema>;
export const TourStepSchema = z.object({
  id: z.string().min(1).refine((id) => !id.includes(':'), 'ID cannot contain ":"'),
  narration: z.string().min(1),
  focus: StepFocusSchema,
  scene: z
    .enum([
      'sequence',
      'pack_html',
      'open_html',
      'arrange',
      'routes',
      ...(Object.keys(LESSONS) as Lesson[]),
    ])
    .optional(),
  animation: AnimationSchema.optional(),
  packetText: z.string().min(1).optional(),
  highlightNote: z.string().min(1).optional(),
  // Speaker notes. Shown only in the speaker window, but stored in the exported file like any text.
  notes: z.string().max(4000).optional(),
});

export const ActSchema = z.object({
  id: z.string().min(1).refine((id) => !id.includes(':'), 'ID cannot contain ":"'),
  title: z.string().min(1),
  subtitle: z.string().min(1),
  summary: z.string().min(1),
  // 'dependency' arrows point from the user to what it uses, instead of along a process.
  relation: z.enum(['flow', 'dependency']).optional(),
  lanes: z.array(LaneSchema).optional(),
  stations: z.array(StationSchema).min(1),
  edges: z.array(EdgeSchema),
  steps: z.array(TourStepSchema).min(1),
});

export const ProjectMetaSchema = z.object({
  title: z.string().min(1),
  tagline: z.string().min(1),
  audience: z.string().min(1),
  summary: z.string().min(1),
  voice: z.string().min(1).optional(),
  lang: z.enum(['en', 'zh']).optional(),
});

export const GuideSchema = z.object({
  question: label,
  situation: label,
  steps: z
    .array(
      z.object({
        actId: label,
        stationId: label,
        title: label,
        before: label,
        after: label,
        why: label,
      }),
    )
    .min(1)
    .max(5),
  quiz: z.object({
    question: label,
    choices: z.tuple([label, label]),
    correct: z.union([z.literal(0), z.literal(1)]),
    explanation: label,
  }),
  takeaway: label,
});
export const ExplainerSpecSchema = z.object({
  guide: GuideSchema.optional(),
  version: z.literal('1.0'),
  project: ProjectMetaSchema,
  overview: z
    .object({
      headline: z.string().min(1),
      description: z.string().min(1),
      stages: z
        .array(
          z.object({
            actId: z.string().min(1),
            stationId: z.string().min(1),
            title: z.string().min(1),
            caption: z.string().min(1),
          }),
        )
        .min(1)
        .max(5),
    })
    .optional(),
  acts: z.array(ActSchema).min(1),
});

export type SourceRef = z.infer<typeof SourceRefSchema>;
export type InternalStep = z.infer<typeof InternalStepSchema>;
export type StationDetail = z.infer<typeof StationDetailSchema>;
export type StationSpec = z.infer<typeof StationSchema>;
export type EdgeSpec = z.infer<typeof EdgeSchema>;
export type LaneSpec = z.infer<typeof LaneSchema>;
export type StepFocus = z.infer<typeof StepFocusSchema>;
export type TourStepSpec = z.infer<typeof TourStepSchema>;
export type ActSpec = z.infer<typeof ActSchema>;
export type ProjectMeta = z.infer<typeof ProjectMetaSchema>;
export type ExplainerSpec = z.infer<typeof ExplainerSpecSchema>;

export interface ExplainerBundle {
  spec: ExplainerSpec;
  audioMap: Record<string, string>;
  meta: {
    generatedAt: string;
    voice?: string;
    hasAudio: boolean;
  };
}

export interface ValidationIssue {
  path: string;
  message: string;
}

export type ValidationResult =
  { ok: true; data: ExplainerSpec } | { ok: false; errors: ValidationIssue[] };

function checkUniqueIds(
  items: Array<{ id: string }>,
  basePath: string,
  label: string,
  errors: ValidationIssue[],
): Set<string> {
  const seen = new Set<string>();
  items.forEach((item, index) => {
    if (seen.has(item.id)) {
      errors.push({
        path: `${basePath}[${index}].id`,
        message: `Duplicate ${label} id "${item.id}"`,
      });
    } else {
      seen.add(item.id);
    }
  });
  return seen;
}

export function validateExplainerSpec(input: unknown): ValidationResult {
  const parsed = ExplainerSpecSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.length > 0 ? issue.path.join('.') : '<root>',
        message: issue.message,
      })),
    };
  }

  const spec = parsed.data;
  const errors: ValidationIssue[] = [];

  checkUniqueIds(spec.acts, 'acts', 'act', errors);

  spec.acts.forEach((act, actIdx) => {
    const actPath = `acts[${actIdx}]`;
    const laneIds = act.lanes
      ? checkUniqueIds(act.lanes, `${actPath}.lanes`, 'lane', errors)
      : new Set<string>();
    const stationIds = checkUniqueIds(act.stations, `${actPath}.stations`, 'station', errors);
    const edgeIds = checkUniqueIds(act.edges, `${actPath}.edges`, 'edge', errors);
    checkUniqueIds(act.steps, `${actPath}.steps`, 'step', errors);

    act.stations.forEach((station, stationIdx) => {
      if (station.laneId && !laneIds.has(station.laneId)) {
        errors.push({
          path: `${actPath}.stations[${stationIdx}].laneId`,
          message: `Station "${station.id}" references unknown lane "${station.laneId}"`,
        });
      }
    });

    act.edges.forEach((edge, edgeIdx) => {
      if (!stationIds.has(edge.from)) {
        errors.push({
          path: `${actPath}.edges[${edgeIdx}].from`,
          message: `Edge "${edge.id}" references unknown source station "${edge.from}"`,
        });
      }
      if (!stationIds.has(edge.to)) {
        errors.push({
          path: `${actPath}.edges[${edgeIdx}].to`,
          message: `Edge "${edge.id}" references unknown target station "${edge.to}"`,
        });
      }
    });

    act.steps.forEach((step, stepIdx) => {
      const focusPath = `${actPath}.steps[${stepIdx}].focus`;
      const { type, stationId, edgeId } = step.focus;
      if ((step.scene === 'sequence') !== !!step.animation)
        errors.push({
          path: `${actPath}.steps[${stepIdx}].animation`,
          message: 'A sequence scene and its animation must be provided together.',
        });
      if (step.animation?.stage && (step.animation.visual || step.animation.direction))
        errors.push({ path: focusPath.replace(/focus$/, 'animation.stage'), message:'自定义舞台不能同时指定 visual 或 direction' });
      if (step.scene === 'sequence') {
        if (type === 'overview')
          errors.push({ path: focusPath, message: 'A sequence needs a station or edge target.' });
      } else if (step.scene && step.scene !== 'pack_html' && step.scene !== 'open_html') {
        const expected =
          step.scene === 'arrange' || step.scene === 'routes'
            ? 'overview'
            : LESSONS[step.scene].focus;
        if (type !== expected)
          errors.push({
            path: `${actPath}.steps[${stepIdx}].scene`,
            message: `${step.scene} requires ${expected} focus`,
          });
      } else if (step.scene) {
        const previous = act.steps[stepIdx - 1];
        const valid =
          step.scene === 'pack_html'
            ? type === 'zoom_station' && act.steps[stepIdx + 1]?.scene === 'open_html'
            : type === 'edge' &&
              previous?.scene === 'pack_html' &&
              act.edges.some(
                (edge) => edge.id === edgeId && edge.from === previous.focus.stationId,
              );
        if (!valid)
          errors.push({
            path: `${actPath}.steps[${stepIdx}].scene`,
            message: 'Pair a pack_html zoom_station with an open_html edge from that station.',
          });
      }

      if (type === 'station' || type === 'zoom_station') {
        if (!stationId) {
          errors.push({
            path: `${focusPath}.stationId`,
            message: `Step "${step.id}" with focus "${type}" requires stationId`,
          });
        } else if (!stationIds.has(stationId)) {
          errors.push({
            path: `${focusPath}.stationId`,
            message: `Step "${step.id}" references unknown station "${stationId}"`,
          });
        }
      } else if (type === 'edge') {
        if (!edgeId) {
          errors.push({
            path: `${focusPath}.edgeId`,
            message: `Step "${step.id}" with focus "edge" requires edgeId`,
          });
        } else if (!edgeIds.has(edgeId)) {
          errors.push({
            path: `${focusPath}.edgeId`,
            message: `Step "${step.id}" references unknown edge "${edgeId}"`,
          });
        }
      }
    });
  });

  spec.overview?.stages.forEach(({ actId, stationId }, i) => {
    const act = spec.acts.find((a) => a.id === actId);
    if (!act || !act.stations.some((st) => st.id === stationId)) {
      errors.push({
        path: `overview.stages[${i}].${act ? 'stationId' : 'actId'}`,
        message: `Unknown overview target "${actId}/${stationId}"`,
      });
    }
  });

  spec.guide?.steps.forEach(({ actId, stationId }, i) => {
    if (!spec.acts.find((a) => a.id === actId)?.stations.some((s) => s.id === stationId)) {
      errors.push({
        path: 'guide.steps[' + i + ']',
        message: '找不到站点 ' + actId + '/' + stationId,
      });
    }
  });
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, data: spec };
}
