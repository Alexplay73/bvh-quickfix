import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, rebuildRows, setCell } from '../bvhDoc';
import { columnOf } from '../channels';
import { parseCell } from '../format';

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
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col !== null) setCell(out, 0, col, 0);
    }
    done.push(node.rawName);
  }
  return { doc: out, report: done.length ? [`1. frame'de sıfırlandı: ${done.join(', ')}`] : ['Seçim yok.'] };
}

/** Raise every frame-1 zero off zero so SL keys it instead of freeing it. */
export function frame1NonZero(doc: BVHDoc, nudgeDeg = 0.1): Result {
  const free = findFreeJoints(doc);
  if (free.length === 0) return { doc, report: ['Serbest joint yok, değişiklik yok.'] };
  const out = cloneDoc(doc);
  for (const node of doc.nodes) {
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      if (getCell(out, 0, col) === 0) setCell(out, 0, col, nudgeDeg);
    }
  }
  return { doc: out, report: [`${free.length} joint !Zero yapıldı (±${nudgeDeg}°): ${free.join(', ')}`] };
}

function rootRestY(doc: BVHDoc): number {
  const root = doc.nodes[0];
  return parseCell(root.offsetText[1], doc.format);
}

/** Write the reference stance as frame 1. Ops that free joints must run first. */
export function injectTPose(doc: BVHDoc): Result {
  const out = cloneDoc(doc);
  const T = doc.totalChannels;
  const next = new Float64Array((doc.frameCount + 1) * T);
  next.set(doc.frames, T);
  next[1] = rootRestY(doc);
  out.frames = next;
  rebuildRows(out, [-1, ...Array.from({ length: doc.frameCount }, (_, i) => i)]);
  return { doc: out, report: ['Başa T-pose referans karesi eklendi.'] };
}

/** Drop a leading all-zero frame, undoing injectTPose. */
export function removeTPose(doc: BVHDoc): Result {
  const T = doc.totalChannels;
  const first = doc.frames.subarray(0, T);
  const isTPose = first.every((v, i) => (i === 1 ? Math.abs(v - rootRestY(doc)) < 1e-6 : Math.abs(v) < 1e-6));
  if (!isTPose || doc.frameCount < 2) return { doc, report: ['T-pose yok, değişiklik yok.'] };
  const out = cloneDoc(doc);
  out.frames = new Float64Array(doc.frames.subarray(T));
  rebuildRows(out, Array.from({ length: doc.frameCount - 1 }, (_, i) => i + 1));
  return { doc: out, report: ['T-pose karesi kaldırıldı.'] };
}
