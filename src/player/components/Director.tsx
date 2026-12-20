import { useUI, useLang } from '../../shared/i18n';
import { pose } from '../../schema/motion';
import { Archive, Mail, FileSearch, Radio, Settings, RotateCw, Ban } from 'lucide-react';
import type { Action } from '../../schema/actions';
import { useRef, useState, useId, type PointerEvent } from 'react';
import type { AnimationSpec, Direction } from '../../schema/explainer';
import { StationArt } from './StationArt';
import './director.css';
type Point = { x: number; y: number };
export type MoveActor = (i: number, position: Point | undefined, at: number) => void;
const clamp = (n: number, min = 0, max = 1) => Math.max(min, Math.min(max, n));
const ease = (t: number) => clamp(t) ** 2 * (3 - 2 * clamp(t));
function Activity({ action, t }: { action: Action; t: number }) {
  const u = ease(t / 0.8);
  const opacity = ease(t / 0.16);
  if (action === 'inspect')
    return (
      <g opacity={opacity}>
        <path d={'M-77 ' + (-65 + u * 100) + 'h154'} stroke="#77fff3" strokeWidth="5" />
        <path d={'M-77 ' + (-65 + u * 100) + 'h154'} stroke="white" strokeWidth="1.5" />
      </g>
    );
  if (action === 'split' || action === 'merge') {
    const f = action === 'split' ? u : 1 - u;
    return (
      <g opacity={opacity}>
        {[-1, 0, 1].map((i) => (
          <rect
            key={i}
            x={64 + f * i * 26}
            y={12 - f * 65}
            width="19"
            height="23"
            rx="4"
            fill={['#8cf5ff', '#ffcc73', '#d9d0ff'][i + 1]}
            stroke="#193453"
            strokeWidth="2"
          />
        ))}
      </g>
    );
  }
  if (action === 'rank')
    return (
      <g opacity={opacity}>
        {[17, 32, 48].map((h, i) => (
          <rect
            key={i}
            x={43 + i * 16}
            y={18 - h * u}
            width="12"
            height={h * u}
            rx="3"
            fill="#ffce71"
            stroke="#142d4a"
          />
        ))}
      </g>
    );
  const Glyph = {
    store: Archive,
    receive: Mail,
    retrieve: FileSearch,
    publish: Radio,
    transform: Settings,
    retry: RotateCw,
    reject: Ban,
  }[action];
  return (
    <g
      opacity={opacity}
      transform={
        'translate(68 ' +
        (-36 + (action === 'receive' || action === 'store' ? -42 * (1 - u) : 30 * (1 - u))) +
        ') rotate(' +
        (['transform', 'retry'].includes(action) ? u * 360 : 0) +
        ')'
      }
    >
      <circle
        r="23"
        fill={action === 'reject' ? '#bf3553' : '#163349'}
        stroke="#c5f8ff"
        strokeWidth="2"
      />
      <Glyph x="-14" y="-14" size={28} color="#ffda8c" />
    </g>
  );
}
function arc(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - 130 * t * (1 - t) };
}
const prefersReducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

function camera(d: Direction, t: number) {
  const [a, b, c] = d.actors;
  const focus = t < 0.5 ? arc(a, b, ease((t - 0.23) / 0.22)) : arc(b, c, ease((t - 0.54) / 0.22));
  const strength =
    d.camera === 'wide' || prefersReducedMotion()
      ? 0
      : d.camera === 'push'
        ? ease(t)
        : d.camera === 'pull'
          ? 1 - ease(t)
          : ease(t / 0.2) * ease((1 - t) / 0.16);
  const k = 1 + (d.zoom - 1) * strength;
  const target = d.camera === 'follow' ? focus : b;
  const x = clamp(450 - target.x * k, 900 * (1 - k), 0);
  const y = clamp(168 - target.y * k, 370 * (1 - k), 0);
  // Keep the entire illustration and caption in frame during a camera move.
  // Secondary subjects recede as the lens moves away from them.
  function project(actor: Point) {
    const distance = Math.hypot(actor.x - target.x, actor.y - target.y);
    const prominence = 1 - ease(distance / 370);
    const scale = (1 + (k - 1) * (0.6 * prominence - 0.3 * (1 - prominence))) / k;
    return {
      // Bound lateral travel so even a 2x zoom leaves room for both neighboring subjects.
      x: clamp(
        (actor.x + clamp(actor.x * (k - 1) + x, -93, 93) - x) / k,
        (-x + 5) / k + 100 * scale,
        (895 - x) / k - 100 * scale,
      ),
      y: clamp(actor.y, (-y + 2) / k + 96 * scale, (368 - y) / k - 118 * scale),
      scale,
    };
  }
  return { transform: 'translate(' + x + ' ' + y + ') scale(' + k + ')', project };
}
export function Director({
  animation,
  layout,
  time,
  onMove,
  onPick,
  onPause,
  onInspect,
}: {
  animation: AnimationSpec;
  layout: Direction;
  time: number;
  onMove?: MoveActor;
  onPick: (i: number) => void;
  onPause: () => void;
  onInspect: () => void;
}) {
  const ui = useUI();
  const lang = useLang();
  const uid = useId();
  const group = useRef<SVGGElement>(null);
  const drag = useRef<{ index: number; offset: Point; origin: Point; pointer: number } | null>(
    null,
  );
  const [temp, setTemp] = useState<Point>();
  const at = Math.round(time * 1000);
  const objects = [...layout.actors, ...(layout.layers ?? [])];
  const positions = objects.map((actor, i) => ({
    ...pose(actor, at),
    ...(drag.current?.index === i ? temp : undefined),
  }));
  const view = camera(layout, time);
  const actors = positions.slice(0, 3).map((a) => view.project(a));
  const active = time < 0.34 ? 0 : time < 0.65 ? 1 : 2;
  const beat = animation.beats[active];
  function point(e: PointerEvent) {
    const ctm = group.current?.getScreenCTM();
    if (!ctm) return null;
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  }
  function start(e: PointerEvent<SVGGElement>, i: number) {
    if (!onMove || e.button !== 0 || drag.current) return;
    const p = point(e);
    if (!p) return;
    onPause();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture is unavailable
    }
    drag.current = {
      index: i,
      pointer: e.pointerId,
      origin: { x: p.x, y: p.y },
      offset: { x: p.x - positions[i].x, y: p.y - positions[i].y },
    };
  }
  function move(e: PointerEvent, finish = false) {
    const state = drag.current;
    if (!state || state.pointer !== e.pointerId) return;
    const p = point(e);
    if (!p) {
      if (finish) {
        drag.current = null;
        setTemp(undefined);
      }
      return;
    }
    const shifted = Math.hypot(p.x - state.origin.x, p.y - state.origin.y) > 4;
    const pos = {
      x: Math.round(clamp(p.x - state.offset.x, 105, 795)),
      y: Math.round(clamp(p.y - state.offset.y, 98, 248)),
    };
    if (finish) {
      drag.current = null;
      setTemp(undefined);
      if (shifted) onMove?.(state.index, pos, at);
      else if (state.index < 3) onPick(state.index);
      else onMove?.(state.index, undefined, at);
    } else if (shifted) setTemp(pos);
  }
  const pathId = uid + 'grid';
  const fade =
    onMove || prefersReducedMotion()
      ? 1
      : ease(time / 0.08) * ease((1 - time) / 0.08);
  return (
    <section className="director" inert={fade < 0.35} style={{ opacity: fade }}>
      <header>
        <span>
          {animation.title}　 /　 0{active + 1}　·　03
        </span>
        <h2>{beat.caption}</h2>
      </header>
      <svg
        className="set"
        viewBox="0 0 900 370"
        aria-label={lang === 'en' ? 'Storyboard' : '分镜舞台'}
      >
        <defs>
          <pattern id={pathId} width="90" height="45" patternUnits="userSpaceOnUse">
            <path d="M0 0L90 45M90 0L0 45" stroke="#88d9ff" strokeOpacity=".12" />
          </pattern>
          <radialGradient id={uid + 'halo'}>
            <stop stopColor="#63deff" stopOpacity=".55" />
            <stop offset="1" stopColor="#35d5ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g ref={group} className="camera" transform={view.transform}>
          <rect width="900" height="370" fill={'url(#' + pathId + ')'} />
          {actors.slice(0, 2).map((a, i) => {
            const b = actors[i + 1],
              t = clamp((time - 0.18 - i * 0.32) / 0.32);
            const p = arc(a, b, t);
            const d =
              'M' +
              a.x +
              ' ' +
              a.y +
              ' Q' +
              (a.x + b.x) / 2 +
              ' ' +
              ((a.y + b.y) / 2 - 65) +
              ' ' +
              b.x +
              ' ' +
              b.y;
            return (
              <g key={i}>
                <path d={d} stroke="#264969" fill="none" strokeWidth="10" />
                <path d={d} stroke="#72d7f8" fill="none" strokeWidth="2" strokeDasharray="6 6" />
                <path
                  d={d}
                  stroke="#78e6ff"
                  fill="none"
                  strokeWidth="3"
                  pathLength="1"
                  strokeDasharray={t + ' 1'}
                />
                <circle cx={p.x} cy={p.y} r="22" fill={'url(#' + uid + 'halo)'} />
                <circle cx={p.x} cy={p.y} r="7" fill="#ffc95e" stroke="white" strokeWidth="3" />
              </g>
            );
          })}
          {actors.map((actor, i) => {
            const selected = active === i;
            const name = animation.beats[i].title;
            return (
              <g
                key={i}
                className="actor"
                transform={'translate(' + actor.x + ' ' + actor.y + ')'}
                role="button"
                tabIndex={0}
                aria-label={ui.locateTo(name)}
                style={{ cursor: onMove ? 'grab' : 'pointer' }}
                onPointerDown={(e) => start(e, i)}
                onPointerMove={(e) => move(e)}
                onPointerUp={(e) => move(e, true)}
                onPointerCancel={() => {
                  drag.current = null;
                  setTemp(undefined);
                }}
                onClick={() => {
                  if (!onMove) onPick(i);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onPick(i);
                  }
                }}
              >
                <g transform={'scale(' + actor.scale * positions[i].size + ')'}>
                  <rect x="-100" y="-96" width="200" height="213" fill="transparent" />
                  <ellipse
                    cy="30"
                    rx="120"
                    ry="78"
                    fill={'url(#' + uid + 'halo)'}
                    opacity={selected ? 1 : 0.26}
                  />
                  <ellipse
                    cy="34"
                    rx="96"
                    ry="40"
                    fill="none"
                    stroke={selected ? '#75edff' : '#467595'}
                    strokeDasharray={selected ? '6 4' : 'none'}
                    strokeWidth="2"
                  />
                  <g transform={'translate(-95 ' + (-96 - (selected ? 5 : 0)) + ')'}>
                    <svg width="190" height="171">
                      <StationArt station={layout.actors[i]} />
                    </svg>
                  </g>
                  {selected && (
                    <Activity
                      action={beat.action}
                      t={
                        prefersReducedMotion()
                          ? 1
                          : clamp((time - [0.05, 0.34, 0.65][i]) / 0.28)
                      }
                    />
                  )}
                  <rect
                    x="-99"
                    y="78"
                    width="198"
                    height="40"
                    rx="20"
                    fill={selected ? '#ffbe65' : '#142d4a'}
                    stroke={selected ? '#ffe3a9' : '#49708b'}
                  />
                  <text
                    y="105"
                    fill={selected ? '#301b11' : '#e4f6ff'}
                    textAnchor="middle"
                    fontSize="19"
                    fontWeight="bold"
                  >
                    {'0' + (i + 1) + '  ' + (name.length > 8 ? name.slice(0, 7) + '…' : name)}
                  </text>
                </g>
                <title>{name}</title>
              </g>
            );
          })}
          {layout.layers?.map((layer, i) => {
            const position = positions[i + 3];
            const p = view.project(position);
            return (
              <g
                key={i}
                className="prop"
                aria-label={layer.name}
                transform={`translate(${p.x} ${p.y}) scale(${position.size * p.scale})`}
                style={{ cursor: onMove ? 'grab' : 'default', touchAction: 'none' }}
                onPointerDown={(e) => start(e, i + 3)}
                onPointerMove={(e) => move(e)}
                onPointerUp={(e) => move(e, true)}
                onPointerCancel={() => {
                  drag.current = null;
                  setTemp(undefined);
                }}
              >
                <svg x="-90" y="-90" width="180" height="162">
                  <StationArt station={layer} />
                </svg>
                <text
                  y="92"
                  fill="#fff"
                  stroke="#0a213e"
                  strokeWidth="5"
                  paintOrder="stroke"
                  textAnchor="middle"
                  fontSize="23"
                >
                  {layer.name.slice(0, 9)}
                </text>
                <title>{layer.name}</title>
              </g>
            );
          })}
        </g>
      </svg>
      <footer>
        {beat.items.map((item, i) => (
          <span key={i} title={item}>
            {item}
          </span>
        ))}
        {!onMove && <button onClick={onInspect}>{ui.internalPrinciple} ↗</button>}
      </footer>
    </section>
  );
}
