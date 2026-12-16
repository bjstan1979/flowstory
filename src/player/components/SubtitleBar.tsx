import { RotateCcw, SkipBack, SkipForward, Play, Pause, Volume2, VolumeX } from 'lucide-react';
import React from 'react';
import type { TourStepSpec } from '../../schema/explainer';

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

  return (
    <footer className="fs-subtitle-dock">
      <div className="fs-progress-track" role="tablist" aria-label="步骤进度">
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
              title={`步骤 ${idx + 1}/${steps.length}`}
              aria-label={`跳到第 ${idx + 1} 步`}
            >
              <span className="fs-progress-fill" style={{ width: fillWidth }} />
            </button>
          );
        })}
      </div>

      <div className="fs-transport">
        <label htmlFor="fs-scrub">{onReplay ? '动画进度' : '镜头进度'}</label>
        <input
          id="fs-scrub"
          aria-label={onReplay ? '动画进度' : '镜头进度'}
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
            if (resume.current) onTogglePlay();
            resume.current = false;
          }}
          onChange={(e) => onSeek(Number(e.target.value) / 1000)}
        />
        <output>{Math.round(scrubProgress * 100)}%</output>
        {onReplay && (
          <button onClick={onReplay}>
            <RotateCcw size={15} />
            重播样片
          </button>
        )}
      </div>
      <div className="fs-dock-main">
        <div className="fs-controls-left">
          <button
            type="button"
            className="fs-icon-btn"
            onClick={onPrev}
            title="上一步 (←)"
            aria-label="上一步"
          >
            <SkipBack size={16} />
          </button>
          <button
            type="button"
            className="fs-play-btn"
            onClick={onTogglePlay}
            title="播放 / 暂停 (空格)"
            aria-label={isPlaying ? '暂停' : '播放'}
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
            title="下一步 (→)"
            aria-label="下一步"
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
            title="切换播放倍速"
          >
            {playbackRate}x
          </button>

          {hasAnyAudio ? (
            <button
              type="button"
              className={`fs-mute-btn ${isMuted ? 'is-muted' : ''}`}
              onClick={onToggleMute}
              title={isMuted ? '开启配音' : '静音播放'}
            >
              {isMuted ? (
                <>
                  <VolumeX size={16} /> 静音
                </>
              ) : (
                <>
                  <Volume2 size={16} /> 配音
                </>
              )}
            </button>
          ) : (
            <span className="fs-no-audio-tag">纯字幕模式</span>
          )}
        </div>
      </div>
    </footer>
  );
};
