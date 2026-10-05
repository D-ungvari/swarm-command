# B02 reference probe remains blocked

**Date:** 2026-10-05
**Status:** BLOCKED_EXTERNAL — no authorized exact-version client is available in the environment.

`npm run reference:probe` returned `BLOCKED_NO_INSTALL`: no local StarCraft II executable was found and no API answered at `ws://127.0.0.1:6119/sc2api`. The expected base build, data build, and data version remain unpinned. `npm run reference:probe -- --self-test` PASS, confirming the diagnostic and exact-hotfix gate work.

The graph has no pending task with all prerequisites complete: B03/C05 require B02, while navigation/gameplay successors require E06. E06a/E06b remain complete; E06 stays BLOCKED on B02/B03 morph-inheritance evidence. No ruleset or morph behavior was inferred.

**Unblock condition:** provide access through `SC2_PATH` to an already installed, authorized exact 5.0.15 hotfix client so B02 can capture and pin its executable/build/data identity and protocol source revision. The probe will not install, launch, authenticate, or patch the game.
