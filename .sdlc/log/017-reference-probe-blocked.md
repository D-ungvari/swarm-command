# 017 — SC2 reference probe

Date: 2026-10-04
Task: B02
Status: BLOCKED_EXTERNAL

## Delivered

- Added read-only local discovery through `SC2_PATH`, `SC2_PATHS`, standard Windows install directories, and Blizzard install registry keys.
- Added executable and `.build.info` SHA-256 reporting; when a client is already running, the probe sends only SC2 API RequestPing over the local WebSocket and reads game version, base build, data build, and data version.
- Added strict patch and hotfix-identity assessment. A 5.0.15 patch label alone cannot certify the published hotfix; the expected base/data identity stays unset until verified from an authorized exact reference.
- Added `reference:probe` diagnostic routing that runs while B02 is pending or blocked. Reference qualification remains blocked until B02/B03 are complete.
- Recorded the official Faster simulation conversion as 22.4 game loops per second and the source protocol reference. The exact upstream protocol commit still needs to be frozen.

## Validation and blocker

- `npm run reference:probe -- --self-test` — PASS: protobuf response parsing, wrong-patch rejection, unpinned-reference block, and exact identity comparison.
- `npm run reference:probe` — BLOCKED_NO_INSTALL. No executable was found through configured paths, common Windows paths, registry, or the local default probe path. The report instructs how to configure an already installed client and does not install, launch, authenticate, or patch the game.
- `npm run typecheck` — PASS.
- `npm test` — PASS: 229 passed, 13 TODO.
- `npm run build` — PASS with the existing large-chunk advisory.

The machine has no local reference candidate, and the exact hotfix base-build/data-build/data-version tuple and protocol-source revision remain unpinned. B02 is therefore BLOCKED_EXTERNAL and grants no reference/fidelity qualification. Do not substitute a different patch or acquire the game without explicit authorization.
