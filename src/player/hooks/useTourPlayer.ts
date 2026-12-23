import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActSpec, ExplainerBundle, TourStepSpec } from '../../schema/explainer';

export interface TourPlayerState {
  actIndex: number;
  stepIndex: number;
  isPlaying: boolean;
  stepProgress: number;
  playbackRate: number;
  isMuted: boolean;
  hasStarted: boolean;
  inspectedStationId: string | null;
  xrayMode: boolean;
  currentAct: ActSpec;
  currentStep: TourStepSpec;
  hasAnyAudio: boolean;
  startTour: (muted?: boolean, act?: number, stationId?: string) => void;
  goHome: () => void;
  seek: (progress: number) => void;
  playScene: (act: number, step: number, muted: boolean) => void;
  /** Jump to any shot, keeping the current play state unless told otherwise. */
  open: (act: number, step: number, play?: boolean) => void;
  replayStep: (act: number, step: number) => void;
  returnToMap: () => void;
  togglePlay: () => void;
  resume: () => void;
  pause: () => void;
  nextStep: () => void;
  prevStep: () => void;
  selectAct: (index: number) => void;
  jumpToStep: (index: number) => void;
  setPlaybackRate: (rate: number) => void;
  toggleMute: () => void;
  toggleXray: () => void;
  inspectStation: (stationId: string | null) => void;
}

export function getFallbackStepDurationMs(narration: string): number {
  return Math.max(3600, narration.length * 220);
}

export function useTourPlayer(
  bundle: ExplainerBundle,
  shot?: { act: number; step: number; progress: number },
  /** Presenting: stop at the end of each shot and wait for the speaker. */
  hold = false,
): TourPlayerState {
  const { spec, audioMap } = bundle;
  const acts = spec.acts;
  const hasAnyAudio = bundle.meta.hasAudio && Object.keys(audioMap).length > 0;

  const [actIndex, setActIndex] = useState(shot?.act ?? 0);
  const [stepIndex, setStepIndex] = useState(shot?.step ?? 0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepProgress, setStepProgress] = useState(shot?.progress ?? 0);
  const [playbackRate, setPlaybackRateState] = useState(1);
  const [isMuted, setIsMuted] = useState(!hasAnyAudio);
  const [hasStarted, setHasStarted] = useState(!!shot);
  const [inspectedStationId, setInspectedStationId] = useState<string | null>(null);
  const [xrayMode, setXrayMode] = useState(false);

  const position = useRef(shot?.progress ?? 0);
  const editing = !!shot;
  const [revision, setRevision] = useState(0);
  const [preview, setPreview] = useState(false);
  const currentAct = acts[actIndex];
  const currentStep = currentAct.steps[stepIndex];

  // Only explicit transport commands restart the media effect. Animation frames never do.
  const seek = useCallback((progress: number) => {
    position.current = Math.min(1, Math.max(0, progress));
    setStepProgress(position.current);
    setRevision((n) => n + 1);
  }, []);

  const move = useCallback(
    (act: number, step: number) => {
      setInspectedStationId(null);
      setActIndex(act);
      setStepIndex(step);
      seek(0);
    },
    [seek],
  );

  const advance = useCallback(
    (manual = false) => {
      if (editing || (!manual && (hold || preview) && currentStep.scene !== 'pack_html')) {
        setIsPlaying(false);
        seek(1);
      } else {
        if (manual) setPreview(false);
        if (stepIndex + 1 < currentAct.steps.length) {
          move(actIndex, stepIndex + 1);
        } else if (actIndex + 1 < acts.length) {
          move(actIndex + 1, 0);
        } else {
          setIsPlaying(false);
          seek(1);
        }
      }
    },
    [actIndex, acts.length, currentAct, currentStep, move, preview, hold, seek, stepIndex, editing],
  );

  const startTour = (muted = false, act = 0, stationId?: string) => {
    move(act, 0);
    setHasStarted(true);
    setPreview(false);
    setInspectedStationId(stationId ?? null);
    setIsMuted(muted || !hasAnyAudio);
    setIsPlaying(!stationId);
  };
  const playScene = (act: number, step: number, muted: boolean) => {
    startTour(muted, act);
    setPreview(true);
    move(act, step);
  };
  const replayStep = (act: number, step: number) => {
    move(act, step);
    setIsPlaying(true);
  };
  const open = (act: number, step: number, play?: boolean) => {
    setPreview(false);
    setHasStarted(true);
    move(act, step);
    if (play !== undefined) setIsPlaying(play);
  };
  const goHome = () => {
    setIsPlaying(false);
    setHasStarted(false);
    setPreview(false);
    move(0, 0);
  };
  const returnToMap = () => {
    setIsPlaying(false);
    setPreview(false);
    move(
      actIndex,
      Math.max(
        0,
        currentAct.steps.findIndex((step) => step.focus.type === 'overview'),
      ),
    );
  };
  const pause = () => setIsPlaying(false);
  const selectAct = (index: number) => {
    setPreview(false);
    move(index, 0);
  };
  const jumpToStep = (index: number) => {
    if (!currentAct.steps[index].scene) setPreview(false);
    move(actIndex, index);
  };
  const prevStep = useCallback(() => {
    if (currentStep.scene !== 'open_html') setPreview(false);
    if (hold) setIsPlaying(true);
    if (stepIndex > 0) move(actIndex, stepIndex - 1);
    else if (actIndex > 0) move(actIndex - 1, acts[actIndex - 1].steps.length - 1);
    else seek(0);
  }, [acts, actIndex, stepIndex, move, seek, currentStep.scene, hold]);
  const nextStep = useCallback(() => {
    setInspectedStationId(null);
    // A clicker press should reveal the next shot in motion. advance() stops again at the very end.
    if (hold) setIsPlaying(true);
    advance(true);
  }, [advance, hold]);
  const togglePlay = useCallback(() => {
    setInspectedStationId(null);
    if (!isPlaying && position.current >= 1) {
      const last = actIndex === acts.length - 1 && stepIndex === currentAct.steps.length - 1;
      if (hold && !last) {
        nextStep();
        return;
      }
      if (editing) seek(0);
      else if (preview) move(actIndex, currentStep.scene === 'open_html' ? stepIndex - 1 : stepIndex);
      else if (last && !hold) move(0, 0);
      else seek(0);
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying, preview, currentStep, actIndex, stepIndex, acts, currentAct, move, seek, editing, hold, nextStep]);
  const resume = useCallback(() => {
    setInspectedStationId(null);
    if (position.current >= 1) {
      setIsPlaying(true);
      advance();
    } else {
      setIsPlaying(true);
    }
  }, [advance]);
  const toggleXray = useCallback(() => setXrayMode((v) => !v), []);
  const inspectStation = (id: string | null) => {
    if (id) pause();
    setInspectedStationId(id);
  };

  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timerAnchorRef = useRef<{ from: number; origin: number } | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.defaultPlaybackRate = playbackRate;
      audioRef.current.playbackRate = playbackRate;
    }
    if (timerAnchorRef.current) {
      timerAnchorRef.current = { from: position.current, origin: performance.now() };
    }
  }, [playbackRate]);

  // The voice track is the master clock. Silent scripts use a monotonic clock
  // anchored to the same normalized position, including after a failed seek.
  useEffect(() => {
    if (!hasStarted || !isPlaying) return;
    const start = position.current;
    const src = !isMuted && audioMap[`${currentAct.id}:${currentStep.id}`];
    const audio = src ? new Audio() : null;
    audioRef.current = audio;
    let cancelled = false;
    let fallback = false;
    let frame = 0;
    const render = (value: number) => {
      if (cancelled) return;
      position.current = Math.max(0, Math.min(1, value));
      setStepProgress(position.current);
    };
    const useTimer = () => {
      if (cancelled || fallback) return;
      fallback = true;
      cancelAnimationFrame(frame);
      audio?.pause();
      const anchor = { from: position.current, origin: performance.now() };
      timerAnchorRef.current = anchor;
      const baseDuration = getFallbackStepDurationMs(currentStep.narration);
      const tick = (now: number) => {
        if (cancelled) return;
        const currentAnchor = timerAnchorRef.current ?? anchor;
        const duration = baseDuration / rateRef.current;
        const value = currentAnchor.from + Math.max(0, now - currentAnchor.origin) / duration;
        if (value >= 1) advance();
        else {
          render(value);
          frame = requestAnimationFrame(tick);
        }
      };
      frame = requestAnimationFrame(tick);
    };

    if (audio) {
      audio.defaultPlaybackRate = rateRef.current;
      audio.onerror = useTimer;
      audio.onended = () => {
        if (!cancelled && !fallback) advance();
      };
      const tick = () => {
        if (cancelled || fallback || audio.ended) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0 && !audio.seeking)
          render(audio.currentTime / audio.duration);
        frame = requestAnimationFrame(tick);
      };
      audio.onloadedmetadata = () => {
        if (cancelled || fallback) return;
        if (!Number.isFinite(audio.duration) || audio.duration <= 0) return useTimer();
        audio.playbackRate = rateRef.current;
        audio.currentTime = start * audio.duration;
        audio.play().then(tick, useTimer);
      };
      audio.src = src || '';
    } else useTimer();

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      timerAnchorRef.current = null;
      if (audioRef.current === audio) audioRef.current = null;
      if (audio) {
        audio.onloadedmetadata = audio.onerror = audio.onended = null;
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
    };
  }, [
    hasStarted,
    isPlaying,
    currentAct,
    currentStep,
    audioMap,
    isMuted,
    revision,
    advance,
  ]);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!hasStarted || editing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      if (document.querySelector('dialog[open]')) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        ((target.tagName === 'INPUT' && e.code !== 'Space') ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Escape') {
        setInspectedStationId(null);
        return;
      }
      if (inspectedStationId !== null) return;
      if (e.code === 'Space') {
        if (target?.closest('button, a[href], [role="button"], summary')) return;
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight' || e.code === 'PageDown') {
        e.preventDefault();
        nextStep();
      } else if (e.code === 'ArrowLeft' || e.code === 'PageUp') {
        e.preventDefault();
        prevStep();
      } else if (e.key === 'x' || e.key === 'X') {
        toggleXray();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasStarted, editing, inspectedStationId, nextStep, prevStep, togglePlay, toggleXray]);

  return {
    actIndex,
    stepIndex,
    seek,
    playScene,
    open,
    replayStep,
    returnToMap,
    isPlaying,
    stepProgress,
    playbackRate,
    isMuted,
    hasStarted,
    inspectedStationId,
    xrayMode,
    currentAct,
    currentStep,
    hasAnyAudio,
    startTour,
    goHome,
    togglePlay,
    resume,
    pause,
    nextStep,
    prevStep,
    selectAct,
    jumpToStep,
    setPlaybackRate: setPlaybackRateState,
    toggleMute: () => setIsMuted((v) => !v),
    toggleXray,
    inspectStation,
  };
}
