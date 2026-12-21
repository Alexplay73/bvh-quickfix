import { describe, it, expect } from 'vitest';
import { detectCellFormat, parseCell, formatCell } from '../../src/core/format';

const legacy = detectCellFormat(['00000', '-673154', '168433', '1337256']);
const plain = detectCellFormat(['0.000000', '-67.315400']);

describe('detectCellFormat', () => {
  it('switches to fixed mode without a dot and finds the pad width', () => {
    expect(legacy.mode).toBe('fixed');
    expect(legacy.decimals).toBe(4);
    expect(legacy.pad).toBe(5);
  });
  it('switches to plain mode when a dot is present', () => {
    expect(plain.mode).toBe('plain');
    expect(plain.decimals).toBe(6);
  });
});

describe('parseCell / formatCell', () => {
  it('decodes an implicit decimal', () => {
    expect(parseCell('-673154', legacy)).toBeCloseTo(-67.3154, 6);
    expect(parseCell('00000', legacy)).toBe(0);
  });
  it('writes zero and the sign correctly in fixed format', () => {
    expect(formatCell(0, legacy)).toBe('00000');
    expect(formatCell(-67.3154, legacy)).toBe('-673154');
    expect(formatCell(-0.0029, legacy)).toBe('-00029');
    expect(formatCell(16.8433, legacy)).toBe('168433');
  });
  it('never produces negative zero', () => {
    expect(formatCell(-0.00001, legacy)).toBe('00000');
  });
  it('does not clip a value longer than the pad', () => {
    expect(formatCell(133.7256, legacy)).toBe('1337256');
  });
  it('writes a fixed number of decimals in plain format', () => {
    expect(formatCell(-67.3154, plain)).toBe('-67.315400');
  });
  it('parse -> format round trip keeps the token', () => {
    for (const tok of ['00000', '-673154', '168433', '1337256', '-00029']) {
      expect(formatCell(parseCell(tok, legacy), legacy)).toBe(tok);
    }
  });
});
