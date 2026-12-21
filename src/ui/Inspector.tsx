import { useState } from 'react';
import type { BVHDoc } from '../core/types';
import { getAxis } from '../core/channels';
import { columnOf } from '../core/channels';
import { getLimit, hasLimit, resolveLimitName } from '../core/limits';

interface Props {
  doc: BVHDoc;
  nodeIndex: number;
  frame: number;
  disabled: boolean;
  onDelta: (axis: 'X' | 'Y' | 'Z', delta: number, onlyThisFrame: boolean) => void;
  onClamp: (axis: 'X' | 'Y' | 'Z') => void;
  onLimit: () => void;
  /** Dry-run of limitClamp for this joint, so the button can show its blast radius. */
  limitPreview?: { cells: number; joints: string[] };
}

const AXES = ['X', 'Y', 'Z'] as const;

export function Inspector({ doc, nodeIndex, frame, disabled, onDelta, onClamp, onLimit, limitPreview }: Props) {
  const node = doc.nodes[nodeIndex];
  const [delta, setDelta] = useState(1);
  const [onlyFrame, setOnlyFrame] = useState(false);
  const slName = resolveLimitName(node.rawName);
  const known = hasLimit(slName);
  const limit = getLimit(slName);

  return (
    <div className="panel inspector">
      <h3>{node.rawName}</h3>
      <div className="muted">
        {slName !== node.rawName ? `SL: ${slName}` : known ? `SL: ${slName}` : 'unknown SL name'}
        {!known && ' · not in the limit table (±45 default)'}
      </div>

      {AXES.map((a) => {
        const has = columnOf(node, a, 'rotation') !== null;
        const value = has ? getAxis(doc, frame, node, a, 'rotation') : 0;
        const range = limit[a === 'X' ? 'x' : a === 'Y' ? 'y' : 'z'];
        const out = value < range.min || value > range.max;
        const absurd = Math.abs(value) > 360 || !Number.isFinite(value);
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
            {absurd && (
              <div className="muted small" style={{ color: 'var(--warn)' }}>
                This value exceeds 360°: the file's unit scale may be different — check before saving.
              </div>
            )}
            <div className="axis-buttons">
              <button disabled={!has || disabled} onClick={() => onDelta(a, -delta, onlyFrame)}>
                −
              </button>
              <button disabled={!has || disabled} onClick={() => onDelta(a, delta, onlyFrame)}>
                +
              </button>
              <button disabled={!has || disabled} onClick={() => onClamp(a)} title="Zero this axis on every frame">
                Clamp {a}
              </button>
            </div>
          </div>
        );
      })}

      <div className="row">
        <label>
          Step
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
          this frame only
        </label>
      </div>

      <button
        className="wide"
        disabled={disabled || (limitPreview?.cells ?? 0) === 0}
        onClick={onLimit}
        title="Clamp this joint's rotations to the anatomical range"
      >
        {limitPreview && limitPreview.cells > 0
          ? `Clamp to limits (${limitPreview.cells} cells)`
          : 'Clamp to limits (no overflow)'}
      </button>
      <p className="muted small">
        The slider writes the same delta to every frame (bvhacker behaviour). Clamp zeroes the axis.
      </p>
    </div>
  );
}
