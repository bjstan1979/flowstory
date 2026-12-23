import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, LayoutGrid, Network, Play, X } from 'lucide-react';
import type { EdgeSpec, ExplainerSpec } from '../../schema/explainer';
import { sceneForStation } from '../../schema/lessons';
import { reach } from '../../shared/graph';
import { useUI } from '../../shared/i18n';
import { actTitle, refText } from '../../shared/steps';
import { RelationMap } from './RelationMap';
import { StationArt } from './StationArt';
import './guide.css';
import './structure.css';

export function Structure({
  spec,
  inspect,
  start,
  watch,
}: {
  spec: ExplainerSpec;
  inspect: (act: number, id: string) => void;
  start: () => void;
  watch: (act: number, step: number) => void;
}) {
  const t = useUI();
  const [active, setActive] = useState(0);
  const [cards, setCards] = useState(false);
  const [selected, setSelected] = useState<string>();
  const act = spec.acts[active];
  const byId = useMemo(() => new Map(act.stations.map((st) => [st.id, st])), [act]);
  const up = useMemo(() => (selected ? reach(selected, act.edges, 'up') : undefined), [act, selected]);
  const down = useMemo(
    () => (selected ? reach(selected, act.edges, 'down') : undefined),
    [act, selected],
  );
  const station = selected ? byId.get(selected) : undefined;
  const depends = act.relation === 'dependency';
  const scene = station ? sceneForStation(act, station.id) : -1;
  const links = (id: string) => act.edges.filter((e) => e.from === id || e.to === id).length;
  const ranked = [...act.stations].sort((a, b) => links(b.id) - links(a.id)).slice(0, 5);
  const neighbours = (kind: 'up' | 'down') => {
    const all = (kind === 'up' ? up : down)!;
    const direct = act.edges.filter((e) => (kind === 'up' ? e.to : e.from) === selected && e.from !== e.to);
    const other = (e: EdgeSpec) => (kind === 'up' ? e.from : e.to);
    const count = new Set(direct.map(other)).size;
    return (
      <section className="trail" data-kind={kind}>
        <h4>
          {kind === 'up' ? (depends ? t.upDepends : t.upFlow) : depends ? t.downDepends : t.downFlow}
          <span>
            {t.directCount(count)} · {t.reachCount(all.size)}
          </span>
        </h4>
        {direct.length ? (
          <ul>
            {direct.map((e) => (
              <li key={e.id}>
                <button onClick={() => setSelected(other(e))}>
                  <strong>{byId.get(other(e))?.metaphorTitle}</strong>
                  <small>{e.label}</small>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t.nothingHere}</p>
        )}
        {all.size > count && <p>{t.moreIndirect(all.size - count)}</p>}
      </section>
    );
  };
  return (
    <section className="atlas">
      <div className="atlas-head">
        <h2>{t.fullStructure}</h2>
        <div className="atlas-view" role="group" aria-label={t.viewAs}>
          <button aria-pressed={!cards} onClick={() => setCards(false)}>
            <Network size={16} />
            {t.asMap}
          </button>
          <button aria-pressed={cards} onClick={() => setCards(true)}>
            <LayoutGrid size={16} />
            {t.asCards}
          </button>
        </div>
        <button className="begin" onClick={start}>
          <Play size={16} />
          {t.playFullTour}
        </button>
      </div>
      {spec.acts.length > 1 && (
        <div className="atlas-tabs">
          {spec.acts.map((a, i) => (
            <button
              key={a.id}
              aria-pressed={i === active}
              onClick={() => {
                setActive(i);
                setSelected(undefined);
              }}
            >
              {a.title}
            </button>
          ))}
        </div>
      )}
      <p>{act.summary}</p>
      <div className="atlas-info">
        {t.atlasStats(act.stations.length, act.edges.length, act.steps.length)}
      </div>
      {cards ? (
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
                    {byId.get(e.to)?.metaphorTitle}
                  </button>
                ))}
            </article>
          ))}
        </div>
      ) : (
        <div className="atlas-map">
          <div className="atlas-canvas">
            <RelationMap
              act={act}
              label={t.mapAria(actTitle(act.title))}
              selected={selected}
              up={up}
              down={down}
              onSelect={(id) => setSelected(id === selected ? undefined : id)}
            />
          </div>
          <aside className="atlas-detail" aria-live="polite">
            {station ? (
              <>
                <div className="atlas-subject">
                  <StationArt station={station} />
                  <div>
                    <h3>{station.metaphorTitle}</h3>
                    <small>{station.roleBadge}</small>
                  </div>
                  <button aria-label={t.clearSelection} onClick={() => setSelected(undefined)}>
                    <X size={16} />
                  </button>
                </div>
                <p>{station.summary}</p>
                {neighbours('up')}
                {neighbours('down')}
                {!!station.sourceRefs?.length && (
                  <div className="atlas-refs">
                    {station.sourceRefs.slice(0, 3).map((ref, i) => (
                      <code key={i}>{refText(ref)}</code>
                    ))}
                  </div>
                )}
                <div className="atlas-go">
                  <button onClick={() => inspect(active, station.id)}>
                    <BookOpen size={15} />
                    {t.readDetails}
                  </button>
                  {scene >= 0 && (
                    <button onClick={() => watch(active, scene)}>
                      <Play size={15} />
                      {t.watchLesson}
                    </button>
                  )}
                </div>
              </>
            ) : (
              <>
                <h3>{depends ? t.mapHintDepends : t.mapHint}</h3>
                <h4>{t.mostLinked}</h4>
                <ul>
                  {ranked.map((st) => (
                    <li key={st.id}>
                      <button onClick={() => setSelected(st.id)}>
                        <strong>{st.metaphorTitle}</strong>
                        <small>{t.linkCount(links(st.id))}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
