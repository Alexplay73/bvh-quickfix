import type { BVHDoc, Result } from '../types';
import { cloneDoc, setCell } from '../bvhDoc';
import { columnOf, type Axis } from '../channels';

/**
 * bvhacker's Clamp X / Clamp Y / Clamp Z (CBVHTweaker::ZeroOutChannel):
 * write 0 to that rotation axis on EVERY frame of the joint.
 */
export function clampAxis(doc: BVHDoc, nodeIndex: number, axis: Axis): Result {
  const node = doc.nodes[nodeIndex];
  if (!node) return { doc, report: ['Joint not found.'] };
  const col = columnOf(node, axis, 'rotation');
  if (col === null) {
    return { doc, report: [`${node.rawName}: no ${axis}rotation channel, skipped.`] };
  }
  const out = cloneDoc(doc);
  for (let f = 0; f < out.frameCount; f++) setCell(out, f, col, 0);
  return { doc: out, report: [`${node.rawName}: ${axis} rotation zeroed across ${out.frameCount} frames.`] };
}
