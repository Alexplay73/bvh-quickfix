import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';

const legacy = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('round-trip', () => {
  it('legacy sabit genislik dosyasini byte-identik geri yazar', () => {
    expect(serializeBVH(parseBVH(legacy))).toBe(legacy);
  });
  it('CRLF + sifir dolgusuz dosyayi da korur', () => {
    const plain = 'HIERARCHY\r\nROOT hip\r\n{\r\n  OFFSET 0 0 0\r\n  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation\r\n  End Site\r\n  {\r\n    OFFSET 0 0 0\r\n  }\r\n}\r\nMOTION\r\nFrames: 2\r\nFrame Time: 0.041667\r\n0.0 0.0 0.0 0.0 0.0 0.0\r\n1.0 0.0 0.0 0.0 0.0 0.0\r\n';
    const doc = parseBVH(plain);
    expect(doc.format.eol).toBe('\r\n');
    expect(serializeBVH(doc)).toBe(plain);
  });
});

describe('hierarchy', () => {
  const doc = parseBVH(legacy);
  it('kok adi ve kanal sayisi', () => {
    expect(doc.nodes[0].rawName).toBe('hip');
    expect(doc.nodes[0].isRoot).toBe(true);
    expect(doc.totalChannels).toBe(72);
    expect(doc.nodes.length).toBe(23);
  });
  it('End Site joint uretmez, parent indeksi dogru', () => {
    expect(doc.nodes.map((n) => n.rawName)).not.toContain('End Site');
    const spine1 = doc.nodes.find((n) => n.rawName === 'mSpine1')!;
    expect(spine1.parentIndex).toBe(0);
    expect(spine1.channelBase).toBe(6);
  });
  it('offset metni ham saklanir', () => {
    const head = doc.nodes.find((n) => n.rawName === 'head')!;
    expect(head.offsetText).toEqual(['00000', '35731', '00000']);
  });
});

describe('uyarilar', () => {
  it('temiz dosyada uyari yok', () => {
    const doc = parseBVH(legacy);
    expect(doc.frameCount).toBe(352);
    expect(doc.declaredFrames).toBe(352);
    expect(doc.warnings).toEqual([]);
    expect(doc.editable).toBe(true);
  });
  it('Frames ilani ile satir sayisi uyusmazsa uyari verir, duzenlemeye izin verir', () => {
    const wrong = legacy.replace('Frames: 352', 'Frames: 999');
    const doc = parseBVH(wrong);
    expect(doc.frameCount).toBe(352);
    expect(doc.warnings.join(' ')).toMatch(/999/);
    expect(doc.editable).toBe(true);
  });
  it('motion satiri eksikse salt-okunur acar', () => {
    const broken = legacy.replace('\n00000 00000 00000 -673154', '\n1 2 3');
    const doc = parseBVH(broken);
    expect(doc.editable).toBe(false);
    expect(doc.warnings.length).toBeGreaterThan(0);
  });
});

describe('hucre erisimi', () => {
  it('ilk frame ilk joint X rotasyonunu cozer', () => {
    const doc = parseBVH(legacy);
    expect(doc.format.mode).toBe('fixed');
    expect(doc.frames[0]).toBe(0);
    expect(doc.frames[3]).toBeCloseTo(-67.3154, 4);
  });
});
