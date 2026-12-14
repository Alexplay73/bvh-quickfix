import { describe, it, expect } from 'vitest';
import { backupPath, recentKey, isBvhPath } from '../../src/platform/paths';

describe('backupPath', () => {
  it('yanyana .bak ekler', () => {
    expect(backupPath('C:/anim/baba.bvh')).toBe('C:/anim/baba.bvh.bak');
  });
  it('uzantiyi degistirmez', () => {
    expect(backupPath('D:/x/y.test.bvh')).toBe('D:/x/y.test.bvh.bak');
  });
});

describe('isBvhPath', () => {
  it('bvh uzantısını her harf durumunda kabul eder', () => {
    expect(isBvhPath('a.bvh')).toBe(true);
    expect(isBvhPath('A.BVH')).toBe(true);
    expect(isBvhPath('a.txt')).toBe(false);
  });
});

describe('recentKey', () => {
  it('yolu normalize eder', () => {
    expect(recentKey('C:\\a\\b.bvh')).toBe('c:/a/b.bvh');
  });
});
