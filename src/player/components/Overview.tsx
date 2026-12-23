import { copy } from '../../shared/language';
import { guideKey } from '../../shared/narration';
import { useLang, useUI } from '../../shared/i18n';
import { GuideVoice } from './GuideVoice';
import { Guide } from './Guide';
import { Structure } from './Structure';
import './lesson.css';
import { LESSONS } from '../../schema/lessons';
import { useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  ChevronRight,
  Layers,
  ListTree,
  Play,
  Presentation,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ExplainerSpec } from '../../schema/explainer';
import { StationArt } from './StationArt';
import { PALETTE } from '../theme';
import './overview.css';

interface Props {
  onToggleLang: () => void;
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
  onPresent: (muted: boolean) => void;
  outlineOpen: boolean;
  onOutline: () => void;
  menu: ReactNode;
}

const shortTitle = (title: string) => title.replace(/^(?:第\d+幕|Act\s*\d+)[：:\-·]\s*/i, '');
const number = (n: number) => String(n + 1).padStart(2, '0');

export function Overview({
  page,
  onToggleLang,
  setPage,
  index,
  go,
  spec,
  audioMap,
  hasAudio,
  muted,
  onSample,
  onStart,
  onPresent,
  outlineOpen,
  onOutline,
  menu,
}: Props) {
  const t = useUI();
  const lang = useLang();
  const tr = copy(lang);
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
          : step.scene === 'arrange'
            ? tr('自动排版', 'Auto layout')
            : step.scene === 'routes'
              ? tr('通道切换', 'Routing')
              : step.scene === 'pack_html'
                ? tr('打包厂动画', 'Packaging')
                : tr(LESSONS[step.scene].title, LESSONS[step.scene].en);
      return [{ title, a, i }];
    }),
  );
  const stages = overview
    ? overview.stages.flatMap((stage) => {
        const actIndex = acts.findIndex((a) => a.id === stage.actId);
        const station = actIndex >= 0 ? acts[actIndex].stations.find((st) => st.id === stage.stationId) : undefined;
        return station ? [{ ...stage, actIndex, station }] : [];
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
              {t.tabGuide}
            </button>
          )}
          <button aria-pressed={page === 'home'} onClick={() => setPage('home')}>
            {t.tabHome}
          </button>
          <button aria-pressed={page === 'atlas'} onClick={() => setPage('atlas')}>
            {t.tabAtlas}
          </button>
          <button
            className="fs-chip-btn fs-lang"
            onClick={onToggleLang}
            title={lang === 'en' ? 'Switch interface language' : '切换界面语言'}
          >
            {lang === 'en' ? 'ZH' : 'EN'}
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
            {silent ? t.subtitlesOnly : t.voiceNarration}
          </button>
        ) : (
          <span className="ov-volume">{t.subtitleNarration}</span>
        )}
        <button
          className="fs-outline-btn"
          aria-pressed={outlineOpen}
          title={t.outlineTitle}
          onClick={onOutline}
        >
          <ListTree size={16} />
          {t.outline}
        </button>
        {menu}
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
        <Structure {...content} watch={(a, i) => onSample(a, i, silent)} />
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
                  aria-label={overview ? t.inspectPrinciple(title) : t.playChapter(title)}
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
                {t.startFullTour}
              </button>
              <button
                className="fs-present-cta"
                onClick={() => onPresent(silent)}
                title={t.presentTitle}
              >
                <Presentation size={17} />
                {t.startPresent}
              </button>
              {!!samples.length && (
                <button className="fs-scene-cta" onClick={() => library.current?.showModal()}>
                  <Layers size={17} />
                  {t.sceneLibrary(samples.length)}
                </button>
              )}
            </div>
            <span>{overview ? t.overviewTip : t.chaptersTip}</span>
          </div>
          {overview && (
            <nav aria-label={t.chapterNav} className="ov-chapters">
              <h2>{t.chapterNav}</h2>
              <div>
                {acts.map((act, i) => (
                  <button key={act.id} onClick={() => onStart(silent, i)}>
                    <span>{t.actNum(i)}</span>
                    <strong>{shortTitle(act.title)}</strong>
                    <small>{t.shotCount(act.steps.length)}</small>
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
        aria-label={t.sceneLibraryTitle}
        onClick={(e) => {
          if (e.target === e.currentTarget) library.current?.close();
        }}
      >
        <section>
          <div>
            <h2>{t.sceneLibraryTitle}</h2>
            <button aria-label={t.closeLibrary} onClick={() => library.current?.close()}>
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
          {tr('使用 FlowStory 制作', 'Built with FlowStory')}
        </a>
      </footer>
    </main>
  );
}
