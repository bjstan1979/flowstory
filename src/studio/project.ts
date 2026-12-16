import { validationCopy } from '../shared/validationCopy';
import { copy, type Lang } from '../shared/language';
import { narrationJobs } from '../shared/narration';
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

export function actionNames(lang: Lang): Record<Action, string> {
  const tr = copy(lang);
  return {
    receive: tr('接收', 'Receive'),
    inspect: tr('检查', 'Inspect'),
    transform: tr('转换', 'Transform'),
    split: tr('分流', 'Split'),
    merge: tr('汇合', 'Merge'),
    rank: tr('评分', 'Rank'),
    store: tr('存储', 'Store'),
    retrieve: tr('读取', 'Retrieve'),
    publish: tr('展示', 'Publish'),
    retry: tr('重试', 'Retry'),
    reject: tr('拦截', 'Reject'),
  };
}
export interface Project {
  spec: ExplainerSpec;
  tracks: Record<string, { text: string; audio: string }>;
}
export type Selection = { a: number; s: number };
export function title(step: TourStepSpec, lang: Lang = 'zh') {
  const tr = copy(lang);
  const k = step.scene;
  if (!k) return step.highlightNote || step.packetText || step.narration.slice(0, 14);
  if (k === 'sequence') return step.animation?.title || tr('未命名动画', 'Untitled animation');
  if (k === 'arrange') return tr('全景排版', 'Map layout');
  if (k === 'routes') return tr('通道切换', 'Route switch');
  if (k === 'pack_html') return tr('打包厂 · 封装', 'Packer · Package');
  if (k === 'open_html') return tr('打包厂 · 输出', 'Packer · Export');
  return tr(LESSONS[k].title, LESSONS[k].en);
}

export function checked(input: unknown, lang: Lang = 'zh') {
  const tr = copy(lang);
  const result = validateExplainerSpec(input);
  if (!result.ok)
    throw Error(
      tr('剧本校验失败　', 'Story validation failed　') +
        result.errors[0].path +
        ' · ' +
        validationCopy(result.errors[0].message, lang),
    );
  return result.data;
}

export function importStory(text: string, lang: Lang = 'zh'): Project {
  const tr = copy(lang);
  // Only parse the data block. The uploaded page itself is never mounted or executed.
  const raw = text.trim();
  const source = raw.startsWith('<')
    ? raw.match(/<script id="flowstory-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1]
    : raw;
  if (!source)
    throw Error(
      tr(
        '找不到 FlowStory 剧本数据，请选择导出的网页或 JSON。',
        'No FlowStory data found. Choose an exported HTML or JSON file.',
      ),
    );
  const value = JSON.parse(source);
  const spec =
    value?.format === 'FlowStory-Director-1'
      ? compilePlan(value, undefined, lang)
      : checked(value?.spec ?? value, lang);
  const tracks: Project['tracks'] = {};
  for (const { key, text } of narrationJobs(spec)) {
    const audio = value.audioMap?.[key];
    if (typeof audio === 'string' && /^data:audio\/mpeg;base64,[A-Za-z0-9+/]+=*$/.test(audio)) {
      tracks[key] = { text, audio };
    }
  }
  return { spec, tracks };
}

export function bundleFor(doc: Project): ExplainerBundle {
  const { spec, tracks } = doc;
  const audioMap: Record<string, string> = {};
  for (const { key, text } of narrationJobs(spec)) {
    if (tracks[key]?.text === text) audioMap[key] = tracks[key].audio;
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
export function makeSequence(
  act: ActSpec,
  step: TourStepSpec,
  stationId: string,
  lang: Lang = 'zh',
) {
  step.focus = { type: 'station', stationId };
  delete step.scene;
  delete step.animation;
  const generated = sequenceFor(act, step, lang);
  if (generated.animation) generated.animation.direction = direct(generated.animation);
  Object.assign(step, generated);
}
export function addShot(act: ActSpec, s: number, lang: Lang = 'zh') {
  const [, after] = pairBounds(act, s);
  const station = sceneTarget(act, act.steps[s]) ?? act.stations[0];
  let id = 'shot-' + (act.steps.length + 1);
  while (act.steps.some((step) => step.id === id)) id += '-1';
  const step: TourStepSpec = {
    id,
    focus: { type: 'station', stationId: station.id },
    narration: station.summary,
  };
  makeSequence(act, step, station.id, lang);
  act.steps.splice(after, 0, step);
  return after;
}
