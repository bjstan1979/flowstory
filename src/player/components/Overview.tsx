import { guideKey } from '../../shared/narration';
import { GuideVoice } from './GuideVoice';
import { Guide, Structure } from './Guide';
import './lesson.css';
import { LESSONS } from '../../schema/lessons';
import { useRef, useState } from 'react';
import { ArrowUpRight, ChevronRight, Layers, Play, Volume2, VolumeX } from 'lucide-react';
import type { ExplainerSpec } from '../../schema/explainer';
import { StationArt } from './StationArt';
import { PALETTE } from '../theme';
import './overview.css';

interface Props {
  page: string;
  setPage: (page: string) => void;
  index: number;
  go: (index: number) => void;
  spec: ExplainerSpec;
  audioMap: Record<string, string>;
  hasAudio: boolean;
  muted: boolean;
  onSample: (act: number, step: number, muted: boolean) => void;
  onStart: (muted: boolean, actIndex?: number, stationId?: string) => void;
}

const shortTitle = (title: string) => title.replace(/^第\d+幕[：:]\s*/, '');
const number = (n: number) => String(n + 1).padStart(2, '0');

export function Overview({
  page,
  setPage,
  index,
  go,
  spec,
  audioMap,
  hasAudio,
  muted,
  onSample,
  onStart,
}: Props) {
  const [silent, setSilent] = useState(muted);
  const { project, overview, acts } = spec;
  const [answer, choose] = useState<number>();
  const quiz = index === spec.guide?.steps.length;
  const content = {
    spec,
    inspect: (a: number, id: string) => onStart(silent, a, id),
    start: () => onStart(silent),
  };
  const library = useRef<HTMLDialogElement>(null);
  const samples = acts.flatMap((act, a) =>
    act.steps.flatMap((step, i) => {
      if (!step.scene || step.scene === 'open_html') return [];
      const title =
        step.scene === 'sequence'
          ? step.animation!.title
          : step.scene === 'pack_html'
            ? '打包厂动画'
            : step.scene === 'arrange'
              ? '自动排版'
              : step.scene === 'routes'
                ? '通道切换'
                : LESSONS[step.scene].title;
      return [{ title, a, i }];
    }),
  );
  const stages = overview
    ? overview.stages.map((stage) => {
        const actIndex = acts.findIndex((a) => a.id === stage.actId);
        return {
          ...stage,
          actIndex,
          station: acts[actIndex].stations.find((st) => st.id === stage.stationId)!,
        };
      })
    : acts.map((act, actIndex) => ({
        title: shortTitle(act.title),
        caption: act.summary,
        actIndex,
        station: act.stations[0],
      }));
  return (
    <main className="fs-overview">
      <header>
        <div className="ov-logo">
          <Layers size={21} />
          FlowStory
        </div>
        <div className="walk-tabs">
          {spec.guide && (
            <button aria-pressed={page === 'guide'} onClick={() => setPage('guide')}>
              看个例子
            </button>
          )}
          <button aria-pressed={page === 'home'} onClick={() => setPage('home')}>
            首页概览
          </button>
          <button aria-pressed={page === 'atlas'} onClick={() => setPage('atlas')}>
            完整结构
          </button>
        </div>
        {page === 'guide' && spec.guide && audioMap[guideKey(index)] ? (
          <GuideVoice
            src={audioMap[guideKey(quiz && answer !== undefined ? index + 1 : index)]}
            advance={quiz ? undefined : () => go(index + 1)}
            waitingForAnswer={quiz && answer === undefined}
            unmute={() => setSilent(false)}
          />
        ) : hasAudio ? (
          <button className="ov-volume" aria-pressed={!silent} onClick={() => setSilent(!silent)}>
            {silent ? <VolumeX size={17} /> : <Volume2 size={17} />}
            {silent ? '仅字幕' : '语音讲解'}
          </button>
        ) : (
          <span className="ov-volume">字幕讲解</span>
        )}
      </header>
      {page === 'guide' && spec.guide ? (
        <Guide
          {...content}
          answer={answer}
          choose={choose}
          index={index}
          go={go}
          complete={() => setPage('atlas')}
        />
      ) : page === 'atlas' ? (
        <Structure {...content} />
      ) : (
        <div className="ov-body">
          <section className="ov-intro">
            <h1>{overview?.headline ?? project.title}</h1>
            <p>{overview?.description ?? project.summary}</p>
          </section>
          <ol className={'ov-journey' + (overview ? ' ov-route' : '')}>
            {stages.map(({ title, caption, actIndex, station }, i) => (
              <li key={i}>
                <button
                  onClick={() => onStart(silent, actIndex, overview ? station.id : undefined)}
                  aria-label={overview ? '查看原理 · ' + title : '播放 · ' + title}
                >
                  <div className="ov-art">
                    <StationArt station={station} />
                  </div>
                  <div>
                    <h2>
                      <span style={{ color: PALETTE[station.color].badgeText }}>{number(i)}</span>
                      {title}
                    </h2>
                    <p>{caption}</p>
                  </div>
                  <ChevronRight className="ov-more" size={18} />
                </button>
              </li>
            ))}
          </ol>
          <div className="ov-actions">
            <div className="ov-launch">
              <button className="fs-primary-cta" onClick={() => onStart(silent)}>
                <Play fill="currentColor" size={17} />
                开始完整导览
              </button>
              {!!samples.length && (
                <button className="fs-scene-cta" onClick={() => library.current?.showModal()}>
                  <Layers size={17} />
                  动画选集 · {samples.length}
                </button>
              )}
            </div>
            <span>{overview ? '点击上方插图，直接查看原理' : '点击插图，播放对应章节'}</span>
          </div>
          {overview && (
            <nav aria-label="分幕导览" className="ov-chapters">
              <h2>分幕导览</h2>
              <div>
                {acts.map((act, i) => (
                  <button key={act.id} onClick={() => onStart(silent, i)}>
                    <span>第 {i + 1} 幕</span>
                    <strong>{shortTitle(act.title)}</strong>
                    <small>{act.steps.length} 个镜头</small>
                    <ArrowUpRight size={18} />
                  </button>
                ))}
              </div>
            </nav>
          )}
        </div>
      )}
      <dialog
        className="lesson-library"
        ref={library}
        aria-label="动画选集"
        onClick={(e) => {
          if (e.target === e.currentTarget) library.current?.close();
        }}
      >
        <section>
          <div>
            <h2>动画选集</h2>
            <button aria-label="关闭选集" onClick={() => library.current?.close()}>
              ×
            </button>
          </div>
          {acts.map(
            (act, a) =>
              samples.some((item) => item.a === a) && (
                <section key={act.id}>
                  <h3>{shortTitle(act.title)}</h3>
                  <div>
                    {samples
                      .filter((item) => item.a === a)
                      .map(({ title, i }) => (
                        <button key={i} onClick={() => onSample(a, i, silent)}>
                          <Play size={15} />
                          {title}
                        </button>
                      ))}
                  </div>
                </section>
              ),
          )}
        </section>
      </dialog>
      <footer className="ov-credit">
        <a href="https://github.com/bjstan1979/flowstory" target="_blank" rel="noopener noreferrer">
          Built with FlowStory
        </a>
      </footer>
    </main>
  );
}
