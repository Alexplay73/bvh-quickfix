import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { frame1Zero, frame1NonZero, injectTPose, removeTPose, findFreeJoints } from '../../../src/core/ops/frame1';
import { getAxis } from '../../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));
const headIdx = doc.nodes.findIndex((n) => n.rawName === 'head');

describe('frame1Zero', () => {
  it('secilen jointin 1. frame rotasyonlarini sifirlar', () => {
    const out = frame1Zero(doc, [headIdx]);
    const head = out.doc.nodes[headIdx];
    expect(getAxis(out.doc, 0, head, 'X', 'rotation')).toBe(0);
    expect(getAxis(out.doc, 0, head, 'Y', 'rotation')).toBe(0);
    expect(getAxis(out.doc, 0, head, 'Z', 'rotation')).toBe(0);
  });
  it('yalniz 1. frame i degistirir', () => {
    const out = frame1Zero(doc, [headIdx]);
    const head = out.doc.nodes[headIdx];
    expect(getAxis(out.doc, 1, head, 'X', 'rotation')).toBeCloseTo(getAxis(doc, 1, doc.nodes[headIdx], 'X', 'rotation'), 6);
  });
});

describe('findFreeJoints / frame1NonZero', () => {
  it('1. frame de tam sifir olan jointleri listeler', () => {
    const free = findFreeJoints(doc);
    expect(free).toContain('head');
    expect(free).not.toContain('neck');
  });
  it('sifirlari kucuk degere iter, sonra serbest kalmaz', () => {
    const out = frame1NonZero(doc);
    expect(findFreeJoints(out.doc)).not.toContain('head');
  });
  it('frame1NonZero sonrasi frame1Zero geri alabilir', () => {
    const nudged = frame1NonZero(doc).doc;
    expect(findFreeJoints(frame1Zero(nudged, [headIdx]).doc)).toContain('head');
  });
  it('zaten serbest joint yoksa degisiklik yok der', () => {
    const clean = frame1NonZero(doc).doc;
    expect(frame1NonZero(clean).report.join(' ')).toMatch(/değişiklik yok/i);
  });
});

describe('injectTPose / removeTPose', () => {
  it('basa sifir satiri ekler ve Frames i artirir', () => {
    const out = injectTPose(doc);
    expect(out.doc.frameCount).toBe(doc.frameCount + 1);
    const row = Array.from(out.doc.frames.slice(0, out.doc.totalChannels));
    expect(row.every((v) => v === 0)).toBe(true);
  });
  it('mevcut frame leri kaydirmaz', () => {
    const out = injectTPose(doc);
    const T = doc.totalChannels;
    expect(Array.from(out.doc.frames.slice(T, 2 * T))).toEqual(Array.from(doc.frames.slice(0, T)));
  });
  it('removeTPose geri alir', () => {
    const back = removeTPose(injectTPose(doc).doc);
    expect(back.doc.frameCount).toBe(doc.frameCount);
    expect(Array.from(back.doc.frames)).toEqual(Array.from(doc.frames));
  });
  it('T-pose yoksa removeTPose dokunmaz', () => {
    expect(removeTPose(doc).report.join(' ')).toMatch(/T-pose yok/i);
  });
});
