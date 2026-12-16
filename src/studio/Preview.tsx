import { useUI, useLang } from '../shared/i18n';
import { Tracks } from './Tracks';
import type { Edit } from './Inspector';
import { useState } from 'react';
import type { MoveActor } from '../player/components/Director';
import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { Play, Pause, RotateCcw, Volume2, VolumeX, Film, ChevronRight } from 'lucide-react';
import { TourStage } from '../player/App';
import { useTourPlayer } from '../player/hooks/useTourPlayer';
import type { ExplainerBundle } from '../schema/explainer';
import { title, actionNames } from './project';

export type Monitor = { pause: () => void; seek: (t: number) => void };
export const marks = [0.31, 0.61, 0.87];
export function Preview({
  bundle,
  a,
  s,
  beat,
  onBeat,
  onPhase,
  monitor,
  onMove,
  edit,
  selected,
  select,
}: {
  bundle: ExplainerBundle;
  a: number;
  s: number;
  beat: number;
  onBeat: (index: number) => void;
  onPhase: (index: number) => void;
  monitor: Ref<Monitor>;
  onMove: MoveActor;
  edit: Edit;
  selected: number;
  select: (i: number) => void;
}) {
  const lang = useLang();
  const en = lang === 'en';
  const names = actionNames(lang);
  const ui = useUI();
  const [tracks, setTracks] = useState(false);
  const [wide, setWide] = useState(true);
  const step = bundle.spec.acts[a].steps[s];
  const p = useTourPlayer(bundle, {
    act: a,
    step: s,
    progress: step.animation ? marks[beat] : step.scene === 'arrange' ? 0.83 : 0.56,
  });
  const audio = !!bundle.audioMap[p.currentAct.id + ':' + step.id];
  const hadAudio = useRef(audio);
  useEffect(() => {
    if (!hadAudio.current && audio && p.isMuted) p.toggleMute();
    hadAudio.current = audio;
  }, [audio, p]);
  const percent = Math.round(p.stepProgress * 100);
  useImperativeHandle(monitor, () => ({
    pause: p.pause,
    seek(t) {
      p.pause();
      p.seek(t);
    },
  }));
  useEffect(() => {
    p.pause();
  }, [bundle]);
  const phase = p.stepProgress < 0.34 ? 0 : p.stepProgress < 0.65 ? 1 : 2;
  useEffect(() => {
    if (step.animation) onPhase(phase);
  }, [phase, step.animation, onPhase]);
  return (
    <section className="monitor">
      <div className="monitor-heading">
        <Film size={17} /> {ui.actNum(a)} <ChevronRight size={14} /> {en ? 'Shot' : '镜头'} {s + 1}{' '}
        <ChevronRight size={14} />
        <strong>{title(step, lang)}</strong>
        {step.animation?.direction && (
          <button
            className="motion-toggle"
            aria-pressed={tracks}
            onClick={() => {
              p.pause();
              setTracks(!tracks);
              setWide(true);
              select(tracks ? phase : selected);
            }}
          >
            {tracks
              ? en
                ? 'Action timeline'
                : '动作时间线'
              : en
                ? 'Layers and keys'
                : '图层与关键帧'}
          </button>
        )}
        {step.animation?.direction && (
          <button
            className="wide-toggle"
            aria-pressed={wide}
            onClick={() => {
              p.pause();
              setWide(!wide);
            }}
          >
            {wide
              ? en
                ? 'Preview camera'
                : '全景布置 · 查看运镜'
              : en
                ? 'Edit layout'
                : '运镜预览 · 返回布置'}
          </button>
        )}
      </div>
      <div className={'screen ' + (p.isPlaying ? '' : 'is-paused')}>
        <TourStage
          player={p}
          bundle={bundle}
          editing
          onMove={(i, pos, at) => {
            select(i);
            if (i >= 3) setTracks(true);
            onMove(i, pos, at);
          }}
          wide={wide && !p.isPlaying}
          resetSignal={0}
          onBeat={(t) => {
            const i = t < 0.34 ? 0 : t < 0.65 ? 1 : 2;
            select(i);
            onBeat(i);
          }}
        />
        <div className="spoken">{step.narration}</div>
      </div>
      <div className="transport">
        <button
          aria-label={en ? 'Replay' : '从头播放'}
          title={en ? 'Replay' : '从头播放'}
          onClick={() => {
            p.seek(0);
            if (!p.isPlaying) p.togglePlay();
          }}
        >
          <RotateCcw size={17} />
        </button>
        <button
          className="play"
          aria-label={p.isPlaying ? (en ? 'Pause' : '暂停') : en ? 'Play shot' : '播放当前镜头'}
          onClick={p.togglePlay}
        >
          {p.isPlaying ? <Pause size={17} /> : <Play size={16} fill="currentColor" />}
        </button>
        <input
          type="range"
          aria-label={en ? 'Shot progress' : '镜头进度'}
          min={0}
          max={1000}
          value={Math.round(p.stepProgress * 1000)}
          onPointerDown={p.pause}
          onChange={(e) => p.seek(+e.target.value / 1000)}
        />
        <output>{percent}%</output>
        <button
          title={audio ? (en ? 'Toggle mute' : '切换静音') : en ? 'Subtitles only' : '本镜仅字幕'}
          aria-label={en ? 'Toggle mute' : '切换静音'}
          disabled={!audio}
          onClick={p.toggleMute}
        >
          {audio && !p.isMuted ? <Volume2 size={18} /> : <VolumeX size={18} />}
        </button>
      </div>
      {tracks && step.animation?.direction ? (
        <Tracks
          animation={step.animation}
          beat={beat}
          selected={selected}
          select={select}
          edit={edit}
          at={Math.round(p.stepProgress * 1000)}
          seek={(at) => {
            p.pause();
            p.seek(at / 1000);
          }}
        />
      ) : step.animation ? (
        <div className="beat-track" aria-label={en ? 'Action timeline' : '动作时间线'}>
          {step.animation.beats.map((b, i) => (
            <button key={i} aria-pressed={beat === i} onClick={() => onBeat(i)}>
              <small>
                0{i + 1}　{names[b.action]}
              </small>
              <strong>{b.title}</strong>
              <i
                style={{ width: Math.max(0, Math.min(100, (p.stepProgress * 3 - i) * 100)) + '%' }}
              />
            </button>
          ))}
        </div>
      ) : (
        <div className="preset-note">
          {en ? (
            'Drag the timeline to preview this shot.'
          ) : (
            <>当前镜头使用{step.scene ? '内置场景' : '全景画布'}，可拖动进度条查看画面。</>
          )}
        </div>
      )}
    </section>
  );
}
