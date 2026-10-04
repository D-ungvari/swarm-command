# 016 — Reproducible verification and browser infrastructure

Date: 2026-10-04  
Task: B05  
Commits: `3f3ab08` (B05a infrastructure); `fa979b4` (B05b type-fixture closure); `f68d198` (task closeout).

## Delivered

- Added development-only Playwright and deterministic package scripts for full typecheck, unit/integration/browser/reference/AI/soak/map/asset/performance verification, plus aggregate `verify` and `qualify` commands.
- Added Playwright production-preview config and subpath smoke tests for the GitHub Pages mount at the supported 1280×720 viewport.
- Added strict integration gate reporting: pending/TODO assertions produce `BLOCKED`, never a passing qualification result. Qualification commands remain blocked until their graph prerequisites complete.
- Added a full-project TypeScript test/tooling check and fixed stale type fixtures/call signatures exposed by it. These fixture edits do not change runtime behavior.

## Validation

- `npm run typecheck` — PASS.
- `npm test` — PASS: 20 files pass, 1 skipped file; 229 passed and 13 TODO assertions.
- `npm run build` — PASS; Vite reports the pre-existing large bundle advisory.
- `npm run content:check` — PASS; the known seven source gaps remain explicitly non-exhaustive pending B02/B03.
- `npm run test:known-failures` — PASS: exact C01 and E03 reproductions; zero qualification credit.
- `npm run test:integration` — BLOCKED: 13 pending assertions (9 in active suites and 4 in the registered economy suite).
- `npm run test:browser` — Chromium production-subpath smoke PASS (2 tests); Firefox cannot initialize headlessly in this environment and the gate reports BLOCKED after an 8-second launch timeout.
- `npm run verify` — BLOCKED on integration TODOs after typecheck, unit, content, known-failure, and build checks pass.
- `npm run qualify` — BLOCKED on the declared future roadmap dependencies; no future suite is reported as passing.

## Notes

B05 was split before implementation into B05a (8 infrastructure files) and B05b (7 legacy fixture/call-site files). `tests/fixtures/revival.ts` was added to B05b after the strict TypeScript check exposed its updated return metadata; its next owner is E01. The B05b edits are test-only and the full verification suite passed the required type/unit/build checks. Firefox runtime evidence remains unavailable here and receives no qualification credit.
