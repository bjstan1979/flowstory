import {
  ListChecks,
  LockKeyhole,
  LockKeyholeOpen,
  Check,
  TriangleAlert,
  UserRound,
  Bot,
  CodeXml,
  Send,
  FileText,
  Clock3,
  Search,
  GitBranch,
  MessageSquare,
  Database,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { stageTime, sampleObject, type GLYPHS, type Stage } from '../../schema/stage';
import { PALETTE } from '../theme';

const glyphs: Record<(typeof GLYPHS)[number], LucideIcon> = {
  task: ListChecks,
  lock: LockKeyhole,
  open: LockKeyholeOpen,
  check: Check,
  alert: TriangleAlert,
  user: UserRound,
  bot: Bot,
  code: CodeXml,
  send: Send,
  file: FileText,
  clock: Clock3,
  search: Search,
  branch: GitBranch,
  chat: MessageSquare,
  database: Database,
  gear: Settings,
};
const clamp = (v: number) => Math.max(0, Math.min(v, 1));
function textSize(label: string, width: number, height: number) {
  const length = Array.from(label).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.61 : 1), 0);
  return Math.max(1, Math.min(20, height * 0.55, width / Math.max(1, length)));
}
function clipEdgeToBox(
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  halfW: number,
  halfH: number,
  pad = 4,
): [number, number] {
  const dx = tx - ox;
  const dy = ty - oy;
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return [ox, oy];
  const rx = halfW + pad;
  const ry = halfH + pad;
  const scale = Math.max(Math.abs(dx) / rx, Math.abs(dy) / ry);
  return [ox + dx / scale, oy + dy / scale];
}

export function StageDrawing({ stage, time }: { stage: Stage; time: number }) {
  // Keep all keys inside the visible part of the shot, away from the crossfade.
  const at = stageTime(time);
  const states = new Map(stage.objects.map((o) => [o.id, sampleObject(o, at)]));
  const objectsById = new Map(stage.objects.map((o) => [o.id, o]));
  const halfSize = (id: string) => {
    const o = objectsById.get(id)!;
    const s = states.get(id)!;
    const disc = o.shape === 'disc',
      meter = o.shape === 'meter';
    const w = (o.width ?? (disc ? 64 : 152)) * s.scale;
    const h = (o.height ?? (disc ? w : meter ? 76 : 58)) * s.scale;
    return [w / 2, h / 2] as const;
  };
  return (
    <g data-stage-time={at}>
      {stage.links?.map((link, i) => {
        const a = states.get(link.from)!,
          b = states.get(link.to)!;
        const [cx, cy] = link.via ?? [(a.x + b.x) / 2, (a.y + b.y) / 2];
        const [ahw, ahh] = halfSize(link.from);
        const [bhw, bhh] = halfSize(link.to);
        const [sx, sy] = clipEdgeToBox(a.x, a.y, cx, cy, ahw, ahh, 5);
        const [ex, ey] = clipEdgeToBox(b.x, b.y, cx, cy, bhw, bhh, 5);
        const u = clamp((at - link.start) / (link.end - link.start)),
          v = 1 - u;
        const color = PALETTE[link.color ?? 'blue'];
        const path = `M${sx.toFixed(1)} ${sy.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
        const x = v * v * sx + 2 * v * u * cx + u * u * ex,
          y = v * v * sy + 2 * v * u * cy + u * u * ey;
        return (
          <g key={i} data-link={link.from + '-' + link.to} fill="none" strokeLinecap="round">
            <path d={path} stroke="#b3c6db" strokeWidth="3" strokeDasharray="4 7" />
            {u > 0 && (
              <path
                d={path}
                pathLength="1"
                stroke={color.accent}
                strokeWidth="4"
                strokeDasharray={u + ' 1'}
              />
            )}
            {u > 0 && u < 1 && (
              <circle cx={x} cy={y} r="8" fill={color.accent} stroke="white" strokeWidth="3" />
            )}
            {link.label && (
              <text
                x={(sx + 2 * cx + ex) / 4}
                y={(sy + 2 * cy + ey) / 4 - 11}
                fill={color.badgeText}
                stroke="#f1f8ff"
                strokeWidth="6"
                paintOrder="stroke"
                fontSize="15"
              >
                {link.label}
              </text>
            )}
          </g>
        );
      })}
      {stage.objects.map((o) => {
        const s = states.get(o.id)!;
        const { accent, badgeText, tint } = PALETTE[s.color];
        const Glyph = s.glyph && glyphs[s.glyph];
        const disc = o.shape === 'disc',
          meter = o.shape === 'meter',
          diamond = o.shape === 'diamond';
        const w = o.width ?? (disc ? 64 : 152),
          h = o.height ?? (disc ? w : meter ? 76 : 58);
        const glyphSize = Math.min(32, h * 0.53, w * 0.53);
        const filled = disc || o.shape === 'box';
        const ink = filled ? 'white' : badgeText;
        const offset = Glyph && s.label ? glyphSize + 10 : 0;
        const lineY = meter ? -8 : 0;
        const points = diamond
          ? [
              [0.5, 0],
              [1, 0.5],
              [0.5, 1],
              [0, 0.5],
            ]
          : o.points;
        const labelWidth = (diamond ? w * 0.64 : w - 14) - offset;
        return (
          <g
            key={o.id}
            data-object={o.id}
            opacity={s.opacity}
            transform={`translate(${s.x} ${s.y}) rotate(${s.turn}) scale(${s.scale})`}
          >
            <title>{s.label || o.id}</title>
            {disc ? (
              <ellipse rx={w / 2} ry={h / 2} fill={accent} stroke="white" strokeWidth="3" />
            ) : points ? (
              <polygon
                points={points.map(([x, y]) => [(x - 0.5) * w, (y - 0.5) * h].join(',')).join(' ')}
                fill={tint}
                stroke={accent}
                strokeWidth="3"
                strokeLinejoin="round"
              />
            ) : (
              o.shape !== 'text' && (
                <>
                  <rect
                    x={-w / 2}
                    y={-h / 2 + 5}
                    width={w}
                    height={h}
                    rx={Math.min(15, h / 3)}
                    fill={accent}
                    opacity=".15"
                  />
                  <rect
                    x={-w / 2}
                    y={-h / 2}
                    width={w}
                    height={h}
                    rx={Math.min(15, h / 3)}
                    fill={filled ? accent : 'white'}
                    stroke={accent}
                    strokeWidth="2.5"
                  />
                </>
              )
            )}
            {Glyph && (
              <Glyph
                x={s.label ? -w / 2 + 10 : -glyphSize / 2}
                y={lineY - glyphSize / 2}
                size={glyphSize}
                color={filled ? 'white' : accent}
                strokeWidth={2.3}
              />
            )}
            {s.label && (
              <text
                x={offset / 2}
                y={lineY}
                dy=".35em"
                fill={ink}
                fontSize={textSize(s.label, labelWidth, h)}
              >
                {s.label}
              </text>
            )}
            {meter && w > 24 && (
              <g transform={`translate(${12 - w / 2} ${h / 2 - 17})`}>
                <rect width={w - 24} height="8" rx="4" fill={tint} />
                <rect
                  data-progress={s.progress}
                  width={(w - 24) * s.progress}
                  height="8"
                  rx="4"
                  fill={accent}
                />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
