import { useState } from 'react';
import type { BVHDoc } from '../core/types';
import { getAxis } from '../core/channels';
import { columnOf } from '../core/channels';
import { getLimit, resolveLimitName } from '../core/limits';

interface Props {
  doc: BVHDoc;
  nodeIndex: number;
  frame: number;
  disabled: boolean;
  onDelta: (axis: 'X' | 'Y' | 'Z', delta: number, onlyThisFrame: boolean) => void;
  onClamp: (axis: 'X' | 'Y' | 'Z') => void;
  onLimit: () => void;
}

const AXES = ['X', 'Y', 'Z'] as const;

export function Inspector({ doc, nodeIndex, frame, disabled, onDelta, onClamp, onLimit }: Props) {
  const node = doc.nodes[nodeIndex];
  const [delta, setDelta] = useState(1);
  const [onlyFrame, setOnlyFrame] = useState(false);
  const limit = getLimit(resolveLimitName(node.rawName));

  return (
    <div className="panel inspector">
      <h3>{node.rawName}</h3>
      <div className="muted">
        {resolveLimitName(node.rawName) !== node.rawName ? `SL: ${resolveLimitName(node.rawName)}` : 'SL adı bilinmiyor'}
      </div>

      {AXES.map((a) => {
        const has = columnOf(node, a, 'rotation') !== null;
        const value = has ? getAxis(doc, frame, node, a, 'rotation') : 0;
        const range = limit[a === 'X' ? 'x' : a === 'Y' ? 'y' : 'z'];
        const out = value < range.min || value > range.max;
        return (
          <div className="axis" key={a}>
            <div className="axis-head">
              <span>
                {a} <b className={out ? 'bad' : ''}>{value.toFixed(3)}°</b>
              </span>
              <span className="muted">
                [{range.min}, {range.max}]
              </span>
            </div>
            <div className="axis-buttons">
              <button disabled={!has || disabled} onClick={() => onDelta(a, -delta, onlyFrame)}>
                −
              </button>
              <button disabled={!has || disabled} onClick={() => onDelta(a, delta, onlyFrame)}>
                +
              </button>
              <button disabled={!has || disabled} onClick={() => onClamp(a)} title="Bu ekseni tüm frame'lerde 0 yap">
                Clamp {a}
              </button>
            </div>
          </div>
        );
      })}

      <div className="row">
        <label>
          Adım
          <input
            type="number"
            min={0.1}
            step={0.5}
            value={delta}
            onChange={(e) => setDelta(Number(e.target.value) || 1)}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={onlyFrame} onChange={(e) => setOnlyFrame(e.target.checked)} />
          sadece bu kare
        </label>
      </div>

      <button className="wide" disabled={disabled} onClick={onLimit} title="Bu jointin rotasyonlarını anatomik aralığa çek">
        Limit'e çek
      </button>
      <p className="muted small">
        Slider tüm frame'lere aynı deltayı yazar (bvhacker davranışı). Clamp ekseni sıfırlar.
      </p>
    </div>
  );
}
