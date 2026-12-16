import type { Direction } from './explainer';
export type Actor = Direction['actors'][number];
export type Pose = { x: number; y: number; size: number };
export function pose(actor: Actor, time: number): Pose {
  const initial = { x: actor.x, y: actor.y, size: actor.size ?? 1 };
  const keys = actor.keys;
  if (!keys?.length) return initial;
  const clamped = Math.max(0, time);
  const right = keys.findIndex((k) => k.at >= clamped);
  if (right === -1) return keys[keys.length - 1];
  const b = keys[right];
  if (b.at === clamped) return b;
  const a = right ? keys[right - 1] : { ...initial, at: 0 };
  const t = (clamped - a.at) / (b.at - a.at);
  const u = t * t * (3 - 2 * t);
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, size: a.size + (b.size - a.size) * u };
}
export function keyAt(actor: Actor, at: number, patch: Partial<Pose> = {}) {
  const { x, y, size } = pose(actor, at);
  actor.keys = [...(actor.keys ?? []).filter((k) => k.at !== at), { at, x, y, size, ...patch }].sort(
    (a, b) => a.at - b.at,
  );
}
