import { compilePlan } from '../shared/director';
import { direct } from '../schema/direction';
import {
  validateExplainerSpec,
  type ExplainerBundle,
  type ExplainerSpec,
  type ActSpec,
  type TourStepSpec,
} from '../schema/explainer';
import { LESSONS } from '../schema/lessons';
import { sequenceFor, type Action } from '../schema/actions';

export const names: Record<Action, string> = {
  receive: '接收',
  inspect: '检查',
  transform: '转换',
  split: '分流',
  merge: '汇合',
  rank: '评分',
  store: '存储',
  retrieve: '读取',
  publish: '展示',
  retry: '重试',
  reject: '拦截',
};
export interface Project {
  spec: ExplainerSpec;
  tracks: Record<string, { text: string; audio: string }>;
}
export type Selection = { a: number; s: number };
export function title(step: TourStepSpec) {
  const k = step.scene;
  if (!k) return step.highlightNote || step.packetText || step.narration.slice(0, 14);
  if (k === 'sequence') return step.animation?.title || '未命名动画';
  if (k === 'arrange') return '全景排版';
  if (k === 'routes') return '通道切换';
  if (k === 'pack_html') return '打包厂 · 封装';
  if (k === 'open_html') return '打包厂 · 输出';
  return LESSONS[k].title;
}

export function checked(input: unknown) {
  const result = validateExplainerSpec(input);
  if (!result.ok)
    throw Error('剧本校验失败　' + result.errors[0].path + ' · ' + result.errors[0].message);
  return result.data;
}

export function importStory(text: string): Project {
  // Only parse the data block. The uploaded page itself is never mounted or executed.
  const raw = text.trim();
  const source = raw.startsWith('<')
    ? raw.match(/<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1]
    : raw;
  if (!source) throw Error('找不到 FlowStory 剧本数据，请选择导出的网页或 JSON。');
  const value = JSON.parse(source);
  const spec =
    value?.format === 'FlowStory-Director-1' ? compilePlan(value) : checked(value?.spec ?? value);
  const tracks: Project['tracks'] = {};
  for (const act of spec.acts)
    for (const step of act.steps) {
      const key = act.id + ':' + step.id;
      const audio = value.audioMap?.[key];
      if (typeof audio === 'string' && /^data:audio\/mpeg;base64,[A-Za-z0-9+/]+=*$/.test(audio)) {
        tracks[key] = { text: step.narration, audio };
      }
    }
  return { spec, tracks };
}

export function bundleFor(doc: Project): ExplainerBundle {
  const { spec, tracks } = doc;
  const audioMap: Record<string, string> = {};
  for (const act of spec.acts)
    for (const step of act.steps) {
      const key = act.id + ':' + step.id;
      if (tracks[key]?.text === step.narration) audioMap[key] = tracks[key].audio;
    }
  return {
    spec,
    audioMap,
    meta: {
      generatedAt: new Date().toISOString(),
      hasAudio: !!Object.keys(audioMap).length,
      voice: spec.project.voice,
    },
  };
}

export function pairBounds(act: ActSpec, s: number) {
  const start = s - Number(act.steps[s].scene === 'open_html');
  return [start, start + (act.steps[start].scene === 'pack_html' ? 2 : 1)] as const;
}
export function reorder(act: ActSpec, s: number, delta: number) {
  const [start, end] = pairBounds(act, s);
  const neighbor = delta < 0 ? start - 1 : end;
  if (neighbor < 0 || neighbor >= act.steps.length) return s;
  const [left, right] = pairBounds(act, neighbor);
  const target = delta < 0 ? left : right - (end - start);
  const block = act.steps.splice(start, end - start);
  act.steps.splice(target, 0, ...block);
  return target + s - start;
}
export function sceneTarget(act: ActSpec, step: TourStepSpec) {
  const { type, stationId, edgeId } = step.focus;
  const id = type === 'edge' ? act.edges.find((e) => e.id === edgeId)?.to : stationId;
  return act.stations.find((s) => s.id === id);
}
export function makeSequence(act: ActSpec, step: TourStepSpec, stationId: string) {
  step.focus = { type: 'station', stationId };
  delete step.scene;
  delete step.animation;
  const generated = sequenceFor(act, step);
  if (generated.animation) generated.animation.direction = direct(generated.animation);
  Object.assign(step, generated);
}
export function addShot(act: ActSpec, s: number) {
  const [, after] = pairBounds(act, s);
  const station = sceneTarget(act, act.steps[s]) ?? act.stations[0];
  let id = 'shot-' + (act.steps.length + 1);
  while (act.steps.some((step) => step.id === id)) id += '-1';
  const step: TourStepSpec = {
    id,
    focus: { type: 'station', stationId: station.id },
    narration: station.summary,
  };
  makeSequence(act, step, station.id);
  act.steps.splice(after, 0, step);
  return after;
}
