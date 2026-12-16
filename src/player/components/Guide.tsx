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
import { StationArt } from './StationArt';
import './guide.css';

type Props = { spec: ExplainerSpec; inspect: (a: number, id: string) => void; start: () => void };
export function Structure({ spec, inspect, start }: Props) {
  const [active, setActive] = useState(0);
  const act = spec.acts[active];
  const byId = new Map(act.stations.map((st) => [st.id, st.metaphorTitle]));
  return (
    <section className="atlas">
      <div className="atlas-head">
        <h2>完整结构</h2>
        <button className="begin" onClick={start}>
          <Play size={16} />
          播放完整导览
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
        {act.stations.length} 个站点 · {act.edges.length} 条连线 · {act.steps.length} 个镜头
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
                  {e.kind === 'fallback' ? '备用 · ' : e.kind === 'async' ? '异步 · ' : ''}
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
  const guide = spec.guide!;
  const { steps, quiz } = guide;
  const step = steps[index];
  const route = steps.map((s) => {
    const act = spec.acts.findIndex((a) => a.id === s.actId);
    return { act, station: spec.acts[act].stations.find((st) => st.id === s.stationId)! };
  });
  return (
    <section className="walk">
      <h1>{guide.question}</h1>
      <p>{guide.situation}</p>
      <nav aria-label="例子进度">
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
              看「{route[index].station.metaphorTitle}」的内部原理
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
                    {answer === quiz.correct ? '猜对了。' : '再想想。'}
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
          上一步
        </button>
        {step ? (
          <button className="begin" onClick={() => go(index + 1)}>
            {steps[index + 1] ? '接下来呢' : '换个条件，猜一猜'}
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
            再走一遍
          </button>
        )}
        <button onClick={complete}>
          <Layers size={16} />
          完整结构
        </button>
      </div>
    </section>
  );
}
