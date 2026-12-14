import type { BVHDoc, Result } from '../types';
import { cloneDoc, getCell, setCell } from '../bvhDoc';
import { columnOf } from '../channels';
import { clampToLimit, getLimit, resolveLimitName } from '../limits';

const AXES = ['X', 'Y', 'Z'] as const;

/**
 * Pull every rotation back inside its anatomical range. Only runs when the
 * user asks for it: import and export never clamp on their own.
 */
export function limitClamp(doc: BVHDoc, nodeIndices?: number[]): Result {
  const out = cloneDoc(doc);
  const targets = nodeIndices ?? doc.nodes.map((n) => n.index);
  const touchedJoints = new Map<string, number>();
  let cells = 0;

  for (const i of targets) {
    const node = doc.nodes[i];
    if (!node) continue;
    const limit = getLimit(resolveLimitName(node.rawName));
    for (const a of AXES) {
      const col = columnOf(node, a, 'rotation');
      if (col === null) continue;
      const range = limit[a === 'X' ? 'x' : a === 'Y' ? 'y' : 'z'];
      for (let f = 0; f < doc.frameCount; f++) {
        const v = getCell(out, f, col);
        const c = clampToLimit(v, range);
        if (Math.abs(c - v) > 1e-9) {
          setCell(out, f, col, c);
          cells++;
          touchedJoints.set(node.rawName, (touchedJoints.get(node.rawName) ?? 0) + 1);
        }
      }
    }
  }

  if (cells === 0) return { doc, report: ['Aşım yok, değişiklik yok.'] };
  const worst = [...touchedJoints.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([n, c]) => `${n}(${c})`)
    .join(', ');
  return {
    doc: out,
    report: [`${cells} hücre sınıra çekildi. En çok: ${worst}`],
  };
}
