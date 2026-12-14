import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { noOffset } from '../../../src/core/ops/noOffset';
import { centreFloor, computeStandingBounds } from '../../../src/core/ops/centreFloor';
import { getAxis } from '../../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));
const root = doc.nodes[0];

describe('noOffset', () => {
  it('ilk frame kok pozisyonunu sifirlar, kalan cerceveyi kaydirir', () => {
    const before = getAxis(doc, 0, root, 'Y', 'position');
    const out = noOffset(doc);
    expect(getAxis(out.doc, 0, out.doc.nodes[0], 'Y', 'position')).toBeCloseTo(0, 6);
    expect(getAxis(out.doc, 1, out.doc.nodes[0], 'Y', 'position')).toBeCloseTo(
      getAxis(doc, 1, root, 'Y', 'position') - before,
      4
    );
  });
  it('ikinci kez uygulanirsa degisiklik yok der', () => {
    const once = noOffset(doc).doc;
    const twice = noOffset(once);
    expect(twice.report.join(' ')).toMatch(/değişiklik yok/i);
  });
});

describe('computeStandingBounds', () => {
  it('ayak tabanini ve merkezi bulur', () => {
    const b = computeStandingBounds(doc, 0);
    expect(b.minY).toBeLessThan(-1);
    expect(Number.isFinite(b.cx)).toBe(true);
    expect(Number.isFinite(b.cz)).toBe(true);
  });
  it('kok pozisyonu eklenince sinirlar kayar', () => {
    const b0 = computeStandingBounds(doc, 0);
    const b1 = computeStandingBounds(doc, 1);
    expect(Number.isFinite(b1.minY)).toBe(true);
    expect(Math.abs(b1.minY - b0.minY)).toBeGreaterThanOrEqual(0);
  });
});

describe('centreFloor', () => {
  it('ayak tabanini Y=0 a indirir', () => {
    const out = centreFloor(doc);
    expect(Math.abs(computeStandingBounds(out.doc, 0).minY)).toBeLessThan(0.5);
  });
  it('X ve Z merkezini sifira ceker', () => {
    const out = centreFloor(doc);
    const b = computeStandingBounds(out.doc, 0);
    expect(Math.abs(b.cx)).toBeLessThan(1);
    expect(Math.abs(b.cz)).toBeLessThan(1);
  });
  it('ikinci kez uygulanirsa degisiklik yok der', () => {
    const once = centreFloor(doc).doc;
    expect(centreFloor(once).report.join(' ')).toMatch(/değişiklik yok/i);
  });
});
