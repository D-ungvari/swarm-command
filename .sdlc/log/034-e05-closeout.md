# E05 closeout: semantic unit-order queues

**Status:** COMPLETE after both reviewed serial slices E05a and E05b.

Semantic player intent now lives in bounded per-unit queues with stable order tokens. Replace/append commands no longer concatenate stale waypoints; each order computes navigation only when it becomes active, from the unit's then-current position. Move, AttackMove, AttackTarget, Patrol, Hold, and Stop transitions are integrated. Attack-move and patrol resume after combat; Stop clears queue and temporary target; queue overflow rejects atomically. Queue storage remains independent from the fixed path waypoint storage.

The active session accepts `unitOrderCapacity` from its ruleset/session configuration. Vite development supplies the explicit 64-item development value. Production simulation fails closed if the limit is absent; B03 must supply and certify the release capacity. No release fallback is claimed.

Independent review PASS for E05a and E05b. E05a committed as `65429cb`; E05b is committed separately after adding the orders integration suite to the harness and explicitly configuring the raw-world command fixture.

Validation: `npm test` PASS (332 passed, 7 TODO); `npm run typecheck` PASS; `npm run build` PASS (existing >500 kB chunk advisory); all 9 E05 order regressions PASS. Registered integration run executed 78 cases successfully and remains correctly BLOCKED by 7 unrelated TODO cases, with no TODO credit. `npm run test:known-failures` PASS; no active exact reproductions and zero certification credit. Graph JSON parses successfully.
