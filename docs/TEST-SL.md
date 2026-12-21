# Verifying in Second Life

The tool never uploads to SL; verification is done through the viewer's own BVH
import dialog.

## Checklist

1. Open `baba.bvh` → `30fps` → `+10 frames` → Globals: priority 3 → Save.
2. Pick the file in the SL upload dialog and confirm the **Priority** field
   reads 3 (the `[GLOBALS]` block in the file overrides the dialog).
3. Play the motion: is there movement, does the seam hold, are the feet on the
   floor.
4. For `animation.bvh`: open → Save without applying any op → the file must stay
   byte-identical (`cmp original new`).

## Known limits

- `limitClamp` ranges are calibrated for the Bento skeleton; on a legacy file it
  can rewrite 2470 cells. Read the on-screen report before applying.
- SL clamps the root position to ±5 m; the tool shows this as a warning.

## Measured results (2026-12-14)

| Measurement | Value |
|---|---|
| exe size | 3.46 MB |
| NSIS installer | 1.29 MB |
| Cold start (until the window appears, median of 3 runs) | **74 ms** |
| Tests | 117 (16 files), all passing |
| `animation.bvh` round (no op → save) | byte-identical |

Visual check: with the T-pose sample the viewport draws a human skeleton
correctly (arms horizontal, legs down), and the bottom line shows 24.0 fps.

Not done yet: a real upload in the SL viewer (the user will do it; the checklist
is above).

## Fixes after the independent review (2026-12-14)

A separate review found 4 critical bugs; all are fixed and covered by regression
tests:

1. **Undo only restored the frame buffer** → after an op that changed the row
   count, Ctrl+Z left `Frames:` and the row bookkeeping in their post-op state
   and the save wrote `NaN` cells. The whole document is snapshotted now.
2. **The decimal count came from the first dotted token** → in a file whose
   first frame was written as `0.0`, untouched cells of a rewritten row were
   clipped to 1 decimal too.
3. **`pad` came from the shortest token in the sample and `parseCell` swallowed
   NaN as 0** → a malformed row opened as "editable" and was written back as
   zeros.
4. **`injectTPose` wrote the root Y into the first motion column** → when the
   root carried no position channel the value landed in a rotation.

Also fixed: `OFFSET` tokens were decoded with the motion dialect (the skeleton
collapsed in mixed files), `centreFloor` dropped the ankle to the floor (the sole
sank ~20 units), the `Frames:` header was not repaired on save, drag-and-drop
never fired on Windows, `limitClamp` rewrote 2470 cells without a preview, and a
dirty document closed without asking. Test count is 117.

## Install (per user)

`BVH QuickFix_0.1.0_x64-setup.exe` installed silently (`/S`), exit 0:

| | |
|---|---|
| Install location | `%LOCALAPPDATA%\BVH QuickFix\` (per user, no admin needed) |
| exe | `bvh-quickfix.exe`, 3,471,360 bytes |
| Uninstaller | `uninstall.exe`, listed in Control Panel as "BVH QuickFix 0.1.0 / emrah" |
| Shortcuts | Desktop + Start menu, both pointing at the installed exe |
| Cold start of the installed exe | 269 ms (first run, including antivirus scan) |

Pointing the shortcuts at the installed copy rather than `target\release` matters:
`cargo clean` no longer breaks them.

## Close behaviour (fixed)

Reported: pressing the X did not close the window. Two separate bugs were stacked:

1. **`onCloseRequested` closes the window itself** (`destroy()`), but
   `core:window:allow-destroy` was missing from `capabilities/default.json`.
   Every close request was swallowed silently — even for a clean file.
   (In Tauri v2, a window with a close listener no longer closes itself; JS is
   responsible for closing it.)
2. The prompt used `window.confirm`, which WebView2 suppresses inside Tauri, so
   it always returned `false` → `preventDefault()` → stuck.

Now: the prompt is an in-app modal, focus sits on **Cancel** (Enter never
discards an edit), and "Close without saving" is explicitly red. The native
dialog is gone.

Four verified paths (UI Automation, against the installed exe):

| State | Result |
|---|---|
| clean file + X | window closes |
| edits pending + X | modal appears, window stays open |
| modal → Cancel | modal closes; the edit and Undo survive |
| modal → Close without saving | window closes |
