import dagre from '@dagrejs/dagre';
import type { ActSpec, EdgeSpec, LaneSpec, StationSpec } from '../schema/explainer';
import { classifyDiagramNodes, type DiagramNodeMeta } from './diagram';

export const STATION_WIDTH = 240;
export const STATION_HEIGHT = 118;

export interface PositionedStation {
  station: StationSpec;
  x: number; // top-left x
  y: number; // top-left y
  cx: number; // center x
  cy: number; // center y
  width: number;
  height: number;
  diagramMeta?: DiagramNodeMeta;
}

export interface PositionedEdge {
  edge: EdgeSpec;
  points: Array<{ x: number; y: number }>;
  pathD: string;
  labelX: number;
  labelY: number;
}

export interface PositionedLane {
  lane: LaneSpec;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ActLayout {
  width: number;
  height: number;
  stations: PositionedStation[];
  stationMap: Record<string, PositionedStation>;
  edges: PositionedEdge[];
  edgeMap: Record<string, PositionedEdge>;
  lanes: PositionedLane[];
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  if (points.length === 2) {
    const [p0, p1] = points;
    const dx = (p1.x - p0.x) * 0.5;
    return `M ${p0.x} ${p0.y} C ${p0.x + dx} ${p0.y}, ${p1.x - dx} ${p1.y}, ${p1.x} ${p1.y}`;
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = (curr.x + next.x) / 2;
    const midY = (curr.y + next.y) / 2;
    d += ` Q ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function getMidPoint(points: Array<{ x: number; y: number }>): { x: number; y: number } {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];
  const midIdx = Math.floor(points.length / 2);
  if (points.length % 2 === 1) {
    return points[midIdx];
  }
  const a = points[midIdx - 1];
  const b = points[midIdx];
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function clipPointToEllipse(
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  rx: number,
  ry: number,
): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  const norm = Math.hypot(dx / rx, dy / ry);
  if (norm < 1e-4) return { x: cx, y: cy };
  return { x: cx + dx / norm, y: cy + dy / norm };
}

export const diagramLabelWidth = (label: string) =>
  Math.min(164, Math.max(60, Array.from(label).length * 13 + 24));
export function computeActLayout(
  act: ActSpec,
  mode: 'diagram' | 'vertical' | 'scene' | 'portrait' = 'diagram',
  lang: 'en' | 'zh' = 'zh',
): ActLayout {
  const scene = mode === 'portrait' || mode === 'scene';
  const portrait = mode === 'portrait' || mode === 'vertical';
  const diagramMap = !scene ? classifyDiagramNodes(act, lang) : null;
  const nodeW = scene ? 220 : STATION_WIDTH;
  const nodeH = portrait ? 136 : scene ? 216 : STATION_HEIGHT;
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({
    rankdir: portrait ? 'TB' : 'LR',
    nodesep: scene ? 48 : 82,
    ranksep: scene ? (portrait ? 28 : 118) : 64,
    edgesep: scene ? 42 : 46,
    marginx: scene ? 34 : 84,
    marginy: scene ? 34 : 88,
  });
  g.setDefaultEdgeLabel(() => ({}));

  for (const station of act.stations) {
    const meta = diagramMap?.[station.id];
    g.setNode(station.id, {
      width: meta ? meta.width : nodeW,
      height: meta ? meta.height : nodeH,
    });
  }

  for (const edge of act.edges) {
    const width = diagramLabelWidth(edge.label);
    const labelBox = scene ? {} : { width, height: 56, labelpos: 'c' };
    g.setEdge(edge.from, edge.to, { label: edge.label, ...labelBox }, edge.id);
  }

  dagre.layout(g);

  const staggerOffset = new Map<string, { dx: number; dy: number }>();
  // Stagger single stations to create a winding route between branch points.
  if (scene) {
    const rank = portrait ? 'y' : 'x';
    const cross = portrait ? 'x' : 'y';
    const nodes = act.stations
      .map((st) => ({ id: st.id, node: g.node(st.id) }))
      .filter(({ node }) => node && Number.isFinite(node.x) && Number.isFinite(node.y));
    const ranks = [...new Set(nodes.map(({ node }) => node[rank]))].sort((a, b) => a - b);
    const counts = new Map<number, number>();
    for (const { node } of nodes) counts.set(node[rank], (counts.get(node[rank]) ?? 0) + 1);
    const shifted = new Set(ranks.filter((r, i) => i % 2 && counts.get(r) === 1));
    const branched = [...counts.values()].some((count) => count > 1);
    for (const { id, node } of nodes) {
      const before = node[cross];
      if (portrait && branched && counts.get(node[rank]) === 1 && !shifted.has(node[rank]))
        node[cross] = Math.max(nodeW / 2 + 22, node[cross] - 105);
      if (shifted.has(node[rank])) {
        node[cross] += portrait ? (branched ? 110 : 200) : 94;
      }
      const delta = node[cross] - before;
      if (delta !== 0) {
        staggerOffset.set(id, portrait ? { dx: delta, dy: 0 } : { dx: 0, dy: delta });
      }
    }
  }

  const stations: PositionedStation[] = [];
  const stationMap: Record<string, PositionedStation> = {};

  let maxX = 0;
  let maxY = 0;

  for (const station of act.stations) {
    const node = g.node(station.id);
    const meta = diagramMap?.[station.id];
    const width = meta ? meta.width : nodeW;
    const height = meta ? meta.height : nodeH;
    const cx = Number.isFinite(node?.x) ? node.x : 180;
    const cy = Number.isFinite(node?.y) ? node.y : 160;
    const x = cx - width / 2;
    const y = cy - height / 2;
    const positioned: PositionedStation = {
      station,
      x,
      y,
      cx,
      cy,
      width,
      height,
      diagramMeta: meta,
    };
    stations.push(positioned);
    stationMap[station.id] = positioned;
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }

  const edges: PositionedEdge[] = [];
  const edgeMap: Record<string, PositionedEdge> = {};

  for (const edge of act.edges) {
    const layoutEdge = g.edge({ v: edge.from, w: edge.to, name: edge.id });
    const rawPoints: Array<{ x: number; y: number }> =
      layoutEdge?.points && layoutEdge.points.length >= 2
        ? layoutEdge.points
        : [
            {
              x: (stationMap[edge.from]?.cx ?? 0) + nodeW / 2,
              y: stationMap[edge.from]?.cy ?? 0,
            },
            {
              x: (stationMap[edge.to]?.cx ?? 200) - nodeW / 2,
              y: stationMap[edge.to]?.cy ?? 0,
            },
          ];

    if (scene && edge.from === edge.to) {
      const off = staggerOffset.get(edge.from);
      if (off) {
        for (const pt of rawPoints) {
          pt.x += off.dx;
          pt.y += off.dy;
        }
      }
    } else if (scene && edge.from !== edge.to) {
      const a = stationMap[edge.from],
        b = stationMap[edge.to];
      if (a && b) {
        // Anchor scene edges to the visual perimeter of each isometric icon so lines never pass under icons.
        const aCy = portrait ? a.cy - 10 : a.y + 72;
        const bCy = portrait ? b.cy - 10 : b.y + 72;
        const rx = portrait ? 52 : 90;
        const ry = portrait ? 44 : 62;
        const isBackEdge = !portrait && a.cx > b.cx + 40;

        if (isBackEdge) {
          const belowY = Math.max(...stations.map((s) => s.y + s.height)) + 34;
          const startPt = { x: a.cx, y: a.y + a.height + 6 };
          const endPt = { x: b.cx, y: b.y + b.height + 6 };
          const ctrlA = { x: a.cx - 24, y: belowY };
          const ctrlB = { x: b.cx + 24, y: belowY };
          rawPoints.splice(0, rawPoints.length, startPt, ctrlA, ctrlB, endPt);
        } else {
          const route = rawPoints.length > 3 ? rawPoints.slice(1, -1) : [];
          const firstTarget = route[0] ?? { x: b.cx, y: bCy };
          const lastSource = route[route.length - 1] ?? { x: a.cx, y: aCy };
          const startPt = clipPointToEllipse(a.cx, aCy, firstTarget.x, firstTarget.y, rx, ry);
          const endPt = clipPointToEllipse(b.cx, bCy, lastSource.x, lastSource.y, rx, ry);
          rawPoints.splice(0, rawPoints.length, startPt, ...route, endPt);
        }
      }
    }
    for (const pt of rawPoints) {
      maxX = Math.max(maxX, pt.x);
      maxY = Math.max(maxY, pt.y);
    }

    const mid = getMidPoint(rawPoints);
    const positionedEdge: PositionedEdge = {
      edge,
      points: rawPoints,
      pathD: buildSmoothPath(rawPoints),
      labelX: scene ? mid.x : (layoutEdge?.x ?? mid.x),
      labelY: scene ? mid.y : (layoutEdge?.y ?? mid.y),
    };
    edges.push(positionedEdge);
    edgeMap[edge.id] = positionedEdge;
  }

  const lanes: PositionedLane[] = [];
  if (!scene && act.lanes && act.lanes.length > 0) {
    for (const lane of act.lanes) {
      const members = stations.filter((s) => s.station.laneId === lane.id);
      if (members.length === 0) continue;
      const minLaneX = Math.min(...members.map((m) => m.x)) - 28;
      const minLaneY = Math.min(...members.map((m) => m.y)) - 46;
      const maxLaneX = Math.max(...members.map((m) => m.x + m.width)) + 28;
      const maxLaneY = Math.max(...members.map((m) => m.y + m.height)) + 28;
      lanes.push({
        lane,
        x: minLaneX,
        y: minLaneY,
        width: maxLaneX - minLaneX,
        height: maxLaneY - minLaneY,
      });
      maxX = Math.max(maxX, maxLaneX);
      maxY = Math.max(maxY, maxLaneY);
    }
  }

  const graphMeta = g.graph();
  const width = Math.max(graphMeta.width ?? 0, maxX + (scene ? 22 : 72), scene || portrait ? 0 : 640);
  const height = Math.max(graphMeta.height ?? 0, maxY + (scene ? 30 : 72), scene ? 0 : 360);

  return {
    width,
    height,
    stations,
    stationMap,
    edges,
    edgeMap,
    lanes,
  };
}
