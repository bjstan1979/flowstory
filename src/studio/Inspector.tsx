import { StageEditor } from './StageEditor';
import { useUI } from '../shared/i18n';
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
import { makeSequence, names, sceneTarget, title, type Project } from './project';

const visualNames: Record<(typeof VISUALS)[number], string> = {
  network: '站点关系',
  compose: '填写需求',
  divide: '拆分任务',
  dependency: '依赖顺序',
  parallel: '并行工作',
  collect: '汇总结果',
  dialogue: '问答',
  approval: '审批放行',
  monitor: '进度监控',
  review: '批注反馈',
  release: '发布变更',
  bot: '机器人接单',
  remote: '远程工作',
  notify: '手机通知',
  schedule: '定时触发',
  manual: '更新手册',
};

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
const iconLabels = [
  '安检门',
  '分拣台',
  '仓库',
  '机器人',
  '收件箱',
  '过滤器',
  '流水线',
  '时钟',
  '铃铛',
  '麦克风',
  '放映屏',
  '盾牌',
  '钥匙',
  '货车',
  '控制台',
  '指南针',
];
const colorLabels = ['橙', '青', '蓝', '紫', '金', '粉'];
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
        edit((d) => {
          d.tracks[key] = {
            text: step.narration,
            audio: 'data:audio/mpeg;base64,' + String(reader.result).split(',')[1],
          };
        });
      reader.onerror = () => error('无法读取音轨');
      reader.readAsDataURL(mp3);
    } catch {
      error('无法解码音频，请选择有效的 MP3。');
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
      <section className="fields" key={tab + step.id}>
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
                <span>运镜方式</span>
                <select
                  value={direction.camera}
                  onChange={(e) =>
                    update((d) => (d.camera = e.target.value as Direction['camera']))
                  }
                >
                  <option value="follow">跟随 · 依次靠近三个角色</option>
                  <option value="push">推进 · 聚焦中央角色</option>
                  <option value="pull">拉远 · 展开全景</option>
                  <option value="wide">固定全景</option>
                </select>
              </label>
              <label className="field">
                <span>最大放大倍率　{direction.zoom.toFixed(2)} ×</span>
                <input
                  aria-label="放大倍率"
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
                · 拖动调整位置，添加关键帧后拖动可记录轨迹。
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
                    aria-label={colorLabels[i] + '色'}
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
                      });
                    })
                  }
                >
                  重置位置
                </button>
                <button
                  onClick={() =>
                    edit((_, a, s) => {
                      delete s.animation!.direction;
                    })
                  }
                >
                  经典布局
                </button>
              </div>
            </>
          ) : anim ? (
            <>
              <p>自定义舞台支持多个对象、独立关键帧和路径。可粘贴 Agent 写好的舞台 JSON。</p>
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
                新建自定义舞台
              </button>
              <p>把三个动作呈现为可拖动的角色，原有文字与配音会保留。</p>
              <button
                className="wide"
                onClick={() => edit((_, a, s) => (s.animation!.direction = direct(anim)))}
              >
                启用导演画布
              </button>
            </>
          ) : (
            <p>请选择三段动画镜头，或在左侧点加号新建镜头。</p>
          ))}
        {tab === '动作' &&
          (b && anim ? (
            <>
              <Field
                label="动画名称"
                value={anim.title}
                onChange={(v) => edit((_, a, s) => (s.animation!.title = v))}
              />
              {!direction && !anim.stage && (
                <label className="field">
                  <span>演示方式</span>
                  <select
                    value={anim.visual ?? ''}
                    onChange={(e) =>
                      edit((_, a, s) => {
                        s.animation!.visual = (e.target.value || undefined) as typeof anim.visual;
                      })
                    }
                  >
                    <option value="">三段动作</option>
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
                <p>在「导演」中编辑舞台对象、路径和关键帧。</p>
              ) : anim.visual && !direction ? (
                <p>演示画面由上方的演示方式决定。选择“三段动作”可逐段设置动作类型。</p>
              ) : (
                <label className="field">
                  <span>动作类型</span>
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
                        {names[action]}　{action}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Field
                label="环节标题"
                value={b.title}
                onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].title = v))}
              />
              <Field
                area
                label="画面说明"
                value={b.caption}
                onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].caption = v))}
              />
              {!anim.stage && (
                <Field
                  area
                  label="图中标签 · 每行一个，最多三行"
                  value={b.items.join('\n')}
                  onChange={(v) => edit((_, a, s) => (s.animation!.beats[beat].items = lines(v)))}
                />
              )}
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
                    {delta < 0 ? '向前交换' : '向后交换'}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <h3>{title(step)}</h3>
              <p>
                {pair
                  ? '封装和输出是连在一起的内置动画。可以改旁白或在此组后新增一个自定义镜头。'
                  : '此镜头使用预设布局。可以保留预设，或根据站点内容生成三个可编辑的动作。'}
              </p>
              {!pair && (
                <button
                  className="wide"
                  onClick={() => {
                    edit((_, a, s) => makeSequence(a, s, station?.id ?? a.stations[0].id));
                    choose(1);
                  }}
                >
                  <WandSparkles size={16} />
                  转换为三段动画
                </button>
              )}
              <button className="wide" onClick={() => setTab('镜头')}>
                编辑镜头与旁白
              </button>
            </>
          ))}
        {tab === '镜头' && (
          <>
            <Field
              label="分幕标题"
              value={act.title}
              onChange={(v) => edit((_, a) => (a.title = v))}
            />
            <Field
              label="分幕副标题"
              value={act.subtitle}
              onChange={(v) => edit((_, a) => (a.subtitle = v))}
            />
            {!pair && (
              <>
                <label className="field">
                  <span>场景</span>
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
                          makeSequence(a, s, station?.id ?? a.stations[0].id);
                        else {
                          delete s.animation;
                          s.scene = mode as 'arrange' | 'routes';
                          s.focus = { type: 'overview' };
                        }
                      });
                    }}
                  >
                    {!anim && step.scene !== 'arrange' && step.scene !== 'routes' && (
                      <option value="original">{title(step)}</option>
                    )}
                    <option value="sequence">三段动画</option>
                    <option value="arrange">全景排版</option>
                    <option value="routes">通道切换</option>
                  </select>
                </label>
                {anim && (
                  <label className="field">
                    <span>关联站点</span>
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
              label="旁白与字幕"
              value={step.narration}
              onChange={(v) => edit((_, a, s) => (s.narration = v))}
            />
            <p className={track && track.text !== step.narration ? 'warning' : ''}>
              {track
                ? track.text === step.narration
                  ? '此镜头已配音。修改旁白后将自动切换到字幕。'
                  : '旁白已改，此镜头暂用字幕。恢复原文可找回配音。'
                : '此镜头使用字幕计时，可导入 MP3。'}
            </p>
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
                导入 MP3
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
                  移除
                </button>
              )}
            </div>
          </>
        )}
        {tab === '站点' &&
          (station ? (
            <>
              <Field
                label="站点名称"
                value={station.metaphorTitle}
                onChange={(v) => stationEdit((st) => (st.metaphorTitle = v))}
              />
              <Field
                label="角色"
                value={station.roleBadge}
                onChange={(v) => stationEdit((st) => (st.roleBadge = v))}
              />
              <label className="field">
                <span>全景插图</span>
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
                    aria-label={colorLabels[i] + '色'}
                    aria-pressed={c === station.color}
                    style={{ background: PALETTE[c].accent }}
                    onClick={() => stationEdit((st) => (st.color = c))}
                  />
                ))}
              </div>
              <Field
                area
                label="站点摘要"
                value={station.summary}
                onChange={(v) => stationEdit((st) => (st.summary = v))}
              />
              <Field
                area
                label="生活类比"
                value={station.detail.analogy}
                onChange={(v) => stationEdit((st) => (st.detail.analogy = v))}
              />
              {station.detail.internalSteps.map((internal, i) => (
                <div key={i}>
                  <Field
                    label={'内部步骤 ' + (i + 1)}
                    value={internal.title}
                    onChange={(v) => stationEdit((st) => (st.detail.internalSteps[i].title = v))}
                  />
                  <Field
                    area
                    label="步骤说明"
                    value={internal.description}
                    onChange={(v) =>
                      stationEdit((st) => (st.detail.internalSteps[i].description = v))
                    }
                  />
                </div>
              ))}
            </>
          ) : (
            <p>全景包括多个站点。请先选中一个站点镜头。</p>
          ))}
        {tab === '项目' && (
          <>
            <Field
              label="项目名称"
              value={project.title}
              onChange={(v) => edit((d) => (d.spec.project.title = v))}
            />
            <Field
              label="副标题"
              value={project.tagline}
              onChange={(v) => edit((d) => (d.spec.project.tagline = v))}
            />
            <Field
              label="面向读者"
              value={project.audience}
              onChange={(v) => edit((d) => (d.spec.project.audience = v))}
            />
            <Field
              area
              label="项目摘要"
              value={project.summary}
              onChange={(v) => edit((d) => (d.spec.project.summary = v))}
            />
            {guide && (
              <details>
                <summary>看个例子</summary>
                <Field
                  label="开场问题"
                  value={guide.question}
                  onChange={(v) => edit((d) => (d.spec.guide!.question = v))}
                />
                <Field
                  area
                  label="具体情境"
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
                          { title: '动作', before: '之前', after: '之后', why: '原因' }[key]
                        }
                        value={step[key]}
                        onChange={(v) => edit((d) => (d.spec.guide!.steps[i][key] = v))}
                      />
                    ))}
                  </div>
                ))}
                <Field
                  label="预测题"
                  value={guide.quiz.question}
                  onChange={(v) => edit((d) => (d.spec.guide!.quiz.question = v))}
                />
                {guide.quiz.choices.map((c, i) => (
                  <Field
                    key={i}
                    label={'选项 ' + (i + 1)}
                    value={c}
                    onChange={(v) => edit((d) => (d.spec.guide!.quiz.choices[i] = v))}
                  />
                ))}
                <label className="field">
                  正确选项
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
                  label="答案解释"
                  value={guide.quiz.explanation}
                  onChange={(v) => edit((d) => (d.spec.guide!.quiz.explanation = v))}
                />
                <Field
                  area
                  label="一句话结论"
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
                自定义首页概览
              </button>
            )}
            {overview && (
              <>
                <h3>首页概览</h3>
                <Field
                  label="首页标题"
                  value={overview.headline}
                  onChange={(v) => edit((d) => (d.spec.overview!.headline = v))}
                />
                <Field
                  area
                  label="首页说明"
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
                        <StationArt station={targets[index].st} />
                      </span>
                      <label className="field">
                        <span>插图与跳转站点</span>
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
                              {t.index + 1} 幕 · {t.st.metaphorTitle}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Field
                        label={'插图 ' + (i + 1)}
                        value={o.title}
                        onChange={(v) => edit((d) => (d.spec.overview!.stages[i].title = v))}
                      />
                      <Field
                        area
                        label="插图说明"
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
                          上移插图
                        </button>
                        <button
                          disabled={overview.stages.length === 1}
                          onClick={() =>
                            edit((d) => {
                              d.spec.overview!.stages.splice(i, 1);
                            })
                          }
                        >
                          移除插图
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
                  添加插图 · {overview.stages.length} / 5
                </button>
              </>
            )}
          </>
        )}
      </section>
    </aside>
  );
}
