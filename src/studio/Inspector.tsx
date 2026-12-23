import { copy, detectSpecLang } from '../shared/language';
import { StageEditor } from './StageEditor';
import { useUI, useLang } from '../shared/i18n';
import { direct } from '../schema/direction';
import type { Direction } from '../schema/explainer';
import { useRef } from 'react';
import { AudioLines, Trash2, WandSparkles, ArrowLeftRight } from 'lucide-react';
import { ACTIONS, type Action } from '../schema/actions';
import {
  METAPHOR_ICONS,
  VISUALS,
  ACCENT_COLORS,
  type ActSpec,
  type StationSpec,
  type TourStepSpec,
} from '../schema/explainer';
import { StationArt } from '../player/components/StationArt';
import { PALETTE } from '../player/theme';
import { makeSequence, actionNames, sceneTarget, title, type Project } from './project';

export type Tab = '导演' | '动作' | '镜头' | '站点' | '项目';
export type Edit = (fn: (project: Project, act: ActSpec, step: TourStepSpec) => void) => void;
function Field({
  label,
  value,
  onChange,
  area = false,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  area?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {area ? (
        <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}
const lines = (s: string) => s.split('\n').slice(0, 3);
export function Inspector({
  selected,
  doc,
  act,
  step,
  beat,
  tab,
  setTab,
  choose,
  edit,
  error,
  seek,
}: {
  selected: number;
  doc: Project;
  act: ActSpec;
  step: TourStepSpec;
  beat: number;
  tab: Tab;
  setTab: (tab: Tab) => void;
  choose: (i: number) => void;
  edit: Edit;
  seek: (time: number) => void;
  error: (msg: string) => void;
}) {
  const lang = useLang();
  const tr = copy(lang);
  const names = actionNames(lang);
  const visualNames: Record<(typeof VISUALS)[number], string> = {
    network: tr('站点关系', 'Station links'),
    compose: tr('填写需求', 'Request form'),
    divide: tr('拆分任务', 'Split tasks'),
    dependency: tr('依赖顺序', 'Dependencies'),
    parallel: tr('并行工作', 'Parallel work'),
    collect: tr('汇总结果', 'Combine results'),
    dialogue: tr('问答', 'Q&A'),
    approval: tr('审批放行', 'Approval'),
    monitor: tr('进度监控', 'Track progress'),
    review: tr('批注反馈', 'Review comments'),
    release: tr('发布变更', 'Publish changes'),
    bot: tr('机器人接单', 'Bot assignment'),
    remote: tr('远程工作', 'Remote work'),
    notify: tr('手机通知', 'Mobile alert'),
    schedule: tr('定时触发', 'Schedule'),
    manual: tr('更新手册', 'Update manual'),
  };

  const iconLabels = [
    tr('安检门', 'Checkpoint'),
    tr('分拣台', 'Sorting desk'),
    tr('仓库', 'Warehouse'),
    tr('机器人', 'Robot'),
    tr('收件箱', 'Inbox'),
    tr('过滤器', 'Filter'),
    tr('流水线', 'Pipeline'),
    tr('时钟', 'Clock'),
    tr('铃铛', 'Bell'),
    tr('麦克风', 'Microphone'),
    tr('放映屏', 'Screen'),
    tr('盾牌', 'Shield'),
    tr('钥匙', 'Key'),
    tr('货车', 'Truck'),
    tr('控制台', 'Console'),
    tr('指南针', 'Compass'),
  ];
  const colorLabels = [
    tr('橙', 'Orange'),
    tr('青', 'Teal'),
    tr('蓝', 'Blue'),
    tr('紫', 'Purple'),
    tr('金', 'Gold'),
    tr('粉', 'Pink'),
  ];
  const targets = doc.spec.acts.flatMap((a, index) =>
    a.stations.map((st) => ({ actId: a.id, stationId: st.id, st, index })),
  );
  const station = sceneTarget(act, step);
  const anim = step.animation;
  const direction = anim?.direction;
  const subject = (d: Direction) =>
    d.layers?.[selected - 3] ?? d.actors[selected < 3 ? selected : beat];
  const actor = direction && subject(direction);
  const update = (fn: (d: Direction) => void) => edit((_, a, s) => fn(s.animation!.direction!));
  const b = anim?.beats[beat];
  const pair = step.scene === 'pack_html' || step.scene === 'open_html';
  const { project, overview, guide } = doc.spec;
  const key = act.id + ':' + step.id;
  const track = doc.tracks[key];
  const file = useRef<HTMLInputElement>(null);
  function stationEdit(fn: (station: StationSpec) => void) {
    edit((_, a, s) => fn(sceneTarget(a, s)!));
  }
  async function audio(mp3: File) {
    try {
      const data = await mp3.arrayBuffer();
      await new OfflineAudioContext(1, 1, 16000).decodeAudioData(data);
      const reader = new FileReader();
      reader.onload = () =>
        edit((d, _a, latestStep) => {
          d.tracks[key] = {
            text: latestStep.narration,
            audio: 'data:audio/mpeg;base64,' + String(reader.result).split(',')[1],
          };
        });
      reader.onerror = () => error(tr('无法读取音轨', 'Could not read the audio track.'));
      reader.readAsDataURL(mp3);
    } catch {
      error(
        tr(
          '无法解码音频，请选择有效的 MP3。',
          'Choose a valid MP3 file. This track could not be decoded.',
        ),
      );
    }
  }
  const ui = useUI();
  const tabLabels: Record<Tab, string> = {
    导演: ui.studioTabDirector,
    动作: ui.studioTabAction,
    镜头: ui.studioTabShot,
    站点: ui.studioTabStation,
    项目: ui.studioTabProject,
  };
  return (
    <aside className="inspector">
      <nav>
        {(['导演', '动作', '镜头', '站点', '项目'] as Tab[]).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {tabLabels[t]}
          </button>
        ))}
      </nav>
      <section className="fields" key={`${tab}:${act.id}:${step.id}`}>
        {tab === '导演' &&
          (anim?.stage ? (
            <StageEditor
              stage={anim.stage}
              seek={seek}
              update={(next) =>
                edit((_, a, s) => {
                  s.animation!.stage = next;
                })
              }
            />
          ) : anim && direction && actor ? (
            <>
              <label className="field">
                <span>{tr('运镜方式', 'Camera')}</span>
                <select
                  value={direction.camera}
                  onChange={(e) =>
                    update((d) => (d.camera = e.target.value as Direction['camera']))
                  }
                >
                  <option value="follow">
                    {tr('跟随 · 依次靠近三个角色', 'Follow each actor in turn')}
                  </option>
                  <option value="push">
                    {tr('推进 · 聚焦中央角色', 'Zoom in on the middle actor')}
                  </option>
                  <option value="pull">
                    {tr('拉远 · 展开全景', 'Zoom out to the full scene')}
                  </option>
                  <option value="wide">{tr('固定全景', 'Fixed wide shot')}</option>
                </select>
              </label>
              <label className="field">
                <span>
                  {tr('最大放大倍率', 'Maximum zoom')}　{direction.zoom.toFixed(2)} ×
                </span>
                <input
                  aria-label={tr('放大倍率', 'Zoom')}
                  type="range"
                  min="1"
                  max="2"
                  step=".05"
                  disabled={direction.camera === 'wide'}
                  value={direction.zoom}
                  onChange={(e) => update((d) => (d.zoom = +e.target.value))}
                />
              </label>
              <p>
                {direction.layers?.[selected - 3]?.name ??
                  anim.beats[selected < 3 ? selected : beat].title}{' '}
                {tr(
                  '· 拖动调整位置，添加关键帧后拖动可记录轨迹。',
                  '· Drag to reposition. Add a keyframe, then drag to set the path.',
                )}
              </p>
              <div className="segment">
                {anim.beats.map((item, i) => (
                  <button key={i} aria-pressed={selected === i} onClick={() => choose(i)}>
                    0{i + 1} {names[item.action]}
                  </button>
                ))}
              </div>
              <div className="art-shelf">
                {METAPHOR_ICONS.map((icon, i) => (
                  <button
                    key={icon}
                    aria-label={iconLabels[i]}
                    title={iconLabels[i]}
                    aria-pressed={actor.icon === icon}
                    onClick={() => update((d) => (subject(d).icon = icon))}
                  >
                    <StationArt station={{ icon, color: actor.color }} />
                  </button>
                ))}
              </div>
              <div className="swatches">
                {ACCENT_COLORS.map((c, i) => (
                  <button
                    key={c}
                    aria-label={colorLabels[i] + tr('色', '')}
                    aria-pressed={c === actor.color}
                    style={{ background: PALETTE[c].accent }}
                    onClick={() => update((d) => (subject(d).color = c))}
                  />
                ))}
              </div>
              <div className="swap">
                <button
                  onClick={() =>
                    update((d) => {
                      const defaults = direct(anim);
                      d.actors.forEach((actor, i) => {
                        actor.x = defaults.actors[i].x;
                        actor.y = defaults.actors[i].y;
                        delete actor.keys;
                      });
                    })
                  }
                >
                  {tr('重置位置', 'Reset position')}
                </button>
                <button
                  onClick={() => {
                    choose(beat);
                    edit((_, a, s) => {
                      delete s.animation!.direction;
                    });
                  }}
                >
                  {tr('经典布局', 'Classic layout')}
                </button>
              </div>
            </>
          ) : anim ? (
            <>
              <p>
                {tr(
                  '自定义舞台支持多个对象、独立关键帧和路径。可粘贴 Agent 写好的舞台 JSON。',
                  'Add objects with separate keyframes and paths, or paste stage JSON from an agent.',
                )}
              </p>
              <button
                className="wide"
                onClick={() =>
                  edit((_, a, s) => {
                    const animation = s.animation!;
                    delete animation.visual;
                    animation.stage = {
                      objects: animation.beats.map((b, i) => ({
                        id: 'item' + i,
                        shape: 'card',
                        x: 98 + i * 202,
                        y: 168,
                        label: b.items[0].slice(0, 12),
                        color: ACCENT_COLORS[i],
                      })),
                      links: [
                        { from: 'item0', to: 'item1', start: 100, end: 450 },
                        { from: 'item1', to: 'item2', start: 520, end: 910 },
                      ],
                    };
                  })
                }
              >
                {tr('新建自定义舞台', 'Create custom stage')}
              </button>
              <p>
                {tr(
                  '把三个动作呈现为可拖动的角色，原有文字与配音会保留。',
                  'Turn three actions into draggable actors. Text and audio stay in place.',
                )}
              </p>
              <button
                className="wide"
                onClick={() => edit((_, a, s) => (s.animation!.direction = direct(anim)))}
              >
                {tr('启用导演画布', 'Enable director canvas')}
              </button>
            </>
          ) : (
            <p>
              {tr(
                '请选择三段动画镜头，或在左侧点加号新建镜头。',
                'Select a three-part animation or click + to add a shot.',
              )}
            </p>
          ))}
        {tab === '动作' &&
          (b && anim ? (
            <>
              <Field
                label={tr('动画名称', 'Animation title')}
                value={anim.title}
                onChange={(v) => edit((_, a, s) => (s.animation!.title = v))}
              />
              {!direction && !anim.stage && (
                <label className="field">
                  <span>{tr('演示方式', 'Animation style')}</span>
                  <select
                    value={anim.visual ?? ''}
                    onChange={(e) =>
                      edit((_, a, s) => {
                        s.animation!.visual = (e.target.value || undefined) as typeof anim.visual;
                      })
                    }
                  >
                    <option value="">{tr('三段动作', 'Three actions')}</option>
                    {VISUALS.map((v) => (
                      <option key={v} value={v}>
                        {visualNames[v]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="segment">
                {anim.beats.map((item, i) => (
                  <button key={i} aria-pressed={beat === i} onClick={() => choose(i)}>
                    0{i + 1} {names[item.action]}
                  </button>
                ))}
              </div>
              {anim.stage ? (
                <p>
                  {tr(
                    '在「导演」中编辑舞台对象、路径和关键帧。',
                    'Edit objects, paths and keyframes in Director.',
                  )}
                </p>
              ) : anim.visual && !direction ? (
                <p>
                  {tr(
                    '演示画面由上方的演示方式决定。选择“三段动作”可逐段设置动作类型。',
                    'Choose Three actions above to edit the action in each part.',
                  )}
                </p>
              ) : (
                <label className="field">
                  <span>{tr('动作类型', 'Action type')}</span>
                  <select
                    value={b.action}
                    onChange={(e) =>
                      edit(
                        (_, a, s) => (s.animation!.beats[beat].action = e.target.value as Action),
                      )
                    }
                  >
                    {ACTIONS.map((action) => (
                      <option key={action} value={action}>
                        {names[action]}
                        {lang === 'zh' && ' ' + action}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Field
                label={tr('环节标题', 'Part title')}
                value={b.title}
                onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].title = v))}
              />
              <Field
                area
                label={tr('画面说明', 'Caption')}
                value={b.caption}
                onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].caption = v))}
              />
              {!anim.stage && (
                <Field
                  area
                  label={tr('图中标签 · 每行一个，最多三行', 'Labels · one per line, up to three')}
                  value={b.items.join('\n')}
                  onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].items = lines(v)))}
                />
              )}
              {anim.stage ? (
                <p>
                  {tr(
                    '自定义舞台按 0–1000 连续时间轴播放，请直接修改各段标题与说明，或在「导演」中编辑舞台 JSON 调整关键帧。',
                    'Custom stages follow a continuous 0–1000 timeline. Edit each part’s title and caption directly, or edit the Stage JSON in Director.',
                  )}
                </p>
              ) : (
                <div className="swap">
                  {[-1, 1].map((delta) => (
                    <button
                      key={delta}
                      disabled={!anim.beats[beat + delta]}
                      onClick={() => {
                        edit((_, a, s) => {
                          const actors = s.animation!.direction?.actors;
                          if (actors)
                            [actors[beat], actors[beat + delta]] = [
                              actors[beat + delta],
                              actors[beat],
                            ];
                          const beats = s.animation!.beats;
                          [beats[beat], beats[beat + delta]] = [beats[beat + delta], beats[beat]];
                        });
                        choose(beat + delta);
                      }}
                    >
                      <ArrowLeftRight size={15} />
                      {delta < 0
                        ? tr('向前交换', 'Swap with previous')
                        : tr('向后交换', 'Swap with next')}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <h3>{title(step, lang)}</h3>
              <p>
                {pair
                  ? tr(
                      '封装和输出是连在一起的内置动画。可以改旁白或在此组后新增一个自定义镜头。',
                      'Packaging and output play together. Edit the narration or add a shot after this pair.',
                    )
                  : tr(
                      '此镜头使用预设布局。可以保留预设，或根据站点内容生成三个可编辑的动作。',
                      'Keep the preset or create three editable actions using this station.',
                    )}
              </p>
              {!pair && (
                <button
                  className="wide"
                  onClick={() => {
                    edit((_, a, s) =>
                      makeSequence(a, s, station?.id ?? a.stations[0].id, detectSpecLang(doc.spec)),
                    );
                    choose(1);
                  }}
                >
                  <WandSparkles size={16} />
                  {tr('转换为三段动画', 'Convert to three actions')}
                </button>
              )}
              <button className="wide" onClick={() => setTab('镜头')}>
                {tr('编辑镜头与旁白', 'Edit shot and narration')}
              </button>
            </>
          ))}
        {tab === '镜头' && (
          <>
            <Field
              label={tr('分幕标题', 'Act title')}
              value={act.title}
              onChange={(v) => edit((_, a) => (a.title = v))}
            />
            <Field
              label={tr('分幕副标题', 'Act subtitle')}
              value={act.subtitle}
              onChange={(v) => edit((_, a) => (a.subtitle = v))}
            />
            {!pair && (
              <>
                <label className="field">
                  <span>{tr('场景', 'Scene')}</span>
                  <select
                    value={
                      anim
                        ? 'sequence'
                        : step.scene === 'arrange' || step.scene === 'routes'
                          ? step.scene
                          : 'original'
                    }
                    onChange={(e) => {
                      const mode = e.target.value;
                      edit((_, a, s) => {
                        if (mode === 'sequence')
                          makeSequence(
                            a,
                            s,
                            station?.id ?? a.stations[0].id,
                            detectSpecLang(doc.spec),
                          );
                        else {
                          delete s.animation;
                          s.scene = mode as 'arrange' | 'routes';
                          s.focus = { type: 'overview' };
                        }
                      });
                    }}
                  >
                    {!anim && step.scene !== 'arrange' && step.scene !== 'routes' && (
                      <option value="original">{title(step, lang)}</option>
                    )}
                    <option value="sequence">{tr('三段动画', 'Three-part animation')}</option>
                    <option value="arrange">{tr('全景排版', 'Map layout')}</option>
                    <option value="routes">{tr('通道切换', 'Route switch')}</option>
                  </select>
                </label>
                {anim && (
                  <label className="field">
                    <span>{tr('关联站点', 'Linked station')}</span>
                    <select
                      value={station?.id}
                      onChange={(e) =>
                        edit((_, a, s) => {
                          s.focus = { type: 'station', stationId: e.target.value };
                        })
                      }
                    >
                      {act.stations.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.metaphorTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            <Field
              area
              label={tr('旁白与字幕', 'Narration and captions')}
              value={step.narration}
              onChange={(v) => edit((_, a, s) => (s.narration = v))}
            />
            <p className={track && track.text !== step.narration ? 'warning' : ''}>
              {track
                ? track.text === step.narration
                  ? tr(
                      '此镜头已配音。修改旁白后将自动切换到字幕。',
                      'This shot has audio. Editing the narration switches it to captions.',
                    )
                  : tr(
                      '旁白已改，此镜头暂用字幕。恢复原文可找回配音。',
                      'Captions are active. Restore the original narration to recover the audio.',
                    )
                : tr(
                    '此镜头使用字幕计时，可导入 MP3。',
                    'Captions set the pace. Import an MP3 to add voice.',
                  )}
            </p>
            <Field
              area
              label={tr('讲者备注', 'Speaker notes')}
              value={step.notes ?? ''}
              onChange={(v) =>
                edit((_, a, s) => {
                  if (v) s.notes = v;
                  else delete s.notes;
                })
              }
            />
            <small className="field-hint">
              {tr(
                '只在讲者视图显示，不配音。备注会随导出文件保存，请勿写入机密。',
                'Shown only in the speaker view and never narrated. Notes are saved in exported files, so leave out secrets.',
              )}
            </small>
            <input
              hidden
              ref={file}
              type="file"
              accept=".mp3,audio/mpeg"
              onChange={(e) => {
                const mp3 = e.target.files?.[0];
                if (mp3) void audio(mp3);
                e.target.value = '';
              }}
            />
            <div className="swap">
              <button onClick={() => file.current?.click()}>
                <AudioLines size={16} />
                {tr('导入 MP3', 'Import MP3')}
              </button>
              {track && (
                <button
                  onClick={() =>
                    edit((d) => {
                      delete d.tracks[key];
                    })
                  }
                >
                  <Trash2 size={14} />
                  {tr('移除', 'Remove')}
                </button>
              )}
            </div>
          </>
        )}
        {tab === '站点' &&
          (station ? (
            <>
              <Field
                label={tr('站点名称', 'Station name')}
                value={station.metaphorTitle}
                onChange={(v) => stationEdit((st) => (st.metaphorTitle = v))}
              />
              <Field
                label={tr('角色', 'Role')}
                value={station.roleBadge}
                onChange={(v) => stationEdit((st) => (st.roleBadge = v))}
              />
              <label className="field">
                <span>{tr('全景插图', 'Map icon')}</span>
                <select
                  value={station.icon}
                  onChange={(e) =>
                    stationEdit((st) => (st.icon = e.target.value as StationSpec['icon']))
                  }
                >
                  {METAPHOR_ICONS.map((icon, i) => (
                    <option value={icon} key={icon}>
                      {iconLabels[i]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="swatches">
                {ACCENT_COLORS.map((c, i) => (
                  <button
                    key={c}
                    aria-label={colorLabels[i] + tr('色', '')}
                    aria-pressed={c === station.color}
                    style={{ background: PALETTE[c].accent }}
                    onClick={() => stationEdit((st) => (st.color = c))}
                  />
                ))}
              </div>
              <Field
                area
                label={tr('站点摘要', 'Station summary')}
                value={station.summary}
                onChange={(v) => stationEdit((st) => (st.summary = v))}
              />
              <Field
                area
                label={tr('生活类比', 'Everyday analogy')}
                value={station.detail.analogy}
                onChange={(v) => stationEdit((st) => (st.detail.analogy = v))}
              />
              {station.detail.internalSteps.map((internal, i) => (
                <div key={i}>
                  <Field
                    label={tr('内部步骤 ', 'Internal step ') + (i + 1)}
                    value={internal.title}
                    onChange={(v) => stationEdit((st) => (st.detail.internalSteps[i].title = v))}
                  />
                  <Field
                    area
                    label={tr('步骤说明', 'Step description')}
                    value={internal.description}
                    onChange={(v) =>
                      stationEdit((st) => (st.detail.internalSteps[i].description = v))
                    }
                  />
                </div>
              ))}
            </>
          ) : (
            <p>
              {tr(
                '全景包括多个站点。请先选中一个站点镜头。',
                'Select a station shot to edit one station on this map.',
              )}
            </p>
          ))}
        {tab === '项目' && (
          <>
            <label className="field">
              <span>
                {tr('作品语言（播放器与默认配音）', 'Story language (player and default voice)')}
              </span>
              <select
                value={project.lang ?? ''}
                onChange={(e) => {
                  const value = e.target.value;
                  edit((d) => {
                    if (value === 'en' || value === 'zh') d.spec.project.lang = value;
                    else delete d.spec.project.lang;
                  });
                }}
              >
                <option value="">{tr('根据项目文字自动判断', 'Detect from project text')}</option>
                <option value="en">{tr('英语', 'English')}</option>
                <option value="zh">{tr('中文', 'Chinese')}</option>
              </select>
            </label>
            <Field
              label={tr('项目名称', 'Project name')}
              value={project.title}
              onChange={(v) => edit((d) => (d.spec.project.title = v))}
            />
            <Field
              label={tr('副标题', 'Tagline')}
              value={project.tagline}
              onChange={(v) => edit((d) => (d.spec.project.tagline = v))}
            />
            <Field
              label={tr('面向读者', 'Audience')}
              value={project.audience}
              onChange={(v) => edit((d) => (d.spec.project.audience = v))}
            />
            <Field
              area
              label={tr('项目摘要', 'Project summary')}
              value={project.summary}
              onChange={(v) => edit((d) => (d.spec.project.summary = v))}
            />
            {guide && (
              <details open>
                <summary>{tr('看个例子', 'Walkthrough')}</summary>
                <Field
                  label={tr('开场问题', 'Opening question')}
                  value={guide.question}
                  onChange={(v) => edit((d) => (d.spec.guide!.question = v))}
                />
                <Field
                  area
                  label={tr('具体情境', 'Situation')}
                  value={guide.situation}
                  onChange={(v) => edit((d) => (d.spec.guide!.situation = v))}
                />
                {guide.steps.map((step, i) => (
                  <div key={i}>
                    {(['title', 'before', 'after', 'why'] as const).map((key) => (
                      <Field
                        key={key}
                        label={
                          i +
                          1 +
                          ' · ' +
                          {
                            title: tr('动作', 'Action'),
                            before: tr('之前', 'Before'),
                            after: tr('之后', 'After'),
                            why: tr('原因', 'Why'),
                          }[key]
                        }
                        value={step[key]}
                        onChange={(v) => edit((d) => (d.spec.guide!.steps[i][key] = v))}
                      />
                    ))}
                  </div>
                ))}
                <Field
                  label={tr('预测题', 'Prediction question')}
                  value={guide.quiz.question}
                  onChange={(v) => edit((d) => (d.spec.guide!.quiz.question = v))}
                />
                {guide.quiz.choices.map((c, i) => (
                  <Field
                    key={i}
                    label={tr('选项 ', 'Choice ') + (i + 1)}
                    value={c}
                    onChange={(v) => edit((d) => (d.spec.guide!.quiz.choices[i] = v))}
                  />
                ))}
                <label className="field">
                  {tr('正确选项', 'Correct choice')}
                  <select
                    value={guide.quiz.correct}
                    onChange={(e) =>
                      edit((d) => (d.spec.guide!.quiz.correct = e.target.value === '0' ? 0 : 1))
                    }
                  >
                    <option value={0}>1</option>
                    <option value={1}>2</option>
                  </select>
                </label>
                <Field
                  area
                  label={tr('答案解释', 'Explanation')}
                  value={guide.quiz.explanation}
                  onChange={(v) => edit((d) => (d.spec.guide!.quiz.explanation = v))}
                />
                <Field
                  area
                  label={tr('一句话结论', 'Takeaway')}
                  value={guide.takeaway}
                  onChange={(v) => edit((d) => (d.spec.guide!.takeaway = v))}
                />
              </details>
            )}
            {!overview && (
              <button
                className="wide"
                onClick={() =>
                  edit(
                    (d) =>
                      (d.spec.overview = {
                        headline: project.title,
                        description: project.summary,
                        stages: d.spec.acts.slice(0, 5).map((a) => ({
                          actId: a.id,
                          stationId: a.stations[0].id,
                          title: a.title,
                          caption: a.summary,
                        })),
                      }),
                  )
                }
              >
                {tr('自定义首页概览', 'Customize overview')}
              </button>
            )}
            {overview && (
              <>
                <h3>{tr('首页概览', 'Overview')}</h3>
                <Field
                  label={tr('首页标题', 'Headline')}
                  value={overview.headline}
                  onChange={(v) => edit((d) => (d.spec.overview!.headline = v))}
                />
                <Field
                  area
                  label={tr('首页说明', 'Introduction')}
                  value={overview.description}
                  onChange={(v) => edit((d) => (d.spec.overview!.description = v))}
                />
                {overview.stages.map((o, i) => {
                  const index = targets.findIndex(
                    (t) => t.actId === o.actId && t.stationId === o.stationId,
                  );
                  return (
                    <div className="stage-edit" key={i}>
                      <span className="thumb">
                        {targets[index] && <StationArt station={targets[index].st} />}
                      </span>
                      <label className="field">
                        <span>{tr('插图与跳转站点', 'Illustrations and linked stations')}</span>
                        <select
                          value={index}
                          onChange={(e) => {
                            const { actId, stationId } = targets[+e.target.value];
                            edit((d) =>
                              Object.assign(d.spec.overview!.stages[i], { actId, stationId }),
                            );
                          }}
                        >
                          {targets.map((t, j) => (
                            <option key={j} value={j}>
                              {ui.actNum(t.index)} · {t.st.metaphorTitle}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        label={tr('插图 ', 'Illustration ') + (i + 1)}
                        value={o.title}
                        onChange={(v) => edit((d) => (d.spec.overview!.stages[i].title = v))}
                      />
                      <Field
                        area
                        label={tr('插图说明', 'Illustration caption')}
                        value={o.caption}
                        onChange={(v) => edit((d) => (d.spec.overview!.stages[i].caption = v))}
                      />
                      <div className="swap">
                        <button
                          disabled={!i}
                          onClick={() =>
                            edit((d) => {
                              const arr = d.spec.overview!.stages;
                              arr.splice(i - 1, 0, ...arr.splice(i, 1));
                            })
                          }
                        >
                          {tr('上移插图', 'Move up')}
                        </button>
                        <button
                          disabled={overview.stages.length === 1}
                          onClick={() =>
                            edit((d) => {
                              d.spec.overview!.stages.splice(i, 1);
                            })
                          }
                        >
                          {tr('移除插图', 'Remove illustration')}
                        </button>
                      </div>
                    </div>
                  );
                })}
                <button
                  className="wide"
                  disabled={overview.stages.length >= 5}
                  onClick={() =>
                    edit((d) => {
                      const { actId, stationId, st } =
                        targets.find(
                          (t) =>
                            !overview.stages.some(
                              (o) => o.actId === t.actId && o.stationId === t.stationId,
                            ),
                        ) ?? targets[0];
                      d.spec.overview!.stages.push({
                        actId,
                        stationId,
                        title: st.metaphorTitle,
                        caption: st.summary,
                      });
                    })
                  }
                >
                  {tr('添加插图 ·', 'Add illustration ·')} {overview.stages.length} / 5
                </button>
              </>
            )}
          </>
        )}
      </section>
    </aside>
  );
}
