import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';

const legacy = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('round-trip', () => {
  it('round-trips a legacy fixed-width file byte-identically', () => {
    expect(serializeBVH(parseBVH(legacy))).toBe(legacy);
  });
  it('preserves a CRLF file without zero padding too', () => {
    const plain = 'HIERARCHY\r\nROOT hip\r\n{\r\n  OFFSET 0 0 0\r\n  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation\r\n  End Site\r\n  {\r\n    OFFSET 0 0 0\r\n  }\r\n}\r\nMOTION\r\nFrames: 2\r\nFrame Time: 0.041667\r\n0.0 0.0 0.0 0.0 0.0 0.0\r\n1.0 0.0 0.0 0.0 0.0 0.0\r\n';
    const doc = parseBVH(plain);
    expect(doc.format.eol).toBe('\r\n');
    expect(serializeBVH(doc)).toBe(plain);
  });
});

describe('hierarchy', () => {
  const doc = parseBVH(legacy);
  it('root name and channel count', () => {
    expect(doc.nodes[0].rawName).toBe('hip');
    expect(doc.nodes[0].isRoot).toBe(true);
    expect(doc.totalChannels).toBe(72);
    expect(doc.nodes.length).toBe(23);
  });
  it('End Site blocks produce no joint; the parent index is right', () => {
    expect(doc.nodes.map((n) => n.rawName)).not.toContain('End Site');
    const spine1 = doc.nodes.find((n) => n.rawName === 'mSpine1')!;
    expect(spine1.parentIndex).toBe(0);
    expect(spine1.channelBase).toBe(6);
  });
  it('offset text is kept raw', () => {
    const head = doc.nodes.find((n) => n.rawName === 'head')!;
    expect(head.offsetText).toEqual(['00000', '35731', '00000']);
  });
});

describe('warnings', () => {
  it('a clean file reports no warnings', () => {
    const doc = parseBVH(legacy);
    expect(doc.frameCount).toBe(352);
    expect(doc.declaredFrames).toBe(352);
    expect(doc.warnings).toEqual([]);
    expect(doc.editable).toBe(true);
  });
  it('warns when the Frames header disagrees with the row count and still allows editing', () => {
    const wrong = legacy.replace('Frames: 352', 'Frames: 999');
    const doc = parseBVH(wrong);
    expect(doc.frameCount).toBe(352);
    expect(doc.warnings.join(' ')).toMatch(/999/);
    expect(doc.editable).toBe(true);
  });
  it('opens read-only when a motion row is short', () => {
    const broken = legacy.replace('\n00000 00000 00000 -673154', '\n1 2 3');
    const doc = parseBVH(broken);
    expect(doc.editable).toBe(false);
    expect(doc.warnings.length).toBeGreaterThan(0);
  });
});

describe('cell access', () => {
  it('decodes the first joint X rotation on frame 1', () => {
    const doc = parseBVH(legacy);
    expect(doc.format.mode).toBe('fixed');
    expect(doc.frames[0]).toBe(0);
    expect(doc.frames[3]).toBeCloseTo(-67.3154, 4);
  });
});
