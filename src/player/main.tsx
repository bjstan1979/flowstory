import React from 'react';
import ReactDOM from 'react-dom/client';
import type { ExplainerBundle } from '../schema/explainer';
import { App } from './App';
import './styles.css';

function loadBundle(): ExplainerBundle | null {
  const el = document.getElementById('flowstory-data');
  if (!el) return null;
  const raw = (el.textContent ?? '').trim();
  const placeholder = ['__FLOWSTORY', '_DATA__'].join('');
  if (!raw || raw === placeholder) {
    return null;
  }
  try {
    return JSON.parse(raw) as ExplainerBundle;
  } catch (err) {
    console.error('Failed to parse FlowStory bundle:', err);
    return null;
  }
}

const bundle = loadBundle();
if (bundle) document.title = bundle.spec.project.title;
const en = (new URLSearchParams(location.search).get('lang') ?? navigator.language).startsWith(
  'en',
);
const rootEl = document.getElementById('root');

if (rootEl) {
  ReactDOM.createRoot(rootEl).render(
    <React.StrictMode>
      {bundle ? (
        <App bundle={bundle} />
      ) : (
        <div className="fs-empty-state">
          <div className="fs-welcome-card">
            <h2>FlowStory {en ? 'player template' : '播放器模板'}</h2>
            <p>
              {en
                ? 'No story data found. Compile a story using the CLI.'
                : '当前页面尚未注入故事脚本数据。请使用 CLI 工具编译剧本。'}
            </p>
            <pre className="fs-code-sample">
              npm run flowstory -- build examples/flowstory-self.json -o dist/demo.html
            </pre>
          </div>
        </div>
      )}
    </React.StrictMode>,
  );
}
