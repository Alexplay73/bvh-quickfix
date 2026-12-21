import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf, getAxis } from '../channels';
import { apply, localRotation, mul, IDENTITY, type Mat3 } from '../mat3';
import { parseScalar } from '../format';

export interface Bounds {
  minY: number;
  cx: number;
  cz: number;
}

const FOOT = /(foot|ankle|toe)/i;

interface World {
  pos: Map<number, [number, number, number]>;
  rot: Map<number, Mat3>;
}

function computeWorld(doc: BVHDoc, frame: number): World {
  const pos = new Map<number, [number, number, number]>();
  const rot = new Map<number, Mat3>();
  const f = Math.min(Math.max(frame, 0), Math.max(0, doc.frameCount - 1));
  for (const node of doc.nodes) {
    const offset = node.offsetText.map((t) => parseScalar(t, doc.format)) as [number, number, number];
    const local = localRotation(node.channels, (a) => getAxis(doc, f, node, a, 'rotation'));
    if (node.parentIndex === null) {
      pos.set(node.index, [
        offset[0] + getAxis(doc, f, node, 'X', 'position'),
        offset[1] + getAxis(doc, f, node, 'Y', 'position'),
        offset[2] + getAxis(doc, f, node, 'Z', 'position'),
      ]);
      rot.set(node.index, local);
      continue;
    }
    const parentPos = pos.get(node.parentIndex)!;
    const parentRot = rot.get(node.parentIndex) ?? IDENTITY;
    const moved = apply(parentRot, offset);
    pos.set(node.index, [parentPos[0] + moved[0], parentPos[1] + moved[1], parentPos[2] + moved[2]]);
    rot.set(node.index, mul(parentRot, local));
  }
  return { pos, rot };
}

/**
 * World positions of every joint for one frame, in the file's own units.
 * Offsets are rest offsets; the frame's rotations are composed down the chain.
 */
export function computeJointWorld(doc: BVHDoc, frame: number): Map<number, [number, number, number]> {
  return computeWorld(doc, frame).pos;
}

/** World position of a node's End Site (the toe/finger tip), if it has one. */
export function computeEndSiteWorld(doc: BVHDoc, frame: number): Map<number, [number, number, number]> {
  const { pos, rot } = computeWorld(doc, frame);
  const out = new Map<number, [number, number, number]>();
  for (const node of doc.nodes) {
    if (!node.endSiteOffset) continue;
    const local = node.endSiteOffset.map((t) => parseScalar(t, doc.format)) as [number, number, number];
    const p = pos.get(node.index)!;
    const moved = apply(rot.get(node.index) ?? IDENTITY, local);
    out.set(node.index, [p[0] + moved[0], p[1] + moved[1], p[2] + moved[2]]);
  }
  return out;
}

/**
 * Feet-only bounds: lowest Y, and the X/Z midpoint between the two feet.
 * The lowest point is taken over the End Site tips as well — the ankle sits
 * ~20 units above the floor, so measuring joints alone buries the avatar.
 */
export function computeStandingBounds(doc: BVHDoc, frame: number): Bounds {
  const world = computeJointWorld(doc, frame);
  const tips = computeEndSiteWorld(doc, frame);
  const feet = doc.nodes.filter((n) => FOOT.test(n.rawName));
  const base = feet.length ? feet : doc.nodes;
  const pts = base.map((n) => world.get(n.index)!);
  const lowPts = [...pts, ...base.map((n) => tips.get(n.index)).filter((p): p is [number, number, number] => !!p)];
  const minY = Math.min(...lowPts.map((p) => p[1]));
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[2]);
  return {
    minY,
    cx: (Math.min(...xs) + Math.max(...xs)) / 2,
    cz: (Math.min(...zs) + Math.max(...zs)) / 2,
  };
}

/** Move the whole clip so the feet are centred in X/Z and resting on Y = 0. */
export function centreFloor(doc: BVHDoc): Result {
  const root = doc.nodes.find((n) => n.isRoot) ?? doc.nodes[0];
  const cols = (['X', 'Y', 'Z'] as const).map((a) => columnOf(root, a, 'position'));
  if (cols.every((c) => c === null)) {
    return { doc, report: ['The root joint has no position channels.'] };
  }
  const b = computeStandingBounds(doc, 0);
  const delta = [-b.cx, -b.minY, -b.cz];
  if (delta.every((v) => Math.abs(v) < 0.01)) {
    return { doc, report: ['Already centred and on the floor — nothing to change.'] };
  }
  const out = cloneDoc(doc);
  for (let f = 0; f < out.frameCount; f++) {
    cols.forEach((c, i) => {
      if (c !== null) setCell(out, f, c, getCell(out, f, c) + delta[i]);
    });
  }
  const report = [
    `Centre and floor: shifted X ${delta[0].toFixed(2)}, Y ${delta[1].toFixed(2)}, Z ${delta[2].toFixed(2)}.`,
  ];
  const pelvisCol = columnOf(root, 'Y', 'position');
  if (pelvisCol !== null) {
    let maxAbs = 0;
    for (let f = 0; f < out.frameCount; f++) maxAbs = Math.max(maxAbs, Math.abs(getCell(out, f, pelvisCol)));
    if (maxAbs > 196.85) report.push('WARNING: root Y exceeds the 5 m (196.85 in) limit; SL clamps this value.');
  }
  return { doc: out, report };
}
