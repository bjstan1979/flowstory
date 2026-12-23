import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type { ActSpec } from '../../schema/explainer';
import { useLang, useUI } from '../../shared/i18n';
import { actTitle, refText, shotRefs, shotTitle } from '../../shared/steps';
import { getFallbackStepDurationMs, type TourPlayerState } from '../hooks/useTourPlayer';
import css from './speaker.css?inline';

/** Must run inside a click or key press, or the browser blocks it. */
export function openSpeakerWindow() {
  const win = window.open('', 'flowstory-speaker', 'popup,width=1080,height=760');
  if (!win) return null;
  try {
    win.document.body.replaceChildren();
    win.document.head.replaceChildren();
    const style = win.document.createElement('style');
    style.textContent = css;
    win.document.head.append(style);
    return win;
  } catch {
    // A window from an earlier page can be out of reach.
    win.close();
    return null;
  }
}

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
};

export function SpeakerWindow({
  win,
  acts,
  player,
  title,
  blackout,
  onBlackout,
  onClose,
}: {
  win: Window;
  acts: ActSpec[];
  player: TourPlayerState;
  title: string;
  blackout: boolean;
  onBlackout: () => void;
  onClose: () => void;
}) {
  const t = useUI();
  const lang = useLang();
  const [began, setBegan] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const close = useRef(onClose);
  close.current = onClose;
  const act = player.currentAct;
  const step = player.currentStep;
  const next =
    act.steps[player.stepIndex + 1] !== undefined
      ? { act, step: act.steps[player.stepIndex + 1] }
      : acts[player.actIndex + 1] && {
          act: acts[player.actIndex + 1],
          step: acts[player.actIndex + 1].steps[0],
        };
  const flat = acts.flatMap((a) => a.steps);
  const at = acts.slice(0, player.actIndex).reduce((n, a) => n + a.steps.length, 0) + player.stepIndex;
  const left =
    flat.slice(at).reduce((n, s) => n + getFallbackStepDurationMs(s.narration), 0) -
    getFallbackStepDurationMs(step.narration) * player.stepProgress;
  const beats = step.animation?.beats;
  const beat = player.stepProgress < 0.38 ? 0 : player.stepProgress < 0.7 ? 1 : 2;

  useEffect(() => {
    win.document.title = t.speakerHeading + ' · ' + title;
    win.document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  }, [win, title, lang, t]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (win.closed) close.current();
      else setNow(Date.now());
    }, 500);
    const shut = () => win.close();
    window.addEventListener('pagehide', shut);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('pagehide', shut);
    };
  }, [win]);
  // Keys pressed here never reach the audience window, so repeat the essential ones.
  const keys = useRef<(e: KeyboardEvent) => void>(undefined);
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const button = (e.target as Element | null)?.closest?.('button');
    if (e.code === 'Space' && !button) player.togglePlay();
    else if (e.code === 'ArrowRight' || e.code === 'PageDown') player.nextStep();
    else if (e.code === 'ArrowLeft' || e.code === 'PageUp') player.prevStep();
    else if (e.code === 'KeyB') onBlackout();
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const listen = (e: KeyboardEvent) => keys.current?.(e);
    win.addEventListener('keydown', listen);
    return () => win.removeEventListener('keydown', listen);
  }, [win]);

  return createPortal(
    <main className="speaker">
      <header>
        <strong>{title}</strong>
        <dl>
          <div>
            <dt>{t.elapsed}</dt>
            <dd>
              {clock(now - began)}
              <button onClick={() => setBegan(Date.now())} title={t.resetTimer} aria-label={t.resetTimer}>
                <RotateCcw size={15} />
              </button>
            </dd>
          </div>
          <div>
            <dt>{t.remaining}</dt>
            <dd>{t.minutes(left / 60000)}</dd>
          </div>
        </dl>
      </header>
      <div className="speaker-progress" aria-hidden="true">
        <i style={{ width: ((at + player.stepProgress) / flat.length) * 100 + '%' }} />
      </div>
      <section className="speaker-now">
        <p>
          {t.nowShowing} · {t.actNum(player.actIndex)} {actTitle(act.title)} · {player.stepIndex + 1}/
          {act.steps.length}
        </p>
        <h1>{shotTitle(act, step, lang)}</h1>
        <h2>{t.script}</h2>
        <p className="speaker-script">{step.narration}</p>
        <h2>{t.notes}</h2>
        {step.notes?.trim() ? (
          <p className="speaker-notes">{step.notes}</p>
        ) : (
          <p className="speaker-none">{t.noNotes}</p>
        )}
      </section>
      <aside>
        {beats && (
          <section>
            <h2>{t.talkingPoints}</h2>
            <ol>
              {beats.map((b, i) => (
                <li key={i} aria-current={i === beat || undefined}>
                  <strong>{b.title}</strong>
                  <span>{b.caption}</span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {!!shotRefs(act, step).length && (
          <section>
            <h2>{t.evidence}</h2>
            {shotRefs(act, step)
              .slice(0, 3)
              .map((ref, i) => (
                <code key={i}>{refText(ref)}</code>
              ))}
          </section>
        )}
        <section className="speaker-next">
          <h2>{t.upNext}</h2>
          {next ? (
            <>
              <strong>{shotTitle(next.act, next.step, lang)}</strong>
              <p>{next.step.narration}</p>
            </>
          ) : (
            <p>{t.lastShot}</p>
          )}
        </section>
      </aside>
      <footer>
        <button onClick={player.prevStep} aria-label={t.prevAria}>
          <SkipBack size={22} />
        </button>
        <button className="speaker-play" onClick={player.togglePlay}>
          {player.isPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
          {player.isPlaying ? t.pauseAria : t.playAria}
        </button>
        <button className="speaker-advance" onClick={player.nextStep}>
          {t.nextAria}
          <SkipForward size={22} />
        </button>
        <button aria-pressed={blackout} onClick={onBlackout}>
          {t.blackout}
        </button>
      </footer>
    </main>,
    win.document.body,
  );
}
