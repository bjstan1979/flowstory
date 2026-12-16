import { useState } from 'react';
import { lessonProgress, ACCENT_COLORS, StageSchema, type Stage } from '../schema/stage';

export function StageEditor({
  stage,
  update,
  seek,
}: {
  stage: Stage;
  update: (next: Stage) => void;
  seek: (time: number) => void;
}) {
  const [index, select] = useState(0);
  const [frame, setFrame] = useState(-1);
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState('');
  const object = stage.objects[index] ?? stage.objects[0];
  const key = object.keys?.[frame];
  const current = key ?? object;
  function patch(data: Partial<Pick<typeof object, 'label' | 'color' | 'x' | 'y'>>) {
    const next = structuredClone(stage);
    const obj = next.objects[stage.objects.indexOf(object)];
    Object.assign(key ? obj.keys![frame] : obj, data);
    update(next);
  }
  if (draft !== undefined)
    return (
      <>
        <label className="field">
          <span>舞台 JSON</span>
          <textarea
            data-stage-draft="true"
            rows={18}
            value={draft}
            spellCheck={false}
            onChange={(e) => {
              setDraft(e.target.value);
              setError('');
            }}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button
          className="wide"
          onClick={() => {
            try {
              const result = StageSchema.safeParse(JSON.parse(draft));
              if (!result.success) {
                const issue = result.error.issues[0];
                setError(issue.path.join('.') + ' · ' + issue.message);
                return;
              }
              update(result.data);
              select(0);
              setFrame(-1);
              setDraft(undefined);
            } catch {
              setError('JSON 格式有误，请检查括号、引号和逗号。');
            }
          }}
        >
          应用舞台
        </button>
        <button
          className="wide"
          onClick={() => {
            setDraft(undefined);
            setError('');
          }}
        >
          取消
        </button>
      </>
    );
  return (
    <>
      <h3>自定义舞台</h3>
      <p>
        {stage.objects.length} 个对象 · {stage.links?.length ?? 0} 条路径
      </p>
      <label className="field">
        <span>舞台对象</span>
        <select
          value={stage.objects.indexOf(object)}
          onChange={(e) => {
            select(+e.target.value);
            setFrame(-1);
            seek(0.1);
          }}
        >
          {stage.objects.map((o, i) => (
            <option key={o.id} value={i}>
              {o.id}　{o.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>编辑时刻</span>
        <select
          value={key ? frame : -1}
          onChange={(e) => {
            const i = +e.target.value;
            setFrame(i);
            seek(lessonProgress(object.keys?.[i]?.at ?? 0));
          }}
        >
          <option value={-1}>初始状态</option>
          {object.keys?.map((k, i) => (
            <option key={k.at} value={i}>
              {k.at} / 1000　{k.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>对象文字</span>
        <input
          maxLength={40}
          value={current.label ?? ''}
          placeholder={key ? '沿用上一状态' : ''}
          onChange={(e) => patch({ label: e.target.value })}
        />
      </label>
      <label className="field">
        <span>对象颜色</span>
        <select
          value={current.color ?? ''}
          onChange={(e) => patch({ color: (e.target.value || undefined) as typeof object.color })}
        >
          <option value="">{key ? '沿用上一状态' : '默认蓝色'}</option>
          {ACCENT_COLORS.map((color, i) => (
            <option key={color} value={color}>
              {['橙', '青', '蓝', '紫', '金', '粉'][i]}
            </option>
          ))}
        </select>
      </label>
      {(['x', 'y'] as const).map((axis) => (
        <label key={axis} className="field">
          <span>
            {axis === 'x' ? '水平位置' : '垂直位置'}　{current[axis] ?? '跟随轨迹'}
          </span>
          <input
            type="range"
            min="0"
            max={axis === 'x' ? 600 : 336}
            value={current[axis] ?? object[axis]}
            onChange={(e) => patch({ [axis]: +e.target.value })}
          />
        </label>
      ))}
      <button className="wide" onClick={() => setDraft(JSON.stringify(stage, null, 2))}>
        编辑舞台 JSON
      </button>
      <p>可在 JSON 中增减对象、关键帧和路径。修改后先校验，再更新画面。</p>
    </>
  );
}
