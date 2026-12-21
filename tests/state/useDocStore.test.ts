import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { useDocStore } from '../../src/state/useDocStore';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';
import { clampAxis } from '../../src/core/ops/clampAxis';

const text = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('useDocStore', () => {
  beforeEach(() => {
    useDocStore.getState().load(text, 'C:/tmp/test.bvh');
  });

  it('load sets the document and the path', () => {
    expect(useDocStore.getState().path).toBe('C:/tmp/test.bvh');
    expect(useDocStore.getState().dirty).toBe(false);
    expect(useDocStore.getState().doc!.frameCount).toBe(352);
  });

  it('apply writes the result to the document and keeps the report', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    expect(useDocStore.getState().lastReport.join(' ')).toMatch(/hip/);
    expect(useDocStore.getState().dirty).toBe(true);
  });

  it('undo reverts one step and returns byte-identical text', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(text);
    expect(useDocStore.getState().dirty).toBe(false);
  });

  it('undo does nothing when the stack is empty', () => {
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(text);
  });

  it('apply is refused on a read-only document', () => {
    const broken = parseBVH(text.replace('\n00000 00000 00000 -673154', '\n1 2 3'));
    useDocStore.getState().loadDoc(broken, 'C:/tmp/broken.bvh');
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'X'));
    expect(useDocStore.getState().lastReport.join(' ')).toMatch(/read-only/i);
  });

  it('an op that changes the row count is fully undone too', async () => {
    const { appendPose } = await import('../../src/core/ops/appendPose');
    const { trim } = await import('../../src/core/ops/trim');
    const { injectTPose } = await import('../../src/core/ops/frame1');
    for (const op of [
      (d: Parameters<typeof appendPose>[0]) => appendPose(d, 'hold', 10),
      (d: Parameters<typeof appendPose>[0]) => trim(d, 10, 109),
      (d: Parameters<typeof appendPose>[0]) => injectTPose(d),
    ]) {
      useDocStore.getState().load(text, 'C:/tmp/test.bvh');
      useDocStore.getState().apply((d) => clampAxis(d, 0, 'X'));
      const afterFirst = useDocStore.getState().text();
      useDocStore.getState().apply(op);
      expect(useDocStore.getState().doc!.frameCount).not.toBe(352);
      useDocStore.getState().undo();
      expect(useDocStore.getState().doc!.frameCount).toBe(352);
      // undo must restore the document as it was *before the last op*, not just
      // a frame buffer: rows, lineFrame and the Frames: line all have to agree.
      expect(useDocStore.getState().text()).toBe(afterFirst);
    }
  });

  it('the saved text contains no NaN token', async () => {
    const { appendPose } = await import('../../src/core/ops/appendPose');
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'X'));
    useDocStore.getState().apply((d) => appendPose(d, 'hold', 10));
    useDocStore.getState().undo();
    const out = useDocStore.getState().text();
    expect(out).not.toMatch(/NaN/i);
  });

  it('a second apply keeps a one-step history (only the last op is undone)', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    const afterFirst = serializeBVH(useDocStore.getState().doc!);
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'Y'));
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(afterFirst);
  });
});
