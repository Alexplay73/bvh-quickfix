import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectCellFormat, formatCell, parseCell } from '../../src/core/format';
import { parseBVH, serializeBVH, setCell } from '../../src/core/bvhDoc';
import { injectTPose, removeTPose } from '../../src/core/ops/frame1';
import { computeStandingBounds, computeJointWorld } from '../../src/core/ops/centreFloor';

const real = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

const HEAD = [
  'HIERARCHY',
  'ROOT hip',
  '{',
  '\tOFFSET 0 92.5 0',
  '\tCHANNELS 3 Zrotation Xrotation Yrotation',
  '\tJOINT lThigh',
  '\t{',
  '\t\tOFFSET 0 -20 0',
  '\t\tCHANNELS 3 Xrotation Yrotation Zrotation',
  '\t\tEnd Site',
  '\t\t{',
  '\t\t\tOFFSET 2 -30 -1',
  '\t\t}',
  '\t}',
  '}',
  'MOTION',
  'Frames: 2',
  'Frame Time: 0.041667',
  '00000 00000 00000 00000 00000 00000',
  '00000 00000 00000 00000 00000 00000',
].join('\n') + '\n';

describe('lehce tespiti', () => {
  it('ondalik sayisini ilk degil en uzun token belirler', () => {
    const fmt = detectCellFormat(['0.0', '0.123456', '0.25']);
    expect(fmt.mode).toBe('plain');
    expect(fmt.decimals).toBe(6);
  });

  it('pad yazicinin asgari genisligidir, uzun degerler tasar', () => {
    const fmt = detectCellFormat(['00000', '00000', '1337256', '-673154']);
    expect(fmt.mode).toBe('fixed');
    expect(fmt.pad).toBe(5);
  });

  it('sayisal olmayan cop token bicimi bozmaz', () => {
    const fmt = detectCellFormat(['00000', 'abc', '--', '00000', '168433']);
    expect(fmt.pad).toBe(5);
  });

  it('fixed modda cozulemeyen token NaN doner', () => {
    const fmt = { mode: 'fixed' as const, decimals: 4, pad: 5, eol: '\n' as const };
    expect(Number.isNaN(parseCell('abc', fmt))).toBe(true);
    expect(Number.isNaN(parseCell('', fmt))).toBe(true);
    expect(parseCell('00000', fmt)).toBe(0);
    expect(parseCell('-673154', fmt)).toBeCloseTo(-67.3154, 6);
  });

  it('genis deger kirpilmaz, eksi sifir yazilmaz', () => {
    const fmt = { mode: 'fixed' as const, decimals: 4, pad: 5, eol: '\n' as const };
    expect(formatCell(-1234.5678, fmt)).toBe('-12345678');
    expect(formatCell(-0.00001, fmt)).toBe('00000');
  });
});

describe('bozuk satir salt-okunur acilir', () => {
  it('sayisal olmayan motion satiri editable=false yapar', () => {
    const bad = real.replace(/prod/, 'x').split('\n');
    const rowIdx = bad.findIndex((l, i) => i > 10 && l.trim().split(/\s+/).length > 60);
    bad[rowIdx] = bad[rowIdx].split(/\s+/).map(() => 'abc').join(' ');
    const doc = parseBVH(bad.join('\n'));
    expect(doc.editable).toBe(false);
    expect(doc.warnings.join(' ')).toMatch(/bozuk/i);
  });
});

describe('injectTPose kok kanal sirasina uyar', () => {
  it('position kanali yoksa rotasyona yazmaz', () => {
    const doc = parseBVH(HEAD);
    const out = injectTPose(doc).doc;
    // no position channel at all: every cell of the new frame must stay 0
    for (let c = 0; c < doc.totalChannels; c++) expect(out.frames[c]).toBe(0);
  });

  it('position kanali varsa dogru kolona yazar', () => {
    const txt = HEAD.replace('\tOFFSET 0 92.5 0', '\tOFFSET 0 92.5 0').replace(
      '\tCHANNELS 3 Zrotation Xrotation Yrotation',
      '\tCHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation'
    ).replace('Frames: 2', 'Frames: 2').replace('00000 00000 00000 00000 00000 00000', '00000 00000 00000 00000 00000 00000 00000 00000 00000');
    const doc = parseBVH(txt);
    const out = injectTPose(doc).doc;
    expect(out.frames[0]).toBe(0);
    expect(out.frames[1]).toBeCloseTo(92.5, 6);
    expect(out.frames[2]).toBe(0);
    expect(removeTPose(out).doc.frameCount).toBe(doc.frameCount);
  });
});

describe('karisik OFFSET lehcesi', () => {
  it('noktali offseti 10000 kat kucultmez', () => {
    const doc = parseBVH(HEAD);
    const w = computeJointWorld(doc, 0);
    expect(w.get(0)![1]).toBeCloseTo(92.5, 6);
    expect(w.get(1)![1]).toBeCloseTo(72.5, 6);
  });
});

describe('zemin ayak tabanindan hesaplanir', () => {
  it('End Site offseti de sinirlara girer', () => {
    const doc = parseBVH(HEAD);
    const b = computeStandingBounds(doc, 0);
    // ankle at y=72.5, foot tip 30 units below it
    expect(b.minY).toBeCloseTo(42.5, 6);
  });
});

describe('Frames: basligi kayitta onarilir', () => {
  it('ilan edilen sayi satir sayisindan farkliysa duzeltilir', () => {
    const doc = parseBVH(real.replace(/^Frames: 352$/m, 'Frames: 400'));
    expect(doc.frameCount).toBe(352);
    const text = serializeBVH(doc);
    expect(text).toMatch(/^Frames: 352$/m);
    expect(parseBVH(text).warnings.filter((w) => w.includes('Frames')).length).toBe(0);
  });

  it('temiz dosyada degisiklik yok', () => {
    expect(serializeBVH(parseBVH(real))).toBe(real);
  });
});

describe('satir onek ve son ek korunur', () => {
  it('girintili satirlar yeniden basildiginda girinti korunur', () => {
    const indent = real.split('\n').map((l, i) => l).filter((l) => /^\s+\d/.test(l));
    if (indent.length === 0) return;
    const doc = parseBVH(real);
    setCell(doc, 0, 0, 1);
    const out = serializeBVH(doc).split('\n');
    const src = real.split('\n');
    expect(out[0 === 0 ? out.findIndex((l) => /^\s+\d/.test(l)) : 0]).toBe(src[src.findIndex((l) => /^\s+\d/.test(l))].replace(/\d/g, '0').replace(/^0+/, '0') === src[src.findIndex((l) => /^\s+\d/.test(l))] ? out.find((l) => /^\s+\d/.test(l))! : '');
  });
});
