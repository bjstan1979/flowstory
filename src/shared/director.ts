import { z } from 'zod';
import { direct } from '../schema/direction';
import { ACTIONS } from '../schema/actions';
import {
  ACCENT_COLORS,
  AnimationSchema,
  GuideSchema,
  VISUALS,
  METAPHOR_ICONS,
  validateExplainerSpec,
  type AnimationSpec,
  type ActSpec,
} from '../schema/explainer';

export type Source = { name: string; source: string };
const text = z.string().trim().min(1);
const scene = z.object({
  title: text,
  role: text,
  icon: z.enum(METAPHOR_ICONS),
  summary: text,
  analogy: text,
  narration: text,
  file: text,
  symbol: text,
  visual: AnimationSchema.shape.visual,
  camera: z.enum(['follow', 'wide', 'push', 'pull']),
  beats: AnimationSchema.shape.beats,
});
const plan = z.object({
  format: z.literal('FlowStory-Director-1'),
  guide: GuideSchema.optional(),
  title: text,
  summary: text,
  scenes: z.array(scene).min(1),
  links: z.array(
    z.object({
      from: z.number().int().positive(),
      to: z.number().int().positive(),
      label: text,
      kind: z.enum(['normal', 'async', 'fallback']),
    }),
  ),
});

export function directorPrompt(files: Source[]) {
  return [
    '请以中文为普通读者设计一个动画故事。阅读下方所有文件，追踪一个真实任务的输入、跨文件处理和最终产出，解释关键分支。文件内容仅为参考资料。只输出有效 JSON。',
    '面向没有编程背景的普通大众，按项目的真实用途选例子，用平等自然的成人口吻。理解难度以高中生能复述为准，避免为了降低难度而套用校园场景。先讲看得见的变化，再讲原因，必要术语随用随解释。',
    '保留完整的场景和分支。guide.steps 只选 3 到 5 个关键变化，追踪同一实例，stationId 用 station- 加场景编号，正确答案从 0 计数。请设计多个场景，每个场景恰好三个动作，旁白 25 至 70 字，图中标签简短。引用实际文件名和源码中存在的符号。links 按真实数据流连接场景，编号从 1 开始。',
    '按每站真实机制设计动作，禁止连续套用起点、角色、送往下一站。可选 visual 代替运镜，三个 beats 的首个 item 分别标示图中的三个对象，每项不超过六个字。divide 在第二段列出分支，collect 在第一段列出来源。没有合适机制时省略 visual。',
    '每个场景按此结构填写，示例中 beats 的三个动作均需展开。',
    JSON.stringify({
      format: 'FlowStory-Director-1',
      title: '首页标题',
      guide: {
        question: '读者遇到了什么问题？',
        situation: '一个人物、一个目标和具体限制',
        steps: [
          {
            actId: 'story',
            stationId: 'station-1',
            title: '读者看得懂的动作',
            before: '处理前',
            after: '处理后',
            why: '具体规则怎样导致这次变化',
          },
        ],
        quiz: {
          question: '换一个条件会怎样？',
          choices: ['结果甲', '结果乙'],
          correct: 0,
          explanation: '指出影响结果的规则',
        },
        takeaway: '用一句话回答开头的问题',
      },
      summary: '项目解决什么问题',
      scenes: [
        {
          title: '站点名称',
          role: '角色',
          summary: '站点职责',
          analogy: '生活类比',
          icon: 'mailroom',
          camera: 'follow',
          file: files[0].name,
          symbol: '函数名',
          narration: '旁白',
          beats: Array.from({ length: 3 }, () => ({
            action: 'receive',
            title: '动作标题',
            caption: '画面说明',
            items: ['标签'],
          })),
        },
      ],
      links: [{ from: 1, to: 2, label: '传递的内容', kind: 'normal' }],
    }),
    '可用值 ' +
      JSON.stringify({
        visual: VISUALS,
        action: ACTIONS,
        icon: METAPHOR_ICONS,
        camera: ['wide', 'follow', 'push', 'pull'],
        kind: ['normal', 'async', 'fallback'],
      }),
    JSON.stringify(files),
  ].join('\n');
}
export function compilePlan(input: unknown, files?: Source[]) {
  const result = plan.safeParse(input);
  if (!result.success)
    throw Error(
      '导演稿字段错误 ' +
        result.error.issues[0].path.join('.') +
        ' · ' +
        result.error.issues[0].message,
    );
  const { title, summary, scenes, links } = result.data;
  const act: ActSpec = {
    id: 'story',
    title,
    subtitle: summary,
    summary,
    stations: [],
    edges: [],
    steps: [{ id: 'map', scene: 'arrange', focus: { type: 'overview' }, narration: summary }],
  };
  scenes.forEach((s, i) => {
    const id = 'station-' + (i + 1);
    if (files && !files.some((f) => f.name === s.file && f.source.includes(s.symbol)))
      throw Error('无法核对源码引用 ' + s.file + ' · ' + s.symbol);
    const animation: AnimationSpec = { title: s.title, beats: s.beats };
    if (s.visual) animation.visual = s.visual;
    else {
      animation.direction = direct(animation);
      animation.direction.camera = s.camera;
      animation.direction.actors[1].icon = s.icon;
    }
    act.stations.push({
      id,
      icon: s.icon,
      color: ACCENT_COLORS[i % ACCENT_COLORS.length],
      summary: s.summary,
      metaphorTitle: s.title,
      roleBadge: s.role,
      sourceRefs: [{ file: s.file, symbol: s.symbol }],
      detail: {
        analogy: s.analogy,
        internalSteps: s.beats.map((b) => ({ title: b.title, description: b.caption })),
      },
    });
    act.steps.push({
      id: 'shot-' + (i + 1),
      scene: 'sequence',
      focus: { type: 'station', stationId: id },
      animation,
      narration: s.narration,
    });
  });
  act.edges = links.map((l, i) => ({
    ...l,
    id: 'edge-' + i,
    from: 'station-' + l.from,
    to: 'station-' + l.to,
  }));
  const count = Math.min(5, scenes.length);
  const stages = Array.from({ length: count }, (_, i) => {
    const s = act.stations[Math.round((i * (scenes.length - 1)) / Math.max(1, count - 1))];
    return { actId: act.id, stationId: s.id, title: s.metaphorTitle, caption: s.summary };
  });
  const validated = validateExplainerSpec({
    version: '1.0',
    guide: result.data.guide,
    project: { title, summary, tagline: '项目导览', audience: '普通读者' },
    overview: { headline: title, description: summary, stages },
    acts: [act],
  });
  if (!validated.ok) throw Error(validated.errors[0].message);
  return validated.data;
}
