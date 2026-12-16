import type { ActSpec } from './explainer';
export const LESSONS = {
  translate: { title: '源码翻译', focus: 'edge' },
  validate: { title: '剧本安检', focus: 'edge' },
  narrate: { title: '配音缓存', focus: 'station' },
  sync: { title: '声画同步', focus: 'edge' },
  timing: { title: '字幕计时', focus: 'edge' },
  trace: { title: '源码透视', focus: 'zoom_station' },
} as const;
export type Lesson = keyof typeof LESSONS;

// Prefer an explicit focus, then an incoming demonstration, then an outgoing one.
export function sceneForStation(act: ActSpec, id: string) {
  const index = act.steps.findIndex((s) => s.scene && s.focus.stationId === id);
  if (index >= 0) return index;
  for (const direction of ['to', 'from'] as const) {
    const edgeIndex = act.steps.findIndex(
      (s) => s.scene && act.edges.some((e) => e.id === s.focus.edgeId && e[direction] === id),
    );
    if (edgeIndex >= 0) return act.steps[edgeIndex].scene === 'open_html' ? edgeIndex - 1 : edgeIndex;
  }
  return act.steps.findIndex((s) => s.scene === 'arrange' || s.scene === 'routes');
}
