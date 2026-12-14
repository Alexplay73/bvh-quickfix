import { invoke } from '@tauri-apps/api/core';
import { open, save } from '@tauri-apps/plugin-dialog';
import { backupPath, isBvhPath } from './paths';

export interface Opened {
  path: string;
  text: string;
}

export async function openBvhDialog(): Promise<Opened | null> {
  const picked = await open({
    multiple: false,
    filters: [{ name: 'BVH', extensions: ['bvh'] }],
  });
  if (!picked || Array.isArray(picked)) return null;
  return readBvh(picked);
}

export async function readBvh(path: string): Promise<Opened> {
  return invoke<Opened>('read_bvh', { path });
}

export async function writeBvh(path: string, text: string): Promise<void> {
  await invoke('write_bvh', { path, text });
}

export async function saveDialog(defaultPath: string | null): Promise<string | null> {
  const picked = await save({
    defaultPath: defaultPath ?? 'animation.bvh',
    filters: [{ name: 'BVH', extensions: ['bvh'] }],
  });
  return picked ?? null;
}

export async function startupArg(): Promise<string | null> {
  return invoke<string | null>('startup_arg');
}

export async function loadRecents(): Promise<string[]> {
  return invoke<string[]>('load_recents');
}

export async function pushRecent(path: string): Promise<string[]> {
  return invoke<string[]>('push_recent', { path });
}

export { backupPath, isBvhPath };
