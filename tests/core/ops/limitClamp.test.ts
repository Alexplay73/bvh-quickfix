import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../../src/core/bvhDoc';
import { limitClamp } from '../../../src/core/ops/limitClamp';
import { getLimit, resolveLimitName, LEGACY_TO_SL } from '../../../src/core/limits';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('limits', () => {
  it('legacy adlari SL adina cozer', () => {
    expect(resolveLimitName('lShin')).toBe('mKneeLeft');
    expect(resolveLimitName('hip')).toBe('mPelvis');
    expect(resolveLimitName('bilinmeyen')).toBe('bilinmeyen');
    expect(Object.keys(LEGACY_TO_SL).length).toBeGreaterThan(18);
  });
  it('diz yalniz tek yone bukulur', () => {
    const l = getLimit('mKneeLeft');
    expect(l.x.min).toBe(0);
    expect(l.x.max).toBe(145);
  });
  it('bilinmeyen joint +-45 alir', () => {
    expect(getLimit('Weird_Joint').y.max).toBe(45);
  });
});

describe('limitClamp', () => {
  it('asan hucreleri araliga ceker ve raporlar', () => {
    const out = limitClamp(doc);
    expect(out.report.length).toBeGreaterThan(0);
    expect(out.report.join(' ')).toMatch(/hücre/);
  });
  it('ikinci kez uygulanirsa asim yok der', () => {
    const clean = limitClamp(doc).doc;
    expect(limitClamp(clean).report.join(' ')).toMatch(/aşım yok/i);
  });
  it('kanal yoksa o jointi atlar, cokmez', () => {
    expect(() => limitClamp(doc, [1])).not.toThrow();
  });
  it('limit icindeki jointi secmek dosyayi degistirmez', () => {
    const headIdx = doc.nodes.findIndex((n) => n.rawName === 'head');
    const out = limitClamp(doc, [headIdx]);
    expect(serializeBVH(out.doc)).toBe(serializeBVH(doc));
  });
  it('yalniz secilen jointi isler: tek joint, tum jointlerden az satir degistirir', () => {
    const orig = serializeBVH(doc).split('\n');
    const changedRows = (d: typeof doc) => serializeBVH(d).split('\n').filter((l, i) => l !== orig[i]).length;
    const all = changedRows(limitClamp(doc).doc);
    const one = changedRows(limitClamp(doc, [doc.nodes.findIndex((n) => n.rawName === 'lForeArm')]).doc);
    expect(one).toBeGreaterThan(0);
    expect(one).toBeLessThan(all);
    expect(all).toBeGreaterThan(one);
  });
});
