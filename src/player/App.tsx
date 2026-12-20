import { detectSpecLang, LangContext, useUI } from '../shared/i18n';
import { Director, type MoveActor } from './components/Director';
import { LessonScene } from './components/LessonScene';
import { sceneForStation } from '../schema/lessons';
import { Factory } from './components/Factory';
import React, { useState } from 'react';
import type { ExplainerBundle } from '../schema/explainer';
import { Overview } from './components/Overview';
import { ActTabs } from './components/ActTabs';
import { StageCanvas } from './components/StageCanvas';
import { StationModal } from './components/StationModal';
import { SubtitleBar } from './components/SubtitleBar';
import { useTourPlayer } from './hooks/useTourPlayer';

interface AppProps {
  bundle: ExplainerBundle;
}

export const App: React.FC<AppProps> = ({ bundle }) => {
  const player = useTourPlayer(bundle);
  const [page, setPage] = useState(bundle.spec.guide ? 'guide' : 'home');
  const [index, go] = useState(0);
  const [resetSignal, setResetSignal] = useState(0);
  const [showScene, setShowScene] = useState(true);

  const [lang, setLang] = useState(() => {
    const q = new URLSearchParams(location.search).get('lang');
    return q === 'en' || q === 'zh' ? q : detectSpecLang(bundle.spec);
  });
  React.useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [lang]);
  const toggleLang = () => setLang(lang === 'en' ? 'zh' : 'en');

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
        />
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
      <div className={`fs-app ${player.isPlaying ? '' : 'is-paused'}`}>
        <ActTabs
          onToggleLang={toggleLang}
          onHome={() => {
            setShowScene(true);
            player.goHome();
          }}
          project={bundle.spec.project}
          acts={bundle.spec.acts}
          actIndex={player.actIndex}
          xrayMode={player.xrayMode}
          onSelectAct={player.selectAct}
          onToggleXray={player.toggleXray}
          onResetCamera={() => setResetSignal((n) => n + 1)}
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
      </div>
    </LangContext.Provider>
  );
};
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
