import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Play, Search, X } from 'lucide-react';
import type { ActSpec } from '../../schema/explainer';
import { useLang, useUI } from '../../shared/i18n';
import { actTitle, searchStory, shotTitle } from '../../shared/steps';

export function Outline({
  acts,
  current,
  onShot,
  onStation,
  onClose,
}: {
  acts: ActSpec[];
  current?: { act: number; step: number };
  onShot: (act: number, step: number) => void;
  onStation: (act: number, id: string) => void;
  onClose: () => void;
}) {
  const t = useUI();
  const lang = useLang();
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => searchStory(acts, query, lang), [acts, query, lang]);
  const searching = !!query.trim();
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.();
  }, []);
  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }, [current?.act, current?.step, searching]);
  const pick = (hit: (typeof hits)[number]) =>
    hit.kind === 'shot' ? onShot(hit.act, hit.step) : onStation(hit.act, hit.id);
  return (
    <aside
      className="fs-outline"
      aria-label={t.outline}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          if (query) setQuery('');
          else onClose();
        }
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          const items = [
            input.current!,
            ...list.current!.querySelectorAll<HTMLElement>('button'),
          ] as HTMLElement[];
          const next = items.indexOf(document.activeElement as HTMLElement) + (e.key === 'ArrowDown' ? 1 : -1);
          e.preventDefault();
          items[Math.max(0, Math.min(items.length - 1, next))]?.focus();
        }
      }}
    >
      <div className="fs-outline-head">
        <label>
          <Search size={16} />
          <input
            ref={input}
            type="search"
            value={query}
            placeholder={t.outlineSearch}
            aria-label={t.outlineSearch}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing && hits[0]) pick(hits[0]);
            }}
          />
        </label>
        <button className="fs-icon-btn" aria-label={t.close} onClick={onClose}>
          <X size={17} />
        </button>
      </div>
      <div className="fs-outline-list" ref={list}>
        {searching ? (
          <>
            <p role="status">{hits.length ? t.outlineCount(hits.length) : t.outlineEmpty}</p>
            {hits.slice(0, 80).map((hit, i) => (
              <button key={i} onClick={() => pick(hit)}>
                {hit.kind === 'shot' ? <Play size={14} /> : <BookOpen size={14} />}
                <span>
                  <strong>{hit.title}</strong>
                  <em>
                    {hit.kind === 'shot' ? t.kindShot : t.kindStation} · {actTitle(acts[hit.act].title)}
                  </em>
                  <small>{hit.text}</small>
                </span>
              </button>
            ))}
          </>
        ) : (
          acts.map((act, a) => (
            <section key={act.id}>
              <h3>
                <span>{t.actNum(a)}</span>
                {actTitle(act.title)}
              </h3>
              {act.steps.map((step, s) => (
                <button
                  key={step.id}
                  aria-current={current?.act === a && current.step === s ? 'step' : undefined}
                  onClick={() => onShot(a, s)}
                >
                  <i>{s + 1}</i>
                  <span>
                    <strong>{shotTitle(act, step, lang)}</strong>
                    <small>{step.narration}</small>
                  </span>
                </button>
              ))}
            </section>
          ))
        )}
      </div>
    </aside>
  );
}
