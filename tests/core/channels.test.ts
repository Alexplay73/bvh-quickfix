import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../src/core/bvhDoc';
import { columnOf, getAxis } from '../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('columnOf', () => {
  it('finds the position and rotation channels of the root', () => {
    expect(columnOf(doc.nodes[0], 'Y', 'position')).toBe(1);
    expect(columnOf(doc.nodes[0], 'X', 'rotation')).toBe(3);
  });
  it('finds a child joint rotation channel regardless of channel order', () => {
    const n = doc.nodes.find((x) => x.rawName === 'mSpine1')!;
    expect(n.channelBase).toBe(6);
    expect(columnOf(n, 'X', 'rotation')).toBe(6);
    expect(columnOf(n, 'Y', 'position')).toBeNull();
  });
  it('finds by name even when the channel order is ZXY', () => {
    const n = { ...doc.nodes[1], channelBase: 100, channels: ['Zrotation', 'Xrotation', 'Yrotation'] };
    expect(columnOf(n, 'X', 'rotation')).toBe(101);
    expect(columnOf(n, 'Z', 'rotation')).toBe(100);
  });
});

describe('getAxis', () => {
  it('reads the root X rotation on frame 1', () => {
    expect(getAxis(doc, 0, doc.nodes[0], 'X', 'rotation')).toBeCloseTo(-67.3154, 4);
  });
  it('reads the root Y rotation on frame 2', () => {
    expect(Number.isFinite(getAxis(doc, 1, doc.nodes[0], 'Y', 'rotation'))).toBe(true);
  });
});
