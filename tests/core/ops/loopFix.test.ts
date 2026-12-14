import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { cloneDoc, getCell, parseBVH, setCell } from '../../../src/core/bvhDoc';
import { loopFix } from '../../../src/core/ops/loopFix';

const clean = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));
const T = clean.totalChannels;

/** The fixture loops cleanly, so break the seam to prove the op repairs it. */
function brokenSeam() {
  const doc = cloneDoc(clean);
  const last = doc.frameCount - 1;
  for (let c = 0; c < T; c++) setCell(doc, last, c, getCell(doc, last, c) + (c % 3 === 0 ? 12 : 0));
  return doc;
}

describe('loopFix', () => {
  it('bozuk dikisi ilk frame e hizalar', () => {
    const out = loopFix(brokenSeam());
    for (let c = 0; c < T; c++) {
      expect(Math.abs(getCell(out.doc, out.doc.frameCount - 1, c) - getCell(out.doc, 0, c))).toBeLessThan(0.5);
    }
  });
  it('ortadaki frame lere dokunmaz', () => {
    const doc = brokenSeam();
    const out = loopFix(doc, { blendFrames: 6 });
    const mid = 175;
    for (let c = 0; c < T; c++) expect(getCell(out.doc, mid, c)).toBeCloseTo(getCell(doc, mid, c), 6);
  });
  it('blend araliginda kademeli gecer', () => {
    const doc = brokenSeam();
    const out = loopFix(doc, { blendFrames: 6 });
    const c = 3;
    const d = getCell(doc, 0, c) - getCell(doc, doc.frameCount - 1, c);
    const near = getCell(out.doc, out.doc.frameCount - 2, c) - getCell(doc, doc.frameCount - 2, c);
    expect(Math.abs(near)).toBeGreaterThan(0);
    expect(Math.abs(near)).toBeLessThan(Math.abs(d));
  });
  it('rotasyonlari position dan once hizalar', () => {
    expect(loopFix(brokenSeam()).report.join(' ')).toMatch(/rotasyon önce/i);
  });
  it('dikis zaten duzgunse degisiklik yok der', () => {
    const sealed = cloneDoc(clean);
    const last = sealed.frameCount - 1;
    for (let c = 0; c < T; c++) setCell(sealed, last, c, getCell(sealed, 0, c));
    expect(loopFix(sealed).report.join(' ')).toMatch(/değişiklik yok/i);
  });
  it('gercek dosyada dikis bozuk: 6 kanal', () => {
    expect(loopFix(clean).report.join(' ')).toMatch(/6 kanal/);
  });
});
