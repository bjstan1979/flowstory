import { StageDrawing } from './StageDrawing';
import type { CSSProperties } from 'react';
import {
  ArrowRight,
  Bot,
  Check,
  CheckCheck,
  CircleHelp,
  Cloud,
  CodeXml,
  FileText,
  GitPullRequest,
  Laptop,
  ListChecks,
  LockKeyhole,
  MessageSquare,
  Pencil,
  Play,
  Send,
  Server,
  Terminal,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { ActSpec, AnimationSpec, StationSpec, TourStepSpec } from '../../schema/explainer';
import { StationArt } from './StationArt';
import { PALETTE } from '../theme';
import { useLang } from '../../shared/i18n';
import './mechanism.css';

type Props = {
  act: ActSpec;
  station: StationSpec;
  focus: TourStepSpec['focus'];
  animation: AnimationSpec;
  phase: number;
  t: number;
  onSeek: (t: number) => void;
};
const ink = '#193657',
  paper = '#fff',
  orange = '#ed7328';
const clamp = (t: number) => Math.max(0, Math.min(1, t));

// All motion is derived from the narration clock, including backward seeks.
export function Mechanism({ act, station, focus, animation, phase, t, onSeek }: Props) {
  const lang = useLang();
  const { accent, tint, badgeText } = PALETTE[station.color];
  const { visual, beats } = animation;
  const stationIds = new Set(act.stations.map((s) => s.id));
  const incoming = act.edges.filter(
    (e) =>
      e.to === station.id &&
      stationIds.has(e.from) &&
      (focus.type !== 'edge' || focus.edgeId === e.id),
  );
  const outgoing = act.edges.filter((e) => e.from === station.id && stationIds.has(e.to));
  const lookup = (id: string) => act.stations.find((s) => s.id === id)!;
  const p = clamp((t - 0.1) / 0.77);
  const q = clamp((p - 0.29) * 2.1);
  const r = clamp((p - 0.6) * 3);
  const visualLen = (text: string) =>
    Array.from(text).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.56 : 1), 0);
  const fitFont = (text: string, maxW: number, maxFont: number, minFont = 11) =>
    Math.max(minFont, Math.min(maxFont, maxW / Math.max(1, visualLen(text))));
  const shorten = (text: string, maxUnits: number) => {
    if (visualLen(text) <= maxUnits) return text;
    let acc = 0;
    let out = '';
    for (const ch of Array.from(text)) {
      const w = ch.charCodeAt(0) < 128 ? 0.56 : 1;
      if (acc + w > maxUnits - 0.8) return out.trimEnd() + '…';
      acc += w;
      out += ch;
    }
    return text;
  };
  const label = (i: number, x: number, y: number, w = 148) => {
    const text = shorten(beats[i].items[0], 16);
    return (
      <text x={x} y={y} fill={ink} fontSize={fitFont(text, w, 19, 11)}>
        {text}
      </text>
    );
  };
  const icon = (Icon: LucideIcon, x: number, y: number, size = 36, color = accent) => (
    <Icon x={x - size / 2} y={y - size / 2} size={size} color={color} strokeWidth={2.1} />
  );
  const box = (x: number, y: number, w: number, h: number, fill = paper, stroke = accent) => (
    <rect
      x={x - w / 2}
      y={y - h / 2}
      width={w}
      height={h}
      rx={Math.min(15, h / 3)}
      fill={fill}
      stroke={stroke}
      strokeWidth="2.5"
    />
  );
  const node = (Icon: LucideIcon, i: number, x: number, y: number) => (
    <g>
      {box(x, y, 156, 110, phase === i ? tint : paper)}
      {icon(Icon, x, y - 15, 42, badgeText)}
      {label(i, x, y + 34)}
    </g>
  );
  const wire = (x: number, y: number, u: number, v: number, f: number) => (
    <g>
      <path d={`M${x} ${y} L${u} ${v}`} stroke="#adc2d8" strokeWidth="5" strokeDasharray="7 7" />
      <circle
        cx={x + (u - x) * f}
        cy={y + (v - y) * f}
        r="8"
        fill={orange}
        stroke="white"
        strokeWidth="3"
      />
    </g>
  );
  const rows = [0, 1, 2];
  function drawing() {
    switch (visual) {
      case 'compose':
        return (
          <>
            {box(300, 160, 470, 248, paper, ink)}
            <path d="M66 85H534" stroke={ink} strokeWidth="2" />
            {rows.map((i) => (
              <circle key={i} cx={93 + i * 20} cy={62} r="6" fill={[orange, accent, ink][i]} />
            ))}
            {icon(Bot, 114, 135, 52)}
            {box(254, 133, 200, 54, tint, tint)}
            {label(0, 254, 141)}
            {icon(Terminal, 489, 60, 32, ink)}
            {label(1, 380, 68)}
            {box(300, 227, 404, 64, paper, '#b4cce4')}
            {label(2, 245, 235, 235)}
            <g transform={`translate(${r * 42} ${-r * 50})`}>{icon(Send, 456, 227, 36, orange)}</g>
            <path d={`M124 248h${210 * q}`} stroke={accent} strokeWidth="3" />
          </>
        );
      case 'divide':
      case 'collect': {
        const split = visual === 'divide';
        const branches = beats[split ? 1 : 0].items;
        return (
          <>
            {branches.map((item, i) => {
              const y = 164 + 102 * (i - (branches.length - 1) / 2),
                f = clamp(p * 1.6 - i * 0.25);
              return (
                <g key={i}>
                  {split ? wire(178, 164, 402, y, f) : wire(198, y, 422, 164, f)}
                  {box(split ? 487 : 113, y, 168, 78, paper)}
                  {icon(split ? FileText : CheckCheck, split ? 438 : 64, y, 30)}
                  <text
                    x={split ? 510 : 136}
                    y={y + 7}
                    fontSize={Math.min(19, 103 / Math.min(8, item.length))}
                  >
                    {shorten(item, 8)}
                  </text>
                </g>
              );
            })}
            {split ? node(ListChecks, 0, 101, 164) : node(FileText, 2, 499, 164)}
            {box(300, 290, 178, 42, tint, tint)}
            {label(split ? 2 : 1, 300, 297)}
          </>
        );
      }
      case 'dependency':
        return (
          <>
            {wire(170, 164, 430, 164, q)}
            {node(ListChecks, 0, 100, 164)}
            {node(Play, 2, 500, 164)}
            <circle cx="300" cy="164" r="42" fill={q > 0.66 ? accent : ink} />
            {icon(q > 0.66 ? Check : LockKeyhole, 300, 164, 41, paper)}
            {label(1, 300, 249)}
            {box(300, 64, 340, 14, tint, tint)}
            <path d={`M130 64h${340 * p}`} stroke={accent} strokeLinecap="round" strokeWidth="14" />
          </>
        );
      case 'parallel':
      case 'monitor':
        return (
          <>
            {rows.map((i) => {
              const monitor = visual === 'monitor';
              const x = monitor ? (i === 0 ? 158 : 436) : 300;
              const y = monitor ? (i === 0 ? 160 : 88 + (i - 1) * 147) : 62 + i * 100;
              const w = monitor ? 258 : 510,
                h = monitor ? (i === 0 ? 272 : 126) : 81;
              return (
                <g key={i}>
                  {box(x, y, w, h, monitor ? ink : paper, ink)}
                  {icon(
                    [Terminal, CodeXml, Bot][i],
                    x - w / 2 + 44,
                    y,
                    38,
                    monitor ? paper : accent,
                  )}
                  <g transform={`translate(${monitor ? x + 26 : 205} ${y})`}>
                    {monitor ? (
                      <text y="7" fill="white" fontSize="20">
                        {shorten(beats[i].items[0], 7)}
                      </text>
                    ) : (
                      label(i, 0, 7)
                    )}
                  </g>
                  <path
                    d={`M${monitor ? x - 93 : 298} ${monitor ? y + 40 : y}h${monitor ? 186 : 215}`}
                    stroke={monitor ? '#426282' : tint}
                    strokeWidth="13"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M${monitor ? x - 93 : 298} ${monitor ? y + 40 : y}h${(monitor ? 186 : 215) * clamp(p * [1.2, 0.65, 0.95][i])}`}
                    stroke={monitor ? ['#62ddbd', '#ffb25c', '#84bfff'][i] : accent}
                    strokeWidth="13"
                    strokeLinecap="round"
                  />
                </g>
              );
            })}
          </>
        );
      case 'dialogue':
      case 'bot':
        return (
          <>
            {icon(visual === 'bot' ? UserRound : Bot, 75, 75, 64, ink)}
            {icon(visual === 'bot' ? Bot : UserRound, 525, 247, 64, ink)}
            {rows.map((i) => (
              <g
                key={i}
                opacity={0.4 + 0.6 * clamp((p - i * 0.28) * 5)}
                transform={`translate(${i === 1 ? 369 : 232} ${73 + i * 87})`}
              >
                {box(0, 0, 243, 68, i === 1 ? tint : paper)}
                {icon(
                  (visual === 'bot'
                    ? [MessageSquare, Bot, GitPullRequest]
                    : [CircleHelp, MessageSquare, Check])[i],
                  -87,
                  0,
                  32,
                )}
                {label(i, 20, 7, 160)}
              </g>
            ))}
          </>
        );
      case 'approval':
        return (
          <>
            {wire(80, 186, 519, 186, p)}
            {box(300, 167, 29, 206, ink, ink)}
            <g transform={`rotate(${-87 * q} 300 137)`}>
              <rect x="300" y="124" width="175" height="26" rx="10" fill={orange} />
              {rows.map((i) => (
                <path key={i} d={`M${338 + 48 * i} 124l-14 26`} stroke="white" strokeWidth="14" />
              ))}
            </g>
            <circle
              cx="300"
              cy="137"
              r="34"
              fill={q > 0.4 ? accent : ink}
              stroke="white"
              strokeWidth="4"
            />
            {icon(q > 0.4 ? Check : LockKeyhole, 300, 137, 33, paper)}
            {node(FileText, 0, 101, 186)}
            {node(Play, 2, 500, 186)}
            {label(1, 300, 302)}
          </>
        );
      case 'review':
        return (
          <>
            {box(224, 158, 370, 253, ink, ink)}
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <g key={i}>
                <text x="74" y={73 + 37 * i} fill="#9db6d1" fontSize="17">
                  {i + 1}
                </text>
                <path
                  d={`M110 ${66 + i * 37}h${[220, 140, 243, 192, 233, 98][i]}`}
                  stroke={i === 2 ? '#ff9273' : i === 3 ? '#58e2b7' : '#7391af'}
                  strokeWidth="13"
                  strokeLinecap="round"
                />
              </g>
            ))}
            <rect
              x="54"
              y={49 + 72 * q}
              width="324"
              height="37"
              stroke={orange}
              fill="none"
              strokeWidth="3"
              rx="7"
            />
            {box(471, 139, 192, 66, tint)}
            {label(1, 471, 146)}
            {icon(Pencil, 455, 79)}
            {icon(Bot, 491, 242, 60)}
            {wire(468, 174, 486, 212, r)}
            {label(0, 208, 317)}
            {label(2, 484, 317)}
          </>
        );
      case 'release':
        return (
          <>
            <path
              d="M76 91H520M110 91Q110 229 223 229H369Q491 229 491 91"
              fill="none"
              stroke={ink}
              strokeWidth="10"
              strokeLinecap="round"
            />
            {rows.map((i) => (
              <g key={i}>
                <circle
                  cx={[110, 300, 491][i]}
                  cy={i === 1 ? 229 : 91}
                  r="39"
                  fill={p > i * 0.35 ? accent : ink}
                  stroke="white"
                  strokeWidth="4"
                />
                {icon(
                  [CodeXml, FileText, GitPullRequest][i],
                  [110, 300, 491][i],
                  i === 1 ? 229 : 91,
                  40,
                  paper,
                )}
                {label(i, [110, 300, 491][i], i === 1 ? 306 : 30)}
              </g>
            ))}
          </>
        );
      case 'remote':
        return (
          <>
            {wire(128, 192, 302, 84, q)}
            {wire(302, 84, 474, 192, r)}
            {node(Cloud, 1, 302, 77)}
            {node(Server, 2, 482, 210)}
            <g opacity={1 - 0.5 * r}>{node(Laptop, 0, 116, 210)}</g>
            {[0, 1, 2].map((i) => (
              <circle key={i} cx={455 + i * 25} cy="289" r="6" fill={p * 3 > i ? accent : tint} />
            ))}
          </>
        );
      case 'notify':
        return (
          <>
            {box(300, 164, 169, 302, ink, ink)}
            {box(300, 165, 148, 265, paper, paper)}
            {icon(MessageSquare, 300, 82, 58)}
            {box(300, 158, 132, 60, tint, tint)}
            {label(1, 300, 165, 116)}
            {icon(Send, 300, 238, 40, orange)}
            {wire(176, 117, 223, 117, q)}
            {wire(377, 215, 422, 215, r)}
            {node(CircleHelp, 0, 95, 117)}
            {node(Play, 2, 505, 215)}
          </>
        );
      case 'schedule':
        return (
          <>
            <circle cx="181" cy="160" r="125" fill={paper} stroke={ink} strokeWidth="10" />
            {Array.from({ length: 12 }, (_, i) => (
              <path
                key={i}
                d="M181 51v12"
                transform={`rotate(${30 * i} 181 160)`}
                stroke={accent}
                strokeWidth="6"
              />
            ))}
            <path d="M181 160l43 -34" stroke={ink} strokeWidth="12" strokeLinecap="round" />
            <path
              d="M181 160V79"
              transform={`rotate(${-180 + 180 * q} 181 160)`}
              stroke={orange}
              strokeWidth="8"
              strokeLinecap="round"
            />
            {label(0, 181, 222)}
            {wire(447, 136, 447, 196, r)}
            {node(ListChecks, 1, 447, 82)}
            {node(Play, 2, 447, 246)}
          </>
        );
      case 'manual':
        return (
          <>
            {box(300, 172, 504, 247, ink, ink)}
            {[181, 419].map((x, i) => (
              <g key={x}>
                {box(x, 156, 236, 242, paper, ink)}
                {label(i, x, 87)}
                {[0, 1, 2, 3].map((j) => (
                  <path
                    key={j}
                    d={`M${x - 77} ${120 + 31 * j}h${j === 3 ? 90 : 153}`}
                    stroke={i === 1 && j === 2 ? accent : '#d7e2f0'}
                    strokeWidth="11"
                    strokeLinecap="round"
                  />
                ))}
              </g>
            ))}
            {icon(Pencil, 351 + 146 * q, 162, 46, orange)}
            {label(2, 300, 324)}
          </>
        );
      default: {
        // The focused object and its real neighbours retain their map artwork.
        const group = (ids: string[], x: number, side: number) => {
          const h = Math.min(166, 300 / ids.length);
          if (!ids.length)
            return (
              <g opacity={phase === side ? 1 : 0.7}>
                {node(side === 0 ? FileText : Check, side, x, 163)}
              </g>
            );
          return ids.map((id, i) => {
            const y = 163 + (i - (ids.length - 1) / 2) * h;
            return (
              <g key={i} opacity={phase === side ? 1 : 0.72}>
                {side === 0 ? wire(x + 56, y, 206, 148, q) : wire(394, 148, x - 56, y, r)}
                <svg x={x - h * 0.4} y={y - h * 0.46} width={h * 0.8} height={h * 0.76}>
                  <StationArt station={lookup(id)} />
                </svg>
                <text x={x} y={y + h * 0.48} fontSize={fitFont(lookup(id).metaphorTitle, 168, 17, 11)}>
                  {shorten(lookup(id).metaphorTitle, 16)}
                </text>
              </g>
            );
          });
        };
        return (
          <>
            {group(
              incoming.map((e) => e.from),
              94,
              0,
            )}
            {group(
              outgoing.map((e) => e.to),
              506,
              2,
            )}
            <circle
              cx="300"
              cy="145"
              r={90 + q * 8}
              fill={tint}
              stroke={accent}
              opacity={phase === 1 ? 0.85 : 0.2}
            />
            <svg x="200" y="40" width="200" height="200">
              <StationArt station={station} />
            </svg>
            <text x="300" y="268" fontSize={fitFont(station.metaphorTitle, 240, 22, 13)}>
              {shorten(station.metaphorTitle, 20)}
            </text>
          </>
        );
      }
    }
  }
  return (
    <section
      className="mechanism"
      aria-label={animation.title}
      data-visual={animation.stage ? 'custom' : visual}
      style={{ '--tone': badgeText, '--wash': tint } as CSSProperties}
    >
      <div className="mechanism-route">
        {!!incoming.length && (
          <>
            <span>{incoming.map((e) => lookup(e.from).metaphorTitle).join(lang === 'en' ? ', ' : '、')}</span>
            <ArrowRight />
          </>
        )}
        <strong>
          <StationArt station={station} />
          {station.metaphorTitle}
        </strong>
        {!!outgoing.length && (
          <>
            <ArrowRight />
            <span>{outgoing.map((e) => lookup(e.to).metaphorTitle).join(lang === 'en' ? ', ' : '、')}</span>
          </>
        )}
      </div>
      <div className="mechanism-body">
        <svg
          className="mechanism-art"
          viewBox="0 0 600 336"
          role="img"
          aria-label={beats[phase].caption}
        >
          {animation.stage ? <StageDrawing stage={animation.stage} time={t}/> : drawing()}
        </svg>
        <div className="mechanism-list">
          {beats.map((beat, i) => (
            <button
              key={i}
              data-action={beat.action}
              className="lesson-beat"
              aria-pressed={i === phase}
              onClick={() => onSeek([0.33, 0.64, 0.89][i])}
            >
              <b>0{i + 1}</b>
              <div>
                <strong>{beat.title}</strong>
                <small>{beat.caption}</small>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
