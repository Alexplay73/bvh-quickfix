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

  it('load belgeyi ve yolu kurar', () => {
    expect(useDocStore.getState().path).toBe('C:/tmp/test.bvh');
    expect(useDocStore.getState().dirty).toBe(false);
    expect(useDocStore.getState().doc!.frameCount).toBe(352);
  });

  it('apply sonucu belgeye yazar ve raporu saklar', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    expect(useDocStore.getState().lastReport.join(' ')).toMatch(/hip/);
    expect(useDocStore.getState().dirty).toBe(true);
  });

  it('undo tek adimda geri alir, byte-identik doner', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(text);
    expect(useDocStore.getState().dirty).toBe(false);
  });

  it('undo yigini bossa hicbir sey yapmaz', () => {
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(text);
  });

  it('salt-okunur belgede apply reddedilir', () => {
    const broken = parseBVH(text.replace('\n00000 00000 00000 -673154', '\n1 2 3'));
    useDocStore.getState().loadDoc(broken, 'C:/tmp/broken.bvh');
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'X'));
    expect(useDocStore.getState().lastReport.join(' ')).toMatch(/salt-okunur/i);
  });

  it('satir sayisini degistiren op de tam geri alinir', async () => {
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

  it('kaydedilen metin NaN token icermez', async () => {
    const { appendPose } = await import('../../src/core/ops/appendPose');
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'X'));
    useDocStore.getState().apply((d) => appendPose(d, 'hold', 10));
    useDocStore.getState().undo();
    const out = useDocStore.getState().text();
    expect(out).not.toMatch(/NaN/i);
  });

  it('ikinci apply tek adimlik gecmisi korur (yalniz son op geri alinir)', () => {
    const st = useDocStore.getState();
    st.apply((d) => clampAxis(d, 0, 'X'));
    const afterFirst = serializeBVH(useDocStore.getState().doc!);
    useDocStore.getState().apply((d) => clampAxis(d, 0, 'Y'));
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc!)).toBe(afterFirst);
  });
});
