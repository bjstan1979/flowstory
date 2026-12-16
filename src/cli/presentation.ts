import type { ExplainerSpec } from '../schema/explainer';

export const plain = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s，。！!？?、]/gu, '');

// Reusing a symbol for the same object may help comprehension. Ask the
// reviewer to compare the frames instead of rejecting by frequency alone.
export function presentationRisks(spec: ExplainerSpec) {
  const risks: { path: string; reason: string }[] = [];
  function flag(path: string, reason: string) {
    risks.push({ path, reason });
  }
  function label(path: string, value?: string) {
    if (!value) return;
    if (value.replace(/[\u3000-\u9fff]/g, 'xx').length > 28)
      flag(path, '标签偏长，核对手机上的换行和截字');
    if (
      /^(起点|下一站|送往下一站|开始处理|处理数据|输出结果|start|next step|process data|send to next station)$/i.test(
        value.trim(),
      )
    )
      flag(path, '通用标签没有说明这一站具体改变了什么');
  }
  const g = spec.guide;
  if (g) {
    if (g.steps.length < 3) flag('guide.steps', '核对起因、关键规则和结果是否都看得见');
    g.steps.forEach((step, i) => {
      const path = 'guide.steps[' + i + ']';
      label(path + '.title', step.title);
      if ([step.before, step.after, step.title].some((text) => plain(text) === plain(step.why)))
        flag(path + '.why', '原因只是重复了动作或结果');
    });
    if (g.quiz.choices.some((choice) => plain(choice) === plain(g.quiz.explanation)))
      flag('guide.quiz.explanation', '解释只重复了选项，读者如何推断？');
  }
  spec.overview?.stages.forEach((st, i) => label('overview.stages[' + i + '].title', st.title));
  for (const act of spec.acts) {
    const icons = new Map<string, string>(),
      layouts = new Map<string, string>();
    for (const st of act.stations) {
      const path = act.id + '/' + st.id;
      label(path + '.metaphorTitle', st.metaphorTitle);
      const icon = st.icon + '/' + st.color;
      if (icons.has(icon))
        flag(path + '.icon', '与 ' + icons.get(icon) + ' 图标和颜色相同，核对角色是否容易混淆');
      else icons.set(icon, path);
    }
    for (const step of act.steps) {
      const path = act.id + '/' + step.id;
      const a = step.animation;
      if (!a) continue;
      a.beats.forEach((beat, i) => {
        label(path + '.beats[' + i + '].title', beat.title);
        beat.items.forEach((text, j) => label(path + '.beats[' + i + '].items[' + j + ']', text));
      });
      a.stage?.objects.forEach((o) => {
        label(path + '.stage.' + o.id, o.label);
        o.keys?.forEach((k, i) => label(path + '.stage.' + o.id + '.keys[' + i + ']', k.label));
      });
      const layout = JSON.stringify(
        a.stage
          ? a.stage.objects.map((o) => [
              o.shape,
              o.glyph,
              o.x,
              o.y,
              o.keys?.map((k) => [k.at, k.x, k.y, k.glyph]),
            ])
          : a.direction
            ? a.direction.actors.map((actor) => actor.icon)
            : (a.visual ?? a.beats.map((b) => b.action)),
      );
      if (layouts.has(layout))
        flag(
          path + '.animation',
          '与 ' + layouts.get(layout) + ' 画面结构相似，静音对比两站的动作和结果',
        );
      else layouts.set(layout, path);
    }
  }
  return risks;
}
