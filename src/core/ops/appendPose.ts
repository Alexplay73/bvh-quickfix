import type { BVHDoc, Result } from '../types';
import { cloneDoc, rebuildRows } from '../bvhDoc';

/**
 * Add frames at the end: 'hold' freezes the last pose, 'first' repeats the
 * opening pose (useful for a looping clip that must end where it started).
 */
export function appendPose(doc: BVHDoc, mode: 'hold' | 'first', frames = 10): Result {
  const n = Math.max(1, Math.floor(frames));
  const out = cloneDoc(doc);
  const T = doc.totalChannels;
  const from = doc.frameCount;
  const src = mode === 'hold' ? from - 1 : 0;
  const next = new Float64Array((from + n) * T);
  next.set(doc.frames);
  for (let f = from; f < from + n; f++) {
    next.set(doc.frames.subarray(src * T, (src + 1) * T), f * T);
  }
  out.frames = next;
  rebuildRows(out, [...Array.from({ length: from }, (_, i) => i), ...Array.from({ length: n }, () => src)]);
  return {
    doc: out,
    report: [`${n} frames appended (${mode === 'hold' ? 'last pose held' : 'first pose copied'}), ${out.frameCount} total.`],
  };
}
