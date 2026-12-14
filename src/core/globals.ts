import type { BVHDoc } from './types';
import { cloneDoc } from './bvhDoc';

/** viewer: LLJoint::JointPriority, highest to lowest. */
export const PRIORITY_NAMES: Record<number, string> = {
  0: 'LOW',
  1: 'MEDIUM',
  2: 'HIGH',
  3: 'HIGHER',
  4: 'HIGHEST',
  5: 'ADDITIVE',
};

export interface Globals {
  priority: number;
  loop: { enabled: boolean; in: number; out: number };
  easeIn: number;
  easeOut: number;
  hand: number | null;
  emote: string | null;
}

/** loop in/out are fractions of the clip duration; 0..1 is what the loader
 *  itself uses for a bare `loop = true` (llbvhloader.cpp). */
export const DEFAULT_GLOBALS: Globals = {
  priority: 3,
  loop: { enabled: true, in: 0, out: 1 },
  easeIn: 0.3,
  easeOut: 0.3,
  hand: null,
  emote: null,
};

/**
 * Read the optional [GLOBALS] block. Syntax per llbvhloader.cpp: the block
 * precedes HIERARCHY and every key is `key = value`.
 */
/** `priority = HIGHEST` is legal in the loader too, not just a number. */
const PRIORITY_BY_NAME: Record<string, number> = {
  use_motion_priority: -1,
  low: 0,
  medium: 1,
  high: 2,
  higher: 3,
  highest: 4,
  additive: 5,
};

export function parsePriority(val: string): number {
  const n = parseInt(val, 10);
  if (!Number.isNaN(n)) return n;
  return PRIORITY_BY_NAME[val.trim().toLowerCase()] ?? 0;
}

export function parseGlobals(raw: string[]): Globals | null {
  const start = raw.findIndex((l) => l.trim() === '[GLOBALS]');
  if (start < 0) return null;
  const g: Globals = { ...DEFAULT_GLOBALS, loop: { enabled: false, in: 0, out: 1 } };
  for (const line of raw.slice(start + 1)) {
    const t = line.trim();
    if (!t || t.startsWith('#') || t.startsWith('[')) continue;
    const eq = t.indexOf('=');
    if (eq < 0) continue;
    const key = t.slice(0, eq).trim().toLowerCase();
    const val = t.slice(eq + 1).trim();
    if (key === 'priority') g.priority = parsePriority(val);
    else if (key === 'loop') {
      const parts = val.split(/\s+/);
      const inOut = parts.map(Number);
      if (parts.length >= 2 && !Number.isNaN(inOut[0]) && !Number.isNaN(inOut[1])) {
        g.loop = { enabled: true, in: inOut[0], out: inOut[1] };
      } else {
        g.loop = { enabled: val.toLowerCase() === 'true', in: 0, out: 1 };
      }
    } else if (key === 'easein') g.easeIn = parseFloat(val) || 0;
    else if (key === 'easeout') g.easeOut = parseFloat(val) || 0;
    else if (key === 'hand') g.hand = parseInt(val, 10);
    else if (key === 'emote') g.emote = val.replace(/^"|"$/g, '');
  }
  return g;
}

/**
 * Render the block. easeIn/easeOut MUST carry a second token: the loader reads
 * them with "sscanf(" %*s = %f %127s")" and rejects the file otherwise.
 */
export function renderGlobals(g: Globals): string[] {
  const out = ['[GLOBALS]', `priority = ${g.priority}`];
  out.push(g.loop.enabled ? `loop = ${g.loop.in} ${g.loop.out}` : 'loop = false');
  out.push(`easeIn = ${g.easeIn} in`);
  out.push(`easeOut = ${g.easeOut} out`);
  if (g.hand !== null) out.push(`hand = ${g.hand}`);
  if (g.emote) out.push(`emote = "${g.emote}"`);
  return out;
}

/** Replace (or insert) the [GLOBALS] block, leaving the rest of the file untouched. */
export function writeGlobals(doc: BVHDoc, g: Globals): { doc: BVHDoc; report: string[] } {
  const out = cloneDoc(doc);
  const block = renderGlobals(g);
  const start = out.globalsRaw.findIndex((l) => l.trim() === '[GLOBALS]');
  const keep = start < 0 ? out.globalsRaw : out.globalsRaw.slice(0, start);
  out.globalsRaw = [...keep, ...block];
  out.hasGlobals = true;
  return { doc: out, report: [`[GLOBALS] yazıldı: priority=${g.priority}`] };
}
