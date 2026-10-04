# V00 art direction and proof sheet

Date: 2026-10-04

## Outcome

Created an original, reference-independent visual direction and a development-only eight-subject contact sheet covering Marine, Zergling, Siege Tank, Medivac, Terran Command Center, Zerg Hatchery, mineral/gas resources, and grassland terrain. The proof is one composed image, not eight production sprites. Its manifest states `DRAFT_NON_CERTIFYING` and `rulesetCertification: NONE`; it makes no claim about complete forms, facings, animations, masks, pivots, or gameplay readability.

The responsive preview presents each panel at 0.4x, 1x, and 2x. A labeled illustrative stress case projects 6,144 frames, 512 MiB high-resolution and 128 MiB low-resolution decoded texture memory, and 144 MiB match download, exceeding the 192/96/32 MiB budgets. Menu bytes are estimated separately at 4 MiB under the 5 MiB limit. These are placeholders, not a roster estimate; V01 must use the frozen catalog and measured packing.

## Verification

- `npm run assets:validate -- proof` — PASS; zero manifest/image errors and expected illustrative capacity warning.
- `npm run assets:preview -- proof` — PASS; writes the read-only responsive preview after validation succeeds.
- Proof validator tests — PASS, five cases including unsafe paths, invalid numeric capacity, and hostile labels.
- `npm run typecheck` — PASS.
- `npm test` — PASS, 249 passed and 13 existing TODO cases.
- `npm run build` — PASS; existing large-chunk advisory remains.
- `npm run test:known-failures` — PASS; exact reproductions receive zero certification credit.
- `npm run test:integration` — BLOCKED by 13 existing TODO cases; no skipped case receives qualification credit.
- Existing no-argument `verify` behavior still runs qualification and reports BLOCKED; only the two proof-qualified invocations route to the V00 validator.
- Independent review — PASS after correcting the V00 graph's shared/write boundary and hardening runtime validation and HTML escaping.

PNG checks verify signature and header dimensions; full chunk/CRC integrity is not currently checked. The committed contact sheet is readable and was visually reviewed.

## Files

- `assets/source/style-guide.md` — draft art direction and production review criteria.
- `assets/proof/concept-contact-sheet.png` — 1,774x887, 2,025,470-byte development-only contact sheet.
- `assets/proof/manifest.json`, `prompt.md`, and `preview.html` — provenance, inventory, placeholder capacity scenario, and generated preview.
- `tools/assets/proof-preview.ts`, `tests/assets/proof.test.ts`, and the proof-only `tools/verify.ts` route — validation, preview rendering, and automated checks.
