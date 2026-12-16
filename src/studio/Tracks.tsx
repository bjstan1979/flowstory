import { Plus, Diamond, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import { pose, keyAt } from '../schema/motion';
import { type AnimationSpec, type Direction } from '../schema/explainer';
import type { Edit } from './Inspector';

export function Tracks({
  animation,
  edit,
  at,
  seek,
  selected,
  select,
}: {
  animation: AnimationSpec;
  edit: Edit;
  at: number;
  seek: (at: number) => void;
  selected: number;
  select: (n: number) => void;
}) {
  const d = animation.direction!;
  const layers = d.layers ?? [];
  const objects = [...d.actors, ...layers];
  const index = Math.min(selected, objects.length - 1);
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
        <select aria-label="图层" value={index} onChange={(e) => select(+e.target.value)}>
          {objects.map((obj, i) => (
            <option key={i} value={i}>
              {i + 1} · {i < 3 ? animation.beats[i].title : layers[i - 3].name}
            </option>
          ))}
        </select>
        <button
          title="添加图层"
          aria-label="添加图层"
          onClick={() => {
            update((d) =>
              (d.layers ??= []).push({
                name: '素材 ' + (layers.length + 1),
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
          图层
        </button>
        {layer && (
          <>
            <input
              aria-label="图层名称"
              value={layer.name}
              onChange={(e) => update((d) => (d.layers![index - 3].name = e.target.value))}
            />
            <button
              disabled={index === objects.length - 1}
              aria-label="上移图层"
              onClick={() => reorder(1)}
            >
              <ArrowUp size={14} />
            </button>
            <button disabled={index === 3} aria-label="下移图层" onClick={() => reorder(-1)}>
              <ArrowDown size={14} />
            </button>
            <button
              aria-label="移除图层"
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
          大小{' '}
          <input
            type="range"
            aria-label="图层大小"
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
          {keyed ? '删关键帧' : '加关键帧'}
        </button>
        <div
          className="rail"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            seek(Math.round((1000 * (e.clientX - r.left)) / r.width));
          }}
        >
          <i style={{ left: at / 10 + '%' }} />
          {actor.keys?.map((k) => (
            <button
              key={k.at}
              title={k.at / 10 + '%'}
              aria-label={'关键帧 ' + k.at / 10 + '%'}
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
