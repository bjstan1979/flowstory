import type { AnimationSpec, Direction, StationSpec } from './explainer';
import type { Action } from './actions';
const symbols: Record<Action, StationSpec['icon']> = {
  receive: 'mailroom',
  inspect: 'security-gate',
  retrieve: 'key',
  store: 'warehouse',
  transform: 'brain',
  merge: 'assembly-line',
  split: 'sorting-desk',
  rank: 'switchboard',
  publish: 'book',
  retry: 'clock',
  reject: 'shield',
};
export function direct(anim: AnimationSpec): Direction {
  const actor = (i: number, x: number, y: number, color: StationSpec['color']) => ({
    icon: symbols[anim.beats[i].action],
    color,
    x,
    y,
  });
  return {
    camera: 'follow',
    zoom: 1.45,
    actors: [actor(0, 155, 205, 'blue'), actor(1, 450, 118, 'orange'), actor(2, 745, 205, 'teal')],
  };
}
