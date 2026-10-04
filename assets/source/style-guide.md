# Swarm Command visual direction (draft)

**Status:** reference-independent art direction proof; non-certifying. This document does not define final unit, form, animation, or ruleset coverage. V01 must reconcile the full catalog after B03 freezes it.

## Direction

Build an original stylized science-fiction RTS presentation with angled top-down 2D artwork. Units and structures should read as clear game pieces first, with a small number of large shape cues and controlled surface detail. Keep tactical movement, target silhouettes, and terrain boundaries legible in a busy browser viewport.

Terran technology uses compact angular armor, layered plates, practical machinery, and restrained cyan instrument lights. Zerg life uses asymmetrical organic masses, separated limbs, hard carapace edges, and limited warm tissue accents. Minerals and gas use concentrated saturated highlights; the surrounding map remains quieter. These are broad faction treatments, not final roster statements.

## Camera, scale, and light

- Use one consistent angled top-down projection for every proof subject. The exact camera angle and ground-anchor convention remain open for V01.
- Keep front-to-back orientation and scale consistent across units, structures, resources, and terrain. A unit should not appear to change size when moved between proof panels.
- Work from one soft upper-left key light with contact shadows under ground units and structures. Avoid long shadows that obscure selection rings or nearby actors.
- Approved production targets to evaluate later: unit frames 64 px standard / 128 px large; structure frames 128 px standard / 256 px large; low tier at half resolution. Candidate state budgets are idle 1, move 4, attack 3, death 4 frames, with 8 facings where applicable. V01 freezes these only after full-catalog and dense-scene projections.

## Shape language and palette

| Family | Main shapes | Working color notes |
|---|---|---|
| Terran | wedges, chamfered slabs, visible joints, compact mechanical appendages | graphite and muted steel; small cyan lights; restrained warm warning marks |
| Zerg | tapered limbs, curved shells, asymmetric plates, low organic profiles | bone and dark carapace; deep burgundy tissue; limited amber details |
| Resources | tall readable crystal clusters and distinct gas vents | concentrated mineral blue and gas cyan against neutral rock |
| Terrain | broad grassland planes, broken stone edges, sparse clusters | muted olive, earth, and gray; keep colors behind units |

These are concept colors, not team-color, biome, ownership-mask, or material specifications. Keep team color as a later overlay layer; never bake selection circles or faction ownership masks into the art.

## Silhouette and proof review

Review each subject at 0.4x, 1x, and 2x. At 0.4x, its role should remain distinguishable from its nearest proof subject. At 1x, large components and facing should read without relying on labels. At 2x, edges should remain clean and details should support rather than fragment the silhouette. Check a mixed Terran/Zerg scene over both grass and stone before approving any production style.

Proof panels use a quiet charcoal field and consistent framing. Their purpose is to compare direction, scale, light, and silhouette; they are not gameplay captures or production sprites. The current concept contact sheet is one generated composition, not eight independently authored assets.

## Cost controls

Use the proof preview's capacity scenarios before producing a full roster. The scenario inputs are explicit placeholders, not a count of SC2 content. Compare decoded RGBA bytes including a full mip chain against the 192 MiB high and 96 MiB low texture budgets, and compare packed-frame estimates against the 32 MiB match / 5 MiB menu download budgets. Replace placeholder counts and packed-frame estimates only after B03 and V01 provide complete inventory and measured packing results.

The proof contact sheet is development-only and must not be included in the match download. No proof result certifies animation, directional coverage, pivots, ownership masks, combat readability, or parity with a reference client.
