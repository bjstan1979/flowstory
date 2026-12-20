import { useLang } from '../../shared/i18n';
import { copy } from '../../shared/language';
import { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import {
  AudioLines,
  BookOpen,
  CodeXml,
  FileText,
  MonitorPlay,
  Map,
  Check,
  Play,
  Package,
} from 'lucide-react';
import type { StationSpec } from '../../schema/explainer';
import './factory.css';

interface Props {
  time: number;
  station: StationSpec;
  xray: boolean;
  playing: boolean;
  onMap: () => void;
  onInspect: () => void;
  onPause: () => void;
}

export function Factory({ time, station, xray, onMap, onInspect, onPause, playing }: Props) {
  const lang = useLang();
  const tr = copy(lang);
  const inputs = [
    {
      title: tr('故事剧本', 'Script'),
      type: 'JSON',
      color: '#7350c9',
      Icon: FileText,
      note: tr(
        '站点、路线和每一镜的旁白都写在剧本里。打包前会对特殊字符做转义。',
        'The script lists stations, routes and narration. Special characters are escaped before packaging.',
      ),
    },
    {
      title: tr('旁白音轨', 'Voice'),
      type: 'MP3',
      color: '#ce4269',
      Icon: AudioLines,
      note: tr(
        '有配音时，声音会编码成文本嵌入网页。没有配音时，播放器按字幕长度计时。',
        'The page stores audio as encoded text. Without audio, caption length sets the pace.',
      ),
    },
    {
      title: tr('播放模板', 'Player'),
      type: 'HTML',
      color: '#167d99',
      Icon: MonitorPlay,
      note: tr(
        '模板自带画面、样式和交互逻辑。打包时，把剧本和音轨填入预留位置。',
        'The template contains the visuals, styles and controls. The packer inserts the script and audio.',
      ),
    },
  ];
  const phases = [
    [
      0,
      tr('进入车间', 'Workshop'),
      tr('三种材料，一条装配线', 'Three ingredients, one assembly line'),
    ],
    [
      0.32,
      tr('准备材料', 'Prepare'),
      tr('剧本、音轨和播放器各就各位', 'Get the script, audio and player ready'),
    ],
    [
      0.54,
      tr('汇合', 'Combine'),
      tr('将剧本和语音写入播放器模板', 'Insert the script and audio into the player'),
    ],
    [
      0.81,
      tr('封装', 'Package'),
      tr('把所有内容保存在同一个文件里', 'Save everything in one file'),
    ],
    [
      1,
      tr('输出网页', 'Export'),
      tr('一个 HTML 文件就能带走整部讲解', 'Take the whole story with you in one HTML file'),
    ],
    [1.37, tr('打开网页', 'Open'), tr('浏览器直接播放，无需联网', 'Play it offline in a browser')],
  ] as const;
  const root = useRef<HTMLDivElement>(null);
  const timeline = useRef<gsap.core.Timeline | null>(null);
  const [portrait, setPortrait] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const phase = Math.max(0, phases.filter(([t]) => time >= t).length - 1);
  const cx = portrait ? 260 : 540,
    cy = portrait ? 312 : 230;
  const outX = portrait ? 260 : 894,
    outY = portrait ? 568 : 230;
  const positions = inputs.map((_, i) => (portrait ? [92 + 168 * i, 78] : [131, 77 + 153 * i]));
  useLayoutEffect(() => {
    if (playing) setSelected(null);
  }, [playing]);
  const reduced = useRef(false);
  useLayoutEffect(() => {
    const el = root.current!;
    const observer = new ResizeObserver(() => setPortrait(el.clientWidth < el.clientHeight * 1.2));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const el = root.current!;
    reduced.current =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ paused: true, defaults: { ease: 'power2.inOut' } });
      timeline.current = tl;
      tl.fromTo('.linework', { opacity: 0 }, { opacity: 1, duration: 0.12 }, 0.14)
        .fromTo(
          '.machine',
          { scale: 0.6, opacity: 0, transformOrigin: '50% 50%' },
          { scale: 1, opacity: 1, duration: 0.17 },
          0.1,
        )
        .to('.door-left', { x: -126, duration: 0.13 }, 0.235)
        .to('.door-right', { x: 126, duration: 0.13 }, 0.235)
        .fromTo('.lid', { y: 68 }, { y: 0, duration: 0.15 }, 0.22)
        .fromTo('.material', { opacity: 0 }, { opacity: 1, stagger: 0.055, duration: 0.08 }, 0.25);
      positions.forEach(([x, y], i) => {
        const dx = cx - x,
          dy = cy - y;
        const offset = (portrait ? 68 : 106) / Math.hypot(dx, dy);
        tl.fromTo(
          '.parcel' + i,
          {
            x: dx * offset,
            y: dy * offset,
            scale: portrait ? 0.64 : 0.82,
            opacity: 0,
            transformOrigin: '50% 50%',
          },
          { opacity: 1, duration: 0.04 },
          0.42 + i * 0.085,
        )
          .to(
            '.parcel' + i,
            { x: cx - x, y: cy - y, scale: 0.55, duration: 0.22 },
            0.46 + i * 0.085,
          )
          .to('.parcel' + i, { opacity: 0, duration: 0.025 }, 0.68 + i * 0.085)
          .fromTo(
            '.light' + i,
            { fill: '#506582' },
            { fill: inputs[i].color, duration: 0.025 },
            0.66 + i * 0.085,
          );
      });
      tl.to('.lid', { y: 59, duration: 0.07 }, 0.84)
        .fromTo(
          '.spark',
          { opacity: 0, scale: 0.3, transformOrigin: '50% 50%' },
          { opacity: 1, scale: 1, duration: 0.06 },
          0.87,
        )
        .to('.spark', { opacity: 0, duration: 0.07 }, 0.93)
        .to('.lid', { y: 0, duration: 0.08 }, 0.94)
        .fromTo(
          '.product',
          { opacity: 0, x: 0, y: 0, scale: 0.45, transformOrigin: '50% 50%' },
          { opacity: 1, duration: 0.06 },
          0.98,
        )
        .to('.product', { x: outX - cx, y: outY - cy, scale: 1, duration: 0.23 }, 1.03)
        .to('.plant', { opacity: 0.025, duration: 0.16 }, 1.3)
        .to('.product', { x: 0, y: 0, scale: 0.75, duration: 0.17 }, 1.3)
        .to('.product', { opacity: 0, duration: 0.06 }, 1.45)
        .fromTo(
          '.page',
          { opacity: 0, scale: 0.15, transformOrigin: '50% 50%' },
          { opacity: 1, scale: 1, duration: 0.16 },
          1.44,
        )
        .fromTo(
          '.page-progress',
          { scaleX: 0.02, transformOrigin: 'left center' },
          { scaleX: 1, ease: 'none', duration: 0.28 },
          1.57,
        )
        .to('.page', { scale: 0.86, opacity: 0, duration: 0.1 }, 1.84);
    }, el);
    return () => ctx.revert();
  }, [portrait]);
  useLayoutEffect(() => {
    // A paused timeline is sampled from the narrator clock in either direction.
    const still = [0.24, 0.41, 0.75, 0.93, 1.27, 1.76];
    timeline.current?.time(reduced.current ? still[phase] : time);
  }, [time, phase, portrait]);
  const opacity = Math.min(1, Math.max(0, (time - 0.08) / 0.12), Math.max(0, (1.98 - time) / 0.14));
  const visible = opacity > 0.35;
  const pageW = portrait ? 480 : 650;
  return (
    <div
      ref={root}
      className="factory"
      aria-hidden={!visible}
      inert={!visible}
      style={{ opacity, pointerEvents: visible ? 'auto' : 'none' }}
    >
      <div className="factory-tools">
        <button onClick={onMap}>
          <Map size={16} />
          {tr('返回全景', 'Back to map')}
        </button>
        <button onClick={onInspect}>
          <BookOpen size={16} />
          {tr('内部原理', 'Inside the packer')}
        </button>
      </div>
      <div className="factory-title">
        <b>
          {station.metaphorTitle}　/　{phases[phase][1]}
        </b>
        <h2>{phases[phase][2]}</h2>
      </div>
      <svg
        className="factory-drawing"
        viewBox={portrait ? '0 0 520 656' : '0 0 1060 460'}
        aria-label={tr(
          '三种材料进入打包机，输出可离线打开的网页',
          'Three inputs become a web page that works offline',
        )}
      >
        <defs>
          <clipPath id="factory-window">
            <rect x="-111" y="-90" width="222" height="183" rx="20" />
          </clipPath>
          <linearGradient id="casing" x2=".3" y2="1">
            <stop stopColor="#fff" />
            <stop offset="1" stopColor="#c6d9ec" />
          </linearGradient>
          <linearGradient id="metal" x2="0" y2="1">
            <stop stopColor="#435c82" />
            <stop offset="1" stopColor="#162b49" />
          </linearGradient>
          <linearGradient id="press" x2=".2" y2="1">
            <stop stopColor="#ffb546" />
            <stop offset="1" stopColor="#ec530e" />
          </linearGradient>
          <pattern
            id="teeth"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(35)"
          >
            <rect width="9" height="20" fill="#813a1d" />
          </pattern>
        </defs>
        <g className="plant">
          <g className="linework">
            {positions.concat([[outX, outY]]).map(([x, y], i) => {
              const color = inputs[i]?.color ?? '#e4732c';
              return (
                <g key={i}>
                  <path d={`M${cx} ${cy}L${x} ${y}`} stroke="#c5d6e8" strokeWidth="25" />
                  <path d={`M${cx} ${cy}L${x} ${y}`} stroke="#f9fcff" strokeWidth="18" />
                  <path
                    d={`M${cx} ${cy}L${x} ${y}`}
                    stroke={color}
                    strokeWidth="4"
                    strokeDasharray="6 10"
                    strokeDashoffset={(i === 3 ? -1 : 1) * time * 270}
                  />
                </g>
              );
            })}
            <g transform={`translate(${outX} ${outY})`}>
              <rect
                x="-90"
                y="-75"
                width="180"
                height="150"
                rx="24"
                stroke="#86a3c4"
                strokeDasharray="6 6"
                strokeWidth="2"
                fill="#edf5ff"
              />
              <Package x="-23" y="-42" size={46} color="#7993b1" />
              <text y="34" fill="#506d8c" fontSize="20">
                {tr('输出区', 'Output')}
              </text>
            </g>
          </g>
          {inputs.map(({ title, type, color, Icon }, i) => (
            <g key={type} transform={`translate(${positions[i].join(' ')})`}>
              <g
                className="material"
                role="button"
                tabIndex={time > 0.23 && time < 1.35 ? 0 : -1}
                aria-label={title}
                onClick={() => {
                  onPause();
                  setSelected(i);
                }}
                style={{ pointerEvents: time > 0.23 && time < 1.35 ? 'auto' : 'none' }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onPause();
                    setSelected(i);
                  }
                }}
              >
                <rect x="-77" y="-58" width="154" height="123" rx="21" fill={color} opacity=".19" />
                <rect
                  x="-77"
                  y="-63"
                  width="154"
                  height="122"
                  rx="21"
                  fill="white"
                  stroke={color}
                  strokeWidth="2"
                />
                <Icon x="-21" y="-52" size={42} color={color} />
                <text y="18" fontSize="22">
                  {title}
                </text>
                <text y="42" fontSize="15" fill={color}>
                  {type}　{time > 0.67 + i * 0.085 ? tr('已写入', 'Saved') : '＋'}
                </text>
              </g>
              <g className={'parcel' + i} pointerEvents="none">
                <rect
                  x="-29"
                  y="-29"
                  width="58"
                  height="58"
                  rx="14"
                  fill={color}
                  stroke="white"
                  strokeWidth="3"
                />
                <Icon x="-17" y="-17" size={34} color="white" />
              </g>
            </g>
          ))}
          <g transform={`translate(${cx} ${cy})`}>
            <g className="machine">
              <rect x="-132" y="-137" width="264" height="302" rx="35" fill="#9ab1cb" />
              <rect
                x="-132"
                y="-148"
                width="264"
                height="302"
                rx="35"
                fill="url(#casing)"
                stroke="white"
                strokeWidth="4"
              />
              <rect x="-111" y="-90" width="222" height="183" rx="20" fill="url(#metal)" />
              <text y="-111" fontSize="21" letterSpacing="3">
                {tr('单文件封装', 'All in one file')}
              </text>
              {[-1, 1].map((n) => (
                <g key={n}>
                  <path d={`M${n * 88} -73v150`} stroke="#7d98b7" strokeWidth="9" />
                  <circle cx={n * 106} cy="-118" r="5" fill="#8daac8" />
                </g>
              ))}
              <path d="M-78 69H78" stroke="#e6f1ff" strokeWidth="13" strokeLinecap="round" />
              <g className="lid">
                <rect x="-32" y="-88" width="64" height="60" fill="#9fb7d0" />
                <rect x="-78" y="-52" width="156" height="49" rx="10" fill="url(#press)" />
                <rect x="-71" y="-20" width="142" height="10" rx="3" fill="url(#teeth)" />
              </g>
              {inputs.map(({ color }, i) => (
                <g key={color}>
                  <rect
                    x="-54"
                    y={47 - i * 15}
                    width="108"
                    height="11"
                    rx="5"
                    fill={color}
                    opacity={time > 0.66 + i * 0.085 ? 1 : 0}
                  />
                  <circle
                    className={'light' + i}
                    cx={i * 38 - 38}
                    cy="122"
                    r="10"
                    stroke="white"
                    strokeWidth="3"
                  />
                </g>
              ))}
              <g clipPath="url(#factory-window)">
                {[-1, 1].map((side) => (
                  <g key={side} className={side < 0 ? 'door-left' : 'door-right'}>
                    <rect
                      x={side < 0 ? -113 : 1}
                      y="-90"
                      width="112"
                      height="184"
                      fill="url(#press)"
                    />
                    <rect
                      x={side < 0 ? -113 : 1}
                      y="60"
                      width="112"
                      height="18"
                      fill="url(#teeth)"
                    />
                    <rect x={side * 15 - 4} y="-25" width="8" height="46" rx="4" fill="#833e23" />
                    {[-1, 0, 1].map((n) => (
                      <path
                        key={n}
                        d={`M${side * 36} ${-56 + n * 9}h${side * 53}`}
                        stroke="#af5428"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    ))}
                  </g>
                ))}
              </g>
              <g className="spark">
                <circle cy="38" r="54" fill="#ffd884" opacity=".45" />
                <circle cy="38" r="30" fill="white" />
                <Check x="-19" y="19" size={38} color="#079072" />
              </g>
            </g>
          </g>
        </g>
        <g transform={`translate(${cx} ${cy})`} pointerEvents="none">
          <g className="product">
            <rect
              x="-84"
              y="-70"
              width="168"
              height="141"
              rx="21"
              fill="#107c71"
              stroke="white"
              strokeWidth="4"
            />
            <CodeXml x="-26" y="-56" size={52} color="white" />
            <text y="23" fontSize="23" fill="white">
              {tr('故事.html', 'story.html')}
            </text>
            <text y="49" fontSize="16" fill="white">
              {tr('可离线打开', 'Works offline')}
            </text>
          </g>
          <g className="page">
            <rect
              x={-pageW / 2}
              y="-164"
              width={pageW}
              height="328"
              rx="24"
              fill="white"
              stroke="#aabed4"
              strokeWidth="3"
            />
            {['#ef7554', '#ffc24b', '#44bd96'].map((c, i) => (
              <circle key={c} cx={-pageW / 2 + 24 + i * 19} cy="-139" r="6" fill={c} />
            ))}
            <text y="-132" fontSize="17">
              {tr('故事.html', 'story.html')}
            </text>
            <rect
              x={-pageW / 2 + 16}
              y="-111"
              width={pageW - 32}
              height="208"
              rx="14"
              fill="#e6f3ff"
            />
            <text y="-63" fontSize="27">
              {tr('互动讲解已就绪', 'Ready to play')}
            </text>
            <path d="M-136 9H136" stroke="#9dbada" strokeWidth="4" strokeDasharray="6 6" />
            {inputs.map(({ Icon, color, title, type }, i) => (
              <g key={type} transform={`translate(${(i - 1) * 136} 9)`}>
                <circle r="35" fill={color} />
                <Icon color="white" size={36} x="-18" y="-18" />
                <text y="61" fontSize="18">
                  {title}
                </text>
              </g>
            ))}
            <Play x={-pageW / 2 + 24} y="117" size={26} fill="#183651" />
            <rect
              x={-pageW / 2 + 67}
              y="126"
              width={pageW - 100}
              height="8"
              rx="4"
              fill="#cbd9e9"
            />
            <rect
              className="page-progress"
              x={-pageW / 2 + 67}
              y="126"
              width={pageW - 100}
              height="8"
              rx="4"
              fill="#eb6728"
            />
          </g>
        </g>
      </svg>
      <div className="factory-foot">
        {selected !== null && !playing ? (
          <button onClick={() => setSelected(null)}>{inputs[selected].note}　×</button>
        ) : xray ? (
          <code>
            {station.sourceRefs?.[0]?.file ?? tr('未登记源码出处', 'No source listed')}{' '}
            {station.sourceRefs?.[0]?.symbol}
          </code>
        ) : (
          <span>
            {time < 1.35
              ? tr('点选材料查看用途', 'Select an input to see its role')
              : tr('所有资源都在这一个文件里', 'All resources are in this file')}
          </span>
        )}
      </div>
    </div>
  );
}
