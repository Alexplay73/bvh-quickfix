# BVH QuickFix

A small desktop tool that repairs legacy Second Life BVH animations in place —
a modern replacement for bvhacker. One binary, double-click to run, and the file
is preserved **exactly** as it was. Runs on Windows and Linux (Tauri 2 + Rust +
React).

## Install

Packages are on the [Releases](../../releases) page:

| Platform | File |
| --- | --- |
| Windows 10/11 (x64) | `BVH QuickFix_<version>_x64-setup.exe` — NSIS, per-user install, no admin |
| Debian / Ubuntu (x64) | `bvh-quickfix_<version>_amd64.deb` |
| Fedora / RHEL (x64) | `bvh-quickfix-<version>-1.x86_64.rpm` |
| Other Linux (x64) | `bvh-quickfix_<version>_amd64.AppImage` — `chmod +x` and run |

Linux needs WebKitGTK 4.1 (present by default on Ubuntu 22.04+, Debian 12+ and
derivatives; `.deb` and `.rpm` pull it in as a dependency).

## What it does

- Opens a BVH, draws the skeleton, lets you pick a joint from the tree.
- Sliders write a delta to the selected joint's X/Y/Z rotation on **every frame**
  (bvhacker behaviour), with a "this frame only" option.
- `Clamp X/Y/Z`: writes 0 to that axis on every frame.
- `Clamp to limits`: pulls rotations into the anatomical range (only when pressed).
- `NoOffset`, `Centre` (feet on the floor), `!Zero` / `!Zero all`, `T-Pose`,
  `LoopFix`, `Trim`, `30fps`, `+10 frames`, `+loop`.
- `[GLOBALS]` block: priority, loop, easeIn/easeOut, hand, emote.
- Single-step undo, `.bvh.bak`, recent files, drag-and-drop.

## What it doesn't do

Convert to Bento (that is BentoForge), write keyframes or interpolation, produce
`.anim` files, or upload to SL.

## How it keeps your file intact

`serialize(parse(x)) === x`: hierarchy, channel order, number format (fixed
width, implicit decimal: `-673154` = −67.3154°) and line endings survive
untouched. An op rewrites only the cells it changes, in the file's own format.

## Development

Needs Node 20+, Rust 1.77+ (stable) and the Tauri 2 prerequisites.

```bash
npm install
npm test              # 117 tests
npm run tauri dev     # dev window
npm run tauri build   # bundles
```

- Windows output: `src-tauri/target/release/bvh-quickfix.exe`, installer at
  `src-tauri/target/release/bundle/nsis/BVH QuickFix_<version>_x64-setup.exe`
- Linux output (via `src-tauri/tauri.linux.conf.json`): `.deb`, `.AppImage` and
  `.rpm` under `src-tauri/target/release/bundle/`

Linux build prerequisites (Ubuntu 22.04):

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf libxdo-dev libssl-dev rpm
```

`.github/workflows/build.yml` builds both platforms: artifacts on every push and
pull request, and the same files are attached to a GitHub Release when a `v*`
tag is pushed.

## Keyboard

`Ctrl+O` open · `Ctrl+S` save · `Ctrl+Shift+S` save as · `Ctrl+Z` undo ·
`Space` play/pause

## Docs

- Design: `docs/superpowers/specs/2026-12-14-bvh-quickfix-design.md`
- Verifying in SL: `docs/TEST-SL.md`

## Licence

MIT — see `LICENSE`. bvhacker's code was not copied; its behaviour was
reimplemented.
