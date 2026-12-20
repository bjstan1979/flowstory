import { validationCopy } from '../shared/validationCopy';
import { useLang } from '../shared/i18n';
import { copy } from '../shared/language';
import { useEffect, useRef, useState } from 'react';
import {
  lessonProgress,
  sampleObject,
  ACCENT_COLORS,
  StageSchema,
  type Stage,
} from '../schema/stage';

export function StageEditor({
  stage,
  update,
  seek,
}: {
  stage: Stage;
  update: (next: Stage) => void;
  seek: (time: number) => void;
}) {
  const lang = useLang();
  const tr = copy(lang);
  const [index, select] = useState(0);
  const [frame, setFrame] = useState(-1);
  const [draft, setDraft] = useState<string>();
  const [stale, setStale] = useState(false);
  const baseStage = useRef<Stage | null>(null);
  const [error, setError] = useState<{ path: string; message: string } | null>(null);
  useEffect(() => {
    if (draft !== undefined && baseStage.current && stage !== baseStage.current) {
      setStale(true);
    }
    const nextIndex = index < stage.objects.length ? index : 0;
    if (nextIndex !== index) select(nextIndex);
    const nextObj = stage.objects[nextIndex];
    if (frame >= (nextObj?.keys?.length ?? 0)) setFrame(-1);
  }, [stage]);
  const object = stage.objects[index] ?? stage.objects[0];
  const key = object.keys?.[frame];
  const current = key ?? object;
  const sampled = key ? sampleObject(object, key.at) : object;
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
          <span>{tr('舞台 JSON', 'Stage JSON')}</span>
          <textarea
            data-stage-draft="true"
            rows={18}
            value={draft}
            spellCheck={false}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
          />
        </label>
        {stale && (
          <p role="status">
            {tr(
              '舞台已在外部更改（撤销/重做）。点击「应用舞台」将覆盖当前状态，或点击「取消」放弃草稿。',
              'Stage changed externally (Undo/Redo). Apply will overwrite it, or Cancel to discard this draft.',
            )}
          </p>
        )}
        {error && (
          <p role="alert">
            {error.path ? error.path + ' · ' : ''}
            {error.message
              ? validationCopy(error.message, lang)
              : tr(
                  'JSON 格式有误，请检查括号、引号和逗号。',
                  'Invalid JSON. Check brackets, quotes and commas.',
                )}
          </p>
        )}
        <button
          className="wide"
          onClick={() => {
            try {
              const result = StageSchema.safeParse(JSON.parse(draft));
              if (!result.success) {
                const issue = result.error.issues[0];
                setError({ path: issue.path.join('.'), message: issue.message });
                return;
              }
              update(result.data);
              baseStage.current = null;
              setStale(false);
              select(0);
              setFrame(-1);
              setDraft(undefined);
            } catch {
              setError({ path: '', message: '' });
            }
          }}
        >
          {tr('应用舞台', 'Apply stage')}
        </button>
        <button
          className="wide"
          onClick={() => {
            baseStage.current = null;
            setStale(false);
            setDraft(undefined);
            setError(null);
          }}
        >
          {tr('取消', 'Cancel')}
        </button>
      </>
    );
  return (
    <>
      <h3>{tr('自定义舞台', 'Custom stage')}</h3>
      <p>
        {stage.objects.length} {tr('个对象 ·', 'objects ·')} {stage.links?.length ?? 0}{' '}
        {tr('条路径', 'paths')}
      </p>
      <label className="field">
        <span>{tr('舞台对象', 'Stage object')}</span>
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
        <span>{tr('编辑时刻', 'Edit at')}</span>
        <select
          value={key ? frame : -1}
          onChange={(e) => {
            const i = +e.target.value;
            setFrame(i);
            seek(lessonProgress(object.keys?.[i]?.at ?? 0));
          }}
        >
          <option value={-1}>{tr('初始状态', 'Initial state')}</option>
          {object.keys?.map((k, i) => (
            <option key={k.at} value={i}>
              {k.at} / 1000　{k.label}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>{tr('对象文字', 'Object label')}</span>
        <input
          maxLength={40}
          value={current.label ?? ''}
          placeholder={key ? tr('沿用上一状态', 'Keep previous value') : ''}
          onChange={(e) => patch({ label: key ? e.target.value || undefined : e.target.value })}
        />
      </label>
      <label className="field">
        <span>{tr('对象颜色', 'Object color')}</span>
        <select
          value={current.color ?? ''}
          onChange={(e) => patch({ color: (e.target.value || undefined) as typeof object.color })}
        >
          <option value="">
            {key ? tr('沿用上一状态', 'Keep previous value') : tr('默认蓝色', 'Default blue')}
          </option>
          {ACCENT_COLORS.map((color, i) => (
            <option key={color} value={color}>
              {
                [
                  tr('橙', 'Orange'),
                  tr('青', 'Teal'),
                  tr('蓝', 'Blue'),
                  tr('紫', 'Purple'),
                  tr('金', 'Gold'),
                  tr('粉', 'Pink'),
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      {(['x', 'y'] as const).map((axis) => (
        <label key={axis} className="field">
          <span>
            {axis === 'x'
              ? tr('水平位置', 'Horizontal position')
              : tr('垂直位置', 'Vertical position')}
            　{current[axis] ?? tr('跟随轨迹', 'Follow path')}
          </span>
          <input
            type="range"
            min="0"
            max={axis === 'x' ? 600 : 336}
            value={Math.round(current[axis] ?? sampled[axis])}
            onChange={(e) => patch({ [axis]: +e.target.value })}
          />
        </label>
      ))}
      <button
        className="wide"
        onClick={() => {
          baseStage.current = stage;
          setStale(false);
          setDraft(JSON.stringify(stage, null, 2));
        }}
      >
        {tr('编辑舞台 JSON', 'Edit stage JSON')}
      </button>
      <p>
        {tr(
          '可在 JSON 中增减对象、关键帧和路径。修改后先校验，再更新画面。',
          'Edit objects, keyframes and paths here. The stage updates after validation.',
        )}
      </p>
    </>
  );
}
