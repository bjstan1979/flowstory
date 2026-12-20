import { useLang } from '../../shared/i18n';
import { copy, type Copy } from '../../shared/language';
import { useEffect, useState, type ReactNode } from 'react';
import {
  Map,
  BookOpen,
  FileCode2,
  FileText,
  Check,
  X,
  Mic,
  HardDrive,
  AudioLines,
  Clock3,
  Volume2,
  Captions,
  ScanEye,
  MonitorPlay,
  ArrowRight,
  Braces,
  type LucideIcon,
} from 'lucide-react';
import { LESSONS, type Lesson } from '../../schema/lessons';
import { Mechanism } from './Mechanism';
import { ActionArt } from './ActionArt';
import type { ActSpec, TourStepSpec, AnimationSpec, StationSpec } from '../../schema/explainer';
import { getFallbackStepDurationMs } from '../hooks/useTourPlayer';
import { useUI } from '../../shared/i18n';
import './lesson.css';

const navy = '#203859',
  teal = '#078477',
  blue = '#286ac6',
  violet = '#7550cc',
  pink = '#cb4164',
  orange = '#e86724';
const range = (t: number, start: number, end: number) =>
  Math.max(0, Math.min(1, (t - start) / (end - start)));
const ease = (v: number) => v * v * (3 - 2 * v);
const row = (n: number) => Array.from({ length: n }, (_, i) => i);

// Decode the embedded clip only while its scene is mounted. No speaker connection.
function usePeaks(src?: string) {
  const [bars, setBars] = useState<number[]>([]);
  useEffect(() => {
    if (!src || !window.OfflineAudioContext) return;
    let active = true;
    async function decode(data: string) {
      const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (c) =>
        c.charCodeAt(0),
      );
      const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(bytes.buffer);
      const samples = audio.getChannelData(0);
      const peaks = row(42).map((i) => {
        let peak = 0;
        for (
          let j = Math.floor((i * samples.length) / 42);
          j < ((i + 1) * samples.length) / 42;
          j++
        )
          peak = Math.max(peak, Math.abs(samples[j]));
        return peak;
      });
      const max = Math.max(0.01, ...peaks);
      if (active) setBars(peaks.map((p) => p / max));
    }
    decode(src).catch(() => {}); // The timer illustration also works without a decodable track.
    return () => {
      active = false;
    };
  }, [src]);
  return bars;
}

function Badge({
  icon: Icon,
  color,
  x = 0,
  y = 0,
  r = 30,
}: {
  icon: LucideIcon;
  color: string;
  x?: number;
  y?: number;
  r?: number;
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={color} stroke="white" strokeWidth="4" />
      <Icon x={-r * 0.53} y={-r * 0.53} size={r * 1.06} color="white" />
    </g>
  );
}
function Sheet({ color, children }: { color: string; children: ReactNode }) {
  return (
    <g>
      <rect x="-106" y="-85" width="212" height="178" rx="20" fill={color} opacity=".2" />
      <rect
        x="-106"
        y="-94"
        width="212"
        height="178"
        rx="20"
        fill="white"
        stroke={color}
        strokeWidth="2"
      />
      {children}
    </g>
  );
}
function Wave({ bars, t, color }: { bars: number[]; t: number; color: string }) {
  return (
    <g>
      {row(42).map((i) => {
        const size = 5 + 58 * (bars[i] ?? Math.abs(Math.sin(i * 0.57) * Math.cos(i * 1.29)));
        return (
          <rect
            key={i}
            x={i * 4.4 - 92}
            y={-size / 2}
            width="3.1"
            height={size}
            rx="1.5"
            fill={i / 42 < t ? color : '#ccdbed'}
          />
        );
      })}
      <path d={`M${t * 184 - 92} -38v76`} stroke={color} strokeWidth="2" />
    </g>
  );
}
function Dial({ t, color, icon: Icon }: { t: number; color: string; icon: LucideIcon }) {
  return (
    <g>
      <circle r="91" fill="white" stroke="#cbdcee" strokeWidth="10" />
      <circle
        r="91"
        fill="none"
        stroke={color}
        pathLength="1"
        strokeDasharray={`${t} 1`}
        strokeWidth="10"
        transform="rotate(-90)"
        strokeLinecap="round"
      />
      {row(24).map((i) => (
        <path
          key={i}
          d="M0 -78v7"
          transform={`rotate(${i * 15})`}
          stroke="#8da6c1"
          strokeWidth="3"
        />
      ))}
      <g transform={`rotate(${t * 360})`}>
        <circle cy="-91" r="11" fill={color} stroke="white" strokeWidth="3" />
      </g>
      <Icon color={color} x="-24" y="-44" size={48} />
      <text y="39" fontSize="28">
        {Math.round(t * 100)}%
      </text>
    </g>
  );
}
function Terminal({ t, lines }: { t: number; lines: string[] }) {
  return (
    <g>
      <rect x="-126" y="-87" width="252" height="175" rx="17" fill={navy} />
      {[pink, '#ffcb64', '#70e2bf'].map((c, i) => (
        <circle key={c} cx={-105 + i * 17} cy="-65" r="5" fill={c} />
      ))}
      <g textAnchor="start" fontFamily="monospace" fontSize="16">
        {lines.map((s, i) => (
          <text key={i} x="-111" y={-26 + i * 29} fill={i % 2 ? '#9cebd9' : 'white'}>
            {s.slice(0, Math.ceil(s.length * range(t, i * 0.19, i * 0.19 + 0.37)))}
          </text>
        ))}
      </g>
    </g>
  );
}
type Panel = [string, string, ReactNode];
type Panels = [Panel, Panel, Panel];

function translate(tr: Copy, t: number): Panels {
  const files = ['compiler.ts', 'layout.ts', 'tts.ts'];
  return [
    [
      tr('打开代码仓库', 'Open a repository'),
      tr('以 FlowStory 的源码为例', 'Start with FlowStory’s own code'),
      <g>
        <path d="M-108 56V-51Q-108-65-94-65H-32L-10-43H104V56Z" fill="#3475b7" />
        {files.map((file, i) => (
          <g
            key={file}
            transform={`translate(0 ${16 + (i * 37 - 85) * ease(range(t, 0.09, 0.34))})`}
          >
            <rect
              x="-91"
              y="-24"
              width="182"
              height="48"
              rx="9"
              fill="white"
              stroke="#88afd9"
              strokeWidth="2"
            />
            <FileCode2 x="-80" y="-15" size="25" color={blue} />
            <text x="12" y="4" fontSize="18">
              {file}
            </text>
          </g>
        ))}
        <path d={`M-116 30 L116 30 103 86H-103Z`} fill="#569dea" />
        <Braces x="-18" y="39" size="36" color="white" />
      </g>,
    ],
    [
      tr('AI 拆解职责', 'AI identifies roles'),
      tr('把技术名称换成生活角色', 'Give each part a familiar job'),
      <g>
        <path d="M0 -48V-85" stroke={navy} strokeWidth="8" />
        <circle cy="-87" r={9 + range(t, 0.3, 0.45) * 5} fill={violet} />
        <rect x="-106" y="-24" width="212" height="53" rx="18" fill={violet} />
        <rect x="-90" y="-62" width="180" height="128" rx="39" fill="url(#bot)" />
        <rect x="-77" y="-49" width="154" height="89" rx="30" fill={navy} />
        {[-1, 1].map((n) => (
          <rect
            key={n}
            x={n * 33 - 8 + 6 * Math.sin(t * 17)}
            y="-26"
            width="16"
            height="29"
            rx="8"
            fill="#9affe8"
          />
        ))}
        <path
          d={`M-15 15q15 ${20 * range(t, 0.32, 0.68)} 30 0`}
          stroke="white"
          fill="none"
          strokeWidth="4"
        />
        {row(3).map((i) => (
          <circle
            key={i}
            cx={i * 22 - 22}
            cy="83"
            r="6"
            fill={t > 0.37 + 0.09 * i ? violet : '#ced8e8'}
          />
        ))}
      </g>,
    ],
    [
      tr('生成故事剧本', 'Write the story'),
      tr('为每个角色保留源码出处', 'Link each role to its source'),
      <Sheet color={violet}>
        <text y="-61" fill={violet}>
          {tr('剧本.json', 'story.json')}
        </text>
        {[tr('打包厂', 'Packer'), tr('排版师', 'Layout'), tr('录音棚', 'Voice')].map((v, i) => (
          <g key={v} opacity={0.12 + 0.88 * range(t, 0.54 + i * 0.09, 0.66 + i * 0.09)}>
            <text x="-53" y={-23 + i * 38} fontSize="17">
              {files[i].split('.')[0]}
            </text>
            <ArrowRight size="17" x="-9" y={-37 + i * 38} color={violet} />
            <text x="55" y={-23 + i * 38} fill={violet}>
              {v}
            </text>
          </g>
        ))}
      </Sheet>,
    ],
  ];
}
function validate(tr: Copy, t: number): Panels {
  const checks = [
    tr('字段完整', 'Fields complete'),
    tr('连线有效', 'Links valid'),
    tr('镜头存在', 'Shots present'),
  ];
  return [
    [
      tr('送入两份剧本', 'Try two scripts'),
      tr('一份正常，一份引用了不存在的站点', 'One points to a missing station'),
      <g>
        {[tr('正确剧本', 'Valid script'), tr('错误示例', 'Broken script')].map((s, i) => (
          <g
            key={s}
            transform={`translate(${-30 * (1 - ease(range(t, 0.08, 0.27)))} ${i * 92 - 47})`}
          >
            <rect
              x="-106"
              y="-36"
              width="212"
              height="72"
              rx="15"
              fill="white"
              stroke={i ? pink : teal}
              strokeWidth="2"
            />
            <FileText x="-88" y="-19" size="38" color={i ? pink : teal} />
            <text x="24" y="7">
              {s}
            </text>
          </g>
        ))}
      </g>,
    ],
    [
      tr('逐项核对', 'Check the details'),
      tr('先检查结构，再核对站点引用', 'Check structure, then station links'),
      <Sheet color={teal}>
        {checks.map((s, i) => (
          <g key={s} transform={`translate(0 ${i * 50 - 51})`}>
            <text x="-22" y="5">
              {s}
            </text>
            <Badge icon={Check} r={17} x={68} color={t > 0.32 + i * 0.14 ? teal : '#cddcea'} />
          </g>
        ))}
        <g
          opacity={t > 0.18 && t < 0.74 ? 1 : 0}
          transform={`translate(0 ${-81 + 164 * range(t, 0.18, 0.74)})`}
        >
          <rect x="-103" y="-12" width="206" height="23" fill="#46e0b9" opacity=".24" />
          <path d="M-103 0H103" stroke="#18ad92" strokeWidth="4" />
        </g>
      </Sheet>,
    ],
    [
      tr('放行或拦截', 'Accept or stop'),
      tr('悬空连线会阻止编译', 'A broken link blocks the build'),
      <g>
        {[tr('校验通过', 'Passed'), tr('连线断开', 'Broken link')].map((s, i) => (
          <g
            key={s}
            opacity={0.25 + 0.75 * range(t, 0.65 - i * 0.14, 0.75 - i * 0.14)}
            transform={`translate(0 ${i * 100 - 48})`}
          >
            <Badge icon={i ? X : Check} x={-76} color={i ? pink : teal} />
            <text x="25" y="7" fill={i ? pink : teal}>
              {s}
            </text>
          </g>
        ))}
      </g>,
    ],
  ];
}
function studio(tr: Copy, t: number, bars: number[], narration: string): Panels {
  return [
    [
      tr('提取旁白', 'Read narration'),
      tr('根据台词和音色查找缓存', 'Look up the text and voice'),
      <Sheet color={pink}>
        <Badge icon={FileText} y={-55} color={pink} r={25} />
        {row(3).map((i) => (
          <text
            key={i}
            y={i * 31 + 1}
            fontSize="18"
            fill={range(t, 0.09, 0.39) * 3 >= i ? navy : '#aabbd0'}
          >
            {narration.slice(i * 9, i * 9 + 9)}
          </text>
        ))}
      </Sheet>,
    ],
    [
      tr('合成语音', 'Generate speech'),
      tr('首次合成后保存 MP3', 'Save the first recording as MP3'),
      <g>
        <rect x="-43" y="-92" width="86" height="117" rx="43" fill={pink} />
        <Mic x="-30" y="-60" size="60" color="white" />
        <path
          d="M-63 -18a63 63 0 0 0 126 0M0 45V78M-36 78h72"
          fill="none"
          stroke={navy}
          strokeWidth="10"
          strokeLinecap="round"
        />
        {[-1, 1].map((n) =>
          row(4).map((i) => (
            <path
              key={n * 10 + i}
              d={`M${n * (65 + i * 13)} -43v${10 + 36 * Math.abs(Math.sin(t * 30 + i))}`}
              stroke={pink}
              strokeWidth="7"
              strokeLinecap="round"
            />
          )),
        )}
      </g>,
    ],
    [
      tr('本地缓存', 'Local cache'),
      tr('相同台词和音色可以复用', 'Reuse matching text and voice'),
      <Sheet color={teal}>
        <text y="-62" fill={teal}>
          {tr('旁白.mp3', 'voice.mp3')}
        </text>
        <Wave t={range(t, 0.3, 0.76)} bars={bars} color={pink} />
        <g opacity={range(t, 0.65, 0.8)}>
          <HardDrive size="26" x="-70" y="42" color={teal} />
          <text x="22" y="63" fill={teal}>
            {tr('已保存', 'Saved')}
          </text>
        </g>
      </Sheet>,
    ],
  ];
}
function sync(tr: Copy, t: number, bars: number[]): Panels {
  return [
    [
      tr('选择播放通道', 'Pick a channel'),
      tr('有配音且未静音时使用音轨', 'Play audio if available and unmuted'),
      <Sheet color={blue}>
        {[Volume2, Captions].map((Icon, i) => (
          <g key={i} transform={`translate(0 ${i * 78 - 43})`}>
            <Icon size={35} x="-82" y="-17" color={i ? '#a1b2c4' : blue} />
            <text y="6" x="-6" fill={i ? '#a1b2c4' : navy}>
              {i ? tr('字幕', 'Captions') : tr('语音', 'Audio')}
            </text>
            <rect x="35" y="-13" width="54" height="26" rx="13" fill={i ? '#cedbec' : blue} />
            <circle cx={i ? 48 : 48 + 28 * ease(range(t, 0.1, 0.29))} r="10" fill="white" />
          </g>
        ))}
      </Sheet>,
    ],
    [
      tr('读取音轨位置', 'Read audio position'),
      bars.length
        ? tr('当前播放时间 ÷ 音轨总时长', 'Elapsed time ÷ track length')
        : tr('无音轨，用字幕计时示意', 'No audio. Using caption timing'),
      <g>
        <rect x="-115" y="-87" width="230" height="174" rx="23" fill={navy} />
        <AudioLines size={27} x="-13" y="-75" color="#89eada" />
        <Wave t={t} color="#62e4bc" bars={bars} />
        <text y="67" fill="white" fontSize="18">
          {bars.length ? tr('旁白波形', 'Audio waveform') : tr('波形示意', 'Sample waveform')}
        </text>
      </g>,
    ],
    [
      tr('同步推进画面', 'Move in sync'),
      tr('拖动进度条，观察光球的位置', 'Scrub to move the dot'),
      <Dial t={t} color={teal} icon={MonitorPlay} />,
    ],
  ];
}
function timing(tr: Copy, t: number, narration: string): Panels {
  const seconds = getFallbackStepDurationMs(narration) / 1000;
  return [
    [
      tr('切换到字幕', 'Use captions'),
      tr('静音或没有音频时启用', 'When muted or audio is missing'),
      <g>
        <rect x="-116" y="-76" width="232" height="152" rx="20" fill={navy} />
        <Captions size={56} x="-28" y="-60" color="#85e9d4" />
        <text y="28" fill="white" fontSize="19">
          {narration.slice(0, 10)}
        </text>
        <text y="54" fill="#b0cbeb" fontSize="16">
          {tr('本句长度', 'Characters')}　{narration.length}
        </text>
      </g>,
    ],
    [
      tr('估算阅读时间', 'Estimate reading time'),
      tr('每个字符 0.22 秒，最短 3.6 秒', '0.22 s per character, minimum 3.6 s'),
      <Sheet color={orange}>
        <text y="-47" fontSize="18">
          {tr('按 1 倍速计算', 'At normal speed')}
        </text>
        <text y="-4" fill={orange} fontSize="25">
          {narration.length} × 0.22
        </text>
        <path d="M-72 15H72" stroke="#cbd9e6" strokeWidth="2" />
        <text y="56" fontSize="29">
          {seconds.toFixed(2)} {tr('秒', 's')}
        </text>
      </Sheet>,
    ],
    [
      tr('计时示范', 'Countdown'),
      tr('用当前镜头进度演示剩余时长', 'Watch the time left in this shot'),
      <g>
        <circle r="91" fill="white" stroke="#f0dac8" strokeWidth="11" />
        <circle
          r="91"
          stroke={orange}
          strokeWidth="11"
          pathLength="1"
          fill="none"
          strokeDasharray={`${1 - t} 1`}
          transform="rotate(-90)"
          strokeLinecap="round"
        />
        <Clock3 x="-23" y="-60" size={46} color={orange} />
        <text y="24" fontSize="34">
          {(seconds * (1 - t)).toFixed(1)}
        </text>
        <text y="57" fontSize="18">
          {tr('秒', 's')}
        </text>
      </g>,
    ],
  ];
}
function trace(tr: Copy, t: number, station: StationSpec, xray: boolean): Panels {
  const ref = station.sourceRefs?.[0];
  const file = ref?.file.split('/') ?? [];
  const visible = xray || t > 0.55;
  return [
    [
      tr('科普视图', 'Story view'),
      tr('先看站点在做什么', 'See what the station does'),
      <Sheet color={violet}>
        <Badge icon={BookOpen} color={violet} y={-38} r={39} />
        <text y="36">{station.metaphorTitle}</text>
        <text y="63" fontSize="16" fill={violet}>
          {station.roleBadge}
        </text>
      </Sheet>,
    ],
    [
      tr('切换视角', 'Switch views'),
      tr('按 X 或点击技术透视开关', 'Press X or select X-Ray'),
      <g>
        <circle r="93" fill="#e3dafa" stroke="white" strokeWidth="6" />
        <ScanEye color={violet} x="-54" y="-68" size="108" />
        <rect x="-50" y="43" width="100" height="40" rx="20" fill={xray ? violet : '#849ab4'} />
        <circle cx={xray ? 29 : -29} cy="63" r="16" fill="white" />
        <path d={`M-73 ${-70 + 110 * ((t * 3) % 1)}h146`} stroke="#a884ee" strokeWidth="4" />
      </g>,
    ],
    [
      xray ? tr('真实源码出处', 'Source reference') : tr('源码定位示范', 'Example reference'),
      ref
        ? tr('从站点记录找到对应文件与符号', 'Find the file and symbol')
        : tr('此站未登记源码引用', 'No source listed'),
      <Terminal
        t={xray ? 1 : visible ? range(t, 0.55, 0.85) : 0}
        lines={
          ref
            ? [file.slice(0, -1).join('/') + '/', file.at(-1)!, ref.symbol ?? '', ref.lines ?? '']
            : ['—']
        }
      />,
    ],
  ];
}
interface Props {
  act: ActSpec;
  focus: TourStepSpec['focus'];
  kind: Lesson | 'sequence';
  animation?: AnimationSpec;
  station: StationSpec;
  time: number;
  narration: string;
  audio?: string;
  xray: boolean;
  onMap: () => void;
  onInspect: () => void;
  onXray: () => void;
  onSeek: (t: number) => void;
}
export function LessonScene({
  act,
  focus,
  kind,
  animation,
  station,
  time,
  narration,
  audio,
  xray,
  onXray,
  onMap,
  onInspect,
  onSeek,
}: Props) {
  const bars = usePeaks(kind === 'narrate' || kind === 'sync' ? audio : undefined);
  const phase = time < 0.34 ? 0 : time < 0.65 ? 1 : 2;
  const lang = useLang();
  const tr = copy(lang);
  const ui = useUI();
  const reduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const t = reduced ? (animation?.stage ? [0.33, 0.64, 0.89] : [0.29, 0.58, 0.88])[phase] : time;
  const panels: Panel[] =
    animation?.visual || animation?.stage
      ? []
      : kind === 'sequence'
        ? animation!.beats.map((beat, i) => [
            beat.title,
            beat.caption,
            <ActionArt
              beat={beat}
              progress={range(t, [0.08, 0.34, 0.65][i], [0.33, 0.64, 0.89][i])}
            />,
          ])
        : kind === 'translate'
          ? translate(tr, t)
          : kind === 'validate'
            ? validate(tr, t)
            : kind === 'narrate'
              ? studio(tr, t, bars, narration)
              : kind === 'sync'
                ? sync(tr, t, bars)
                : kind === 'timing'
                  ? timing(tr, t, narration)
                  : trace(tr, t, station, xray);
  const opacity = Math.min(range(time, 0.045, 0.14), 1 - range(time, 0.9, 0.985));
  const source = station.sourceRefs?.[0];
  return (
    <div
      className="factory lesson"
      data-lesson={kind}
      inert={opacity < 0.4}
      style={{ opacity, pointerEvents: opacity < 0.4 ? 'none' : 'auto' }}
    >
      <div className="factory-tools">
        <button onClick={onMap}>
          <Map size={16} />
          {ui.backToOverview}
        </button>
        <button onClick={onInspect}>
          <BookOpen size={16} />
          {ui.internalPrinciple}
        </button>
      </div>
      {animation?.visual || animation?.stage ? (
        <Mechanism {...{ act, focus, station, animation, phase, t, onSeek }} />
      ) : (
        <>
          <div className="factory-title">
            <b>
              {kind === 'sequence' ? animation!.title : tr(LESSONS[kind].title, LESSONS[kind].en)}
              　/　{phase + 1} · 3
            </b>
            <h2>{panels[phase]?.[1] ?? ''}</h2>
          </div>
          <div className="lesson-stage">
            {panels.map(([title, caption, art], i) => {
              const transfer = range(t, i * 0.31 + 0.22, i * 0.31 + 0.41);
              return (
                <div key={i} className="lesson-column">
                  <button
                    className="lesson-beat"
                    onClick={() =>
                      onSeek((kind === 'sequence' ? [0.33, 0.64, 0.89] : [0.29, 0.58, 0.86])[i])
                    }
                    aria-pressed={i === phase}
                    title={
                      animation?.beats[i] ? [caption, ...animation.beats[i].items].join(' · ') : undefined
                    }
                    aria-label={ui.locateTo(title)}
                  >
                    <svg viewBox="-142 -112 284 224" aria-hidden="true">
                      {i === 1 && kind === 'translate' && (
                        <defs>
                          <linearGradient id="bot" x2=".4" y2="1">
                            <stop stopColor="#cdbbff" />
                            <stop offset="1" stopColor={violet} />
                          </linearGradient>
                        </defs>
                      )}
                      {art}
                    </svg>
                    <div>
                      <strong>
                        <span>0{i + 1}</span>
                        {title}
                      </strong>
                      <small>{caption}</small>
                    </div>
                  </button>
                  {i < 2 && (
                    <div
                      className="lesson-wire"
                      style={{ '--travel': transfer * 100 + '%' } as React.CSSProperties}
                    >
                      <i />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      <div className="factory-foot">
        {kind === 'trace' ? (
          <button onClick={onXray}>
            <ScanEye size={16} />
            {xray ? ui.closeXray : ui.openXray}
          </button>
        ) : xray ? (
          <code>
            {source?.file ?? ui.noSourceRef} {source?.symbol}
          </code>
        ) : (
          <span>
            {kind === 'narrate' && !bars.length ? ui.waveHint : ''}
            {ui.clickToSeek}
          </span>
        )}
      </div>
    </div>
  );
}
