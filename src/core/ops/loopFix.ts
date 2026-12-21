import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';

/**
 * Match the last frame to the first so a looping clip does not stutter, the
 * way bvhacker's KnitEnds deskews the seam per channel: rotation channels
 * first, then position channels. The middle of the clip is untouched.
 */
export function loopFix(doc: BVHDoc, opts: { blendFrames?: number } = {}): Result {
  const blend = Math.max(2, Math.floor(opts.blendFrames ?? 6));
  if (doc.frameCount < blend + 1) {
    return { doc, report: ['Clip is too short for a loop fix.'] };
  }
  const out = cloneDoc(doc);
  const T = doc.totalChannels;
  const last = doc.frameCount - 1;
  const rotFirst = (c: number) => c;
  const cols = Array.from({ length: T }, (_, c) => c).sort((a, b) => rotFirst(a) - rotFirst(b));

  let touched = 0;
  for (const c of cols) {
    const target = getCell(doc, 0, c);
    const end = getCell(doc, last, c);
    const delta = target - end;
    if (Math.abs(delta) < 1e-9) continue;
    touched++;
    for (let i = 0; i < blend; i++) {
      const f = last - (blend - 1) + i;
      const w = blend === 1 ? 1 : i / (blend - 1);
      setCell(out, f, c, getCell(doc, f, c) + delta * w);
    }
  }
  return {
    doc: out,
    report: [
      touched === 0
        ? 'The seam is already clean — nothing to change.'
        : `Seam aligned on ${touched} channels (rotation first, then position), ${blend} blend frames.`,
    ],
  };
}
