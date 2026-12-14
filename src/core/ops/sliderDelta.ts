import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf, type Axis } from '../channels';

/**
 * bvhacker's slider semantics (CBVHTweaker::AddMotion / MotionDataAdd):
 * the same delta goes onto every frame. `onlyFrame` restricts it to one.
 */
export function sliderDelta(
  doc: BVHDoc,
  nodeIndex: number,
  axis: Axis,
  deltaDeg: number,
  onlyFrame?: number
): Result {
  const node = doc.nodes[nodeIndex];
  if (!node) return { doc, report: ['Joint bulunamadı.'] };
  const col = columnOf(node, axis, 'rotation');
  if (col === null) {
    return { doc, report: [`${node.rawName}: ${axis}rotation kanal yok, atlandı.`] };
  }
  const out = cloneDoc(doc);
  if (onlyFrame !== undefined) {
    setCell(out, onlyFrame, col, getCell(out, onlyFrame, col) + deltaDeg);
    return { doc: out, report: [`${node.rawName} ${axis}: frame ${onlyFrame} ${deltaDeg > 0 ? '+' : ''}${deltaDeg}°`] };
  }
  for (let f = 0; f < out.frameCount; f++) setCell(out, f, col, getCell(out, f, col) + deltaDeg);
  return {
    doc: out,
    report: [`${node.rawName} ${axis}: tüm ${out.frameCount} frame'e ${deltaDeg > 0 ? '+' : ''}${deltaDeg}°`],
  };
}
