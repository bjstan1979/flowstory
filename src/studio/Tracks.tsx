import { useLang } from '../shared/i18n';
import { copy } from '../shared/language';
import { Plus, Diamond, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { pose, keyAt } from '../schema/motion';
import { type AnimationSpec, type Direction } from '../schema/explainer';
import type { Edit } from './Inspector';

export function Tracks({
  animation,
  beat,
  edit,
  at,
  seek,
  selected,
  select,
}: {
  animation: AnimationSpec;
  beat: number;
  edit: Edit;
  at: number;
  seek: (at: number) => void;
  selected: number;
  select: (n: number) => void;
}) {
  const lang = useLang();
  const tr = copy(lang);
  const d = animation.direction!;
  const layers = d.layers ?? [];
  const objects = [...d.actors, ...layers];
  const index = selected < objects.length ? selected : beat;
  const layer = layers[index - 3];
  const actor = objects[index];
  const value = pose(actor, at);
  const keyed = actor.keys?.some((k) => k.at === at);
  const update = (fn: (d: Direction) => void) => edit((_, a, s) => fn(s.animation!.direction!));
  function reorder(delta: number) {
    update((d) => {
      const arr = d.layers!;
      arr.splice(index - 3 + delta, 0, ...arr.splice(index - 3, 1));
    });
    select(index + delta);
  }
  return (
    <div className="tracks">
      <div>
        <select
          aria-label={tr('图层', 'Layers')}
          value={index}
          onChange={(e) => select(+e.target.value)}
        >
          {objects.map((obj, i) => (
            <option key={i} value={i}>
              {i + 1} · {i < 3 ? animation.beats[i].title : layers[i - 3].name}
            </option>
          ))}
        </select>
        <button
          title={tr('添加图层', 'Add layer')}
          aria-label={tr('添加图层', 'Add layer')}
          onClick={() => {
            update((d) =>
              (d.layers ??= []).push({
                name: tr('素材 ', 'Asset ') + (layers.length + 1),
                icon: 'brain',
                color: 'purple',
                size: 0.6,
                x: 300,
                y: 220,
              }),
            );
            select(objects.length);
          }}
        >
          <Plus size={15} />
          {tr('图层', 'Layers')}
        </button>
        {layer && (
          <>
            <input
              aria-label={tr('图层名称', 'Layer name')}
              value={layer.name}
              onChange={(e) => update((d) => (d.layers![index - 3].name = e.target.value))}
            />
            <button
              disabled={index === objects.length - 1}
              aria-label={tr('上移图层', 'Move layer up')}
              onClick={() => reorder(1)}
            >
              <ArrowUp size={14} />
            </button>
            <button
              disabled={index === 3}
              aria-label={tr('下移图层', 'Move layer down')}
              onClick={() => reorder(-1)}
            >
              <ArrowDown size={14} />
            </button>
            <button
              aria-label={tr('移除图层', 'Remove layer')}
              onClick={() => {
                update((d) => d.layers!.splice(index - 3, 1));
                select(index - 1);
              }}
            >
              <Trash2 size={14} />
            </button>
          </>
        )}
        <label>
          {tr('大小', 'Size')}{' '}
          <input
            type="range"
            aria-label={tr('图层大小', 'Layer size')}
            min=".25"
            max="1"
            step=".01"
            value={value.size}
            onChange={(e) =>
              update((d) => {
                const target = [...d.actors, ...(d.layers ?? [])][index];
                if (target.keys?.length) keyAt(target, at, { size: +e.target.value });
                else target.size = +e.target.value;
              })
            }
          />
        </label>
      </div>
      <div>
        <button
          onClick={() =>
            update((d) => {
              const target = [...d.actors, ...(d.layers ?? [])][index];
              if (keyed) target.keys = target.keys!.filter((k) => k.at !== at);
              else keyAt(target, at);
            })
          }
        >
          <Diamond size={13} fill={keyed ? 'currentColor' : 'none'} />
          {keyed ? tr('删关键帧', 'Remove key') : tr('加关键帧', 'Add key')}
        </button>
        <div
          className="rail"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            if (r.width <= 0) return;
            const raw = Math.round((1000 * (e.clientX - r.left)) / r.width);
            seek(Math.max(0, Math.min(1000, raw)));
          }}
        >
          <i style={{ left: at / 10 + '%' }} />
          {actor.keys?.map((k) => (
            <button
              key={k.at}
              title={k.at / 10 + '%'}
              aria-label={tr('关键帧 ', 'Keyframe ') + k.at / 10 + '%'}
              style={{ left: k.at / 10 + '%' }}
              onClick={(e) => {
                e.stopPropagation();
                seek(k.at);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
