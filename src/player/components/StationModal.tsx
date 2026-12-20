import React from 'react';
import type { StationSpec } from '../../schema/explainer';
import { useUI } from '../../shared/i18n';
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
  const modalRef = React.useRef<HTMLElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const t = useUI();
  const pal = PALETTE[station.color];
  const isInspect = mode === 'inspect';

  React.useEffect(() => {
    if (!isInspect) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    (closeBtnRef.current ?? modalRef.current)?.focus?.();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !modalRef.current) return;
      const focusable = Array.from(
        modalRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!modalRef.current.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
        return;
      }
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      prevFocus?.focus?.();
    };
  }, [isInspect]);

  const card = (
    <aside
      ref={modalRef}
      role={isInspect ? 'dialog' : undefined}
      aria-modal={isInspect ? true : undefined}
      className={`fs-detail-card ${isInspect ? 'is-modal' : 'is-docked'}`}
      aria-label={t.stationModalAria(station.metaphorTitle)}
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
              {!isInspect && <span className="fs-zoom-tag">{t.zoomTag}</span>}
            </div>
            <h2 className="fs-detail-title">{station.metaphorTitle}</h2>
          </div>
        </div>
        {isInspect && (
          <button
            ref={closeBtnRef}
            type="button"
            className="fs-close-btn"
            onClick={onClose}
            aria-label={t.closeDetail}
          >
            ✕
          </button>
        )}
      </div>

      {onWatch && (
        <button type="button" className="fs-chip-btn watch-lesson" onClick={onWatch}>
          <span aria-hidden="true">▶</span> {t.watchLesson}
        </button>
      )}
      <div className="fs-analogy-box" style={{ backgroundColor: pal.badgeBg, borderColor: pal.border }}>
        <span className="fs-section-kicker" style={{ color: pal.badgeText }}>
          {t.analogy}
        </span>
        <p>{station.detail.analogy}</p>
      </div>

      <div className="fs-internal-steps">
        <span className="fs-section-kicker">{t.internalSteps}</span>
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
          <span className="fs-section-kicker">{t.keyTakeaway}</span>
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
          {showRefs ? t.hideSourceRefs : t.showSourceRefs}
        </button>
      )}
      {(xrayMode || showRefs) && (
        <div className="fs-source-box">
          <span className="fs-section-kicker">{t.sourceRefsTitle}</span>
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
                  {ref.excerpt ? (
                    <>
                      <p>
                        {t.sourceRevision}: <code>{ref.excerpt.revision}</code>
                      </p>
                      <pre
                        className="fs-source-excerpt"
                        tabIndex={0}
                        aria-label={t.sourceExcerpt(ref.file)}
                      >
                        <code>{ref.excerpt.code}</code>
                      </pre>
                      {ref.excerpt.attribution && (
                        <details className="fs-source-attribution">
                          <summary>{t.sourceAttribution}</summary>
                          <p>{ref.excerpt.attribution}</p>
                        </details>
                      )}
                    </>
                  ) : (
                    <p className="fs-source-reference-only">{t.sourceReferenceOnly}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fs-source-empty">{t.sourceRefsEmpty}</p>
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
