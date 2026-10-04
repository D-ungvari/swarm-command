# C04c player entrypoints and feedback

Started: 2026-10-04

## SPEC SOURCE
.sdlc/plans/swarm-command-revival-foundation.md#Task-C04

## DEV

### Step 1: Route player economy entrypoints through the gateway
- Files: `src/Game.ts`, `src/input/InputProcessor.ts`
- Result: done
- Notes: Production, research, add-on, building upgrade, build placement, morph, and direct ability callbacks now enqueue canonical commands. Production captures ordered same-type selected producer candidates so separate same-frame clicks can fall through to another producer during tick execution. Build placement no longer spends resources, spawns buildings, or assigns worker state in Game callbacks. Zerg Simulation now receives the final resource table after faction setup.

### Step 2: Route minimap actions through the shared command path
- Files: `src/Game.ts`, `src/input/InputProcessor.ts`, `src/rendering/MinimapRenderer.ts`
- Result: done
- Notes: Minimap right-click now emits Move or the active targeting action, captures issue-time selection, and respects modal/build modes. Hit testing follows the rendered 200 CSS-pixel minimap bounds.

### Step 3: Surface provisional and authoritative feedback
- Files: `src/Game.ts`
- Result: done
- Notes: Accepted economy commands show provisional queued feedback; final tick outcomes show typed success or rejection feedback. Successful construction retains its build sound.

### Step 4: Add entrypoint regressions and independent review
- Files: `tests/integration/economy-entrypoints.test.ts`
- Result: done
- Notes: Added regressions for minimap selection snapshots and targeting, build placement actor/world-coordinate capture and pointer cleanup, two pre-tick production clicks with tied near-full queues, and provisional/final outcomes. Independent C04c review initially requested feedback/evidence, then found the producer race; both findings were resolved and follow-up review PASSed.

## TEST
- Command: `npm run test:integration -- economy-entrypoints`
- Result: PASS for executable cases; 60 passed across selected integration files and 7 declared TODO cases remain BLOCKED without qualification credit.
- Command: `npm test`
- Result: PASS (314 passed, 7 TODO; 26 files).
- Command: `npm run typecheck`
- Result: PASS.
- Command: `npm run build`
- Result: PASS; existing advisory for the 819 kB main JavaScript chunk.
- Command: `npm run test:browser`
- Result: PASS (6/6 Chromium/Firefox). A concurrent build/browser attempt raced on `dist`; the sequential rerun against the completed build passed.
- Command: `npm run test:known-failures`
- Result: PASS; no active exact reproductions and zero certification credit. Content inventory remains blocked pending B02/B03.
- Command: `git diff --check`
- Result: PASS.

## VERIFY
- Type-check: PASS.
- Self-review findings: Initial callbacks selected only one producer, creating a same-frame near-full queue race; addressed by ordered candidate snapshots and a two-command tick regression.
- Independent review: PASS after two review rounds.
- Registry updates: Marked C04 COMPLETE in the machine-readable graph; no component, command ID, tick, constant, or protocol allocation changes.
- Status: C04c and C04 COMPLETE. C06 is the next dependency-ready task. B02 remains externally BLOCKED, holding B03 and C05.
