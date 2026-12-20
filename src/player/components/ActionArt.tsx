import { useId } from 'react';
import { ArrowDown, ArrowUp, Check, Cog, FileText, RefreshCw, X } from 'lucide-react';
import type { AnimationSpec } from '../../schema/explainer';
import type { Action } from '../../schema/actions';

type Beat = AnimationSpec['beats'][number];
const colors: Record<Action, string> = {
  receive: '#286dc0',
  inspect: '#167c91',
  transform: '#7752c3',
  split: '#207db5',
  merge: '#7652c2',
  rank: '#c5671b',
  store: '#138477',
  retrieve: '#2973be',
  publish: '#08796b',
  retry: '#bf601d',
  reject: '#c23759',
};
const smooth = (v: number) => {
  const x = Math.max(0, Math.min(v, 1));
  return x * x * (3 - 2 * x);
};
const dark = '#203958';

// The SVG has a fixed view box. Keep full descriptions in accessible labels.
function Label({
  text,
  x = 0,
  y = 0,
  width = 145,
  fill = dark,
}: {
  text: string;
  x?: number;
  y?: number;
  width?: number;
  fill?: string;
}) {
  const chars = Array.from(text);
  const display = chars.length > 11 ? chars.slice(0, 10).join('') + '…' : text;
  const units = Array.from(display).reduce((n, c) => n + (c.charCodeAt(0) < 128 ? 0.62 : 1), 0);
  return (
    <text x={x} y={y + 6} fontSize={Math.min(19, width / units)} fill={fill}>
      {display}
      <title>{text}</title>
    </text>
  );
}

export function ActionArt({ beat, progress: p }: { beat: Beat; progress: number }) {
  const { action, items } = beat;
  const color = colors[action],
    id = useId(),
    paint = 'url(#' + id + ')';
  const offset = (i: number) => i - (items.length - 1) / 2;
  const current = Math.min(items.length - 1, Math.floor(p * items.length));
  const pct = (i: number) => smooth((p - i * 0.13) / 0.66);
  const card = (s: string, x: number, y: number, w = 184) => (
    <g transform={`translate(${x} ${y})`}>
      <rect x={-w / 2} y="-18" width={w} height="41" rx="11" fill={color} opacity=".21" />
      <rect
        x={-w / 2}
        y="-20"
        width={w}
        height="40"
        rx="11"
        fill="white"
        stroke={color}
        strokeWidth="2"
      />
      <Label text={s} width={w - 14} />
    </g>
  );
  function render() {
    switch (action) {
      case 'receive':
        return (
          <>
            <path d="M-117 41 -88 -25H88L117 41V85H-117Z" fill={dark} />
            {items.map((s, i) => (
              <g key={i} transform={`translate(0 ${(1 - pct(i)) * -13})`} opacity={0.42 + 0.58 * pct(i)}>
                {card(s, 0, 14 - (items.length - i - 1) * 44, 170)}
              </g>
            ))}
            <path
              d="M-119 35H-50L-34 54H34L50 35H119V77Q119 94 102 94H-102Q-119 94-119 77Z"
              fill={paint}
            />
            <path d="M-23 74H23" stroke="white" strokeWidth="6" strokeLinecap="round" />
          </>
        );
      case 'inspect':
      case 'reject':
        return (
          <>
            <rect
              x="-111"
              y="-92"
              width="222"
              height="184"
              rx="22"
              fill="#fff"
              stroke={color}
              strokeWidth="3"
            />
            {items.map((s, i) => (
              <g key={i} transform={`translate(0 ${offset(i) * 51})`}>
                <Label text={s} x={-21} width={134} />
                <circle cx="76" r="16" fill={pct(i) > 0.6 ? color : '#dce7f3'} />
                <g opacity={pct(i)}>
                  {action === 'reject' ? (
                    <X x={65} y={-11} size={22} color="white" />
                  ) : (
                    <Check x={65} y={-11} size={22} color="white" />
                  )}
                </g>
              </g>
            ))}
            <g
              transform={`translate(0 ${smooth(p) * 158 - 79})`}
              opacity={1 - smooth((p - 0.85) / 0.15)}
            >
              <rect x="-110" y="-13" width="220" height="25" fill={color} opacity=".17" />
              <path d="M-115 0H115" stroke={color} strokeWidth="4" />
            </g>
          </>
        );
      case 'split':
      case 'merge': {
        const split = action === 'split';
        return (
          <>
            {items.map((s, i) => {
              const y = offset(i) * 72;
              const u = split ? pct(i) : 1 - pct(i);
              return (
                <g key={i}>
                  <path
                    d={`M-77 0C-24 0 -44 ${y} 17 ${y}`}
                    fill="none"
                    stroke={color}
                    strokeWidth="5"
                    opacity=".42"
                  />
                  <circle
                    cx={-77 + 94 * u}
                    cy={y * smooth(u)}
                    r="9"
                    fill={color}
                    stroke="white"
                    strokeWidth="3"
                  />
                  <g opacity={split ? 0.32 + 0.68 * pct(i) : 1 - 0.4 * pct(i)}>{card(s, 68, y, 127)}</g>
                </g>
              );
            })}
            <g transform={`translate(-93 0) scale(${split ? 1 - 0.12 * p : 0.85 + 0.18 * p})`}>
              <circle r="39" fill={paint} stroke="white" strokeWidth="4" />
              <FileText x="-20" y="-20" size="40" color="white" />
            </g>
          </>
        );
      }
      case 'transform':
        return (
          <>
            <rect x="-116" y="-78" width="232" height="156" rx="31" fill={dark} />
            {[-1, 1].map((n, i) => (
              <g key={n} transform={`translate(${n * 47} ${n * 19}) rotate(${n * p * 220})`}>
                <Cog x="-55" y="-55" size="110" color={i ? '#af9af6' : '#85e3d8'} strokeWidth={1.6} />
              </g>
            ))}
            {items.map((s, i) => (
              <g key={i} opacity={i === current ? 1 : 0}>
                {card(s, 0, 68, 180)}
              </g>
            ))}
          </>
        );
      case 'rank':
        return (
          <>
            {items.map((s, i) => {
              const y = offset(i) * 61;
              return (
                <g key={i} transform={`translate(${(1 - pct(i)) * -27} ${y})`}>
                  <rect x="-101" y="-25" width="202" height="50" rx="12" fill="white" stroke="#c9daeb" />
                  <rect
                    x="-96"
                    y="14"
                    width={(182 - 40 * i) * (0.18 + 0.82 * pct(i))}
                    height="6"
                    rx="3"
                    fill={color}
                  />
                  <Label text={s} y={-5} />
                </g>
              );
            })}
          </>
        );
      case 'retrieve':
      case 'store': {
        const read = action === 'retrieve',
          Arrow = read ? ArrowUp : ArrowDown;
        return (
          <>
            <path d="M-100 3 -75-36H75L100 3V84H-100Z" fill={dark} />
            {[10, 56].map((y) => (
              <g key={y}>
                <rect x="-105" y={y - 15} width="210" height="44" rx="11" fill={paint} />
                <circle cx="-81" cy={y + 6} r="5" fill="#acfce2" />
                <path d={`M-22 ${y + 6}h44`} stroke="white" strokeWidth="5" strokeLinecap="round" />
              </g>
            ))}
            <Arrow x="77" y="-82" size="53" strokeWidth={3} color={color} />
            {card(items[current] ?? '', -17, -74 + (read ? 1 - pct(current) : pct(current)) * 30, 163)}
          </>
        );
      }
      case 'publish':
        return (
          <>
            <path d="M0 50V87M-41 87H41" stroke={dark} strokeWidth="12" strokeLinecap="round" />
            <rect x="-124" y="-91" width="248" height="158" rx="20" fill={dark} />
            <rect x="-115" y="-82" width="230" height="139" rx="14" fill="white" />
            {items.map((s, i) => (
              <g
                key={i}
                transform={`translate(0 ${-13 + offset(i) * 42 + 10 * (1 - pct(i))})`}
                opacity={0.2 + 0.8 * pct(i)}
              >
                <rect x="-100" y="-15" width="34" height="30" rx="7" fill={color} />
                <path d="M-93-6h19M-93 0h13M-93 6h16" stroke="white" strokeWidth="3" />
                <Label text={s} x={20} width={145} />
              </g>
            ))}
          </>
        );
      case 'retry':
        return (
          <>
            <circle r="89" fill="white" />
            <g transform={`rotate(${360 * p})`}>
              <RefreshCw x="-90" y="-90" size="180" color={color} strokeWidth={1.6} />
            </g>
            <Label text={items[current] ?? ''} width={120} />
          </>
        );
    }
  }
  return (
    <g data-action={action}>
      <title>{items.join('、')}</title>
      <defs>
        <linearGradient id={id} x2=".35" y2="1">
          <stop stopColor={color} />
          <stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      {render()}
    </g>
  );
}
