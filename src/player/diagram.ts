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

export function classifyDiagramNodes(act: ActSpec): Record<string, DiagramNodeMeta> {
  const inDeg = new Map<string, number>();
  const outDeg = new Map<string, number>();

  for (const st of act.stations) {
    inDeg.set(st.id, 0);
    outDeg.set(st.id, 0);
  }

  for (const edge of act.edges) {
    if (edge.from === edge.to) continue;
    outDeg.set(edge.from, (outDeg.get(edge.from) ?? 0) + 1);
    inDeg.set(edge.to, (inDeg.get(edge.to) ?? 0) + 1);
  }

  const singleStation = act.stations.length === 1;
  const result: Record<string, DiagramNodeMeta> = {};

  act.stations.forEach((station, idx) => {
    const order = idx + 1;
    if (singleStation) {
      result[station.id] = { kind: 'process', tag: '', width: 248, height: 118, order };
      return;
    }

    const incoming = inDeg.get(station.id) ?? 0;
    const outgoing = outDeg.get(station.id) ?? 0;

    if (incoming === 0) {
      result[station.id] = { kind: 'start', tag: '起点', width: 252, height: 112, order };
    } else if (outgoing === 0) {
      result[station.id] = { kind: 'end', tag: '产出', width: 252, height: 118, order };
    } else if (STORAGE_ICONS.has(station.icon)) {
      result[station.id] = { kind: 'storage', tag: '存储', width: 248, height: 132, order };
    } else if (outgoing >= 2 || DECISION_ICONS.has(station.icon)) {
      result[station.id] = {
        kind: 'decision',
        tag: outgoing >= 2 ? '分流' : '检查',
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
