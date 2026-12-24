# Brief: motion, impact, then detail

Models are code (Three.js, strict TypeScript, no binary assets). Everything stays our own design.

## What the owner wants, in order
1. **Movement that carries weight.** Above all the legs of the Zerg while they run.
2. **Attacks you can see and feel.** Marine bullets that are visible on the way and visibly hit. Melee blows that connect with the target and do the damage at that moment.
3. **More detail and better materials**, on the designs we have. They are distinct and recognisable already: keep each silhouette, proportions and character. Do not redesign towards StarCraft's models. The Roach and the Ravager get a new shape; the owner has seen the paused rework of both and likes it. That is how bold a rework may be where a present design is weak or hard to recognise.

If 1 or 2 suffers from 3, leave 3 out.

## Why it feels weak today
- Damage falls at the first moment of the swing. `strike()` jumps straight to its peak when `sinceAttack` is 0, and the first blow has no windup at all.
- A Zergling moves about 0.08 tiles towards its target when it bites, whatever the distance: nothing makes the blade arrive at the other body.
- A Marine's bullet is a spark 0.09 tiles wide at 45 tiles per second: about 0.1 s on the screen at full range. Its muzzle flash lasts 0.07 s.
- The target flashes white for 0.11 s when it loses health, before the bullet arrives. Flesh, shell and steel all answer alike.
- Every leg cycle has a stride constant set by hand. Nothing measures whether feet stay planted, and legs stand still while a unit turns on the spot.

## Roach and Ravager: new shape, first in line
The owner could hardly recognise the Roach, and the Ravager looks as if a chimney grew out of its back.
Begin with `roach-ravager--a60bfdf8a8f88ade2.patch`: it answers most of this already.
- **Roach.** Today a long, low grub of even rings. Wanted: a squat, broad beast under one domed shell with dark spines, large scythe limbs raised at the shoulders, a low head with green bile glowing in the mouth. Must be told from Zergling, Ravager and Hydralisk at 60 px, seen from behind. In the patch: the shell is quilted all over like a cushion; use fewer, larger plates with real edges. A little over the triangle limit for its size.
- **Ravager.** Today a pipe standing on the back. Wanted: the launcher grows out of the body, rooted in the shell, as wide as the animal and lower than now, visibly full of glowing bile; the whole body braces when it fires. In the patch: the crown of petals reads as a flower and hides the head from the game camera; make them shorter, thicker and leaning back. 23,000 triangles; bring it under 22,000.
- Both: idle and attack look the same in a still. Spitting and lobbing need a clear windup and release.

## Decided: damage lands on contact
Attacks get StarCraft II's damage point: the attack starts, the damage follows at the point, and leaving too early cancels it. This is a change to the simulation, made in stage 1 by the lead, with timings from a cited source, pinned in `tests/data/Sc2Stats.test.ts`, and followed by `observe` runs for balance. The time between attacks stays the same. The computer's own stutter-stepping must respect it. Model agents take the contact time from the state they are given and never write one down themselves.

## Stage 1: shared work, by one agent, before any model
Owns `kit/anim.ts`, `kit/model.ts` (AnimState), `EntityRenderer.ts`, `fx/`, the viewer and its tools.
- **Contact moment.** Every attack has a windup, a contact and a recovery. Blade, damage flash, impact effect and sound meet at contact. Models get the time to and since contact, and how far away the target's body is.
- **Reach.** A melee attacker lunges so that its weapon meets the target's surface at contact, then returns. Drawing only: the simulation's positions never change.
- **Being hit.** No knockback: a hit never pushes, tilts or rocks the target. It shows as a short flash where and when the blow lands, plus the impact effect.
- **Hold at contact.** The attacker's striking part, and nothing else, rests for about 0.03 s when a melee blow lands. Barely noticeable by itself: if somebody can point at it in a fight at normal speed, it is too long. Never the whole game, never the target, not for ranged attacks, and it takes its time from the recovery, not from the attack speed.
- **Impacts by what is hit**: flesh sprays, shell chips, steel sparks, structures give dust and splinters. Direction follows the shot.
- **Bullets**: a bright streak with a visible length, ejected cases, a hit on the body that matches the flight time, now and then a miss into the ground. Forty Marines must still read as separate shots and must not white out the target.
- **Feet**: a shared gait helper that takes stride length and leg length so that a planted foot stays planted; steps while turning; footfall moments for dust; weight by size.
- **Tools**: a `duel` mode in the viewer (attacker, target at true range, real effects) and a film strip of 8 to 12 frames around contact; a measurement of how far planted feet slide.

## Stage 2: pilots, approved by the owner before the rest starts
Roach and Ravager first, then Marine, Zergling and Ultralisk. Together they cover spit, a lobbed shot, bullets, light and heavy melee, and feet from quick to heavy. Delivered as short clips of a real fight, not only stills.

## Stage 3: everything else, 8 to 10 agents at a time
Order: units that fight in melee, then massed ranged units, then vehicles and flyers, workers and casters, structures last.
Start from the matching patch in this folder where its added detail keeps the design; leave out any part that redesigns it.

## Every unit and every structure is somebody's favourite
The owner wants each of them unique, alive and good to use. Find what is weak in shape, movement, attack and impact, and fix all of it; nothing is "fine already". Give every unit one habit no other has, in idle and in motion, and every structure something that lives while it stands idle and works harder while it is busy.

## The shared contract (in `kit/anim.ts`, `kit/model.ts`; do not change it)
- `coil(s)` draws back, `blow(s)` is exactly 1 at contact, rests 0.03 s and recovers; `recoil(s, seconds)` starts when the shot leaves. They replace `strike()` and `kick(s.sinceAttack, …)` everywhere.
- Melee: animate the weapon to full extension at `blow` = 1 and set `meta.strikeReach` to the distance from the model's origin to the weapon's tip in that pose. The renderer adds the lunge to the target's body, so do not add a large one yourself.
- Feet: `footAhead` and `footLift` give a planted foot, `stepLeg` bends the leg to it. Choose a stride length that suits size and speed. The renderer turns `stride` while a unit turns on the spot.
- Hit flash, impacts, bullets and lunge belong to the renderer and `fx/`, not to models.

## Every unit: a motion sheet first
Six lines, written before touching code: weight and gait (which feet move together, stride length) · idle habit · windup, contact, recovery in seconds and which part strikes · what the target shows on impact · turning and stopping · how it dies.

## Done means
- Planted feet slide under 5% of the stride at full speed. Legs also work at half speed, when starting, stopping and turning.
- The film strip shows windup, a blade or shot that touches the target's body in the contact frame, follow-through and recovery, all inside the attack period. Attack speed itself never changes.
- At game size (60-100 px) somebody can tell who hits whom, and with what.
- Detail: layered plates, joints that are joints, no visible balls or floating parts; about a third of the area seen from above in team colour. Limits: 14,000 triangles small, 22,000 medium, 40,000 huge and structures; built within 200 ms.
- Every pose still works: idle, walk, attack, alt, work, cargo, death, build, busy. `meta` (muzzles, hover, radius, height) matches the shape. Part names used elsewhere stay.
- Reviewed by somebody other than its author, on film strip, still and a line-up beside its neighbours for scale, colour and detail.
- After each group: frame rate in a fight of 100 against 100.

## Rules
- Read CLAUDE.md, `src/render3d/models/README.md` and the kit first. Edit only your own files; shared helpers for your models go in a new file beside them. A fault in a shared file goes in your report.
- The new materials are in (`unitShading.ts`); see the advice in README.md here.
- Animators run for every visible unit in every frame: no allocation.
- Model agents change no unit stats and no game rules. No downloaded models, textures or logos.
- Render with `shot.sh` from this folder, run from the root of your worktree. One command at a time. No test suites or builds.
- LOOK at every image and film strip, name the three worst flaws, fix them, repeat: at least five rounds.
- Commit only your files, one commit per model. Do not push. `npx tsc -p tsconfig.tests.json --noEmit` clean before you report.
- Report: branch, commit, per model what changed, triangles, foot slide, what is still weak.
