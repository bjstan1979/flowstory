import { useEffect, useRef, useState } from 'react';
import { Ellipsis, Keyboard, Link, MonitorUp, Printer, ScanSearch } from 'lucide-react';
import { useUI } from '../../shared/i18n';

export function MoreMenu({
  onSpeaker,
  onHandout,
  onLink,
  onReset,
  onShortcuts,
}: {
  onSpeaker: () => void;
  onHandout: () => void;
  onLink?: () => void;
  onReset?: () => void;
  onShortcuts: () => void;
}) {
  const t = useUI();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('focusin', away);
    return () => {
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('focusin', away);
    };
  }, [open]);
  const items = [
    { icon: MonitorUp, label: t.speaker, run: onSpeaker },
    { icon: Printer, label: t.handout, run: onHandout },
    { icon: Link, label: t.copyLink, run: onLink },
    { icon: ScanSearch, label: t.resetCamera, run: onReset },
    { icon: Keyboard, label: t.shortcuts, run: onShortcuts },
  ];
  return (
    <div
      className="fs-more"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <button
        type="button"
        className="fs-chip-btn"
        aria-label={t.more}
        title={t.more}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Ellipsis size={16} />
      </button>
      {open && (
        <div className="fs-more-list">
          {items.map(
            ({ icon: Icon, label, run }) =>
              run && (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    run();
                  }}
                >
                  <Icon size={16} />
                  {label}
                </button>
              ),
          )}
        </div>
      )}
    </div>
  );
}
