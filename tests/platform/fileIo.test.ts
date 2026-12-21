import { describe, it, expect } from 'vitest';
import { backupPath, recentKey, isBvhPath } from '../../src/platform/paths';

describe('backupPath', () => {
  it('appends .bak next to the file', () => {
    expect(backupPath('C:/anim/baba.bvh')).toBe('C:/anim/baba.bvh.bak');
  });
  it('does not change the extension', () => {
    expect(backupPath('D:/x/y.test.bvh')).toBe('D:/x/y.test.bvh.bak');
  });
});

describe('isBvhPath', () => {
  it('accepts the bvh extension in any letter case', () => {
    expect(isBvhPath('a.bvh')).toBe(true);
    expect(isBvhPath('A.BVH')).toBe(true);
    expect(isBvhPath('a.txt')).toBe(false);
  });
});

describe('recentKey', () => {
  it('normalises the path', () => {
    expect(recentKey('C:\\a\\b.bvh')).toBe('c:/a/b.bvh');
  });
});
