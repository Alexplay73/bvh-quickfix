import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../../src/core/bvhDoc';
import { limitClamp } from '../../../src/core/ops/limitClamp';
import { getLimit, resolveLimitName, LEGACY_TO_SL } from '../../../src/core/limits';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('limits', () => {
  it('resolves legacy names to SL names', () => {
    expect(resolveLimitName('lShin')).toBe('mKneeLeft');
    expect(resolveLimitName('hip')).toBe('mPelvis');
    expect(resolveLimitName('bilinmeyen')).toBe('bilinmeyen');
    expect(Object.keys(LEGACY_TO_SL).length).toBeGreaterThan(18);
  });
  it('the knee bends one way only', () => {
    const l = getLimit('mKneeLeft');
    expect(l.x.min).toBe(0);
    expect(l.x.max).toBe(145);
  });
  it('an unknown joint gets +-45', () => {
    expect(getLimit('Weird_Joint').y.max).toBe(45);
  });
});

describe('limitClamp', () => {
  it('clamps overflowing cells into range and reports', () => {
    const out = limitClamp(doc);
    expect(out.report.length).toBeGreaterThan(0);
    expect(out.report.join(' ')).toMatch(/cells/);
  });
  it('reports nothing over the limits on a second run', () => {
    const clean = limitClamp(doc).doc;
    expect(limitClamp(clean).report.join(' ')).toMatch(/nothing over the limits/i);
  });
  it('skips a joint with no channel instead of crashing', () => {
    expect(() => limitClamp(doc, [1])).not.toThrow();
  });
  it('selecting a joint within its limits does not change the file', () => {
    const headIdx = doc.nodes.findIndex((n) => n.rawName === 'head');
    const out = limitClamp(doc, [headIdx]);
    expect(serializeBVH(out.doc)).toBe(serializeBVH(doc));
  });
  it('works on the selected joint only: fewer rows change than for all joints', () => {
    const orig = serializeBVH(doc).split('\n');
    const changedRows = (d: typeof doc) => serializeBVH(d).split('\n').filter((l, i) => l !== orig[i]).length;
    const all = changedRows(limitClamp(doc).doc);
    const one = changedRows(limitClamp(doc, [doc.nodes.findIndex((n) => n.rawName === 'lForeArm')]).doc);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(all);
    expect(all).toBeGreaterThan(one);
  });
});
