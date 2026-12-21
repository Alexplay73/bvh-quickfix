import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, parseFrameTime, frameRate } from '../../src/core/bvhDoc';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('parseFrameTime', () => {
  it('reads the legacy dotless form as 0.<digits>', () => {
    expect(parseFrameTime('0041667')).toBeCloseTo(0.041667, 6);
  });
  it('reads the normal decimal form', () => {
    expect(parseFrameTime('0.041667')).toBeCloseTo(0.041667, 6);
    expect(parseFrameTime('0.033333')).toBeCloseTo(0.033333, 6);
  });
  it('reads other forms too', () => {
    expect(parseFrameTime('0333')).toBeCloseTo(0.333, 6);
    expect(parseFrameTime('.5')).toBe(0.5);
  });
  it('falls back to 1/24 on invalid input', () => {
    expect(parseFrameTime('')).toBeCloseTo(1 / 24, 6);
    expect(parseFrameTime('abc')).toBeCloseTo(1 / 24, 6);
  });
});

describe('frameRate', () => {
  it('finds 24 fps in the real file', () => {
    expect(Math.round(frameRate(doc))).toBe(24);
  });
});
