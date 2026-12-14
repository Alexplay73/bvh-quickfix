import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../src/core/bvhDoc';
import { columnOf, getAxis } from '../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('columnOf', () => {
  it('kok icin position ve rotation kanallarini bulur', () => {
    expect(columnOf(doc.nodes[0], 'Y', 'position')).toBe(1);
    expect(columnOf(doc.nodes[0], 'X', 'rotation')).toBe(3);
  });
  it('alt joint icin rotation kanalini kanal sirasindan bagimsiz bulur', () => {
    const n = doc.nodes.find((x) => x.rawName === 'mSpine1')!;
    expect(n.channelBase).toBe(6);
    expect(columnOf(n, 'X', 'rotation')).toBe(6);
    expect(columnOf(n, 'Y', 'position')).toBeNull();
  });
  it('kanal sirasi ZXY olsa da isimle bulur', () => {
    const n = { ...doc.nodes[1], channelBase: 100, channels: ['Zrotation', 'Xrotation', 'Yrotation'] };
    expect(columnOf(n, 'X', 'rotation')).toBe(101);
    expect(columnOf(n, 'Z', 'rotation')).toBe(100);
  });
});

describe('getAxis', () => {
  it('ilk frame kok X rotasyonunu okur', () => {
    expect(getAxis(doc, 0, doc.nodes[0], 'X', 'rotation')).toBeCloseTo(-67.3154, 4);
  });
  it('ikinci frame kok Y rotasyonunu okur', () => {
    expect(Number.isFinite(getAxis(doc, 1, doc.nodes[0], 'Y', 'rotation'))).toBe(true);
  });
});
