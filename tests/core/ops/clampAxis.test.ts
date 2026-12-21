import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../../src/core/bvhDoc';
import { clampAxis } from '../../../src/core/ops/clampAxis';
import { sliderDelta } from '../../../src/core/ops/sliderDelta';
import { getAxis } from '../../../src/core/channels';

const text = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');
const doc = parseBVH(text);
const root = doc.nodes[0];

describe('clampAxis', () => {
  it('zeroes the selected axis on every frame', () => {
    const out = clampAxis(doc, 0, 'X');
    for (let f = 0; f < out.doc.frameCount; f++) {
      expect(getAxis(out.doc, f, out.doc.nodes[0], 'X', 'rotation')).toBe(0);
    }
    expect(out.report.join(' ')).toMatch(/hip/);
  });
  it('leaves the other axes of the same joint alone', () => {
    const beforeY = getAxis(doc, 0, root, 'Y', 'rotation');
    const out = clampAxis(doc, 0, 'X');
    expect(getAxis(out.doc, 0, out.doc.nodes[0], 'Y', 'rotation')).toBeCloseTo(beforeY, 6);
  });
  it('does nothing and reports when the channel is missing', () => {
    const partial = { ...doc, nodes: doc.nodes.map((n) => ({ ...n })) };
    partial.nodes[1].channels = ['Xrotation'];
    const out = clampAxis(partial, 1, 'Y');
    expect(Array.from(out.doc.frames)).toEqual(Array.from(doc.frames));
    expect(out.report.join(' ')).toMatch(/no .*channel, skipped/i);
  });
  it('does not mutate the input', () => {
    const before = serializeBVH(doc);
    clampAxis(doc, 1, 'X');
    expect(serializeBVH(doc)).toBe(before);
  });
  it('changes only the target column', () => {
    const a = serializeBVH(clampAxis(doc, 0, 'X').doc).split('\n')[140].split(' ');
    const b = text.split('\n')[140].split(' ');
    const diff = a.map((v, i) => (v !== b[i] ? i : -1)).filter((i) => i >= 0);
    expect(diff).toEqual([3]);
  });
});

describe('sliderDelta', () => {
  it('applies the delta to every frame', () => {
    const out = sliderDelta(doc, 0, 'X', 5);
    const before = getAxis(doc, 0, root, 'X', 'rotation');
    expect(getAxis(out.doc, 0, out.doc.nodes[0], 'X', 'rotation')).toBeCloseTo(before + 5, 3);
    const last = out.doc.frameCount - 1;
    expect(getAxis(out.doc, last, out.doc.nodes[0], 'X', 'rotation')).toBeCloseTo(
      getAxis(doc, last, root, 'X', 'rotation') + 5,
      3
    );
  });
  it('changes only one frame when onlyFrame is given', () => {
    const out = sliderDelta(doc, 0, 'X', 5, 10);
    const before10 = getAxis(doc, 10, root, 'X', 'rotation');
    expect(getAxis(out.doc, 10, out.doc.nodes[0], 'X', 'rotation')).toBeCloseTo(before10 + 5, 3);
    expect(getAxis(out.doc, 11, out.doc.nodes[0], 'X', 'rotation')).toBeCloseTo(
      getAxis(doc, 11, root, 'X', 'rotation'),
      6
    );
    expect(out.report.join(' ')).toMatch(/10/);
  });
});
