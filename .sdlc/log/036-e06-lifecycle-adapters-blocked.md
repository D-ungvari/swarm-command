# E06 lifecycle adapters and evidence checkpoint

**Date:** 2026-10-05
**Status:** E06a and E06b COMPLETE; E06 parent BLOCKED on exact reference evidence.

Implemented the seven-file E06a production boundary and the two-file E06b integration boundary. `OrderTransitions` now owns per-world generation-checked relationship references and idempotent mining reservations. Replacement movement, stop, load, death, and morph retirement release relevant worker, builder, cargo, target, and channel relationships. A final mineral or gas load keeps its return/deposit behavior after the source depletes, and neural stun ends when the caster leaves play. Morph inheritance remains unspecified pending reference evidence and was not inferred.

Integration coverage exercises exact-once reservation release, resource death, final-load deposit, builder movement interruption, entity reuse, cargo death, and neural caster death. The suite is registered in the existing integration gate.

**Evidence:** `npm test` PASS (339 passed, 7 TODO); `npm run typecheck` PASS; `npm run build` PASS; `npm run test:integration -- order-lifecycle` executes 85 passes and 7 unrelated TODOs, so the aggregate wrapper reports BLOCKED; `npm run test:known-failures` reports no active exact reproductions and zero certification credit; `git diff --check` PASS.

**Independent review:** PASS after fixing two findings: retain and deposit final carried resources after source depletion, and clear the victim's neural stun immediately when its caster dies or morphs.

**Blocker:** E06's remaining morph-inheritance requirement depends on B02/B03 exact 5.0.15 hotfix build/data evidence. Keep E06 BLOCKED until that evidence is available; do not infer the rule. No other pending task currently has satisfied prerequisites while B02 and E06 are blocked.
