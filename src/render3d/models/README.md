# Models

Every unit, structure and prop is modelled in TypeScript with the kit in `src/render3d/kit`. There are no
binary assets. `terran/marine.ts` (hard surface) and `zerg/zergling.ts` (organic) are the reference models:
match their density of detail and finish.

## Art rules
- **Original designs.** Keep each unit's battlefield role and general archetype readable (a big siege gun
  tank, a scythe-limbed runner), but design the shapes yourself. Do not reproduce Blizzard's models, logos or icons.
- **Read at 60-100 px from above.** The game camera looks down at about 56 degrees. Exaggerate the feature
  that identifies the unit (gun, pauldrons, claws, sac) and check the lower row of the viewer sheet.
- **Three levels of detail**: big silhouette masses; medium plates, vents, limbs; small bolts, lights, spikes.
- **Value contrast**: team-coloured plates (`S.armor`, `S.chitinTeam`) next to dark frame (`S.gunmetal`,
  `S.chitin`) next to light accents (`S.hull`, `S.bone`). About a third of the visible top area carries team colour.
- Glow is an accent: small eyes, vents, lights, thrusters, acid.
- Terran: bevelled `block`, `plate`, `cylinder`, `lathe`. Bolted, heavy, used. Zerg: `sculpt` of blended
  distance fields plus `horn` and `sheet`. Overlapping shell, wet flesh, asymmetrical spikes. No visible
  primitive ellipsoids stuck together: blend them.

## Conventions
- 1 unit = 1 tile, +Y up, **+Z forward**, ground at y = 0. Air units: body centred near y = 0 and `meta.hover`
  about 2.6 (big ships 3).
- Structures: footprint W x H tiles centred on the origin, W along X and H along Z, front facing +Z (toward the
  player). Fill about 92% of the footprint and stay inside it at ground level.
- `ModelBuilder.part(name, pivot, parent)` declares a joint. All shapes are placed in model space at rest pose;
  the pivot is where the part rotates. The animator writes offsets from rest pose into `p.<part>`.
- `block` uses taper/shear for the top face. `mirror` copies a shape across X to the named part (`true` = same part).
- `AnimState` in `kit/model.ts` documents every input. Drive legs by `stride`, never by time, so feet do not
  slide. Use `sinceAttack` with `kick` (recoil) or `strike` (melee). `alt` blends between two forms (siege, burrow).
- Animators run for every visible unit every frame: no allocation-heavy work, no closures or arrays per bone beyond
  small constant tuples.
- `meta.muzzles` marks where shots leave, `meta.exhausts` where engines glow.

## Budgets
- Massed small units: up to 9k triangles. Medium: 14k. Huge units and structures: 26k. Props: 3k.
- Parts: 20 or fewer for massed units, 30 for the rest. Build time under 150 ms each (raise the `cell` if slower).

## Checking
`node tools/model-shot.mjs unit:<id> out.png idle,walk,attack,death 0.35` with the dev server on port 3000.
The upper row is a close-up, the lower row is the in-game angle.
