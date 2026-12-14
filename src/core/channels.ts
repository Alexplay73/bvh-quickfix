import type { BVHDoc, BVHNode } from './types';
import { getCell } from './bvhDoc';

export type Axis = 'X' | 'Y' | 'Z';
export type ChannelKind = 'rotation' | 'position';

/**
 * Absolute column of an axis inside a motion row, or null when the joint has
 * no such channel. Looked up by channel NAME, never by position: bvhacker
 * hard-coded six channel orders and broke on anything else.
 */
export function columnOf(node: BVHNode, axis: Axis, kind: ChannelKind): number | null {
  const i = node.channels.indexOf(`${axis}${kind}`);
  return i < 0 ? null : node.channelBase + i;
}

export function getAxis(doc: BVHDoc, frame: number, node: BVHNode, axis: Axis, kind: ChannelKind): number {
  const col = columnOf(node, axis, kind);
  return col === null ? 0 : getCell(doc, frame, col);
}
