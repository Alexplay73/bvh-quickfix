import type { BVHDoc, BVHNode } from './types';
import { detectCellFormat, formatCell, parseCell } from './format';

/**
 * Lossless BVH reader/writer.
 *
 * The file's hierarchy section, its MOTION header lines and every untouched
 * motion row are kept verbatim, so serializeBVH(parseBVH(x)) === x. Only rows
 * an op actually modified are re-rendered, and those are written in the
 * file's own number dialect (see format.ts).
 */
export function parseBVH(text: string): BVHDoc {
  const eol: '\r\n' | '\n' = text.includes('\r\n') ? '\r\n' : '\n';
  const tailEol = text.endsWith(eol);
  const lines = (tailEol ? text.slice(0, -eol.length) : text).split(eol);
  const warnings: string[] = [];

  const hi = lines.findIndex((l) => l.trim() === 'HIERARCHY');
  if (hi < 0) throw new Error('Invalid BVH: missing HIERARCHY');
  const mo = lines.findIndex((l, i) => i > hi && l.trim() === 'MOTION');
  if (mo < 0) throw new Error('Invalid BVH: missing MOTION');

  const globalsRaw = lines.slice(0, hi);
  const hierarchyRaw = lines.slice(hi, mo);
  const motionHeadRaw = lines.slice(mo, mo + 1);

  // --- Frames: / Frame Time: ---
  let frameTimeText = '0.041667';
  let declaredFrames: number | null = null;
  let dataStart = mo + 1;
  for (let i = mo + 1; i < Math.min(lines.length, mo + 5); i++) {
    const t = lines[i].trim();
    if (t.startsWith('Frames:')) {
      declaredFrames = parseInt(t.slice(7).trim(), 10) || null;
      motionHeadRaw.push(lines[i]);
      dataStart = i + 1;
    } else if (t.startsWith('Frame Time:')) {
      frameTimeText = t.slice(11).trim();
      motionHeadRaw.push(lines[i]);
      dataStart = i + 1;
    } else break;
  }

  // --- hierarchy ---
  const nodes: BVHNode[] = [];
  const stack: number[] = [];
  let totalChannels = 0;
  let pending: BVHNode | null = null;
  let inEndSite = false;

  for (const line of hierarchyRaw) {
    const t = line.trim();
    if (t.startsWith('ROOT ') || t.startsWith('JOINT ')) {
      const rawName = t.slice(t.indexOf(' ') + 1).trim();
      pending = {
        index: nodes.length,
        rawName,
        parentIndex: stack.length ? stack[stack.length - 1] : null,
        offsetText: ['0', '0', '0'],
        channels: [],
        channelBase: totalChannels,
        indent: line.slice(0, line.length - line.trimStart().length),
        isRoot: t.startsWith('ROOT '),
      };
      nodes.push(pending);
    } else if (t === 'End Site') {
      inEndSite = true;
    } else if (t.startsWith('OFFSET ') && pending && !inEndSite) {
      const p = t.split(/\s+/).slice(1, 4);
      pending.offsetText = [p[0] ?? '0', p[1] ?? '0', p[2] ?? '0'];
    } else if (t.startsWith('OFFSET ') && pending && inEndSite) {
      // The End Site offset is where the foot/toe tip actually is: the floor
      // has to be measured from it, not from the ankle joint.
      const p = t.split(/\s+/).slice(1, 4);
      pending.endSiteOffset = [p[0] ?? '0', p[1] ?? '0', p[2] ?? '0'];
    } else if (t.startsWith('CHANNELS ') && pending && !inEndSite) {
      const parts = t.split(/\s+/);
      const count = parseInt(parts[1], 10) || 0;
      const ch = parts.slice(2, 2 + count);
      pending.channels = ch;
      pending.channelBase = totalChannels;
      totalChannels += count;
    } else if (t === '{') {
      if (!inEndSite && pending) stack.push(pending.index);
    } else if (t === '}') {
      if (inEndSite) inEndSite = false;
      else stack.pop();
    }
  }

  // --- motion rows ---
  const rawRows = lines.slice(dataStart);
  const cells = rawRows.map((r) => (r.trim().length ? r.trim().split(/\s+/) : []));
  const sample = cells.flat().slice(0, 4096);
  const format = detectCellFormat(sample);
  format.eol = eol;

  // Legacy writers end every motion row with a space; re-rendered rows must too.
  // Take the most common prefix/epilogue so one hand-edited row cannot decide
  // the shape of every row the tool writes back.
  const bodyRows = rawRows.filter((r) => r.trim().length);
  const rowPrefix = mostCommon(bodyRows.map((r) => r.slice(0, r.length - r.trimStart().length)));
  const rowEpilogue = mostCommon(bodyRows.map((r) => r.slice(r.trimEnd().length)));

  const lineFrame: number[] = [];
  const framesArr: number[] = [];
  let frameCount = 0;
  let bad = false;
  cells.forEach((toks, i) => {
    if (toks.length === 0) {
      lineFrame.push(-1);
      return;
    }
    lineFrame.push(frameCount);
    if (toks.length !== totalChannels || toks.some((t) => Number.isNaN(parseCell(t, format)))) {
      bad = true;
      warnings.push(`Line ${dataStart + i + 1}: ${toks.length} tokens (expected ${totalChannels})`);
    }
    for (let c = 0; c < totalChannels; c++) {
      const v = toks[c] === undefined ? NaN : parseCell(toks[c], format);
      // a broken cell must not poison the whole buffer with NaN
      framesArr.push(Number.isFinite(v) ? v : 0);
    }
    frameCount++;
  });

  if (bad) warnings.push('File is malformed: opened read-only.');
  if (declaredFrames !== null && declaredFrames !== frameCount) {
    warnings.push(`Frames: header says ${declaredFrames} but there are ${frameCount} rows.`);
  }

  return {
    nodes,
    globalsRaw,
    hasGlobals: globalsRaw.some((l) => l.trim() === '[GLOBALS]'),
    hierarchyRaw,
    motionHeadRaw,
    frameTimeText,
    frames: Float64Array.from(framesArr),
    rawRows,
    lineFrame,
    dirty: new Array(rawRows.length).fill(false),
    frameCount,
    totalChannels,
    declaredFrames,
    format,
    editable: !bad,
    warnings,
    tailEol,
    rowEpilogue,
    rowPrefix,
  };
}

/** Most frequent string in a list; first value wins ties and empty lists. */
function mostCommon(values: string[]): string {
  if (values.length === 0) return '';
  const hist = new Map<string, number>();
  for (const v of values) hist.set(v, (hist.get(v) ?? 0) + 1);
  let best = values[0];
  let bestCount = -1;
  for (const [v, c] of hist) {
    if (c > bestCount) {
      best = v;
      bestCount = c;
    }
  }
  return best;
}

/**
 * Legacy writers strip the decimal point from Frame Time too (`0041667` is
 * 0.041667 s = 24 fps). Anything that already has a '.' is parsed normally.
 */
export function parseFrameTime(text: string): number {
  const t = text.trim();
  if (!t) return 1 / 24;
  if (t.includes('.')) {
    const v = parseFloat(t);
    return Number.isFinite(v) && v > 0 ? v : 1 / 24;
  }
  if (!/^\d+$/.test(t)) return 1 / 24;
  // '0.041667' with the point stripped is '0041667': the point goes back after
  // the first digit, not at the front.
  const v = parseFloat(`${t[0]}.${t.slice(1)}`);
  return Number.isFinite(v) && v > 0 ? v : 1 / 24;
}

/** Frames per second of a document, derived from its Frame Time line. */
export function frameRate(doc: BVHDoc): number {
  return 1 / parseFrameTime(doc.frameTimeText);
}

/** Render one frame row from the numeric buffer. */
export function renderRow(doc: BVHDoc, frame: number): string {
  const out: string[] = new Array(doc.totalChannels);
  const base = frame * doc.totalChannels;
  for (let c = 0; c < doc.totalChannels; c++) out[c] = formatCell(doc.frames[base + c], doc.format);
  return doc.rowPrefix + out.join(' ') + doc.rowEpilogue;
}

export function serializeBVH(doc: BVHDoc): string {
  const eol = doc.format.eol;
  // A stale Frames: line makes the viewer drop or duplicate rows; a save must
  // never leave a document that contradicts itself.
  if (doc.declaredFrames !== null && doc.declaredFrames !== doc.frameCount) {
    setDeclaredFrames(doc, doc.frameCount);
  }
  const rows: string[] = [];
  let nextFrame = 0;
  doc.rawRows.forEach((raw, i) => {
    const f = doc.lineFrame[i];
    if (f < 0) rows.push(raw);
    else if (doc.dirty[i] || f >= doc.frameCount) rows.push(renderRow(doc, f));
    else rows.push(raw);
    if (f >= 0) nextFrame = f + 1;
  });
  for (let f = nextFrame; f < doc.frameCount; f++) rows.push(renderRow(doc, f));

  const head = [...doc.globalsRaw, ...doc.hierarchyRaw, ...doc.motionHeadRaw, ...rows];
  return head.join(eol) + (doc.tailEol ? eol : '');
}

/** Deep copy that keeps the typed array and dirty flags independent. */
export function cloneDoc(doc: BVHDoc): BVHDoc {
  return {
    ...doc,
    nodes: doc.nodes.map((n) => ({ ...n, offsetText: [...n.offsetText] as [string, string, string], channels: [...n.channels] })),
    globalsRaw: [...doc.globalsRaw],
    hierarchyRaw: [...doc.hierarchyRaw],
    motionHeadRaw: [...doc.motionHeadRaw],
    frames: new Float64Array(doc.frames),
    rawRows: [...doc.rawRows],
    lineFrame: [...doc.lineFrame],
    dirty: [...doc.dirty],
    warnings: [...doc.warnings],
    rowPrefix: doc.rowPrefix,
    rowEpilogue: doc.rowEpilogue,
  };
}

export function getCell(doc: BVHDoc, frame: number, col: number): number {
  return doc.frames[frame * doc.totalChannels + col];
}

/** Write a cell and mark its row for re-rendering. */
export function setCell(doc: BVHDoc, frame: number, col: number, v: number): void {
  if (frame < 0 || frame >= doc.frameCount) return;
  doc.frames[frame * doc.totalChannels + col] = v;
  const li = doc.lineFrame.indexOf(frame);
  if (li >= 0) doc.dirty[li] = true;
  else doc.dirty.push(true);
}

/**
 * Rebuild the row bookkeeping after an op changed the frame count.
 * `indices[f]` is the old frame the new frame f came from, or -1 for a frame
 * whose row must be rendered from `frames`. Unchanged rows keep their exact
 * original text.
 */
export function rebuildRows(doc: BVHDoc, indices: number[]): void {
  const oldLineOf = new Map<number, number>();
  doc.lineFrame.forEach((f, li) => {
    if (f >= 0 && !oldLineOf.has(f)) oldLineOf.set(f, li);
  });
  const rawRows: string[] = [];
  const lineFrame: number[] = [];
  const dirty: boolean[] = [];
  indices.forEach((src, f) => {
    const li = src >= 0 ? oldLineOf.get(src) : undefined;
    rawRows.push(li !== undefined ? doc.rawRows[li] : '');
    lineFrame.push(f);
    dirty.push(li !== undefined ? doc.dirty[li] : true);
  });
  // Blank lines inside the motion block survive an op that reshapes the block;
  // they are re-emitted after the frames rather than dropped on the floor.
  doc.rawRows.forEach((raw, li) => {
    if (doc.lineFrame[li] < 0) {
      rawRows.push(raw);
      lineFrame.push(-1);
      dirty.push(false);
    }
  });
  doc.rawRows = rawRows;
  doc.lineFrame = lineFrame;
  doc.dirty = dirty;
  doc.frameCount = indices.length;
  setDeclaredFrames(doc, indices.length);
}

/** Rebuild the Frames: line after an op changed the frame count. */
export function setDeclaredFrames(doc: BVHDoc, n: number): void {
  const idx = doc.motionHeadRaw.findIndex((l) => l.trim().startsWith('Frames:'));
  const line = `Frames: ${n}`;
  if (idx >= 0) doc.motionHeadRaw[idx] = line;
  else doc.motionHeadRaw.push(line);
  doc.declaredFrames = n;
}

/** Rebuild the Frame Time: line (resample speed changes only this). */
export function setFrameTime(doc: BVHDoc, v: number): void {
  const idx = doc.motionHeadRaw.findIndex((l) => l.trim().startsWith('Frame Time:'));
  const text = String(Number(v.toFixed(6)));
  if (idx >= 0) doc.motionHeadRaw[idx] = `Frame Time: ${text}`;
  else doc.motionHeadRaw.push(`Frame Time: ${text}`);
  doc.frameTimeText = text;
}
