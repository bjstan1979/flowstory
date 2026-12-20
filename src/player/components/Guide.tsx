import { useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  Layers,
  Play,
  BookOpen,
  CheckCircle2,
  Lightbulb,
} from 'lucide-react';
import type { ExplainerSpec } from '../../schema/explainer';
import { useUI } from '../../shared/i18n';
import { StationArt } from './StationArt';
import './guide.css';

type Props = { spec: ExplainerSpec; inspect: (a: number, id: string) => void; start: () => void };
export function Structure({ spec, inspect, start }: Props) {
  const t = useUI();
  const [active, setActive] = useState(0);
  const act = spec.acts[active];
  const byId = new Map(act.stations.map((st) => [st.id, st.metaphorTitle]));
  return (
    <section className="atlas">
      <div className="atlas-head">
        <h2>{t.fullStructure}</h2>
        <button className="begin" onClick={start}>
          <Play size={16} />
          {t.playFullTour}
        </button>
      </div>
      {spec.acts.length > 1 && (
        <div className="atlas-tabs">
          {spec.acts.map((a, i) => (
            <button key={a.id} aria-pressed={i === active} onClick={() => setActive(i)}>
              {a.title}
            </button>
          ))}
        </div>
      )}
      <p>{act.summary}</p>
      <div className="atlas-info">
        {t.atlasStats(act.stations.length, act.edges.length, act.steps.length)}
      </div>
      <div className="atlas-grid">
        {act.stations.map((st) => (
          <article key={st.id}>
            <button onClick={() => inspect(active, st.id)}>
              <StationArt station={st} />
              <strong>{st.metaphorTitle}</strong>
              <BookOpen size={17} />
            </button>
            <p>{st.summary}</p>
            {act.edges
              .filter((e) => e.from === st.id)
              .map((e) => (
                <button
                  key={e.id}
                  className="branch"
                  data-kind={e.kind}
                  onClick={() => inspect(active, e.to)}
                >
                  {e.kind === 'fallback' ? t.branchFallback : e.kind === 'async' ? t.branchAsync : ''}
                  {e.label}
                  <ArrowRight size={15} />
                  {byId.get(e.to)}
                </button>
              ))}
          </article>
        ))}
      </div>
    </section>
  );
}
export function Guide({
  spec,
  inspect,
  answer,
  choose,
  index,
  go,
  complete,
}: {
  answer?: number;
  choose: (n?: number) => void;
  index: number;
  go: (i: number) => void;
  complete: () => void;
} & Props) {
  const t = useUI();
  const guide = spec.guide!;
  const { steps, quiz } = guide;
  const step = steps[index];
  const route = steps.map((s) => {
    const act = spec.acts.findIndex((a) => a.id === s.actId);
    const fallbackStation = spec.acts[0].stations[0];
    return {
      act: act >= 0 ? act : 0,
      station:
        (act >= 0 ? spec.acts[act].stations.find((st) => st.id === s.stationId) : undefined) ??
        fallbackStation,
    };
  });
  return (
    <section className="walk">
      <h1>{guide.question}</h1>
      <p>{guide.situation}</p>
      <nav aria-label={t.guideProgressAria}>
        {steps.map((s, i) => (
          <button key={i} onClick={() => go(i)} aria-current={index === i ? 'step' : undefined}>
            <StationArt station={route[i].station} />
            <strong>{s.title}</strong>
          </button>
        ))}
      </nav>
      <div className="walk-card" aria-live="polite" key={index}>
        {step ? (
          <>
            <div className="change">
              <span>{step.before}</span>
              <ArrowRight />
              <strong>{step.after}</strong>
            </div>
            <p>{step.why}</p>
            <button className="why" onClick={() => inspect(route[index].act, step.stationId)}>
              <BookOpen size={15} />
              {t.inspectStationBtn(route[index].station.metaphorTitle)}
            </button>
          </>
        ) : (
          <>
            <h2>{quiz.question}</h2>
            <div className="answers">
              {quiz.choices.map((item, i) => (
                <button key={i} aria-pressed={answer === i} onClick={() => choose(i)}>
                  {item}
                </button>
              ))}
            </div>
            {answer !== undefined && (
              <div role="status">
                <p>
                  <b>
                    {answer === quiz.correct ? <CheckCircle2 /> : <Lightbulb />}
                    {answer === quiz.correct ? t.quizCorrect : t.quizRetry}
                  </b>
                  {quiz.explanation}
                </p>
                <strong>{guide.takeaway}</strong>
              </div>
            )}
          </>
        )}
      </div>
      <div className="walk-buttons">
        <button disabled={!index} onClick={() => go(index - 1)}>
          <ChevronLeft size={15} />
          {t.prevStep}
        </button>
        {step ? (
          <button className="begin" onClick={() => go(index + 1)}>
            {steps[index + 1] ? t.nextStep : t.quizPrompt}
            <ArrowRight size={17} />
          </button>
        ) : (
          <button
            className="begin"
            onClick={() => {
              choose(undefined);
              go(0);
            }}
          >
            {t.replayGuide}
          </button>
        )}
        <button onClick={complete}>
          <Layers size={16} />
          {t.fullStructure}
        </button>
      </div>
    </section>
  );
}
