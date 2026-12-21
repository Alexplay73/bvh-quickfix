import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf } from '../channels';

/**
 * Clear the stored hips offset: subtract frame 1's root position from every
 * frame so the clip starts at the origin. Two stacked hip offsets double the
 * avatar's height in SL.
 */
export function noOffset(doc: BVHDoc): Result {
  const root = doc.nodes.find((n) => n.isRoot) ?? doc.nodes[0];
  const cols = (['X', 'Y', 'Z'] as const).map((a) => columnOf(root, a, 'position'));
  if (cols.every((c) => c === null)) {
    return { doc, report: ['The root joint has no position channels.'] };
  }
  const base = cols.map((c) => (c === null ? 0 : getCell(doc, 0, c)));
  if (base.every((v) => v === 0)) {
    return { doc, report: ['Root offset is already zero — nothing to change.'] };
  }
  const out = cloneDoc(doc);
  for (let f = 0; f < out.frameCount; f++) {
    cols.forEach((c, i) => {
      if (c !== null) setCell(out, f, c, getCell(out, f, c) - base[i]);
    });
  }
  return {
    doc: out,
    report: [`Root offset cleared (${base.map((v) => v.toFixed(3)).join(', ')}).`],
  };
}
