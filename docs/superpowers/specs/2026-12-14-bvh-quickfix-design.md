# BVH QuickFix — Design (v1)

Date: 2026-12-14 · Status: approved

## Why

bvhacker is an MFC/OpenGL tool that died in 2020: a bone table baked in for 22
legacy joints, Windows-only, GPL, 2006 offsets inside `SLify()`. It still has a
place in the workflow because it is **fast**: open a BVH, press three buttons,
save.

Verified on real legacy animations: **old animations work without being converted
to Bento; the Bento difference shows up only in fingers and facial
expressions.** That single fact shapes the tool: it edits in place while
**preserving** the file's skeleton, channel order and unit scale — it does not
convert to the Bento model and write back. (BentoForge's `parseBVH` does the
opposite: renames everything to `m*`, inserts `mSpine1..4`, reorders the root
channels.)

The goal is fixing old animations without fuss: priority settings, axis clamps,
a trailing hold pose.

## Target

A single double-clickable `.exe` (Tauri v2 + Rust shell + WebView2). Cold start
< 1 s. Works on the raw BVH document: skeleton, channel order, number format and
unit scale are preserved. No conversion to Bento names — BentoForge does that.
Offline; no account, licence or telemetry. Licence: new code; bvhacker behaviour
is **reimplemented**, its code is not copied.

## Non-goals (v1)

Keyframe authoring, A→B interpolation, a timeline editor, finger/face UI, `.anim`
output, SL upload, Bento conversion, batch conversion, mesh/skinning,
marketplace/credits.

## Anti-goals

- Silently writing a working legacy file back with different names, a different
  channel order or a different unit scale.
- An op that corrupts the file and cannot be undone.
- Asking for a browser/deploy/server on startup.

## Approach

**Tauri v2 shell + pure TypeScript engine (chosen).** Rust `.exe`, React + Vite
UI, three.js viewport. The engine has no React dependency and is tested with
Vitest. **Carried over** from BentoForge: `mathCoords.ts`, `jointLimits.ts`,
alias tables (`BVH_ALIAS_TO_SL`, `SL_TO_CLASSIC_BVH_NAME`). **Newly written**:
the raw BVH document model and the ops.

Rejected: pure Rust + egui/wgpu (100 ms startup but the whole engine rewritten in
Rust → 4–6× the work); Electron (150 MB, 1+ s startup, the opposite of the goal).

```
~/bvh-quickfix (this repo)
  src-tauri/        Rust shell: window, fs, drag&drop, recent files
  src/core/         PURE TS, no React, tested
    bvhDoc.ts       raw document model: parse / serialize / clone
    globals.ts      read/write the [GLOBALS] block
    channels.ts     channel indexing (name → motion column)
    bones.ts        name resolution + readable grouping
    ops/            each op: (doc, params) => { doc, report }
  src/ui/           React: BoneTree, Viewport, Inspector, GlobalsPanel, Toolbar
  src/state/        zustand store + single-step undo
  tests/            Vitest: round-trip + a golden file per op
```

### Document model

```ts
interface BVHNode { rawName: string; parent: number | null;
                    offsetText: [string, string, string];   // raw tokens
                    channels: string[]; channelBase: number; }
interface BVHDoc   { nodes: BVHNode[]; globals: string[]; frameTimeText: string;
                     frames: Float64Array; frameCount: number; totalChannels: number;
                     format: CellFormat; editable: boolean; }
interface CellFormat { pad: number; decimals: number; zeroPad: boolean; eol: string; }
```

**Acceptance gate: `serialize(parse(x)) === x`.** Legacy SL files write
zero-padded fixed width (`00000`, `-673154`, `Frame Time: 0041667`, tab indent,
LF), so offsets and format are kept as raw text. When an op changes a cell, the
value is written in the file's own format (same padding, decimals, sign);
**only those cells** change and every other byte stays identical — tested
separately.

A file that cannot be parsed (malformed motion row, missing token) opens
**read-only**: the warning is visible, editing and saving are off.

### SL globals (the `[GLOBALS]` block)

Legacy files do not carry this block; priority/loop/ease come from the upload
dialog. So the tool can write it, the syntax was checked against the viewer
source (`llbvhloader.cpp`) — the block comes **before** `HIERARCHY`:

```
[GLOBALS]
priority = 4
loop = 1.0 1.0
easeIn = 0.3 in
easeOut = 0.3 out
hand = 1
emote = "dance"
```

Traps found in the source:

- `easeIn`/`easeOut` need **two tokens** (`sscanf " %*s = %f %127s"`); a single
  value makes the parser **reject** the file with `E_ST_NO_XLT_EASEIN`. The
  second word is read and ignored, but it is mandatory.
- `loop = 1.0 1.0` (in/out points) or `loop = true/false`.
- `priority`: the viewer uses `LOW=0, MEDIUM=1, HIGH=2, HIGHER=3, HIGHEST=4`;
  higher values are additive. The UI offers 0–4 by name and keeps additive
  separate and labelled.
- Per-joint priority = global + name-based modifier (`llbvhloader.cpp:1048`);
  a BVH cannot carry the modifier — the tool does not promise it.

### Ops

`op(doc, params) -> { doc, report }`, all pure. Undo: the affected cell range
from before the op is stored; single step.

| Op | What it does |
|---|---|
| `clampAxis` | **bvhacker's Clamp X/Y/Z** (`ZeroOutChannel`): writes 0 to the selected joint's rotation on that axis **on every frame**. The channel is found by **name** from the file's `CHANNELS` order — bvhacker switched on channel order, name indexing survives any order. |
| `limitClamp` | Anatomical limits: `jointLimits` ranges are read through the legacy-name → SL-name alias, overflows are pulled back into range. **Only when the user presses it**; never automatic on import/export. Report: how many cells, which joint. The slider also shows the limit and warns on overflow. |
| `sliderDelta` | A delta on the selected joint's X/Y/Z → the **same delta on every frame** (bvhacker `MotionDataAdd` semantics). A "this frame only" checkbox. |
| `appendPose` | Appends frames at the end: holds the last pose for N frames, or copies frame 1's pose. `Frames:` is updated. |
| `noOffset` | Pulls the root position's first-frame value to 0 (double offset = double size). |
| `centreFloor` | Foot bbox from the rest pose: X/Z centre, Y to the floor. |
| `frame1Zero` | Zeroes the selected joint's rotation on frame 1 → SL frees that bone (neck by default). |
| `frame1NonZero` | Nudges rotations that are exactly 0 on frame 1 to a small value. Runs **before** T-Pose. |
| `injectTPose` | Writes a reference stance into frame 1 (a new row); `removeTPose` takes it back. |
| `loopFix` | Aligns the first/last N frames channel by channel (rotation first, then position). For looping clips. |
| `trim` | Deletes rows outside the range, updates `Frames:`. |
| `resample` | `frameTime` scaling and/or row decimation (for 6 fps files). |

There is **no** `mirror`, `smooth` (LPFilter), `SLify/ReSizeJoints` (2006 offset
writing) or Bento name rewriting.

Extra warning (viewer source): the root position is clamped to ±5 m (SL-318,
`llbvhloader.cpp:1454`). After `centreFloor` or a slider move, any cell over that
limit is reported.

### UI

One window, three panes. Left: joint tree (animated joints marked, search);
centre: three.js viewport (`LineSegments` + `Points`, floor grid, play/pause);
right: X/Y/Z sliders for the selected joint + `Clamp X/Y/Z` + `Limit`, below it
the globals panel (priority / loop / easeIn / easeOut / hand / emote). A button
strip on top:

`NoOffset · Centre · !Zero · T-Pose · LoopFix · Trim · Resample · Append · Save`

Ctrl+S, drag-and-drop, recent files (10). Without WebGL the app does not go
blank: a warning shows and the tree and panels keep working (the
`fix(viewport)` lesson from BentoForge).

### Units

`units.ts` only detects and **reports** (cm / inch / metre estimated from the
root offset height, e.g. "assuming 1 unit = 1 cm for Centre & Floor"). No
automatic scaling; the user picks the scale, stored per file.

### File safety

`<name>.bvh.bak` on the first write; Save As by default; a prompt when closing a
dirty document; single-step undo; `rawName` is the single source of truth (no op
renames anything on its own, and an unresolvable name stays editable as an
"unknown joint").

## Verification

1. `serialize(parse(f)) === f`: `animation.bvh` (22 joints / 352 frames /
   24 fps), `baba.bvh` (22 joints / 6 fps), a Mixamo BVH, a Bento fingered BVH.
2. Post-op diff test: only the target channel's cells change.
3. A golden file per op.
4. Real test in SL: `baba.bvh` → Append + priority → upload → the motion plays.
5. Release-build cold start measurement; installer with the WebView2 bootstrapper.

## Left to the implementer

Tauri config, single instance, window memory, shortcuts; `loopFix` blend frame
count and `appendPose` default N; storing the test fixtures; WebView2 evergreen
vs fixed-version strategy for offline install.
