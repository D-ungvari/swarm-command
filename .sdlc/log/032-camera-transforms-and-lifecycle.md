# C06 camera transforms, scaling, and lifecycle

Started: 2026-10-04

## SPEC SOURCE
.sdlc/plans/swarm-command-revival-foundation.md#Task-C06

## DEV

### Step 1: Use elapsed-time camera motion with hover/focus gating
- Files: `src/Game.ts`, `src/input/CameraController.ts`
- Result: done
- Notes: Replaced the frame-based edge scroll with normalized elapsed-time edge and keyboard pan at 720 CSS px/second at zoom 1. Camera input begins only after an actual pointer-enter/move, requires document focus, suppresses touch-drag edge motion, and excludes HUD/minimap hit regions. Settings expose edge zone/speed, pan speed, wheel zoom speed, and HUD scale with fixed defaults.

### Step 2: Convert client coordinates through current canvas bounds
- Files: `src/Game.ts`, `src/input/CameraController.ts`
- Result: done
- Notes: InputProcessor and selection-system viewport consumers use a proxy that converts client CSS coordinates to logical viewport coordinates before world conversion. Game uses the same adapter for build placement, ability previews, minimap click/drag/hit tests, and HUD exclusion. Current bounds are read at each conversion and CSS scaling is compensated. Existing min/max zoom clamp remains active.

### Step 3: Cover camera lifecycle, resize, scale, and HUD behavior
- Files: `tests/integration/camera.test.ts`
- Result: done
- Notes: Nine camera integration cases cover startup, 30/60/144 Hz distance equality, focus, HUD exclusion, DPR 1/2, zoom 0.4/1/2, origin and dimension changes, Game-level minimap HUD conversion, settings clamps, and listener disposal.

### Step 4: Register and review the integration gate
- Files: `tests/integration/harness.ts`, `.sdlc/plans/COORDINATION.md`, `.sdlc/plans/swarm-command-revival.graph.json`, `.sdlc/plans/swarm-command-revival-foundation.md`
- Result: done
- Notes: Independent boundary review PASS added the harness to C06 shared/write files and appended C06 after C03 in the harness ownership chain. Camera test is now included by the roadmap integration command; see log 031.

## TEST
- Command: `npm run test:integration -- camera`
- Result: 7 files passed; 69 executable tests passed, 7 TODO. The aggregate integration gate correctly reports BLOCKED pending those declared cases, with no credit for them.
- Command: `npm test`
- Result: PASS (323 passed, 7 TODO; 27 files).
- Command: `npm run typecheck`
- Result: PASS.
- Command: `npm run build`
- Result: PASS; existing large-bundle advisory remains.
- Command: `npm run test:browser`
- Result: PASS (6/6 Chromium/Firefox).
- Command: `npm run test:known-failures`
- Result: PASS; no active exact reproductions and zero certification credit. Full content inventory remains blocked pending B02/B03.
- Command: `git diff --check`
- Result: PASS.

## VERIFY
- Type-check: PASS.
- Self-review findings: Camera tests initially were not part of the registered integration harness; boundary amendment was independently reviewed and committed with C06 evidence. Dimension-change and Game HUD/minimap assertions were added after review feedback.
- Independent review: PASS; follow-up PASS.
- Registry updates: C06 marked COMPLETE; C03 -> C06 serialization added for `tests/integration/harness.ts`. No component, enum, tick, or protocol allocation changed.
- Status: C06 COMPLETE. E05 is next dependency-ready task. B02 remains externally BLOCKED and continues to block B03/C05.
