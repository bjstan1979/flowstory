import { House, ListTree, Presentation } from 'lucide-react';
import React from 'react';
import type { ActSpec, ProjectMeta } from '../../schema/explainer';
import { useUI, useLang } from '../../shared/i18n';

interface ActTabsProps {
  onToggleLang: () => void;
  project: ProjectMeta;
  onHome: () => void;
  acts: ActSpec[];
  actIndex: number;
  xrayMode: boolean;
  onSelectAct: (index: number) => void;
  onToggleXray: () => void;
  outlineOpen: boolean;
  onOutline: () => void;
  onPresent: () => void;
  menu: React.ReactNode;
}

export const ActTabs: React.FC<ActTabsProps> = ({
  project,
  onToggleLang,
  onHome,
  acts,
  actIndex,
  xrayMode,
  onSelectAct,
  onToggleXray,
  outlineOpen,
  onOutline,
  onPresent,
  menu,
}) => {
  const t = useUI();
  const lang = useLang();
  return (
    <header className="fs-topbar">
      <div className="fs-brand">
        <button className="fs-home-link" onClick={onHome}>
          <House size={16} />
          {t.homeOverview}
        </button>
        <button
          className="fs-outline-btn"
          aria-pressed={outlineOpen}
          title={t.outlineTitle}
          onClick={onOutline}
        >
          <ListTree size={16} />
          {t.outline}
        </button>
        <div className="fs-brand-text">
          <div className="fs-brand-title-row">
            <h1 className="fs-title">{project.title}</h1>
            <span className="fs-audience-pill">{project.audience}</span>
          </div>
          <p className="fs-tagline">{project.tagline}</p>
        </div>
      </div>

      <nav className="fs-acts" aria-label={t.actsAria}>
        {acts.map((act, idx) => {
          const active = idx === actIndex;
          return (
            <button
              key={act.id}
              type="button"
              className={`fs-act-tab ${active ? 'is-active' : ''}`}
              onClick={() => onSelectAct(idx)}
              aria-label={t.actNum(idx) + ' ' + act.title}
              title={act.subtitle}
            >
              <span className="fs-act-num">{t.actNum(idx)}</span>
              <span className="fs-act-name">
                {act.title.replace(/^(?:第\d+幕|Act\s*\d+)[：:\-·]\s*/i, '')}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="fs-topbar-actions">
        <button
          className="fs-chip-btn fs-lang"
          onClick={onToggleLang}
          title={lang === 'en' ? 'Switch interface language' : '切换界面语言'}
        >
          {lang === 'en' ? 'ZH' : 'EN'}
        </button>
        <button
          type="button"
          className={`fs-chip-btn fs-xray-btn ${xrayMode ? 'is-active' : ''}`}
          onClick={onToggleXray}
          aria-pressed={xrayMode}
          title={t.xrayTitle}
        >
          <span className="fs-xray-indicator" />
          {t.xray}
        </button>
        <button
          type="button"
          className="fs-chip-btn fs-present-btn"
          onClick={onPresent}
          title={t.presentTitle}
        >
          <Presentation size={15} />
          {t.present}
        </button>
        {menu}
      </div>
    </header>
  );
};
