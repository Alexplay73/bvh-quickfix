import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../src/core/bvhDoc';
import { buildBoneSegments, frameBounds } from '../../src/viewport/skeletonScene';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('buildBoneSegments', () => {
  it('her joint icin bir segment uretir (kok haric)', () => {
    expect(buildBoneSegments(doc, 0).length).toBe(doc.nodes.length - 1);
  });
  it('sayilar sonlu', () => {
    for (const s of buildBoneSegments(doc, 0)) {
      expect(s.a.every(Number.isFinite)).toBe(true);
      expect(s.b.every(Number.isFinite)).toBe(true);
    }
  });
  it('ayaklar kokun altinda: minY negatif', () => {
    const ys = buildBoneSegments(doc, 0).map((s) => s.b[1]);
    expect(Math.min(...ys)).toBeLessThan(0);
  });
  it('frame degisince iskelet degisir', () => {
    const a = buildBoneSegments(doc, 0);
    const b = buildBoneSegments(doc, 120);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});

describe('frameBounds', () => {
  it('makul bir yukseklik verir', () => {
    const { min, max } = frameBounds(doc, 0);
    const h = max[1] - min[1];
    expect(h).toBeGreaterThan(30);
    expect(h).toBeLessThan(200);
  });
});
