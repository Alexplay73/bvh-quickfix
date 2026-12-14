import type { CellFormat } from './types';

/**
 * Recover the number dialect a BVH file was written with.
 *
 * Legacy SL tools (bvhacker, QAvimator) write fixed-width integers with an
 * implicit decimal point: '00000' is 0.0 and '-673154' is -67.3154 degrees.
 * Anything containing a '.' is a plain float file and is written back with
 * toFixed().
 */
export function detectCellFormat(tokens: string[]): CellFormat {
  const sample = tokens.filter((t) => t.length > 0);
  if (sample.some((t) => t.includes('.'))) {
    const first = sample.find((t) => t.includes('.')) as string;
    const decimals = first.split('.')[1]?.length ?? 6;
    return { mode: 'plain', decimals, pad: 0, eol: '\n' };
  }
  let pad = Infinity;
  for (const t of sample) {
    const digits = t.replace(/^[+-]/, '').length;
    if (digits < pad) pad = digits;
  }
  return { mode: 'fixed', decimals: 4, pad: pad === Infinity ? 5 : pad, eol: '\n' };
}

/** Token to number. */
export function parseCell(tok: string, fmt: CellFormat): number {
  if (fmt.mode === 'plain') return parseFloat(tok);
  const v = parseInt(tok, 10);
  if (Number.isNaN(v)) return 0;
  return v / 10 ** fmt.decimals;
}

/** Number to token, in the file's own dialect. Never emits negative zero. */
export function formatCell(v: number, fmt: CellFormat): string {
  if (fmt.mode === 'plain') {
    const s = v.toFixed(fmt.decimals);
    return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
  }
  const scaled = Math.round(Math.abs(v) * 10 ** fmt.decimals);
  if (scaled === 0) return '0'.padStart(fmt.pad, '0');
  const digits = String(scaled).padStart(fmt.pad, '0');
  return (v < 0 ? '-' : '') + digits;
}
