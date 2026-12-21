import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, rebuildRows, setCell } from '../bvhDoc';
import { columnOf } from '../channels';
import { parseScalar } from '../format';

const AXES = ['X', 'Y', 'Z'] as const;

/** Joints whose every rotation channel is exactly 0 in frame 1: SL treats
 *  those as "free" and blends its own generic animation there. */
export function findFreeJoints(doc: BVHDoc): string[] {
  const free: string[] = [];
  for (const node of doc.nodes) {
    const cols = AXES.map((a) => columnOf(node, a, 'rotation')).filter((c): c is number => c !== null);
    if (cols.length === 0) continue;
    if (cols.every((c) => getCell(doc, 0, c) === 0)) free.push(node.rawName);
  }
  return free;
}

/** Zero a joint's frame-1 rotations so SL leaves that joint alone (neck, usually). */
export function frame1Zero(doc: BVHDoc, nodeIndices: number[]): Result {
  const out = cloneDoc(doc);
  const done: string[] = [];
  for (const i of nodeIndices) {
    const node = doc.nodes[i];
    if (!node) continue;
    let any = false;
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      setCell(out, 0, col, 0);
      any = true;
    }
    if (any) done.push(node.rawName);
  }
  return { doc: out, report: done.length ? [`Zeroed on frame 1: ${done.join(', ')}`] : ['Nothing selected.'] };
}

/** Raise every frame-1 zero off zero so SL keys it instead of freeing it. */
export function frame1NonZero(doc: BVHDoc, nudgeDeg = 0.1): Result {
  const free = findFreeJoints(doc);
  if (free.length === 0) return { doc, report: ['No free joints — nothing to change.'] };
  const out = cloneDoc(doc);
  for (const node of doc.nodes) {
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      if (getCell(out, 0, col) === 0) setCell(out, 0, col, nudgeDeg);
    }
  }
  return {
    doc: out,
    report: [`${free.length} joints moved off zero (+${nudgeDeg}° per axis): ${free.join(', ')}`],
  };
}

/** Rest offset of the root, in the file's own units. */
function rootRest(doc: BVHDoc): [number, number, number] {
  const root = doc.nodes[0];
  return root.offsetText.map((t) => parseScalar(t, doc.format)) as [number, number, number];
}

/** Root position channels in X/Y/Z order; null where the joint has none. */
function rootPosColumns(doc: BVHDoc): (number | null)[] {
  const root = doc.nodes[0];
  return (['X', 'Y', 'Z'] as const).map((a) => columnOf(root, a, 'position'));
}

/** Write the reference stance as frame 1. Ops that free joints must run first. */
export function injectTPose(doc: BVHDoc): Result {
  const out = cloneDoc(doc);
  const T = doc.totalChannels;
  const next = new Float64Array((doc.frameCount + 1) * T);
  next.set(doc.frames, T);
  // Write the rest height into the root's *position* channels, wherever they
  // are: the first cell of a row is a rotation in most files.
  const rest = rootRest(doc);
  const cols = rootPosColumns(doc);
  cols.forEach((col, i) => {
    if (col !== null) next[col] = rest[i];
  });
  out.frames = next;
  rebuildRows(out, [-1, ...Array.from({ length: doc.frameCount }, (_, i) => i)]);
  const report = ['T-pose reference frame inserted at the start.'];
  if (cols.every((c) => c === null)) report.push('The root joint has no position channels: the frame was written as all zeros.');
  return { doc: out, report };
}

/** Drop a leading all-zero frame, undoing injectTPose. */
export function removeTPose(doc: BVHDoc): Result {
  const T = doc.totalChannels;
  const first = doc.frames.subarray(0, T);
  const rest = rootRest(doc);
  const cols = rootPosColumns(doc);
  const expected = (i: number) => {
    const k = cols.indexOf(i);
    return k < 0 ? 0 : rest[k];
  };
  const isTPose = first.every((v, i) => Math.abs(v - expected(i)) < 1e-6);
  if (!isTPose || doc.frameCount < 2) return { doc, report: ['No T-pose frame — nothing to change.'] };
  const out = cloneDoc(doc);
  out.frames = new Float64Array(doc.frames.subarray(T));
  rebuildRows(out, Array.from({ length: doc.frameCount - 1 }, (_, i) => i + 1));
  return { doc: out, report: ['T-pose frame removed.'] };
}
