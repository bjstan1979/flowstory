import type { ActSpec, MetaphorIconName } from '../schema/explainer';

export type DiagramNodeKind = 'start' | 'end' | 'decision' | 'storage' | 'process';

export interface DiagramNodeMeta {
  kind: DiagramNodeKind;
  tag: string;
  width: number;
  height: number;
  order: number;
}

const DECISION_ICONS = new Set<MetaphorIconName>([
  'security-gate',
  'filter',
  'sorting-desk',
  'switchboard',
  'shield',
]);

const STORAGE_ICONS = new Set<MetaphorIconName>(['warehouse', 'book']);

export function classifyDiagramNodes(
  act: ActSpec,
  lang: 'en' | 'zh' = 'zh',
): Record<string, DiagramNodeMeta> {
  const tags =
    lang === 'en'
      ? { start: 'Start', end: 'Output', storage: 'Store', branch: 'Branch', check: 'Check' }
      : { start: '起点', end: '产出', storage: '存储', branch: '分流', check: '检查' };
  const inDeg = new Map<string, number>();
  const targets = new Map<string, Set<string>>();

  for (const st of act.stations) {
    inDeg.set(st.id, 0);
    targets.set(st.id, new Set());
  }

  for (const edge of act.edges) {
    if (edge.from === edge.to) continue;
    targets.get(edge.from)?.add(edge.to);
    inDeg.set(edge.to, (inDeg.get(edge.to) ?? 0) + 1);
  }

  const result: Record<string, DiagramNodeMeta> = {};

  act.stations.forEach((station, idx) => {
    const order = idx + 1;
    // Start, branch and output describe a process. They would mislead on a dependency graph.
    if (act.relation === 'dependency') {
      result[station.id] = { kind: 'process', tag: '', width: 248, height: 118, order };
      return;
    }
    const incoming = inDeg.get(station.id) ?? 0;
    const outgoing = targets.get(station.id)?.size ?? 0;
    if (!incoming && !outgoing) {
      result[station.id] = { kind: 'process', tag: '', width: 248, height: 118, order };
      return;
    }

    if (incoming === 0) {
      result[station.id] = { kind: 'start', tag: tags.start, width: 252, height: 112, order };
    } else if (outgoing === 0) {
      result[station.id] = { kind: 'end', tag: tags.end, width: 252, height: 118, order };
    } else if (STORAGE_ICONS.has(station.icon)) {
      result[station.id] = { kind: 'storage', tag: tags.storage, width: 248, height: 132, order };
    } else if (outgoing >= 2 || DECISION_ICONS.has(station.icon)) {
      result[station.id] = {
        kind: 'decision',
        tag: outgoing >= 2 ? tags.branch : tags.check,
        width: 258,
        height: 126,
        order,
      };
    } else {
      result[station.id] = { kind: 'process', tag: '', width: 248, height: 118, order };
    }
  });

  return result;
}
