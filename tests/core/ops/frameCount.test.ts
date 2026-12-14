import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, parseFrameTime, serializeBVH } from '../../../src/core/bvhDoc';
import { appendPose } from '../../../src/core/ops/appendPose';
import { trim } from '../../../src/core/ops/trim';
import { resample } from '../../../src/core/ops/resample';

const text = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');
const doc = parseBVH(text);
const rowsOf = (t: string) => {
  const lines = t.replace(/\n$/, '').split('\n');
  return lines.slice(lines.findIndex((l) => l.startsWith('Frame Time:')) + 1);
};

describe('appendPose', () => {
  it('hold modunda son pozu N kare ekler ve Frames i duzeltir', () => {
    const out = appendPose(doc, 'hold', 10);
    expect(out.doc.frameCount).toBe(362);
    const t = serializeBVH(out.doc);
    expect(t).toMatch(/^Frames: 362$/m);
    const rows = rowsOf(t);
    expect(rows.at(-1)).toBe(rows.at(-2));
    expect(rows.at(-1)).toBe(rows.at(-11));
  });
  it('first modunda ilk pozu ekler', () => {
    const rows = rowsOf(serializeBVH(appendPose(doc, 'first', 5).doc));
    expect(rows.at(-1)).toBe(rows[0]);
  });
  it('mevcut satirlarin byte ini korur', () => {
    const rows = rowsOf(serializeBVH(appendPose(doc, 'hold', 3).doc));
    const orig = rowsOf(text);
    expect(rows.slice(0, orig.length)).toEqual(orig);
  });
});

describe('trim', () => {
  it('aralik disini siler ve Frames i gunceller', () => {
    const out = trim(doc, 10, 109);
    expect(out.doc.frameCount).toBe(100);
    const t = serializeBVH(out.doc);
    expect(t).toMatch(/^Frames: 100$/m);
    expect(rowsOf(t)).toEqual(rowsOf(text).slice(10, 110));
  });
});

describe('resample', () => {
  it('frameTime olcekler, satirlari degistirmez', () => {
    const out = resample(doc, { frameTime: 0.041667 / 2 });
    expect(out.doc.frameCount).toBe(352);
    expect(parseFrameTime(out.doc.frameTimeText)).toBeCloseTo(0.0208335, 5);
    expect(out.doc.frameTimeText).toMatch(/^0\.0208\d+$/);
    expect(rowsOf(serializeBVH(out.doc))).toEqual(rowsOf(text));
  });
  it('keepEvery 2 satirlari yariya indirir, kapanis karesini korur', () => {
    const out = resample(doc, { keepEvery: 2 });
    // 352 frames -> every other frame, plus the closing pose (0..351)
    expect(out.doc.frameCount).toBe(177);
    expect(rowsOf(serializeBVH(out.doc))[1]).toBe(rowsOf(text)[2]);
    expect(rowsOf(serializeBVH(out.doc)).at(-1)).toBe(rowsOf(text).at(-1));
  });
});
