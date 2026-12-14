/** Pure path helpers, kept free of Tauri imports so tests can run in node. */

export const MAX_RECENT = 10;

/** Sidecar backup name: written once, before the first overwrite. */
export function backupPath(path: string): string {
  return `${path}.bak`;
}

export function isBvhPath(path: string): boolean {
  return /\.bvh$/i.test(path);
}

/** Case- and separator-insensitive key for the recents list. */
export function recentKey(path: string): string {
  return path.replace(/\\/g, '/').toLowerCase();
}
