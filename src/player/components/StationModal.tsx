import React from 'react';
import type { StationSpec } from '../../schema/explainer';
import { MetaphorIcon } from '../icons';
import { PALETTE } from '../theme';

interface StationModalProps {
  station: StationSpec;
  mode: 'inspect' | 'auto-zoom';
  xrayMode: boolean;
  onClose: () => void;
  onWatch?: () => void;
}

export const StationModal: React.FC<StationModalProps> = ({
  station,
  mode,
  xrayMode,
  onClose,
  onWatch,
}) => {
  const [showRefs, setShowRefs] = React.useState(false);
  const pal = PALETTE[station.color];
  const isInspect = mode === 'inspect';

  const card = (
    <aside
      className={`fs-detail-card ${isInspect ? 'is-modal' : 'is-docked'}`}
      aria-label={`${station.metaphorTitle} 内部原理`}
    >
      <div className="fs-detail-header">
        <div className="fs-detail-title-group">
          <span className="fs-detail-icon" style={{ backgroundColor: pal.tint }}>
            <MetaphorIcon name={station.icon} accent={pal.accent} tint={pal.tint} size={28} />
          </span>
          <div>
            <div className="fs-detail-badges">
              <span
                className="fs-role-badge"
                style={{ backgroundColor: pal.badgeBg, color: pal.badgeText }}
              >
                {station.roleBadge}
              </span>
              {!isInspect && <span className="fs-zoom-tag">镜头特写 · 内部原理</span>}
            </div>
            <h2 className="fs-detail-title">{station.metaphorTitle}</h2>
          </div>
        </div>
        {isInspect && (
          <button type="button" className="fs-close-btn" onClick={onClose} aria-label="关闭站点详情">
            ✕
          </button>
        )}
      </div>

      {onWatch && (
        <button type="button" className="fs-chip-btn watch-lesson" onClick={onWatch}>
          <span aria-hidden="true">▶</span> 观看相关动画
        </button>
      )}
      <div className="fs-analogy-box" style={{ backgroundColor: pal.badgeBg, borderColor: pal.border }}>
        <span className="fs-section-kicker" style={{ color: pal.badgeText }}>
          生活类比
        </span>
        <p>{station.detail.analogy}</p>
      </div>

      <div className="fs-internal-steps">
        <span className="fs-section-kicker">这一站内部发生了什么</span>
        <ol className="fs-step-list">
          {station.detail.internalSteps.map((step, idx) => (
            <li key={idx} className="fs-step-list-item">
              <span className="fs-step-num" style={{ backgroundColor: pal.accent }}>
                {idx + 1}
              </span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      {station.detail.keyTakeaway && (
        <div className="fs-takeaway-box">
          <span className="fs-section-kicker">一句话记住</span>
          <p>{station.detail.keyTakeaway}</p>
        </div>
      )}

      {!xrayMode && !!station.sourceRefs?.length && (
        <button
          type="button"
          className="fs-chip-btn"
          aria-expanded={showRefs}
          onClick={() => setShowRefs((v) => !v)}
        >
          {showRefs ? '收起源码出处' : '查看源码出处'}
        </button>
      )}
      {(xrayMode || showRefs) && (
        <div className="fs-source-box">
          <span className="fs-section-kicker">源码出处（技术透视）</span>
          {station.sourceRefs && station.sourceRefs.length > 0 ? (
            <ul className="fs-source-list">
              {station.sourceRefs.map((ref, idx) => (
                <li key={idx} className="fs-source-item">
                  <code>
                    {ref.file}
                    {ref.symbol ? ` :: ${ref.symbol}` : ''}
                    {ref.lines ? ` (L${ref.lines})` : ''}
                  </code>
                  {ref.note && <p>{ref.note}</p>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fs-source-empty">当前站点未登记源码引用。</p>
          )}
        </div>
      )}
    </aside>
  );

  if (isInspect) {
    return (
      <div
        className="fs-modal-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        {card}
      </div>
    );
  }

  return card;
};
