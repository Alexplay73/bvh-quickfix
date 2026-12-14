import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';
import { noOffset } from '../../src/core/ops/noOffset';
import { centreFloor } from '../../src/core/ops/centreFloor';
import { frame1NonZero } from '../../src/core/ops/frame1';
import { injectTPose } from '../../src/core/ops/frame1';
import { loopFix } from '../../src/core/ops/loopFix';
import { appendPose } from '../../src/core/ops/appendPose';
import { resample } from '../../src/core/ops/resample';
import { writeGlobals } from '../../src/core/globals';
import { DEFAULT_GLOBALS } from '../../src/core/globals';

const raw = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('quickfix zinciri uctan uca', () => {
  it('op yoksa dosya degismez', () => {
    expect(serializeBVH(parseBVH(raw))).toBe(raw);
  });

  it('tipik zincir gecerli bir dosya uretir ve yeniden okunabilir', () => {
    let doc = parseBVH(raw);
    doc = noOffset(doc).doc;
    doc = centreFloor(doc).doc;
    doc = frame1NonZero(doc).doc;
    doc = injectTPose(doc).doc;
    doc = loopFix(doc).doc;
    doc = appendPose(doc, 'hold', 10).doc;
    doc = writeGlobals(doc, { ...DEFAULT_GLOBALS, priority: 4 }).doc;
    const text = serializeBVH(doc);

    const again = parseBVH(text);
    expect(again.warnings).toEqual([]);
    expect(again.editable).toBe(true);
    expect(again.frameCount).toBe(352 + 1 + 10);
    expect(again.nodes.length).toBe(23);
    expect(again.totalChannels).toBe(72);
    expect(text).toMatch(/^\[GLOBALS\]$/m);
    expect(text).toMatch(/^priority = 4$/m);
    expect(text).toMatch(/^loop = 0 1$/m);
    expect(text).toMatch(/^easeIn = 0.3 in$/m);
    // a second pass over the output is stable
    expect(serializeBVH(again)).toBe(text);
  });

  it('resample 30 fps Frame Time yazar, satirlari korur', () => {
    const doc = resample(parseBVH(raw), { frameTime: 1 / 30 }).doc;
    const text = serializeBVH(doc);
    expect(text).toMatch(/^Frame Time: 0\.03333333333333333$/m);
    const rows = (t: string) => t.replace(/\n$/, '').split('\n').slice(-352);
    expect(rows(text)).toEqual(rows(raw));
  });

  it('T-pose + loop zinciri donguyu kapatir', () => {
    let doc = injectTPose(parseBVH(raw)).doc;
    doc = loopFix(doc).doc;
    const last = doc.frameCount - 1;
    for (let c = 0; c < doc.totalChannels; c++) {
      expect(Math.abs(doc.frames[last * doc.totalChannels + c] - doc.frames[c])).toBeLessThan(0.5);
    }
  });
});
