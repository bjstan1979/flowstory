import { copy, detectSpecLang } from '../shared/language';
import nano from '../../examples/nanogpt.json';
import { validationCopy } from '../shared/validationCopy';
import { directorPrompt } from '../shared/director';
import { LangContext, UI, type Lang } from '../shared/i18n';
import { keyAt } from '../schema/motion';
import { storyboard } from '../shared/storyboard';
import { analyzeProject, IGNORED_DIR, isAnalyzable, PROJECT_INPUT_LIMITS } from '../shared/analyze';
import { breakdownReport, breakdownStory } from '../shared/breakdown';
import { FileCode2, FolderTree } from 'lucide-react';
import { direct } from '../schema/direction';
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Layers,
  FolderOpen,
  Undo2,
  Redo2,
  Play,
  Download,
  Plus,
  Copy,
  ChevronUp,
  ChevronDown,
  Trash2,
  FileJson,
  FileVideo,
  X,
  Music2,
  Clapperboard,
  History,
  Check,
  VolumeX,
  FilePlus2,
} from 'lucide-react';
import { withAutoScenes } from '../schema/actions';
import { validateExplainerSpec, type ExplainerSpec } from '../schema/explainer';
import { playerHtml } from '../shared/html';
import { StationArt } from '../player/components/StationArt';
import '../player/styles.css';
import {
  addShot,
  bundleFor,
  importStory,
  pairBounds,
  reorder,
  sceneTarget,
  title,
  type Project,
  type Selection,
} from './project';
import { Inspector, type Edit, type Tab } from './Inspector';
import { Preview, marks, type Monitor } from './Preview';
import './studio.css';

const decode = (id: string) =>
  new TextDecoder().decode(
    Uint8Array.from(atob(document.getElementById(id)!.textContent!), (c) => c.charCodeAt(0)),
  );
const template = decode('studio-player');
const englishDemo = importStory(JSON.stringify(nano), 'en');
const chineseDemo = importStory(decode('studio-demo'));
for (const act of chineseDemo.spec.acts)
  act.steps.forEach((step, i) => {
    if (!step.animation) return;
    const d = direct(step.animation);
    if (i === 2) {
      d.camera = 'push';
      d.zoom = 1.25;
      d.actors[0].y = 120;
      d.actors[2].y = 120;
      d.actors[1].y = 212;
    }
    if (i === 3) {
      d.camera = 'pull';
      d.zoom = 1.32;
      d.actors.forEach((a, i) => (a.y = 238 - i * 66));
    }
    if (i === 4)
      d.layers = [
        {
          name: '来稿',
          icon: 'mailroom',
          color: 'amber',
          x: 112,
          y: 98,
          size: 0.44,
          keys: [
            { at: 310, x: 275, y: 110, size: 0.52 },
            { at: 610, x: 583, y: 237, size: 0.5 },
            { at: 900, x: 680, y: 103, size: 0.42 },
          ],
        },
      ];
    step.animation.direction = d;
  });
const storageKey = 'flowstory.studio.v7';
type Frame = Selection & { doc: Project };
function initial(doc: Project): Frame {
  const first = doc.spec.acts[0].steps.findIndex((step) => step.animation);
  return { doc, a: 0, s: Math.max(0, first) };
}
function demoFrame(doc: Project): Frame {
  return doc === englishDemo
    ? initial(doc)
    : { doc, a: 0, s: Math.min(4, doc.spec.acts[0].steps.length - 1) };
}
function blank(lang: Lang): Project {
  const tr = copy(lang);
  const spec: ExplainerSpec = {
    version: '1.0',
    project: {
      lang,
      title: tr('新故事', 'New story'),
      tagline: tr('流程讲解', 'Process tour'),
      audience: tr('所有读者', 'General readers'),
      summary: tr('在这里介绍你的项目。', 'Introduce your project here.'),
    },
    acts: [
      {
        id: 'act-1',
        title: tr('第一幕', 'Act 1'),
        summary: tr('故事概览', 'Overview'),
        subtitle: tr('一个任务的三个环节', 'Three steps in one task'),
        edges: [],
        stations: [
          {
            id: 'station-1',
            metaphorTitle: tr('处理中心', 'Processing center'),
            roleBadge: tr('处理员', 'Operator'),
            icon: 'brain',
            color: 'purple',
            summary: tr('将输入材料转换为结果。', 'Turn raw materials into a finished product.'),
            detail: {
              analogy: tr(
                '就像一间小工厂，原料从一端进入，成品从另一端送出。',
                'A factory takes materials in at one end and sends a finished product out the other.',
              ),
              internalSteps: [
                {
                  title: tr('接收材料', 'Receive materials'),
                  description: tr('收取输入。', 'Collect the input.'),
                },
                {
                  title: tr('转换内容', 'Process'),
                  description: tr('按规则处理。', 'Apply the rules.'),
                },
                {
                  title: tr('输出结果', 'Show results'),
                  description: tr('展示成果。', 'Display the output.'),
                },
              ],
            },
          },
        ],
        steps: [
          {
            id: 'step-1',
            narration: tr(
              '我们一起看看，材料是怎样变成结果的。',
              'How do raw materials become a finished product?',
            ),
            focus: { type: 'station', stationId: 'station-1' },
          },
        ],
      },
    ],
  };
  const prepared = withAutoScenes(spec);
  const anim = prepared.acts[0].steps[0].animation!;
  anim.direction = direct(anim);
  return { spec: prepared, tracks: {} };
}
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
function saved(): Frame | null {
  try {
    const value = localStorage.getItem(storageKey);
    if (!value) return null;
    const restored = JSON.parse(value);
    if (
      !restored?.doc?.spec ||
      !restored.doc.tracks ||
      typeof restored.doc.tracks !== 'object' ||
      Array.isArray(restored.doc.tracks) ||
      !validateExplainerSpec(restored.doc.spec).ok ||
      !restored.doc.spec.acts[restored.a]?.steps[restored.s]
    )
      return null;
    return restored;
  } catch {
    return null;
  }
}
function Studio() {
  const [studioLang, setStudioLang] = useState<Lang>(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('lang');
      if (q === 'en' || q === 'zh') return q;
      const saved = localStorage.getItem('flowstory.studio.lang');
      if (saved === 'en' || saved === 'zh') return saved;
    } catch {
      // ignore
    }
    return 'zh';
  });
  const sample = studioLang === 'en' ? englishDemo : chineseDemo;
  const tr = copy(studioLang);
  const [frame, setFrame] = useState<Frame>(() => saved() ?? demoFrame(sample));
  const { doc, a, s } = frame;
  const spec = doc.spec,
    act = spec.acts[a],
    step = act.steps[s];
  const [selected, setSelected] = useState(1);
  const [beat, setBeat] = useState(1);
  const [tab, setTab] = useState<Tab>(
    step.animation?.stage || step.animation?.direction ? '导演' : '动作',
  );
  const toggleStudioLang = () => {
    const next: Lang = studioLang === 'zh' ? 'en' : 'zh';
    setStudioLang(next);
    setNotice('');
    if (doc === sample && !past.length && !future.length)
      open(demoFrame(next === 'en' ? englishDemo : chineseDemo));
    try {
      localStorage.setItem('flowstory.studio.lang', next);
    } catch {
      // ignore
    }
  };
  const ui = UI[studioLang];
  const en = studioLang === 'en';
  useEffect(() => {
    document.title = en ? 'FlowStory Studio · Animation editor' : 'FlowStory Studio · 动画编辑器';
    document.documentElement.lang = en ? 'en' : 'zh-CN';
  }, [en]);
  const [modal, setModal] = useState<'open' | 'preview' | 'export' | null>(null);
  const [notice, setNotice] = useState('');
  // Offered until another project is opened.
  const [report, setReport] = useState<string | null>(null);
  const [status, setStatus] = useState(doc === sample ? '示例项目' : '本地草稿');
  const [past, setPast] = useState<Frame[]>([]),
    [future, setFuture] = useState<Frame[]>([]);
  const promptInput = useRef<HTMLInputElement>(null);
  const source = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    monitor = useRef<Monitor>(null);
  const lastEdit = useRef<{ field: Element | null; time: number } | null>(null);
  const current = useRef(frame);
  current.current = frame;
  const bundle = useMemo(() => bundleFor(doc), [doc]);
  const validation = useMemo(() => validateExplainerSpec(spec), [spec]);
  const count = Object.keys(bundle.audioMap).filter((key) => key.includes(':')).length;
  const guideCount = Object.keys(bundle.audioMap).length - count;
  const total = spec.acts.reduce((n, a) => n + a.steps.length, 0);
  const [start, end] = pairBounds(act, s);
  useEffect(() => {
    const reveal = () =>
      document
        .querySelector('.shot[aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    reveal();
    window.addEventListener('resize', reveal);
    return () => window.removeEventListener('resize', reveal);
  }, [a, s, step.id]);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (doc === sample && !past.length) {
      if (future.length) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
        setStatus('示例项目');
      }
      return;
    }
    if (!validation.ok) {
      setStatus('待修正');
      return;
    }
    setStatus('保存中');
    const persist = () => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(frame));
        setStatus('已存本地');
      } catch {
        setStatus('草稿未保存，请导出');
      }
    };
    const timer = setTimeout(persist, 350);
    window.addEventListener('pagehide', persist);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pagehide', persist);
    };
  }, [frame, validation]);
  useEffect(() => {
    if (modal) {
      setNotice('');
      monitor.current?.pause();
      dialog.current?.showModal();
    } else dialog.current?.close();
  }, [modal]);
  useEffect(() => {
    if (notice) {
      const timer = setTimeout(() => setNotice(''), 3800);
      return () => clearTimeout(timer);
    }
  }, [notice]);
  function open(next: Frame) {
    lastEdit.current = null;
    monitor.current?.pause();
    setFrame(next);
    monitor.current?.seek(marks[1]);
    setSelected(1);
    setBeat(1);
    const animation = next.doc.spec.acts[next.a].steps[next.s].animation;
    setTab(animation?.stage || animation?.direction ? '导演' : '动作');
    setModal(null);
  }
  function commit(next: Frame, typing = false) {
    const field = document.activeElement,
      now = performance.now();
    if (
      !typing ||
      !lastEdit.current ||
      lastEdit.current.field !== field ||
      now - lastEdit.current.time > 800
    ) {
      setPast((items) => [...items.slice(-49), frame]);
    }
    lastEdit.current = typing ? { field, time: now } : null;
    setFuture([]);
    setFrame(next);
  }
  function change(next: Project) {
    setReport(null);
    const f = initial(next);
    commit(f);
    open(f);
  }
  function restore(target: Frame) {
    if (
      target.a !== a ||
      target.s !== s ||
      target.doc.spec.acts[target.a]?.steps[target.s]?.id !== step.id
    ) {
      open(target);
      return;
    }
    lastEdit.current = null;
    monitor.current?.pause();
    setFrame(target);
    setModal(null);
  }
  function undo() {
    if (past.length) {
      setFuture([frame, ...future]);
      setPast(past.slice(0, -1));
      restore(past.at(-1)!);
    }
  }
  function redo() {
    if (future.length) {
      setPast([...past, frame]);
      setFuture(future.slice(1));
      restore(future[0]);
    }
  }
  useEffect(() => {
    const shortcut = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement && e.target.dataset.stageDraft) return;
      if (modal || (!e.ctrlKey && !e.metaKey) || e.isComposing) return;
      if (e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      }
      if (e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (validation.ok) setModal('export');
      }
    };
    window.addEventListener('keydown', shortcut);
    return () => window.removeEventListener('keydown', shortcut);
  });
  const clone = (source: Project = doc): Project => ({
    spec: structuredClone(source.spec),
    tracks: { ...source.tracks },
  });
  const edit: Edit = (fn) => {
    const latest = current.current;
    if (
      latest.a !== a ||
      latest.s !== s ||
      latest.doc.spec.acts[latest.a]?.steps[latest.s]?.id !== step.id
    ) {
      setNotice(tr('镜头已改变，请重新选择文件。', 'The shot changed. Choose the file again.'));
      return;
    }
    const next = clone(latest.doc),
      na = next.spec.acts[a];
    fn(next, na, na.steps[s]);
    commit(
      { ...latest, doc: next },
      document.activeElement?.matches('input:not([type=file]),textarea'),
    );
  };
  function choose(i: number, preserveTab = false) {
    if (!preserveTab && tab !== '导演') setTab('动作');
    setSelected(i);
    setBeat(i);
    monitor.current?.seek(marks[i]);
  }
  function modify(command: 'add' | 'copy' | 'delete' | number) {
    const next = clone(),
      na = next.spec.acts[a];
    let index = s;
    if (command === 'add') index = addShot(na, s, detectSpecLang(spec));
    else if (command === 'delete') {
      const removed = na.steps.splice(start, end - start);
      for (const t of removed) delete next.tracks[na.id + ':' + t.id];
      index = Math.min(start, na.steps.length - 1);
    } else if (command === 'copy') {
      const copy = structuredClone(na.steps.slice(start, end));
      for (const item of copy) {
        const original = next.tracks[na.id + ':' + item.id];
        do {
          item.id += '-copy';
        } while (na.steps.some((t) => t.id === item.id));
        if (original) next.tracks[na.id + ':' + item.id] = original;
      }
      na.steps.splice(end, 0, ...copy);
      index = end;
    } else index = reorder(na, s, command);
    const target = { a, s: index, doc: next };
    commit(target);
    open(target);
  }
  async function fromCode(files: File[], prompt = false) {
    try {
      if (files.some((f) => !/[.](?:[mc]?js|jsx|tsx?)$/i.test(f.name)))
        throw Error(tr('请选择 JS、TS、JSX 或 TSX 源码文件。', 'Choose JS, TS, JSX or TSX files.'));
      if (files.reduce((n, f) => n + f.size, 0) > 2000000)
        throw Error(
          tr('请分批选择源码，每批最多 2 MB。', 'Select up to 2 MB of source files at a time.'),
        );
      if (prompt) {
        download(
          tr('FlowStory-导演任务.txt', 'FlowStory-director.txt'),
          directorPrompt(
            await Promise.all(files.map(async (f) => ({ name: f.name, source: await f.text() }))),
            studioLang,
          ),
          'text/plain',
        );
        setModal(null);
        setNotice(
          tr(
            '已导出含源码的任务文件。将模型返回的 JSON 拖回编辑器。',
            'Task exported with source code. Drop the JSON from your model here.',
          ),
        );
        return;
      }
      const spec = storyboard(
        await Promise.all(files.map(async (f) => ({ name: f.name, source: await f.text() }))),
        studioLang,
      );
      change({ spec, tracks: {} });
      setNotice(
        tr('已生成 ', 'Generated ') +
          spec.acts[0].steps.length +
          tr(' 个镜头，请核对动作和旁白。', ' shots. Check the actions and narration.'),
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : tr('无法解析源码', 'Could not parse the source.'));
    }
  }
  async function fromFolder(files: File[]) {
    const root = files[0]?.webkitRelativePath.split('/')[0] || 'project';
    const { maxFileBytes, maxFiles, maxTotalBytes } = PROJECT_INPUT_LIMITS;
    const picked = files
      .map((file) => ({ file, name: file.webkitRelativePath.split('/').slice(1).join('/') || file.name }))
      .filter(({ file, name }) => isAnalyzable(name) && !IGNORED_DIR.test(name) && file.size <= maxFileBytes);
    setBusy(true);
    try {
      if (picked.length > maxFiles || picked.reduce((sum, { file }) => sum + file.size, 0) > maxTotalBytes)
        throw Error(
          tr(
            '文件超过 6000 个或总大小超过 32 MB，请选择子目录，或使用命令行 analyze（超出限额的文件会跳过）。',
            'More than 6000 files or 32 MB. Choose a subfolder or use the analyze command, which skips files over the limits.',
          ),
        );
      const sources = await Promise.all(
        picked.map(async ({ file, name }) => ({ name, source: await file.text() })),
      );
      // Let the busy label paint before the parser takes over the thread.
      await new Promise((done) => setTimeout(done, 30));
      const analysis = analyzeProject(sources, root);
      const spec = breakdownStory(analysis, studioLang);
      change({ spec, tracks: {} });
      setReport(breakdownReport(analysis, studioLang));
      setNotice(
        tr(
          `已拆解为 ${analysis.modules.length} 个模块、${spec.acts.length} 幕。拆解报告可在「导出」下载。`,
          `Found ${analysis.modules.length} modules and made ${spec.acts.length} acts. The report is under Export.`,
        ),
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : tr('无法拆解这个文件夹', 'Could not break down this folder.'));
    } finally {
      setBusy(false);
    }
  }
  async function load(file: File) {
    try {
      const next = importStory(await file.text(), studioLang);
      change(next);
      setNotice((en ? 'Imported ' : '已导入 ') + next.spec.project.title);
    } catch (e) {
      setNotice(
        e instanceof SyntaxError
          ? tr('JSON 格式有误，请检查文件。', 'Invalid JSON. Check the file.')
          : e instanceof Error
            ? e.message
            : tr('无法打开文件', 'Could not open the file.'),
      );
    }
  }
  const filename = spec.project.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 65) || 'FlowStory';
  const html = useMemo(
    () =>
      modal === 'preview' && validation.ok
        ? playerHtml(template, { ...bundle, spec: validation.data })
        : '',
    [modal, bundle, validation],
  );
  function exportFile(kind: 'json' | 'html' | 'silent') {
    if (!validation.ok) return;
    const data = { ...bundle, spec: validation.data };
    if (kind === 'json')
      download(filename + '.json', JSON.stringify(data.spec, null, 2), 'application/json');
    else {
      if (kind === 'silent') {
        data.audioMap = {};
        data.meta = { ...data.meta, hasAudio: false };
      }
      download(
        filename + (kind === 'silent' ? tr('-字幕', '-captions') : '') + '.html',
        playerHtml(template, data),
        'text/html',
      );
    }
    setModal(null);
    setNotice(en ? 'Exported to your browser downloads.' : '已提交浏览器下载，可在下载列表查看。');
  }
  return (
    <LangContext.Provider value={studioLang}>
      <div
        className="studio"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const dropped = e.dataTransfer.files[0];
          if (dropped && /\.([mc]?js|tsx?|jsx)$/i.test(dropped.name))
            void fromCode([...e.dataTransfer.files]);
          else if (dropped) void load(dropped);
        }}
      >
        <header className="top">
          <div className="logo">
            <Layers size={23} />
            FlowStory <em>Studio</em> <small>V8</small>
          </div>
          <button onClick={() => setModal('open')}>
            <FolderOpen size={17} />
            {ui.studioOpen}
          </button>
          <button
            aria-label={ui.studioUndo}
            title={`${ui.studioUndo} Ctrl+Z`}
            disabled={!past.length}
            onClick={undo}
          >
            <Undo2 size={17} />
          </button>
          <button
            aria-label={ui.studioRedo}
            title={`${ui.studioRedo} Ctrl+Y`}
            disabled={!future.length}
            onClick={redo}
          >
            <Redo2 size={17} />
          </button>
          <strong>{spec.project.title}</strong>
          <span className="draft">
            {status === '已存本地' && <Check size={13} />}
            {studioLang === 'en'
              ? status === '已存本地'
                ? 'Saved'
                : status === '示例项目'
                  ? 'Demo'
                  : status === '本地草稿'
                    ? 'Draft'
                    : status === '保存中'
                      ? 'Saving...'
                      : status === '待修正'
                        ? 'Needs fix'
                        : 'Draft not saved. Export a copy.'
              : status}
          </span>
          <button
            className="outline"
            type="button"
            onClick={toggleStudioLang}
            title={tr('切换编辑器语言', 'Switch editor language')}
          >
            {ui.studioLangBtn}
          </button>
          <button className="outline" disabled={!validation.ok} onClick={() => setModal('preview')}>
            <Play size={14} />
            {ui.studioPreview}
          </button>
          <button className="primary" disabled={!validation.ok} onClick={() => setModal('export')}>
            <Download size={16} />
            {ui.studioExport}
          </button>
        </header>
        <div className="workspace">
          <aside className="shots">
            <div className="panel-head">
              <Clapperboard size={17} />
              {ui.studioShots} <small>{total}</small>
              <button
                title={studioLang === 'en' ? 'Add shot' : '新增镜头'}
                aria-label={studioLang === 'en' ? 'Add shot' : '新增镜头'}
                onClick={() => modify('add')}
              >
                <Plus size={18} />
              </button>
            </div>
            <div className="shot-list">
              {spec.acts.map((part, i) => (
                <section key={part.id}>
                  <h3>
                    {ui.actNum(i)}　{part.title.replace(/^(?:第\d+幕|Act\s*\d+)[：:\-·]\s*/i, '')}
                  </h3>
                  {part.steps.map((item, j) => {
                    const st = sceneTarget(part, item);
                    return (
                      <button
                        key={item.id}
                        className="shot"
                        aria-pressed={i === a && j === s}
                        onClick={() => open({ doc, a: i, s: j })}
                      >
                        <span className="thumb">
                          {st ? <StationArt station={st} /> : <Layers size={23} />}
                        </span>
                        <div>
                          <small>
                            {String(j + 1).padStart(2, '0')}　
                            {item.animation?.stage
                              ? en
                                ? 'Custom stage'
                                : '自定义舞台'
                              : item.animation
                                ? en
                                  ? 'Sequence'
                                  : '三段动画'
                                : item.focus.type === 'overview'
                                  ? en
                                    ? 'Map'
                                    : '全景'
                                  : en
                                    ? 'Scene'
                                    : '场景'}{' '}
                            {bundle.audioMap[part.id + ':' + item.id] ? (
                              <Music2 size={12} />
                            ) : (
                              <VolumeX size={12} />
                            )}
                          </small>
                          <strong>{title(item, studioLang)}</strong>
                        </div>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
            <div className="shot-actions">
              <button
                aria-label={en ? 'Move up' : '上移'}
                title={en ? 'Move up' : '上移'}
                disabled={!start}
                onClick={() => modify(-1)}
              >
                <ChevronUp size={18} />
              </button>
              <button
                aria-label={en ? 'Move down' : '下移'}
                title={en ? 'Move down' : '下移'}
                disabled={end === act.steps.length}
                onClick={() => modify(1)}
              >
                <ChevronDown size={18} />
              </button>
              <button
                aria-label={en ? 'Duplicate shot' : '复制镜头'}
                title={en ? 'Duplicate shot' : '复制镜头'}
                onClick={() => modify('copy')}
              >
                <Copy size={16} />
              </button>
              <button
                aria-label={en ? 'Delete shot' : '删除镜头'}
                title={en ? 'Delete shot' : '删除镜头'}
                disabled={end - start === act.steps.length}
                onClick={() => modify('delete')}
              >
                <Trash2 size={16} />
              </button>
            </div>
          </aside>
          <Preview
            key={a + ':' + s + ':' + step.id}
            bundle={bundle}
            a={a}
            s={s}
            beat={beat}
            onBeat={(i) => choose(i, true)}
            onPhase={setBeat}
            selected={selected}
            select={(i) => {
              setSelected(i);
              setTab('导演');
            }}
            edit={edit}
            onMove={(i, pos, at) => {
              if (!pos) return;
              edit((_, a, s) => {
                const d = s.animation!.direction!;
                const actor = i < 3 ? d.actors[i] : d.layers![i - 3];
                if (actor.keys?.length) keyAt(actor, at, pos);
                else Object.assign(actor, pos);
              });
              if (i < 3) setTab('导演');
            }}
            monitor={monitor}
          />
          <Inspector
            selected={selected}
            {...{ doc, act, step, beat, tab, setTab, choose, edit }}
            seek={(t) => monitor.current?.seek(t)}
            error={setNotice}
          />
        </div>
        {!validation.ok && (
          <div role="alert" className="issue">
            {tr('请检查必填内容', 'Check this field')}　{validation.errors[0].path} ·{' '}
            {validationCopy(validation.errors[0].message, studioLang)}
          </div>
        )}
        <input
          ref={file}
          type="file"
          accept=".html,.json,.htm"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
            e.target.value = '';
          }}
        />
        <input
          type="file"
          multiple
          ref={source}
          hidden
          accept=".js,.ts,.jsx,.tsx,.mjs,.cjs,.mts,.cts"
          onChange={(e) => {
            if (e.target.files?.length) void fromCode([...e.target.files]);
            e.target.value = '';
          }}
        />
        <input
          type="file"
          ref={folder}
          hidden
          {...{ webkitdirectory: '' }}
          onChange={(e) => {
            if (e.target.files?.length) void fromFolder([...e.target.files]);
            e.target.value = '';
          }}
        />
        <input
          hidden
          ref={promptInput}
          type="file"
          multiple
          accept=".ts,.js,.tsx,.jsx,.cjs,.mjs,.mts,.cts"
          onChange={(e) => {
            if (e.target.files?.length) void fromCode([...e.target.files], true);
            e.target.value = '';
          }}
        />
        <dialog
          ref={dialog}
          className={modal === 'preview' ? 'full' : ''}
          onCancel={() => setModal(null)}
        >
          <div className="dialog-head">
            <strong>
              {modal === 'preview'
                ? ui.studioPreview
                : modal === 'open'
                  ? en
                    ? 'Open project'
                    : '打开项目'
                  : en
                    ? 'Export story'
                    : '导出作品'}
            </strong>
            <button aria-label={en ? 'Close' : '关闭'} onClick={() => setModal(null)}>
              <X size={20} />
            </button>
          </div>
          {modal === 'preview' && (
            <iframe
              title={en ? 'Story preview' : '作品预览'}
              srcDoc={html}
              sandbox="allow-scripts"
            />
          )}
          {modal === 'open' && (
            <div className="options">
              <button onClick={() => file.current?.click()}>
                <FolderOpen />
                {en ? 'Import JSON or FlowStory HTML' : '导入 JSON 或 FlowStory 网页'}
                <small>
                  {en
                    ? 'Drop a file here. HTML retains embedded audio.'
                    : '也可以拖放文件。导入网页可保留内嵌音轨。'}
                </small>
              </button>
              <button onClick={() => change(blank(studioLang))}>
                <FilePlus2 />
                {en ? 'New project' : '新建空白项目'}
                <small>
                  {en ? 'Start with one editable scene.' : '从一个可编辑的三段动画开始'}
                </small>
              </button>
              <button onClick={() => change(sample)}>
                <History />
                {en ? 'Load nanoGPT demo' : '载入新闻看板示例'}
                <small>
                  {en ? 'Explore how GPT predicts the next word.' : '收稿、分类、评分、去重、展示'}
                </small>
              </button>
              <button
                onClick={() => {
                  change({ ...doc, spec: withAutoScenes(spec) });
                }}
              >
                <Layers />
                {en ? 'Fill in missing animations' : '自动编排当前剧本'}
                <small>{en ? 'Keep all existing animations.' : '只补齐未指定动画的镜头'}</small>
              </button>
              <button disabled={busy} onClick={() => folder.current?.click()}>
                <FolderTree />
                {busy
                  ? tr('正在拆解…', 'Breaking it down…')
                  : tr('拆解整个项目', 'Break down a whole project')}
                <small>
                  {tr(
                    '选择项目文件夹，自动得到模块、引用关系和分幕讲解。文件只在本机解析。',
                    'Choose a project folder to get modules, links and a guided tour. Files stay on this computer.',
                  )}
                </small>
              </button>
              <button onClick={() => source.current?.click()}>
                <FileCode2 />
                {en ? 'Storyboard from source' : '从源码生成分镜'}
                <small>
                  {en
                    ? 'Analyze JS or TS locally. Uses up to five top-level functions.'
                    : '本地解析 JS / TS，可多选。最多展示五个顶层函数。'}
                </small>
              </button>
              <button onClick={() => promptInput.current?.click()}>
                <Layers />
                {en ? 'Export AI director prompt' : 'AI 导演 · 导出任务'}
                <small>
                  {en
                    ? 'Select source files, then import the JSON returned by your model.'
                    : '选取源码生成任务文件，模型返回的 JSON 可直接导入。'}
                </small>
              </button>
              <p>
                {en
                  ? 'Only the latest draft is kept locally. Export your work before switching.'
                  : '本地只保留最近一份草稿。切换前建议导出网页留存。'}
              </p>
            </div>
          )}
          {modal === 'export' && (
            <div className="options">
              <p>
                {en ? (
                  `${total} shots · ${count} narrated · ${total - count} subtitled only · ${guideCount} guide clips`
                ) : (
                  <>
                    {total} 个镜头 · {count} 段配音 · {total - count} 个纯字幕镜头
                    {guideCount > 0 && ` · 例子配音 ${guideCount} 段`}
                  </>
                )}
              </p>
              <button onClick={() => exportFile('html')}>
                <FileVideo />
                {en ? 'Interactive HTML' : '交互网页 HTML'}
                <small>
                  {en
                    ? 'Keep narration for offline playback and editing.'
                    : '包含有效配音，可离线播放或再次导入编辑器'}
                </small>
              </button>
              <button onClick={() => exportFile('silent')}>
                <VolumeX />
                {en ? 'Subtitles only' : '纯字幕网页'}
                <small>
                  {en ? 'Remove audio and use subtitle timing.' : '移除全部音轨，按字幕长度计时'}
                </small>
              </button>
              <button onClick={() => exportFile('json')}>
                <FileJson />
                {en ? 'Story JSON' : '剧本 JSON'}
                <small>
                  {en
                    ? 'Save text and structure for the CLI to rebuild and narrate.'
                    : '仅保存结构和文字，供 CLI 编译和重新配音'}
                </small>
              </button>
            </div>
          )}
          {modal === 'export' && report && (
            <div className="options">
              <button
                onClick={() => {
                  download(filename + tr('-拆解报告.md', '-breakdown.md'), report, 'text/markdown');
                  setModal(null);
                }}
              >
                <FileCode2 />
                {tr('拆解报告 Markdown', 'Breakdown report')}
                <small>
                  {tr(
                    '模块、引用出处、影响面和待核对事项。内容对应刚拆解时的源码。',
                    'Modules, evidence, reach and open questions, as of the breakdown.',
                  )}
                </small>
              </button>
            </div>
          )}
          {modal && notice && <p role="alert">{notice}</p>}
        </dialog>
        {notice && !modal && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </div>
    </LangContext.Provider>
  );
}
createRoot(document.getElementById('root')!).render(<Studio />);
