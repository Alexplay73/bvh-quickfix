import type { BVHDoc } from '../core/types';
import { computeJointWorld } from '../core/ops/centreFloor';

export interface Segment {
  a: [number, number, number];
  b: [number, number, number];
}

/** One segment per non-root joint, in the file's own units. Pure: no three.js. */
export function buildBoneSegments(doc: BVHDoc, frame: number): Segment[] {
  if (doc.nodes.length === 0 || doc.frameCount === 0) return [];
  const world = computeJointWorld(doc, frame);
  const out: Segment[] = [];
  for (const node of doc.nodes) {
    if (node.parentIndex === null) continue;
    const a = world.get(node.parentIndex);
    const b = world.get(node.index);
    if (a && b) out.push({ a, b });
  }
  return out;
}

/** Axis-aligned bounds of a frame, for camera framing. */
export function frameBounds(doc: BVHDoc, frame: number): { min: [number, number, number]; max: [number, number, number] } {
  const world = [...computeJointWorld(doc, frame).values()];
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const p of world) {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i], p[i]);
      max[i] = Math.max(max[i], p[i]);
    }
  }
  if (!world.length) return { min: [0, 0, 0], max: [0, 0, 0] };
  return { min, max };
}
