import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';
import { parseGlobals, writeGlobals, PRIORITY_NAMES } from '../../src/core/globals';

const legacy = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('parseGlobals', () => {
  it('returns null when the block is missing', () => {
    expect(parseGlobals(parseBVH(legacy).globalsRaw)).toBeNull();
  });
  it('reads priority, loop and two-token ease lines', () => {
    const raw = ['[GLOBALS]', 'priority = 4', 'loop = 1.0 1.0', 'easeIn = 0.3 in', 'easeOut = 0.25 out', 'hand = 1', 'emote = "dance"'];
    const g = parseGlobals(raw)!;
    expect(g.priority).toBe(4);
    expect(g.loop).toEqual({ enabled: true, in: 1.0, out: 1.0 });
    expect(g.easeIn).toBe(0.3);
    expect(g.easeOut).toBe(0.25);
    expect(g.hand).toBe(1);
    expect(g.emote).toBe('dance');
  });
  it('reads loop = false', () => {
    expect(parseGlobals(['[GLOBALS]', 'loop = false'])!.loop.enabled).toBe(false);
  });
});

describe('writeGlobals', () => {
  const base = { priority: 4, loop: { enabled: true, in: 1, out: 1 }, easeIn: 0.3, easeOut: 0.3, hand: 1, emote: null };

  it('prepends the block before HIERARCHY when missing', () => {
    const text = serializeBVH(writeGlobals(parseBVH(legacy), base).doc);
    expect(text.indexOf('[GLOBALS]')).toBe(0);
    expect(text).toContain('priority = 4');
    expect(text.indexOf('HIERARCHY')).toBeGreaterThan(text.indexOf('[GLOBALS]'));
  });
  it('always writes ease lines with two tokens', () => {
    const text = serializeBVH(writeGlobals(parseBVH(legacy), { ...base, priority: 2, loop: { enabled: false, in: 1, out: 1 }, hand: null }).doc);
    expect(text).toMatch(/^easeIn = 0\.3 in$/m);
    expect(text).toMatch(/^easeOut = 0\.3 out$/m);
    expect(text).toMatch(/^loop = false$/m);
  });
  it('motion and hierarchy stay byte-identical', () => {
    const doc = parseBVH(legacy);
    const out = writeGlobals(doc, { ...base, priority: 3, hand: null }).doc;
    const a = serializeBVH(doc).split('HIERARCHY')[1];
    const b = serializeBVH(out).split('HIERARCHY')[1];
    expect(b).toBe(a);
  });
  it('rewriting an existing block does not duplicate it', () => {
    const once = writeGlobals(parseBVH(legacy), base).doc;
    const twice = writeGlobals(once, { ...base, priority: 1 }).doc;
    const text = serializeBVH(twice);
    expect(text.match(/\[GLOBALS\]/g)!.length).toBe(1);
    expect(text).toContain('priority = 1');
    expect(text).not.toContain('priority = 4');
  });
  it('priority names follow the viewer order', () => {
    expect(PRIORITY_NAMES[0]).toBe('LOW');
    expect(PRIORITY_NAMES[4]).toBe('HIGHEST');
    expect(PRIORITY_NAMES[5]).toBe('ADDITIVE');
  });
});
