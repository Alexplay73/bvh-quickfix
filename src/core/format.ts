import type { CellFormat } from './types';

/**
 * Recover the number dialect a BVH file was written with.
 *
 * Legacy SL tools (bvhacker, QAvimator) write fixed-width integers with an
 * implicit decimal point: '00000' is 0.0 and '-673154' is -67.3154 degrees.
 * Anything containing a '.' is a plain float file and is written back with
 * toFixed().
 */
const NUMERIC = /^[+-]?(\d+\.?\d*|\.\d+)$/;

/**
 * Most common value in a sample, so a single odd cell (a hand-edited row, a
 * stray token) cannot re-scale the whole file. Ties go to the wider value:
 * losing digits is worse than padding.
 */
function pickMostCommon(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const hist = new Map<number, number>();
  for (const v of values) hist.set(v, (hist.get(v) ?? 0) + 1);
  let best = fallback;
  let bestCount = -1;
  for (const [v, c] of hist) {
    if (c > bestCount || (c === bestCount && v > best)) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

export function detectCellFormat(tokens: string[]): CellFormat {
  const sample = tokens.filter((t) => t.length > 0 && NUMERIC.test(t));
  const plain = sample.filter((t) => t.includes('.'));
  if (plain.length > 0 && plain.length * 2 >= sample.length) {
    const decimals = pickMostCommon(
      plain.map((t) => (t.split('.')[1] ?? '').length),
      6
    );
    return { mode: 'plain', decimals: Math.min(Math.max(decimals, 1), 9), pad: 0, eol: '\n' };
  }
  const widths = sample.filter((t) => !t.includes('.')).map((t) => t.replace(/^[+-]/, '').length);
  // Legacy writers pad to a *minimum* width and let longer values run over, so
  // the pad is the shortest width a real cell uses. Sub-3-character tokens are
  // hand edits ('0', '-'), not writer output, and would re-scale every row the
  // tool rewrites.
  const real = widths.filter((w) => w >= 3);
  const pad = real.length ? Math.min(...real) : 5;
  return { mode: 'fixed', decimals: 4, pad, eol: '\n' };
}

/** Token to number. Unparseable tokens are NaN, never a silent 0. */
export function parseCell(tok: string, fmt: CellFormat): number {
  if (tok.includes('.')) return parseFloat(tok);
  if (!/^[+-]?\d+$/.test(tok)) return NaN;
  const v = parseInt(tok, 10);
  if (fmt.mode === 'plain') return v;
  return v / 10 ** fmt.decimals;
}

/**
 * Hierarchy OFFSETs follow their own dialect: a fixed-pad file writes them
 * zero-padded too, but plain BVH files mix '0' with '92.5' in the same vector,
 * so each token decides for itself.
 */
export function parseScalar(tok: string, fmt: CellFormat): number {
  const t = tok.trim();
  if (!t) return 0;
  if (t.includes('.')) return parseFloat(t);
  // A token shorter than the dialect's pad was not written by the fixed-width
  // writer: '92.5' or '0' inside a fixed file means exactly that number.
  if (fmt.mode === 'fixed' && t.replace(/^[+-]/, '').length >= fmt.pad) {
    const v = parseCell(t, fmt);
    if (!Number.isNaN(v)) return v;
  }
  const v = parseFloat(t);
  return Number.isNaN(v) ? 0 : v;
}

/** Number to token, in the file's own dialect. Never emits negative zero. */
export function formatCell(v: number, fmt: CellFormat): string {
  const val = Number.isFinite(v) ? v : 0;
  if (fmt.mode === 'plain') {
    const s = val.toFixed(fmt.decimals);
    return /^-0\.?0*$/.test(s) ? s.slice(1) : s;
  }
  const scaled = Math.round(Math.abs(val) * 10 ** fmt.decimals);
  if (scaled === 0) return '0'.padStart(fmt.pad, '0');
  const digits = String(scaled).padStart(fmt.pad, '0');
  return (val < 0 ? '-' : '') + digits;
}
