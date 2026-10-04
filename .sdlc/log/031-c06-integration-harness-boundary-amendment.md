# C06 camera integration harness boundary amendment

Date: 2026-10-04

The C06 task boundary already owns `tests/integration/camera.test.ts`, but the required `npm run test:integration -- camera` command uses `tests/integration/harness.ts`; without registering the new suite, the configured gate silently omitted the camera tests.

## Approved amendment

- Add `tests/integration/harness.ts` to C06 shared files and write boundary (five total paths; below the eight-path cap).
- Keep `tests/integration/camera.test.ts` exclusive to C06.
- Extend the harness owner chain to `B05 -> E01a -> E02b -> C03 -> C06` and add C03 as C06's serialization dependency.
- Register the camera suite in the integration harness.

Independent boundary review: PASS before editing. No other file ownership changed.
