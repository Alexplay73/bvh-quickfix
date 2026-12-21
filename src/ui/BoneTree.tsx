import { useMemo, useState } from 'react';
import type { BVHDoc } from '../core/types';
import { frameRate, getCell } from '../core/bvhDoc';
import { columnOf } from '../core/channels';

/** One-line description of the number dialect, so a wrong guess is visible. */
export function describeFormat(doc: BVHDoc): string {
  const f = doc.format;
  return f.mode === 'fixed'
    ? `implicit decimal, ${f.decimals} places, min ${f.pad} chars`
    : `explicit decimal, ${f.decimals} places`;
}

interface Props {
  doc: BVHDoc;
  selected: number | null;
  onSelect: (i: number) => void;
}

/** True when this joint's rotations change across the clip. */
function isAnimated(doc: BVHDoc, nodeIndex: number): boolean {
  const node = doc.nodes[nodeIndex];
  for (const a of ['X', 'Y', 'Z'] as const) {
    const col = columnOf(node, a, 'rotation');
    if (col === null) continue;
    const first = getCell(doc, 0, col);
    for (let f = 1; f < doc.frameCount; f++) {
      if (Math.abs(getCell(doc, f, col) - first) > 1e-6) return true;
    }
  }
  return false;
}

export function BoneTree({ doc, selected, onSelect }: Props) {
  const [query, setQuery] = useState('');
  const animated = useMemo(() => new Set(doc.nodes.filter((n) => isAnimated(doc, n.index)).map((n) => n.index)), [doc]);

  const depthOf = (i: number): number => {
    let d = 0;
    let p = doc.nodes[i].parentIndex;
    while (p !== null) {
      d++;
      p = doc.nodes[p].parentIndex;
    }
    return d;
  };

  const q = query.trim().toLowerCase();
  const visible = doc.nodes.filter((n) => (q ? n.rawName.toLowerCase().includes(q) : true));

  return (
    <div className="panel">
      <input
        className="search"
        placeholder="Search joints…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="tree">
        {visible.map((n) => (
          <button
            key={n.index}
            className={`tree-row${n.index === selected ? ' sel' : ''}`}
            style={{ paddingLeft: 8 + depthOf(n.index) * 12 }}
            onClick={() => onSelect(n.index)}
            title={n.channels.join(' ')}
          >
            <span className={`dot${animated.has(n.index) ? ' on' : ''}`} />
            {n.rawName}
          </button>
        ))}
      </div>
      <div className="tree-legend">
        {doc.nodes.length} joints · {doc.totalChannels} channels · {doc.frameCount} frames ·{' '}
        {frameRate(doc).toFixed(1)} fps
        <br />
        Number format: {describeFormat(doc)}
        {!doc.editable && <span className="bad"> · read-only</span>}
      </div>
    </div>
  );
}
