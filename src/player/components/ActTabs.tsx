import { House } from 'lucide-react';
import React from 'react';
import type { ActSpec, ProjectMeta } from '../../schema/explainer';

interface ActTabsProps {
  project: ProjectMeta;
  onHome: () => void;
  acts: ActSpec[];
  actIndex: number;
  xrayMode: boolean;
  onSelectAct: (index: number) => void;
  onToggleXray: () => void;
  onResetCamera: () => void;
}

export const ActTabs: React.FC<ActTabsProps> = ({
  project,
  onHome,
  acts,
  actIndex,
  xrayMode,
  onSelectAct,
  onToggleXray,
  onResetCamera,
}) => {
  return (
    <header className="fs-topbar">
      <div className="fs-brand">
        <button className="fs-home-link" onClick={onHome}>
          <House size={16} />
          首页概览
        </button>
        <div className="fs-brand-text">
          <div className="fs-brand-title-row">
            <h1 className="fs-title">{project.title}</h1>
            <span className="fs-audience-pill">{project.audience}</span>
          </div>
          <p className="fs-tagline">{project.tagline}</p>
        </div>
      </div>

      <nav className="fs-acts" aria-label="剧情分幕">
        {acts.map((act, idx) => {
          const active = idx === actIndex;
          return (
            <button
              key={act.id}
              type="button"
              className={`fs-act-tab ${active ? 'is-active' : ''}`}
              onClick={() => onSelectAct(idx)}
              title={act.subtitle}
            >
              <span className="fs-act-num">第 {idx + 1} 幕</span>
              <span className="fs-act-name">{act.title.replace(/^第\d+幕[：:]\s*/, '')}</span>
            </button>
          );
        })}
      </nav>

      <div className="fs-topbar-actions">
        <button
          type="button"
          className="fs-chip-btn"
          onClick={onResetCamera}
          title="恢复当前步骤的自动镜头"
        >
          重置视角
        </button>
        <button
          type="button"
          className={`fs-chip-btn fs-xray-btn ${xrayMode ? 'is-active' : ''}`}
          onClick={onToggleXray}
          aria-pressed={xrayMode}
          title="切换显示真实代码文件名、函数符号与行号 (快捷键 X)"
        >
          <span className="fs-xray-indicator" />
          技术透视
        </button>
      </div>
    </header>
  );
};
