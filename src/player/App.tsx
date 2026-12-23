import { detectSpecLang, LangContext, UI, useUI } from '../shared/i18n';
import { Director, type MoveActor } from './components/Director';
import { LessonScene } from './components/LessonScene';
import { sceneForStation } from '../schema/lessons';
import { Factory } from './components/Factory';
import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Hourglass, ListTree, Maximize, MonitorUp, X } from 'lucide-react';
import type { ExplainerBundle } from '../schema/explainer';
import { actTitle, findShot, shotHash } from '../shared/steps';
import { Overview } from './components/Overview';
import { ActTabs } from './components/ActTabs';
import { Handout } from './components/Handout';
import { MoreMenu } from './components/MoreMenu';
import { Outline } from './components/Outline';
import { openSpeakerWindow, SpeakerWindow } from './components/SpeakerWindow';
import { StageCanvas } from './components/StageCanvas';
import { StationModal } from './components/StationModal';
import { SubtitleBar } from './components/SubtitleBar';
import { useTourPlayer } from './hooks/useTourPlayer';
import './components/tools.css';

interface AppProps {
  bundle: ExplainerBundle;
}

export const App: React.FC<AppProps> = ({ bundle }) => {
  const { acts } = bundle.spec;
  const [presenting, setPresenting] = useState(
    () => new URLSearchParams(location.search).get('present') === '1',
  );
  const [waiting, setWaiting] = useState(true);
  const player = useTourPlayer(bundle, undefined, presenting && waiting);
  const [linked] = useState(() => findShot(acts, location.hash));
  const [page, setPage] = useState(bundle.spec.guide ? 'guide' : 'home');
  const [index, go] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [showScene, setShowScene] = useState(true);
  const [outline, setOutline] = useState(false);
  const [speaker, setSpeaker] = useState<Window | null>(null);
  const [printing, setPrinting] = useState(false);
  const [blackout, setBlackout] = useState(false);
  const [laser, setLaser] = useState(false);
  const [toast, setToast] = useState('');
  const [full, setFull] = useState(false);
  // Opening a window makes the browser leave full screen. That must not end the presentation.
  const leavingForSpeaker = useRef(false);
  const shortcuts = useRef<HTMLDialogElement>(null);

  const [lang, setLang] = useState(() => {
    const q = new URLSearchParams(location.search).get('lang');
    return q === 'en' || q === 'zh' ? q : detectSpecLang(bundle.spec);
  });
  const t = UI[lang];
  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [lang]);
  const toggleLang = () => setLang(lang === 'en' ? 'zh' : 'en');

  // A link to one shot opens it paused: browsers refuse to start audio before a click.
  const openRef = useRef(player.open);
  openRef.current = player.open;
  useEffect(() => {
    if (linked) openRef.current(linked.act, linked.step, false);
    const follow = () => {
      const target = findShot(acts, location.hash);
      if (target) openRef.current(target.act, target.step);
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, [acts, linked]);
  const hash = player.hasStarted ? shotHash(player.currentAct, player.currentStep) : '';
  useEffect(() => {
    if (location.hash === hash) return;
    try {
      history.replaceState(null, '', hash || location.pathname + location.search);
    } catch {
      // Embedded previews have no address of their own.
    }
  }, [hash]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 3600);
    return () => clearTimeout(timer);
  }, [toast]);

  const present = (muted = player.isMuted) => {
    if (!player.hasStarted) player.startTour(muted);
    setShowScene(true);
    setOutline(false);
    setWaiting(true);
    setPresenting(true);
    goFull();
  };
  // Presenting still works inside the page where full screen is unavailable.
  const goFull = () => {
    leavingForSpeaker.current = false;
    document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const endPresentation = () => {
    setPresenting(false);
    setBlackout(false);
    setLaser(false);
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  };
  useEffect(() => {
    // The browser handles Esc itself while in full screen.
    const changed = () => {
      setFull(!!document.fullscreenElement);
      if (leavingForSpeaker.current) leavingForSpeaker.current = false;
      else if (!document.fullscreenElement) {
        setPresenting(false);
        setBlackout(false);
        setLaser(false);
      }
    };
    document.addEventListener('fullscreenchange', changed);
    return () => document.removeEventListener('fullscreenchange', changed);
  }, []);
  const closeSpeaker = () => {
    speaker?.close();
    setSpeaker(null);
  };
  const openSpeaker = () => {
    if (speaker && !speaker.closed) return speaker.focus();
    leavingForSpeaker.current = !!document.fullscreenElement;
    const win = openSpeakerWindow();
    if (!win) {
      leavingForSpeaker.current = false;
      return setToast(t.speakerBlocked);
    }
    if (presenting) setToast(t.speakerOpened);
    if (!player.hasStarted) player.open(0, 0, false);
    setSpeaker(win);
  };
  const toggleBlackout = () => {
    if (!blackout) player.pause();
    setBlackout(!blackout);
  };
  const copyLink = async () => {
    const link = location.href;
    try {
      await navigator.clipboard.writeText(link);
      setToast(t.linkCopied);
    } catch {
      setToast(t.linkFailed);
    }
  };
  const showShortcuts = () => shortcuts.current?.showModal();

  const onKey = useRef<(e: KeyboardEvent) => void>(undefined);
  onKey.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing) return;
    const target = e.target as HTMLElement | null;
    if (target?.matches?.('input:not([type=range]), textarea, select')) return;
    if (document.querySelector('dialog[open]') || player.inspectedStationId) return;
    // Input methods can hide the letter, so fall back to the physical key.
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.code.replace(/^Key/, '').toLowerCase();
    if (key === 'escape') {
      if (outline) setOutline(false);
      else if (blackout) setBlackout(false);
      else if (presenting) endPresentation();
      else return;
    } else if (key === '?' || key === '？') showShortcuts();
    else if (key === 'o') setOutline(!outline);
    else if (key === '/' || key === '、') setOutline(true);
    else if (key === 'f') {
      if (!presenting) present();
      else if (full || !document.fullscreenEnabled) endPresentation();
      else goFull();
    }
    else if (key === 's') openSpeaker();
    else if (key === 'm' && player.hasAnyAudio) player.toggleMute();
    else if (!presenting) return;
    else if (key === 'b') toggleBlackout();
    else if (key === 'l') setLaser(!laser);
    else if (key === 'a') setWaiting(!waiting);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => onKey.current?.(e);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const menu = (
    <MoreMenu
      onSpeaker={openSpeaker}
      onHandout={() => setPrinting(true)}
      onLink={player.hasStarted ? copyLink : undefined}
      onReset={player.hasStarted ? () => setResetSignal((n) => n + 1) : undefined}
      onShortcuts={showShortcuts}
    />
  );
  const panels = (
    <>
      {outline && (
        <Outline
          acts={acts}
          current={
            player.hasStarted ? { act: player.actIndex, step: player.stepIndex } : undefined
          }
          onShot={(a, s) => {
            setShowScene(true);
            player.open(a, s, player.hasStarted ? undefined : true);
            if (matchMedia('(max-width: 860px)').matches) setOutline(false);
          }}
          onStation={(a, id) => {
            player.startTour(player.isMuted, a, id);
            setOutline(false);
          }}
          onClose={() => setOutline(false)}
        />
      )}
      {speaker && player.hasStarted && (
        <SpeakerWindow
          win={speaker}
          acts={acts}
          player={player}
          title={bundle.spec.project.title}
          blackout={blackout}
          onBlackout={toggleBlackout}
          onClose={closeSpeaker}
        />
      )}
      {printing && <Handout spec={bundle.spec} onDone={() => setPrinting(false)} />}
      {blackout && (
        <button className="fs-blackout" onClick={() => setBlackout(false)}>
          {t.resumeScreen}
        </button>
      )}
      {laser && presenting && <Laser />}
      {toast && (
        <div className="fs-toast" role="status">
          {toast}
        </div>
      )}
      <dialog
        ref={shortcuts}
        className="lesson-library fs-shortcuts"
        aria-label={t.shortcuts}
        onClick={(e) => {
          if (e.target === e.currentTarget) shortcuts.current?.close();
        }}
      >
        <section>
          <div>
            <h2>{t.shortcuts}</h2>
            <button aria-label={t.close} onClick={() => shortcuts.current?.close()}>
              ×
            </button>
          </div>
          <dl>
            {t.shortcutList.map(([keys, what]) => (
              <div key={keys}>
                <dt>{keys}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
      </dialog>
    </>
  );

  if (!player.hasStarted) {
    return (
      <LangContext.Provider value={lang}>
        <Overview
          onToggleLang={toggleLang}
          page={page}
          setPage={setPage}
          index={index}
          go={go}
          spec={bundle.spec}
          audioMap={bundle.audioMap}
          hasAudio={player.hasAnyAudio}
          muted={player.isMuted}
          onSample={(act, step, muted) => {
            setShowScene(true);
            player.playScene(act, step, muted);
          }}
          onStart={player.startTour}
          onPresent={present}
          outlineOpen={outline}
          onOutline={() => setOutline(!outline)}
          menu={menu}
        />
        {panels}
      </LangContext.Provider>
    );
  }

  const scene = player.currentStep.scene;
  const first = player.stepIndex - (scene === 'open_html' ? 1 : 0);
  const paired = scene === 'pack_html' || scene === 'open_html';
  const time = player.stepProgress + (scene === 'open_html' ? 1 : 0);
  const replay = () => {
    setShowScene(true);
    player.replayStep(player.actIndex, first);
  };
  return (
    <LangContext.Provider value={lang}>
      <Presentation active={presenting} paused={!player.isPlaying} laser={laser}>
        {presenting && (
          <div className="fs-present-bar">
            <strong>
              <span>{t.actNum(player.actIndex)}</span>
              {actTitle(player.currentAct.title)}
            </strong>
            <div>
              <button aria-pressed={outline} title={t.outlineTitle} onClick={() => setOutline(!outline)}>
                <ListTree size={16} />
                {t.outline}
              </button>
              <button aria-pressed={!!speaker} title={t.speakerTitle} onClick={openSpeaker}>
                <MonitorUp size={16} />
                {t.speaker}
              </button>
              <button aria-pressed={laser} title={t.laserTitle} onClick={() => setLaser(!laser)}>
                <Crosshair size={16} />
                {t.laser}
              </button>
              <button
                aria-pressed={waiting}
                title={t.waitForMeTitle}
                onClick={() => setWaiting(!waiting)}
              >
                <Hourglass size={16} />
                {t.waitForMe}
              </button>
              {!full && document.fullscreenEnabled && (
                <button title={t.fullScreenTitle} onClick={goFull}>
                  <Maximize size={16} />
                  {t.fullScreen}
                </button>
              )}
              <button onClick={endPresentation}>
                <X size={16} />
                {t.exitPresent}
              </button>
            </div>
          </div>
        )}
        {/* Hidden by CSS while presenting: the video exporter still switches acts through it. */}
        <ActTabs
          onToggleLang={toggleLang}
          onHome={() => {
            setShowScene(true);
            player.goHome();
          }}
          project={bundle.spec.project}
          acts={acts}
          actIndex={player.actIndex}
          xrayMode={player.xrayMode}
          onSelectAct={player.selectAct}
          onToggleXray={player.toggleXray}
          outlineOpen={outline}
          onOutline={() => setOutline(!outline)}
          onPresent={() => present()}
          menu={menu}
        />

        <TourStage
          player={player}
          resetSignal={resetSignal}
          bundle={bundle}
          showScene={showScene}
          setShowScene={setShowScene}
        />
        <SubtitleBar
          steps={player.currentAct.steps}
          stepIndex={player.stepIndex}
          stepProgress={player.stepProgress}
          isPlaying={player.isPlaying}
          playbackRate={player.playbackRate}
          isMuted={player.isMuted}
          hasAnyAudio={player.hasAnyAudio}
          scrubProgress={paired ? time / 2 : player.stepProgress}
          onSeek={(progress) => {
            if (!paired) return player.seek(progress);
            const second = progress >= 0.5;
            const index = first + Number(second);
            if (index !== player.stepIndex) player.jumpToStep(index);
            player.seek(progress * 2 - Number(second));
          }}
          onReplay={scene ? replay : undefined}
          onPause={player.pause}
          onResume={player.resume}
          onTogglePlay={player.togglePlay}
          onPrev={player.prevStep}
          onNext={player.nextStep}
          onJumpToStep={player.jumpToStep}
          onChangeRate={player.setPlaybackRate}
          onToggleMute={player.toggleMute}
        />
      </Presentation>
      {panels}
    </LangContext.Provider>
  );
};

/** Hides the pointer and the controls while the speaker is not touching the mouse. */
function Presentation({
  active,
  paused,
  laser,
  children,
}: {
  active: boolean;
  paused: boolean;
  laser: boolean;
  children: React.ReactNode;
}) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!active) return setIdle(false);
    let timer = 0;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), 2400);
    };
    wake();
    window.addEventListener('pointermove', wake);
    window.addEventListener('focusin', wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', wake);
      window.removeEventListener('focusin', wake);
    };
  }, [active]);
  return (
    <div
      className={
        'fs-app' +
        (paused ? ' is-paused' : '') +
        (active ? ' is-presenting' : '') +
        (active && idle ? ' is-idle' : '') +
        (active && laser ? ' has-laser' : '')
      }
    >
      {children}
    </div>
  );
}

function Laser() {
  const dot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (e: PointerEvent) => {
      if (!dot.current) return;
      dot.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
      dot.current.style.opacity = '1';
    };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  return <div className="fs-laser" ref={dot} aria-hidden="true" />;
}

export function TourStage({
  player,
  resetSignal,
  bundle,
  editing = false,
  onMove,
  wide,
  onBeat,
  showScene: controlledShowScene,
  setShowScene: controlledSetShowScene,
}: {
  player: ReturnType<typeof useTourPlayer>;
  resetSignal: number;
  bundle: ExplainerBundle;
  editing?: boolean;
  onMove?: MoveActor;
  wide?: boolean;
  onBeat?: (progress: number) => void;
  showScene?: boolean;
  setShowScene?: (value: boolean) => void;
}) {
  const ui = useUI();
  const [localShowScene, setLocalShowScene] = useState(true);
  const showScene = controlledShowScene ?? localShowScene;
  const setScene = controlledSetShowScene ?? setLocalShowScene;
  const inspectedStation = player.inspectedStationId
    ? (player.currentAct.stations.find((s) => s.id === player.inspectedStationId) ?? null)
    : null;

  const autoZoomStation =
    !player.currentStep.scene &&
    !inspectedStation &&
    player.currentStep.focus.type === 'zoom_station' &&
    player.currentStep.focus.stationId
      ? (player.currentAct.stations.find((s) => s.id === player.currentStep.focus.stationId) ??
        null)
      : null;

  const scene = showScene ? player.currentStep.scene : undefined;
  const first = player.stepIndex - (scene === 'open_html' ? 1 : 0);
  const paired = scene === 'pack_html' || scene === 'open_html';
  const lesson =
    scene &&
    scene !== 'routes' &&
    scene !== 'arrange' &&
    scene !== 'pack_html' &&
    scene !== 'open_html'
      ? scene
      : undefined;
  const focus = player.currentStep.focus;
  const stationId =
    focus.stationId ?? player.currentAct.edges.find((e) => e.id === focus.edgeId)?.to;
  const station = player.currentAct.stations.find((s) => s.id === stationId);
  const factory =
    paired &&
    player.currentAct.stations.find((s) => s.id === player.currentAct.steps[first].focus.stationId);
  const time = player.stepProgress + (scene === 'open_html' ? 1 : 0);
  const animation = showScene ? player.currentStep.animation : undefined;
  const reducedMotion =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const directorCovers = !!animation?.direction && reducedMotion;
  const inspectIndex = inspectedStation
    ? sceneForStation(player.currentAct, inspectedStation.id)
    : -1;
  return (
    <main className="fs-stage-wrapper">
      <div
        className="fs-canvas-wrap"
        inert={
          (!!factory && time > 0.12 && time < 1.94) ||
          (!!lesson && time > 0.085 && time < 0.95) ||
          directorCovers
        }
      >
        <StageCanvas
          scene={showScene}
          setScene={setScene}
          act={player.currentAct}
          currentStep={player.currentStep}
          stepProgress={player.stepProgress}
          xrayMode={player.xrayMode}
          resetSignal={resetSignal}
          onSelectStation={(id) => player.inspectStation(id)}
        />
      </div>
      {!editing &&
        showScene &&
        (directorCovers ||
          ((lesson || factory) && time > 0.1 && time < (factory ? 1.93 : 0.94))) && (
          <button className="fs-map-switch" onClick={() => setScene(false)}>
            {ui.viewFlowchart}
          </button>
        )}
      {animation?.direction ? (
        <Director
          key={player.currentAct.id + ':' + player.currentStep.id}
          animation={animation}
          layout={wide ? { ...animation.direction, camera: 'wide' } : animation.direction}
          time={time}
          onMove={onMove}
          onPause={player.pause}
          onPick={(i) => {
            const t = [0.31, 0.61, 0.87][i];
            player.pause();
            player.seek(t);
            onBeat?.(t);
          }}
          onInspect={() => station && player.inspectStation(station.id)}
        />
      ) : (
        lesson &&
        station && (
          <LessonScene
            key={player.currentAct.id + ':' + player.currentStep.id}
            act={player.currentAct}
            focus={player.currentStep.focus}
            kind={lesson}
            animation={player.currentStep.animation}
            station={station}
            time={time}
            narration={player.currentStep.narration}
            audio={bundle.audioMap[player.currentAct.id + ':' + player.currentStep.id]}
            xray={player.xrayMode}
            onXray={player.toggleXray}
            onMap={player.returnToMap}
            onInspect={() => player.inspectStation(station.id)}
            onSeek={(t) => {
              player.pause();
              player.seek(t);
              onBeat?.(t);
            }}
          />
        )
      )}
      {factory && (
        <Factory
          key={player.currentAct.id + ':' + factory.id}
          station={factory}
          time={time}
          playing={player.isPlaying}
          xray={player.xrayMode}
          onMap={player.returnToMap}
          onPause={player.pause}
          onInspect={() => player.inspectStation(factory.id)}
        />
      )}
      {showScene && autoZoomStation && (
        <StationModal
          key={autoZoomStation.id}
          station={autoZoomStation}
          mode="auto-zoom"
          xrayMode={player.xrayMode}
          onClose={() => {}}
        />
      )}

      {inspectedStation && (
        <StationModal
          key={inspectedStation.id}
          station={inspectedStation}
          mode="inspect"
          onWatch={
            editing
              ? undefined
              : inspectIndex < 0
                ? undefined
                : () => {
                    setScene(true);
                    player.playScene(player.actIndex, inspectIndex, player.isMuted);
                  }
          }
          xrayMode={player.xrayMode}
          onClose={() => player.inspectStation(null)}
        />
      )}
    </main>
  );
}
