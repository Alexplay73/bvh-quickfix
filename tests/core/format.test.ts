import { describe, it, expect } from 'vitest';
import { detectCellFormat, parseCell, formatCell } from '../../src/core/format';

const legacy = detectCellFormat(['00000', '-673154', '168433', '1337256']);
const plain = detectCellFormat(['0.000000', '-67.315400']);

describe('detectCellFormat', () => {
  it('nokta yoksa fixed moduna gecer, dolgu genisligini bulur', () => {
    expect(legacy.mode).toBe('fixed');
    expect(legacy.decimals).toBe(4);
    expect(legacy.pad).toBe(5);
  });
  it('nokta varsa plain moduna gecer', () => {
    expect(plain.mode).toBe('plain');
    expect(plain.decimals).toBe(6);
  });
});

describe('parseCell / formatCell', () => {
  it('ortuk ondaligi cozer', () => {
    expect(parseCell('-673154', legacy)).toBeCloseTo(-67.3154, 6);
    expect(parseCell('00000', legacy)).toBe(0);
  });
  it('fixed bicimde sifiri ve isareti dogru yazar', () => {
    expect(formatCell(0, legacy)).toBe('00000');
    expect(formatCell(-67.3154, legacy)).toBe('-673154');
    expect(formatCell(-0.0029, legacy)).toBe('-00029');
    expect(formatCell(16.8433, legacy)).toBe('168433');
  });
  it('negatif sifir uretmez', () => {
    expect(formatCell(-0.00001, legacy)).toBe('00000');
  });
  it('dolgudan uzun degeri kirpmaz', () => {
    expect(formatCell(133.7256, legacy)).toBe('1337256');
  });
  it('plain bicimde sabit ondalik yazar', () => {
    expect(formatCell(-67.3154, plain)).toBe('-67.315400');
  });
  it('parse->format turu tokeni korur', () => {
    for (const tok of ['00000', '-673154', '168433', '1337256', '-00029']) {
      expect(formatCell(parseCell(tok, legacy), legacy)).toBe(tok);
    }
  });
});
