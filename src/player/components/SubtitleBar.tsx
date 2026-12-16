import { RotateCcw, SkipBack, SkipForward, Play, Pause, Volume2, VolumeX } from 'lucide-react';
import React from 'react';
import type { TourStepSpec } from '../../schema/explainer';
import { useUI } from '../../shared/i18n';

interface SubtitleBarProps {
  steps: TourStepSpec[];
  stepIndex: number;
  stepProgress: number;
  scrubProgress: number;
  isPlaying: boolean;
  playbackRate: number;
  isMuted: boolean;
  hasAnyAudio: boolean;
  onSeek: (value: number) => void;
  onPause: () => void;
  onResume?: () => void;
  onReplay?: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onJumpToStep: (index: number) => void;
  onChangeRate: (rate: number) => void;
  onToggleMute: () => void;
}

const RATES = [0.85, 1, 1.25, 1.5];

export const SubtitleBar: React.FC<SubtitleBarProps> = ({
  steps,
  stepIndex,
  stepProgress,
  scrubProgress,
  isPlaying,
  playbackRate,
  isMuted,
  hasAnyAudio,
  onSeek,
  onPause,
  onResume,
  onReplay,
  onTogglePlay,
  onPrev,
  onNext,
  onJumpToStep,
  onChangeRate,
  onToggleMute,
}) => {
  const resume = React.useRef(false);
  const currentStep = steps[stepIndex];
  const t = useUI();

  return (
    <footer className="fs-subtitle-dock">
      <div className="fs-progress-track" role="tablist" aria-label={t.stepProgressAria}>
        {steps.map((step, idx) => {
          const isPast = idx < stepIndex;
          const isCurrent = idx === stepIndex;
          const fillWidth = isPast ? '100%' : isCurrent ? `${Math.round(stepProgress * 100)}%` : '0%';
          return (
            <button
              key={step.id}
              type="button"
              className={`fs-progress-segment ${isCurrent ? 'is-current' : ''}`}
              onClick={() => onJumpToStep(idx)}
              title={t.stepCounterTitle(idx, steps.length)}
              aria-label={t.jumpToStep(idx)}
            >
              <span className="fs-progress-fill" style={{ width: fillWidth }} />
            </button>
          );
        })}
      </div>

      <div className="fs-transport">
        <label htmlFor="fs-scrub">{onReplay ? t.animProgress : t.shotProgress}</label>
        <input
          id="fs-scrub"
          aria-label={onReplay ? t.animProgress : t.shotProgress}
          style={{ '--played': scrubProgress * 100 + '%' } as React.CSSProperties}
          type="range"
          min="0"
          max="1000"
          step="1"
          value={Math.round(scrubProgress * 1000)}
          aria-valuetext={Math.round(scrubProgress * 100) + '%'}
          onPointerDown={(e) => {
            resume.current = isPlaying;
            e.currentTarget.setPointerCapture(e.pointerId);
            onPause();
          }}
          onLostPointerCapture={() => {
            if (resume.current) (onResume ?? onTogglePlay)();
            resume.current = false;
          }}
          onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        />
        <output>{Math.round(scrubProgress * 100)}%</output>
        {onReplay && (
          <button onClick={onReplay}>
            <RotateCcw size={15} />
            {t.replaySample}
          </button>
        )}
      </div>
      <div className="fs-dock-main">
        <div className="fs-controls-left">
          <button
            type="button"
            className="fs-icon-btn"
            onClick={onPrev}
            title={t.prevTitle}
            aria-label={t.prevAria}
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="fs-play-btn"
            onClick={onTogglePlay}
            title={t.playPauseTitle}
            aria-label={isPlaying ? t.pauseAria : t.playAria}
          >
            {isPlaying ? (
              <Pause fill="currentColor" size={18} />
            ) : (
              <Play fill="currentColor" size={18} />
            )}
          </button>
          <button
            type="button"
            className="fs-icon-btn"
            onClick={onNext}
            title={t.nextTitle}
            aria-label={t.nextAria}
          >
            <SkipForward size={16} />
          </button>
          <span className="fs-step-counter">
            {stepIndex + 1} / {steps.length}
          </span>
        </div>

        <p className="fs-subtitle-text">{currentStep?.narration}</p>

        <div className="fs-controls-right">
          <button
            type="button"
            className="fs-rate-btn"
            onClick={() => {
              const idx = RATES.indexOf(playbackRate);
              const next = RATES[(idx + 1) % RATES.length];
              onChangeRate(next);
            }}
            title={t.rateTitle}
          >
            {playbackRate}x
          </button>

          {hasAnyAudio ? (
            <button
              type="button"
              className={`fs-mute-btn ${isMuted ? 'is-muted' : ''}`}
              onClick={onToggleMute}
              title={isMuted ? t.unmuteTitle : t.muteTitle}
            >
              {isMuted ? (
                <>
                  <VolumeX size={16} /> {t.muted}
                </>
              ) : (
                <>
                  <Volume2 size={16} /> {t.voiced}
                </>
              )}
            </button>
          ) : (
            <span className="fs-no-audio-tag">{t.silentMode}</span>
          )}
        </div>
      </div>
    </footer>
  );
};
