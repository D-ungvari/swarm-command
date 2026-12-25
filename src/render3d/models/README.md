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
  from 2.3 (heavy) to 3.05 (light), by kind, so that those in a heap lie in layers.
- Structures: footprint W x H tiles centred on the origin, W along X and H along Z, front facing +Z (toward the
  player). Fill about 92% of the footprint and stay inside it at ground level. `meta.fit` draws a finished model larger or
  smaller, for one whose footprint has changed; everything else in `meta` stays as built.
- `ModelBuilder.part(name, pivot, parent)` declares a joint. All shapes are placed in model space at rest pose;
  the pivot is where the part rotates. The animator writes offsets from rest pose into `p.<part>`.
- `block` uses taper/shear for the top face. `mirror` copies a shape across X to the named part (`true` = same part).
- `AnimState` in `kit/model.ts` documents every input. Drive legs by `stride`, never by time, so feet do not
  slide. Use `sinceAttack` with `kick` (recoil) or `strike` (melee). `alt` blends between two forms (siege, burrow).
- `growth.ts` rules over Zerg structures under construction: after a fifth of the time the whole young structure sits in the open egg
  (`buildCocoon`), so `s.build` passes 0.93 early and the rest is size. The sign of a structure must be there by then.
  The caul over it is as high as `meta.height`, so that should be what one sees of the model at rest.
- Animators run for every visible unit every frame: no allocation-heavy work, no closures or arrays per bone beyond
  small constant tuples.
- `meta.muzzles` marks where shots leave, `meta.exhausts` where engines glow.

- Workers build the shapes; the page runs each factory once more for its joints and animation alone. A helper that computes vertices
  itself begins with `if (skeleton.on) return stubShape(false)` (or `stubSculpt()`, see `kit/skeleton.ts`), before it reads any store of
  its own. Joints, `meta` and the animation must not be measured from a finished shape: `ModelPool.test.ts` compares all models.
- `modelList.ts` holds the order of building. A model that can be seen within the first minutes belongs in `early`.

## Budgets
- Massed small units: up to 9k triangles. Medium: 14k. Huge units and structures: 26k. Props: 3k.
- Exception: the Greater Spire has 42k, since a player has one at most.
- Parts: 20 or fewer for massed units, 30 for the rest. Build time under 150 ms each (raise the `cell` if slower).

## Checking
`tools/model-shot.mjs` takes stills, `tools/film-strip.mjs` takes motion; both need the dev server on port 3000 and both accept
`option=value` for the viewer (`view=back zoom=3 lod=medium theme=ember speed=2`, all listed in `src/render3d/viewer.ts`).
`.sdlc/model-wip/shot.sh` runs either with a server of its own (`shot.sh unit:2 out.png`, `shot.sh strip unit:11 out.png walk`).
```bash
node tools/model-shot.mjs unit:2 out.png idle,walk50,contact,death     # 50 % of the walk cycle; the blow as it lands; also attack@0.2
node tools/model-shot.mjs lineup:unit:2,unit:11,structure:22 out.png   # side by side at true relative size
node tools/world-shot.mjs "units=2,3,11,14&map=3&quality=high" out.png 1760 1100   # on open ground and on creep, near and at the normal camera
node tools/film-strip.mjs unit:11 out.png walk frames=10               # one cycle; prints stride length and foot slide
node tools/film-strip.mjs unit:11 out.png attack                       # contact marked, dummy where the target's body begins; prints the reach
node tools/film-strip.mjs unit:11,unit:2 out.png                       # attacker,target: real rules, real renderer, real effects
```
- Speed, attack period and contact time are the unit's own, from the data files.
- *Foot slide* is the ground a planted sole covers, as a share of the stride. A foot that stands still has 0%, one that hangs from the body
  as many percent as it is on the ground. The ground pattern in a walk strip lies still too, so slides are visible.
- *Reach at contact* is the value for `meta.strikeReach`. With it set, the strip lunges the model as far as is missing to the dummy.
- A duel takes `which=1` (the attack that opens the fight), `form=1` (siege mode, Hellbat, landed Viking), `kill=1`, `back=1`,
  `distance=`, `unit:2*8,unit:11` (eight attackers); see `src/render3d/viewer/duel.ts`.
- `world-shot` is the picture to judge colours by: game light, creep, all tiers. `swap=1` swaps the team colours. Fine grain and scales
  fade out below about 100 pixels per tile, so build the forms that must be seen in play into the shape or its colour.
- The upper row is a close-up, the lower one the in-game angle; the smallest copy is the size on a 1080p screen.
