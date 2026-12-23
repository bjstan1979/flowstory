import dagre from '@dagrejs/dagre';
import { useId, useMemo } from 'react';
import type { ActSpec } from '../../schema/explainer';
import { PALETTE } from '../theme';

const H = 62;
/** Wide characters take about twice the room of Latin ones. */
const units = (text: string) =>
  Array.from(text).reduce((n, c) => n + (/[\u2e80-\uffef]/.test(c) ? 2 : 1.12), 0);
function clip(text: string, max: number) {
  let used = 0;
  let out = '';
  for (const c of text) {
    used += units(c);
    if (used > max) return out.trimEnd() + '…';
    out += c;
  }
  return out;
}

function layout(act: ActSpec) {
  const g = new dagre.graphlib.Graph({ multigraph: true });
  g.setGraph({ rankdir: 'LR', nodesep: 26, ranksep: 74, edgesep: 16, marginx: 14, marginy: 14 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const st of act.stations) {
    const width = Math.min(224, Math.max(132, units(st.metaphorTitle) * 8.1 + 46));
    g.setNode(st.id, { width, height: H });
  }
  for (const e of act.edges) if (e.from !== e.to) g.setEdge(e.from, e.to, {}, e.id);
  dagre.layout(g);
  // Stations without links would stretch the first column, so they form a row underneath.
  const linked = new Set(act.edges.flatMap((e) => (e.from === e.to ? [] : [e.from, e.to])));
  const nodes = new Map(
    act.stations.map((st) => [st.id, { ...(g.node(st.id) as { x: number; y: number; width: number }) }]),
  );
  const main = act.stations.filter((st) => linked.has(st.id)).map((st) => nodes.get(st.id)!);
  // Long links can arch above or below every node.
  const bends = act.edges.flatMap((e) =>
    e.from === e.to ? [] : (g.edge({ v: e.from, w: e.to, name: e.id }).points as { y: number }[]),
  );
  const alone = act.stations.filter((st) => !linked.has(st.id));
  const shiftY = main.length
    ? 14 - Math.min(...main.map((n) => n.y - H / 2), ...bends.map((p) => p.y))
    : 0;
  for (const n of main) n.y += shiftY;
  const bottom = Math.max(0, ...main.map((n) => n.y + H / 2), ...bends.map((p) => p.y + shiftY));
  const mainWidth = main.length ? Math.max(...main.map((n) => n.x + n.width / 2)) : 0;
  let y = main.length ? bottom + 30 + H / 2 : 14 + H / 2;
  let x = 14;
  const limit = Math.max(mainWidth, 720);
  for (const st of alone) {
    const n = nodes.get(st.id)!;
    if (x > 14 && x + n.width > limit) {
      x = 14;
      y += H + 18;
    }
    n.x = x + n.width / 2;
    n.y = y;
    x += n.width + 26;
  }
  const all = [...nodes.values()];
  const edges = act.edges.flatMap((e) => {
    if (e.from === e.to) return [];
    const points = (g.edge({ v: e.from, w: e.to, name: e.id }).points as { x: number; y: number }[]).map(
      (p) => ({ x: p.x, y: p.y + shiftY }),
    );
    let d = `M${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
    for (let i = 1; i < points.length - 1; i++) {
      const [a, b] = [points[i], points[i + 1]];
      d += ` Q${a.x.toFixed(1)} ${a.y.toFixed(1)} ${((a.x + b.x) / 2).toFixed(1)} ${((a.y + b.y) / 2).toFixed(1)}`;
    }
    const end = points[points.length - 1];
    d += ` L${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    return [{ edge: e, d, mid: points[Math.floor(points.length / 2)] }];
  });
  return {
    nodes,
    edges,
    width: Math.max(...all.map((n) => n.x + n.width / 2)) + 14,
    height: Math.max(bottom, ...all.map((n) => n.y + H / 2)) + 14,
  };
}

export type Tone = 'selected' | 'up' | 'down' | 'both' | 'rest';

export function RelationMap({
  act,
  label,
  selected,
  up,
  down,
  onSelect,
}: {
  act: ActSpec;
  label: string;
  selected?: string;
  /** Distance in hops, against and along the arrows. */
  up?: Map<string, number>;
  down?: Map<string, number>;
  onSelect?: (id: string) => void;
}) {
  const id = useId().replace(/[^\w-]/g, '');
  const { nodes, edges, width, height } = useMemo(() => layout(act), [act]);
  const tone = (st: string): Tone | undefined =>
    !selected
      ? undefined
      : st === selected
        ? 'selected'
        : up?.has(st) && down?.has(st)
          ? 'both'
          : up?.has(st)
            ? 'up'
            : down?.has(st)
              ? 'down'
              : 'rest';
  const near = (map: Map<string, number> | undefined, st: string) => (st === selected ? 0 : map?.get(st));
  return (
    <svg
      className="relation-map"
      viewBox={`0 0 ${width} ${height}`}
      style={{ maxWidth: width * 1.25, minWidth: Math.min(width, 1500) * 0.78 }}
      role={onSelect ? 'group' : 'img'}
      aria-label={label}
    >
      <defs>
        {['idle', 'up', 'down'].map((kind) => (
          <marker
            key={kind}
            id={id + kind}
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto"
          >
            <path d="M0 1 10 5 0 9z" className={'arrow-' + kind} />
          </marker>
        ))}
      </defs>
      {edges.map(({ edge, d, mid }) => {
        // An edge belongs to the trail when it moves one hop along a shortest path.
        const isUp =
          near(up, edge.from) !== undefined &&
          near(up, edge.to) !== undefined &&
          near(up, edge.from)! > near(up, edge.to)!;
        const isDown =
          near(down, edge.from) !== undefined &&
          near(down, edge.to) !== undefined &&
          near(down, edge.to)! > near(down, edge.from)!;
        const kind = !selected ? 'idle' : isUp ? 'up' : isDown ? 'down' : 'rest';
        const touches = edge.from === selected || edge.to === selected;
        return (
          <g key={edge.id} className="relation-edge" data-tone={kind} data-kind={edge.kind}>
            <path d={d} markerEnd={`url(#${id}${kind === 'rest' ? 'idle' : kind})`} />
            {(touches || (!selected && edges.length <= 9)) && (
              <text x={mid.x} y={mid.y - 7}>
                {clip(edge.label, 22)}
              </text>
            )}
          </g>
        );
      })}
      {act.stations.map((st) => {
        const n = nodes.get(st.id)!;
        const pal = PALETTE[st.color];
        const room = (n.width - 34) / 7.4;
        return (
          <g
            key={st.id}
            className="relation-node"
            data-tone={tone(st.id)}
            transform={`translate(${n.x - n.width / 2} ${n.y - H / 2})`}
            {...(onSelect
              ? {
                  role: 'button',
                  tabIndex: 0,
                  'aria-pressed': st.id === selected,
                  'aria-label': st.metaphorTitle + ', ' + st.roleBadge,
                  onClick: () => onSelect(st.id),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return;
                    e.preventDefault();
                    onSelect(st.id);
                  },
                }
              : {})}
          >
            <title>{st.metaphorTitle + ' · ' + st.summary}</title>
            <rect className="node-box" width={n.width} height={H} rx="12" />
            <rect x="8" y="15" width="4" height={H - 30} rx="2" fill={pal.accent} />
            <text x="20" y="27" className="node-name">
              {clip(st.metaphorTitle, room)}
            </text>
            <text x="20" y="46" className="node-role">
              {clip(st.roleBadge, room * 1.15)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
