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

/**
 * Native OS drag-drop. On Windows the WebView swallows HTML5 `drop` events when
 * Tauri's drag-drop handler is enabled, and File.path does not exist in v2, so
 * this is the only path that actually fires.
 */
export async function onFileDrop(cb: (path: string) => void): Promise<() => void> {
  const { getCurrentWebview } = await import('@tauri-apps/api/webview');
  return getCurrentWebview().onDragDropEvent((event) => {
    const p = event.payload;
    if (p.type === 'drop' && p.paths.length > 0) {
      const first = p.paths.find((f) => isBvhPath(f)) ?? p.paths[0];
      cb(first);
    }
  });
}

/**
 * Intercept the window close so unsaved edits are never dropped silently.
 *
 * Two traps live here:
 * - `window.confirm` is unusable: WebView2 suppresses script dialogs inside
 *   Tauri, so it resolves to `false` and the window becomes impossible to close.
 * - The API closes the window itself via `destroy()`, which needs
 *   `core:window:allow-destroy` in the capability file. Without it the close is
 *   swallowed and the window just sits there.
 *
 * The question is asked in the app (not a native box) so the *safe* answer can
 * hold focus: Enter must never discard an edit.
 */
export async function onCloseGuard(
  isDirty: () => boolean,
  onDirtyClose: () => void
): Promise<void> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().onCloseRequested((event) => {
    if (!isDirty()) return;
    event.preventDefault();
    onDirtyClose();
  });
}

/** Close for real, after the user confirmed (or when nothing was dirty). */
export async function closeWindow(): Promise<void> {
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().destroy();
}

export { backupPath, isBvhPath };
