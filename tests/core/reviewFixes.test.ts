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

describe('dialect detection', () => {
  it('the longest token, not the first, decides the decimal count', () => {
    const fmt = detectCellFormat(['0.0', '0.123456', '0.25']);
    expect(fmt.mode).toBe('plain');
    expect(fmt.decimals).toBe(6);
  });

  it('pad is the writer minimum width; longer values overflow it', () => {
    const fmt = detectCellFormat(['00000', '00000', '1337256', '-673154']);
    expect(fmt.mode).toBe('fixed');
    expect(fmt.pad).toBe(5);
  });

  it('a non-numeric junk token does not break the format', () => {
    const fmt = detectCellFormat(['00000', 'abc', '--', '00000', '168433']);
    expect(fmt.pad).toBe(5);
  });

  it('an undecodable token yields NaN in fixed mode', () => {
    const fmt = { mode: 'fixed' as const, decimals: 4, pad: 5, eol: '\n' as const };
    expect(Number.isNaN(parseCell('abc', fmt))).toBe(true);
    expect(Number.isNaN(parseCell('', fmt))).toBe(true);
    expect(parseCell('00000', fmt)).toBe(0);
    expect(parseCell('-673154', fmt)).toBeCloseTo(-67.3154, 6);
  });

  it('wide values are not clipped, negative zero is not written', () => {
    const fmt = { mode: 'fixed' as const, decimals: 4, pad: 5, eol: '\n' as const };
    expect(formatCell(-1234.5678, fmt)).toBe('-12345678');
    expect(formatCell(-0.00001, fmt)).toBe('00000');
  });
});

describe('a malformed row opens the file read-only', () => {
  it('a non-numeric motion row sets editable=false', () => {
    const bad = real.replace(/prod/, 'x').split('\n');
    const rowIdx = bad.findIndex((l, i) => i > 10 && l.trim().split(/\s+/).length > 60);
    bad[rowIdx] = bad[rowIdx].split(/\s+/).map(() => 'abc').join(' ');
    const doc = parseBVH(bad.join('\n'));
    expect(doc.editable).toBe(false);
    expect(doc.warnings.join(' ')).toMatch(/malformed/i);
  });
});

describe('injectTPose follows the root channel order', () => {
  it('writes nothing to rotation when there is no position channel', () => {
    const doc = parseBVH(HEAD);
    const out = injectTPose(doc).doc;
    // no position channel at all: every cell of the new frame must stay 0
    for (let c = 0; c < doc.totalChannels; c++) expect(out.frames[c]).toBe(0);
  });

  it('writes to the right column when position channels exist', () => {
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

describe('mixed OFFSET dialect', () => {
  it('does not shrink a dotted offset by 10000x', () => {
    const doc = parseBVH(HEAD);
    const w = computeJointWorld(doc, 0);
    expect(w.get(0)![1]).toBeCloseTo(92.5, 6);
    expect(w.get(1)![1]).toBeCloseTo(72.5, 6);
  });
});

describe('the floor is computed from the sole', () => {
  it('End Site offsets count towards the bounds too', () => {
    const doc = parseBVH(HEAD);
    const b = computeStandingBounds(doc, 0);
    // ankle at y=72.5, foot tip 30 units below it
    expect(b.minY).toBeCloseTo(42.5, 6);
  });
});

describe('the Frames: header is repaired on save', () => {
  it('it is corrected when the declared count differs from the rows', () => {
    const doc = parseBVH(real.replace(/^Frames: 352$/m, 'Frames: 400'));
    expect(doc.frameCount).toBe(352);
    const text = serializeBVH(doc);
    expect(text).toMatch(/^Frames: 352$/m);
    expect(parseBVH(text).warnings.filter((w) => w.includes('Frames')).length).toBe(0);
  });

  it('a clean file is untouched', () => {
    expect(serializeBVH(parseBVH(real))).toBe(real);
  });
});

describe('limit preview and globals', () => {
  it('the preview count matches the real run', async () => {
    const { limitClamp, limitClampPreview } = await import('../../src/core/ops/limitClamp');
    const doc = parseBVH(real);
    const preview = limitClampPreview(doc);
    const applied = limitClamp(doc);
    const m = applied.report[0].match(/^(\d+) cells/);
    if (m) expect(Number(m[1])).toBe(preview.cells);
    else expect(preview.cells).toBe(0);
  });

  it('a priority name is accepted too', async () => {
    const { parsePriority } = await import('../../src/core/globals');
    expect(parsePriority('HIGHEST')).toBe(4);
    expect(parsePriority('4')).toBe(4);
    expect(parsePriority('MEDIUM')).toBe(1);
  });

  it('a blank line inside the motion block survives an op', async () => {
    const { appendPose } = await import('../../src/core/ops/appendPose');
    const lines = real.replace(/\n$/, '').split('\n');
    lines.splice(lines.length - 5, 0, '');
    const doc = parseBVH(lines.join('\n') + '\n');
    expect(doc.rawRows.filter((r) => r.trim() === '').length).toBe(1);
    const out = appendPose(doc, 'hold', 3).doc;
    expect(out.rawRows.filter((r) => r.trim() === '').length).toBe(1);
  });
});

describe('row prefix and epilogue are preserved', () => {
  it('a rewritten row keeps its trailing space', () => {
    const doc = parseBVH(real);
    expect(doc.rowEpilogue).toBe(' ');
    expect(doc.rowPrefix).toBe('');
    setCell(doc, 0, 0, 1);
    const row = serializeBVH(doc)
      .split('\n')
      .find((l) => l.startsWith('00000 00000 00000') && l.length > 60)!;
    expect(row.endsWith(' ')).toBe(true);
    expect(row).not.toMatch(/^\s/);
  });

  it('indentation is kept in an indented file', () => {
    const indented = real.replace(/^(?=\d)/gm, '  ');
    const doc = parseBVH(indented);
    expect(doc.rowPrefix).toBe('  ');
    setCell(doc, 0, 0, 1);
    const lines = serializeBVH(doc).split('\n');
    const firstMotion = lines.findIndex((l) => l.trim().startsWith('00000 00000 00000'));
    expect(lines[firstMotion].startsWith('  ')).toBe(true);
  });
});
