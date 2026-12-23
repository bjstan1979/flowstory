import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { ExplainerSpec } from '../../schema/explainer';
import { useLang, useUI } from '../../shared/i18n';
import { actTitle, refText, shotTitle } from '../../shared/steps';
import { RelationMap } from './RelationMap';
import './handout.css';

/** A paper version of the whole story. Mounted only while the browser prints. */
export function Handout({ spec, onDone }: { spec: ExplainerSpec; onDone: () => void }) {
  const t = useUI();
  const lang = useLang();
  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => window.print());
    });
    window.addEventListener('afterprint', onDone);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('afterprint', onDone);
    };
  }, []);
  return createPortal(
    <article className="fs-handout">
      <header>
        <h1>{spec.overview?.headline ?? spec.project.title}</h1>
        <p>{spec.overview?.description ?? spec.project.summary}</p>
        <small>
          {spec.project.title} · {spec.project.tagline}
        </small>
      </header>
      {spec.acts.map((act, a) => (
        <section key={act.id}>
          <h2>
            {t.actNum(a)}　{actTitle(act.title)}
          </h2>
          <p>{act.summary}</p>
          <figure>
            <RelationMap act={act} label={t.mapAria(actTitle(act.title))} />
          </figure>
          <h3>{t.handoutParts}</h3>
          {act.stations.map((st) => (
            <div className="handout-part" key={st.id}>
              <h4>
                {st.metaphorTitle} <span>{st.roleBadge}</span>
              </h4>
              <p>{st.summary}</p>
              <ul>
                {st.detail.internalSteps.map((s, i) => (
                  <li key={i}>
                    <b>{s.title}</b> {s.description}
                  </li>
                ))}
              </ul>
              {st.detail.keyTakeaway && (
                <p>
                  <b>{t.remember}</b> {st.detail.keyTakeaway}
                </p>
              )}
              {st.sourceRefs?.map((ref, i) => (
                <code key={i}>{refText(ref)}</code>
              ))}
            </div>
          ))}
          <h3>{t.handoutTour}</h3>
          <ol>
            {act.steps.map((step) => (
              <li key={step.id}>
                <b>{shotTitle(act, step, lang)}</b>
                <p>{step.narration}</p>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </article>,
    document.body,
  );
}
