# Model rework, paused part way

One patch per model group, taken when the work stopped. They are unfinished and not reviewed. Delete this folder once all of them are in.

- Already in the game: the Zergling and the first version of the new materials (`unitShading.ts`).
- Every model patch applies to commit `5f7d341`, and none was tuned for the new materials. The shading patch applies to `0492d16`, whose content is in `d614a79`.
- To go on with one: `git apply --3way .sdlc/model-wip/<name>.patch`, look at it with `node tools/model-shot.mjs`, finish it by `BRIEF.md`, run `npx tsc --noEmit` and `npx vitest run tests/render3d`.
- `pools.ts`, `dens.ts` and `organs.ts` are split up by several patches at once: expect small conflicts there.
- Budgets: 14,000 triangles for small units that come in crowds, 22,000 for medium, 40,000 for huge units and structures.
- Advice for the new materials: `pattern` draws vents, bolts and seams on flat faces without triangles, so don't model tiled panel lines. Use `S.membrane` for wings and `S.bone` or `S.claw` for horn. Give hard shapes a bevel, because edge wear depends on it. Large smooth domes get no seams, so give them real plates or ribs.
