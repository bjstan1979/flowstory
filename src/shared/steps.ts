import type { ActSpec, SourceRef, TourStepSpec } from '../schema/explainer';
import { LESSONS } from '../schema/lessons';
import { copy, type Lang } from './language';

export function stepTitle(step: TourStepSpec, lang: Lang = 'zh') {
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

/** The heading a reader sees in the outline, the presenter window and the handout. */
export function shotTitle(act: ActSpec, step: TourStepSpec, lang: Lang = 'zh') {
  const tr = copy(lang);
  if (step.focus.type === 'overview') return tr('全景', 'Full map');
  const edge = act.edges.find((e) => e.id === step.focus.edgeId);
  if (edge && (act.relation === 'dependency' || !step.scene)) {
    const name = (id: string) => act.stations.find((s) => s.id === id)?.metaphorTitle ?? id;
    return name(edge.from) + ' → ' + name(edge.to);
  }
  const station = act.stations.find((s) => s.id === step.focus.stationId);
  return step.scene ? stepTitle(step, lang) : (station?.metaphorTitle ?? stepTitle(step, lang));
}

export const actTitle = (title: string) =>
  title.replace(/^(?:第\d+幕|Act\s*\d+)[：:\-·]\s*/i, '');

export const refText = (ref: SourceRef) =>
  ref.file + (ref.symbol ? ' · ' + ref.symbol : '') + (ref.lines ? ' · L' + ref.lines : '');

/** Source behind one shot: its link if it follows one, otherwise its station. */
export function shotRefs(act: ActSpec, step: TourStepSpec): SourceRef[] {
  const edge = act.edges.find((e) => e.id === step.focus.edgeId);
  if (edge?.sourceRefs?.length) return edge.sourceRefs;
  const id = step.focus.stationId ?? edge?.to;
  return act.stations.find((s) => s.id === id)?.sourceRefs ?? [];
}

/** `#act/step`, so that a link opens one shot. */
export const shotHash = (act: ActSpec, step: TourStepSpec) =>
  '#' + encodeURIComponent(act.id) + '/' + encodeURIComponent(step.id);

export function findShot(acts: ActSpec[], hash: string) {
  const [a, s, extra] = hash.replace(/^#/, '').split('/');
  if (!a || !s || extra !== undefined) return null;
  try {
    const act = acts.findIndex((x) => x.id === decodeURIComponent(a));
    const step = act < 0 ? -1 : acts[act].steps.findIndex((x) => x.id === decodeURIComponent(s));
    return step < 0 ? null : { act, step };
  } catch {
    return null;
  }
}

export type SearchHit =
  | { kind: 'shot'; act: number; step: number; title: string; text: string }
  | { kind: 'station'; act: number; id: string; title: string; text: string };

/** Every word must appear. Names rank above body text, and body text above source paths. */
export function searchStory(acts: ActSpec[], query: string, lang: Lang = 'zh'): SearchHit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: { hit: SearchHit; rank: number }[] = [];
  const add = (hit: SearchHit, body: string, source: string) => {
    const name = hit.title.toLowerCase();
    const all = (name + '\n' + body + '\n' + source).toLowerCase();
    if (!words.every((w) => all.includes(w))) return;
    const text = (name + '\n' + body).toLowerCase();
    const rank = words.every((w) => name.includes(w)) ? 0 : words.every((w) => text.includes(w)) ? 1 : 2;
    // If the visible text does not contain the word, show the line that does.
    const visible = (name + '\n' + hit.text).toLowerCase();
    const line =
      !words.every((w) => visible.includes(w)) &&
      (rank === 2 ? source : body)
        .split('\n')
        .find((l) => words.some((w) => !visible.includes(w) && l.toLowerCase().includes(w)));
    hits.push({ hit: line ? { ...hit, text: line } : hit, rank });
  };
  acts.forEach((act, a) => {
    act.stations.forEach((st) =>
      add(
        { kind: 'station', act: a, id: st.id, title: st.metaphorTitle, text: st.summary },
        [st.roleBadge, st.summary, st.detail.analogy, st.detail.keyTakeaway, ...st.detail.internalSteps.flatMap((i) => [i.title, i.description])].join('\n'),
        (st.sourceRefs ?? []).map(refText).join('\n'),
      ),
    );
    act.steps.forEach((step, s) =>
      add(
        { kind: 'shot', act: a, step: s, title: shotTitle(act, step, lang), text: step.narration },
        [step.narration, step.highlightNote, ...(step.animation?.beats.flatMap((b) => [b.title, b.caption, ...b.items]) ?? [])].join('\n'),
        shotRefs(act, step).map(refText).join('\n'),
      ),
    );
  });
  return hits.sort((x, y) => x.rank - y.rank).map((x) => x.hit);
}
