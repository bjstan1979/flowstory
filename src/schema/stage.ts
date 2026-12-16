import { z } from 'zod';

export const ACCENT_COLORS = ['orange', 'teal', 'blue', 'purple', 'amber', 'rose'] as const;
export const GLYPHS = [
  'task',
  'lock',
  'open',
  'check',
  'alert',
  'user',
  'bot',
  'code',
  'send',
  'file',
  'clock',
  'search',
  'branch',
  'chat',
  'database',
  'gear',
] as const;
const color = z.enum(ACCENT_COLORS);
const at = z.number().int().min(0).max(1000);
const unit = z.number().min(0).max(1);
const x = z.number().min(0).max(600),
  y = z.number().min(0).max(336);
const id = z.string().trim().min(1);
const attributes = z.object({
  x,
  y,
  label: z.string().max(40),
  color,
  glyph: z.enum(GLYPHS),
  opacity: unit,
  scale: z.number().min(0.05).max(4),
  turn: z.number().min(-3600).max(3600),
  progress: unit,
});
const frame = attributes
  .partial()
  .extend({ at, ease: z.enum(['linear', 'smooth', 'hold']).optional() })
  .strict();
const object = attributes
  .partial()
  .extend({
    id,
    x,
    y,
    shape: z.enum(['card', 'meter', 'disc', 'text', 'box', 'diamond', 'polygon']),
    width: z.number().min(4).max(600).optional(),
    height: z.number().min(4).max(336).optional(),
    points: z
      .array(z.tuple([unit, unit]))
      .min(3)
      .max(64)
      .optional(),
    keys: z.array(frame).max(80).optional(),
  })
  .strict()
  .superRefine((o, ctx) => {
    if ((o.shape === 'polygon') !== !!o.points)
      ctx.addIssue({ code: 'custom', path: ['points'], message: '仅 polygon 需要提供归一化顶点' });
    o.keys?.forEach((key, i, keys) => {
      if (i && key.at <= keys[i - 1].at)
        ctx.addIssue({ code: 'custom', path: ['keys', i, 'at'], message: '关键帧时间必须递增' });
    });
  });
const link = z
  .object({
    from: id,
    to: id,
    start: at,
    end: at,
    color: color.optional(),
    via: z.tuple([x, y]).optional(),
    label: z.string().max(16).optional(),
  })
  .strict();
export const StageSchema = z
  .object({
    objects: z.array(object).min(1).max(64),
    links: z.array(link).max(96).optional(),
  })
  .strict()
  .superRefine(({ objects, links }, ctx) => {
    const ids = new Set<string>();
    objects.forEach(({ id }, i) => {
      if (ids.has(id))
        ctx.addIssue({ code: 'custom', path: ['objects', i, 'id'], message: '对象名称重复 ' + id });
      ids.add(id);
    });
    links?.forEach((l, i) => {
      for (const key of ['from', 'to'] as const)
        if (!ids.has(l[key]))
          ctx.addIssue({
            code: 'custom',
            path: ['links', i, key],
            message: '未找到对象 ' + l[key],
          });
      if (l.start >= l.end || l.from === l.to)
        ctx.addIssue({
          code: 'custom',
          path: ['links', i],
          message: '路径需连接两个不同对象且开始时间早于结束时间',
        });
    });
  });
export type Stage = z.infer<typeof StageSchema>;
type ObjectSpec = Stage['objects'][number];

// A key changes only the properties it names. Discrete values switch on arrival.
export function sampleObject(obj: ObjectSpec, time: number) {
  const state = {
    x: obj.x,
    y: obj.y,
    opacity: obj.opacity ?? 1,
    scale: obj.scale ?? 1,
    turn: obj.turn ?? 0,
    progress: obj.progress ?? 0,
    label: obj.label ?? '',
    color: obj.color ?? 'blue',
    glyph: obj.glyph,
  };
  const keys = obj.keys ?? [];
  for (const name of ['x', 'y', 'opacity', 'scale', 'turn', 'progress'] as const) {
    let start = 0;
    for (const key of keys) {
      const target = key[name];
      if (target === undefined) continue;
      if (key.at <= time) {
        state[name] = target;
        start = key.at;
        continue;
      }
      const u = Math.max(0, (time - start) / (key.at - start));
      const mix = key.ease === 'hold' ? 0 : key.ease === 'linear' ? u : u * u * (3 - 2 * u);
      state[name] += (target - state[name]) * mix;
      break;
    }
  }
  for (const k of keys) {
    if (k.at > time) break;
    state.label = k.label ?? state.label;
    state.color = k.color ?? state.color;
    state.glyph = k.glyph ?? state.glyph;
  }
  return state;
}

// The lesson fades to and from the map outside this interval.
export const stageTime = (progress: number) =>
  Math.max(0, Math.min(1000, Math.round(((progress - 0.1) / 0.79) * 1000)));
export const lessonProgress = (at: number) => 0.1 + (0.79 * at) / 1000;
