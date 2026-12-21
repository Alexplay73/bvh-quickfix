import type { AxisRangeDeg, BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf } from '../channels';
import { clampToLimit, getLimit, resolveLimitName } from '../limits';

const AXES = ['X', 'Y', 'Z'] as const;

/**
 * Pull every rotation back inside its anatomical range. Only runs when the
 * user asks for it: import and export never clamp on their own.
 */
/**
 * Values already inside the range are left exactly as written: normalising a
 * legal 270° down to -90° is a change the user did not ask for.
 */
function clampOnly(v: number, r: AxisRangeDeg): number {
  if (v >= r.min && v <= r.max) return v;
  return clampToLimit(v, r);
}

export interface LimitPreview {
  cells: number;
  joints: string[];
}

/** Dry run: how many cells would `limitClamp` rewrite, and where. */
export function limitClampPreview(doc: BVHDoc, nodeIndices?: number[]): LimitPreview {
  const targets = nodeIndices ?? doc.nodes.map((n) => n.index);
  let cells = 0;
  const joints = new Set<string>();
  for (const i of targets) {
    const node = doc.nodes[i];
    if (!node) continue;
    const limit = getLimit(resolveLimitName(node.rawName));
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      const range = limit[a === 'X' ? 'x' : a === 'Y' ? 'y' : 'z'];
      for (let f = 0; f < doc.frameCount; f++) {
        if (clampOnly(getCell(doc, f, col), range) !== getCell(doc, f, col)) {
          cells++;
          joints.add(node.rawName);
        }
      }
    }
  }
  return { cells, joints: [...joints].slice(0, 4) };
}

export function limitClamp(doc: BVHDoc, nodeIndices?: number[]): Result {
  const out = cloneDoc(doc);
  const targets = nodeIndices ?? doc.nodes.map((n) => n.index);
  const touchedJoints = new Map<string, number>();
  let cells = 0;

  for (const i of targets) {
    const node = doc.nodes[i];
    if (!node) continue;
    const limit = getLimit(resolveLimitName(node.rawName));
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      const range = limit[a === 'X' ? 'x' : a === 'Y' ? 'y' : 'z'];
      for (let f = 0; f < doc.frameCount; f++) {
        const v = getCell(out, f, col);
        const c = clampOnly(v, range);
        if (Math.abs(c - v) > 1e-9) {
          setCell(out, f, col, c);
          cells++;
          touchedJoints.set(node.rawName, (touchedJoints.get(node.rawName) ?? 0) + 1);
        }
      }
    }
  }

  if (cells === 0) return { doc, report: ['Nothing over the limits.'] };
  const worst = [...touchedJoints.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([n, c]) => `${n}(${c})`)
    .join(', ');
  return {
    doc: out,
    report: [`${cells} cells clamped to their limits. Most affected: ${worst}`],
  };
}
