import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, parseFrameTime, frameRate } from '../../src/core/bvhDoc';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('parseFrameTime', () => {
  it('legacy noktasiz bicimi 0.<rakamlar> olarak okur', () => {
    expect(parseFrameTime('0041667')).toBeCloseTo(0.041667, 6);
  });
  it('normal ondalikli bicimi okur', () => {
    expect(parseFrameTime('0.041667')).toBeCloseTo(0.041667, 6);
    expect(parseFrameTime('0.033333')).toBeCloseTo(0.033333, 6);
  });
  it('baska bicimleri de okur', () => {
    expect(parseFrameTime('0333')).toBeCloseTo(0.333, 6);
    expect(parseFrameTime('.5')).toBe(0.5);
  });
  it('gecersizde 1/24 doner', () => {
    expect(parseFrameTime('')).toBeCloseTo(1 / 24, 6);
    expect(parseFrameTime('abc')).toBeCloseTo(1 / 24, 6);
  });
});

describe('frameRate', () => {
  it('gercek dosyada 24 fps bulur', () => {
    expect(Math.round(frameRate(doc))).toBe(24);
  });
});
