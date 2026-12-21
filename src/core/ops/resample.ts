import type { BVHDoc, Result } from '../types';
import { cloneDoc, rebuildRows, setFrameTime } from '../bvhDoc';

/**
 * Two independent jobs, matching bvhacker's Resample/HalfSample:
 * - keepEvery: drop rows, which shortens the clip
 * - frameTime: change playback speed without touching the rows
 */
export function resample(doc: BVHDoc, opts: { keepEvery?: number; frameTime?: number }): Result {
  const out = cloneDoc(doc);
  const report: string[] = [];

  if (opts.keepEvery && opts.keepEvery > 1) {
    const k = Math.floor(opts.keepEvery);
    const indices = Array.from({ length: Math.ceil(doc.frameCount / k) }, (_, i) => i * k);
    // Never drop the closing pose: in a looping clip that is the frame that
    // matches the first one, and losing it makes the loop snap.
    const last = doc.frameCount - 1;
    if (indices[indices.length - 1] !== last) indices.push(last);
    const T = doc.totalChannels;
    const next = new Float64Array(indices.length * T);
    indices.forEach((src, i) => next.set(doc.frames.subarray(src * T, (src + 1) * T), i * T));
    out.frames = next;
    rebuildRows(out, indices);
    report.push(`Kept every ${k}${k === 2 ? 'nd' : k === 3 ? 'rd' : 'th'} frame: ${doc.frameCount} → ${out.frameCount} frames.`);
    if (opts.frameTime === undefined) {
      report.push('Frame Time unchanged: the clip plays in the same duration with fewer frames (it gets faster).');
    }
  }

  if (opts.frameTime !== undefined) {
    setFrameTime(out, opts.frameTime);
    report.push(`Frame Time ${opts.frameTime} (${(1 / opts.frameTime).toFixed(2)} fps).`);
  }

  if (report.length === 0) report.push('Nothing to change.');
  return { doc: out, report };
}
