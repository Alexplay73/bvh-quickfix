import type { BVHDoc, Result } from '../types';
import { cloneDoc, rebuildRows } from '../bvhDoc';

/** Keep frames [from..to] inclusive, drop everything else. */
export function trim(doc: BVHDoc, fromFrame: number, toFrame: number): Result {
  const from = Math.max(0, Math.min(fromFrame, doc.frameCount - 1));
  const to = Math.max(from, Math.min(toFrame, doc.frameCount - 1));
  const out = cloneDoc(doc);
  const T = doc.totalChannels;
  const indices = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const next = new Float64Array(indices.length * T);
  indices.forEach((src, i) => next.set(doc.frames.subarray(src * T, (src + 1) * T), i * T));
  out.frames = next;
  rebuildRows(out, indices);
  return { doc: out, report: [`${from}–${to} aralığı tutuldu, ${out.frameCount} kare kaldı.`] };
}
