# E03 — Entity identity and logical death

**Status:** COMPLETE
**Date:** 2026-10-04
**Independent review:** PASS (boundary and implementation; malformed-ID hardening reconfirmed)

## Result

Entities now carry allocation generations and distinct allocated/alive state. Immutable `EntityRef` values reject stale or dead identities; allocator exhaustion and malformed removals leave counts and free-list state unchanged. Logical death immediately removes an actor from gameplay queries and clears target, worker, cargo, AI squad, and control-group references, while retaining components for death presentation until disposal. Disposal resets all component state, including group speed.

Simulation performs lifecycle passes after commands, combat, and abilities so canceled buildings, lethal abilities, and combat deaths cannot enter later gameplay phases. The final pass remains for same-tick morph and resource-depletion presentation. Carrier death invalidates cargo immediately even when the cargo has a lower entity ID.

## Serial slices

- **E03a:** allocator identity, logical-death cleanup hooks, death presentation split, AI/control-group cache cleanup, lifecycle regressions, and ledger migration.
- **E03b:** complete component reset and ordered logical-death passes with simulation regressions.

## Verification

- `npm test` — PASS, 266 passed, 9 TODO, 1 skipped.
- E03 lifecycle/simulation tests — PASS, 21/21; rerun after malformed-ID guard.
- `npm run typecheck` — PASS.
- `npm run build` — PASS; existing large-chunk advisory remains.
- `npm run test:browser` — PASS, Chromium and Firefox 6/6 each.
- `npm run test:known-failures` — PASS, one exact C01 reproduction and zero qualification credit.
- `npm run content:check` — PASS as a validator; E03 source parity remains PARTIAL pending reference and public-action evidence.
- `npm run test:integration` — BLOCKED by 9 existing TODO cases; all 37 executable integration tests pass, including E03's 21.
- Independent review — PASS; graph parent 11 paths partitioned exactly into non-overlapping E03a 8 and E03b 3.
- `git diff --check` — PASS.

## Follow-up

E04 canonical immutable command envelopes is next. B02/B03 remain blocked on exact-version reference acquisition; the EntityRef ledger item stays PARTIAL for that reason.
