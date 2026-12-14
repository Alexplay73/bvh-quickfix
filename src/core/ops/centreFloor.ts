import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf, getAxis } from '../channels';
import { apply, localRotation, mul, IDENTITY, type Mat3 } from '../mat3';
import { parseCell } from '../format';

export interface Bounds {
  minY: number;
  cx: number;
  cz: number;
}

const FOOT = /(foot|ankle|toe)/i;

/**
 * World positions of every joint for one frame, in the file's own units.
 * Offsets are rest offsets; the frame's rotations are composed down the chain.
 */
export function computeJointWorld(doc: BVHDoc, frame: number): Map<number, [number, number, number]> {
  const world = new Map<number, [number, number, number]>();
  const rots = new Map<number, Mat3>();
  const f = Math.min(Math.max(frame, 0), doc.frameCount - 1);
  for (const node of doc.nodes) {
    const offset = node.offsetText.map((t) => parseCell(t, doc.format)) as [number, number, number];
    const local = localRotation(node.channels, (a) => getAxis(doc, f, node, a, 'rotation'));
    if (node.parentIndex === null) {
      world.set(node.index, [
        offset[0] + getAxis(doc, f, node, 'X', 'position'),
        offset[1] + getAxis(doc, f, node, 'Y', 'position'),
        offset[2] + getAxis(doc, f, node, 'Z', 'position'),
      ]);
      rots.set(node.index, local);
      continue;
    }
    const parentPos = world.get(node.parentIndex)!;
    const parentRot = rots.get(node.parentIndex) ?? IDENTITY;
    const moved = apply(parentRot, offset);
    world.set(node.index, [parentPos[0] + moved[0], parentPos[1] + moved[1], parentPos[2] + moved[2]]);
    rots.set(node.index, mul(parentRot, local));
  }
  return world;
}

/** Feet-only bounds: lowest Y, and the X/Z midpoint between the two feet. */
export function computeStandingBounds(doc: BVHDoc, frame: number): Bounds {
  const world = computeJointWorld(doc, frame);
  const feet = doc.nodes.filter((n) => FOOT.test(n.rawName));
  const pts = (feet.length ? feet : doc.nodes).map((n) => world.get(n.index)!);
  const minY = Math.min(...pts.map((p) => p[1]));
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
    return { doc, report: ['Kök jointte position kanalı yok.'] };
  }
  const b = computeStandingBounds(doc, 0);
  const delta = [-b.cx, -b.minY, -b.cz];
  if (delta.every((v) => Math.abs(v) < 0.01)) {
    return { doc, report: ['Zaten merkezde ve zeminde, değişiklik yok.'] };
  }
  const out = cloneDoc(doc);
  for (let f = 0; f < out.frameCount; f++) {
    cols.forEach((c, i) => {
      if (c !== null) setCell(out, f, c, getCell(out, f, c) + delta[i]);
    });
  }
  const report = [
    `Merkez ve zemin: X ${delta[0].toFixed(2)}, Y ${delta[1].toFixed(2)}, Z ${delta[2].toFixed(2)} kaydırıldı.`,
  ];
  const pelvisCol = columnOf(root, 'Y', 'position');
  if (pelvisCol !== null) {
    let maxAbs = 0;
    for (let f = 0; f < out.frameCount; f++) maxAbs = Math.max(maxAbs, Math.abs(getCell(out, f, pelvisCol)));
    if (maxAbs > 196.85) report.push('UYARI: kök Y 5 m (196.85 inç) sınırını aşıyor; SL bu değeri kırpar.');
  }
  return { doc: out, report };
}
