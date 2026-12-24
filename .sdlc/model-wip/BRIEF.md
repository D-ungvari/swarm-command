# Brief for the modelling agents

Project: a browser RTS modelled on StarCraft II (Three.js, strict TypeScript, models are code, no binary assets).
The owner's request, verbatim: "visually improving every single unit and structure adding little details and
improving in general the accuracy of the 3D models compared to their inspiration. work on shading them as well.
I want high quality 3d models. spend a lot of compute on this."

You own the models listed in your prompt and rework EVERY one of them. You are in your own git worktree.

## What good looks like
1. **Accuracy to the inspiration.** A StarCraft II player must name the unit at a glance from the game camera, and see the
   signature features when zoomed in. Before touching a model, write down for yourself what players know it by: overall
   silhouette, proportions of head/torso/limbs/weapon, stance, number and kind of limbs, weapon type and where it sits, colours of
   the unpainted parts, glow colours, and typical movement. Use what you know; you may look at official screenshots, unit
   pages and wikis on the web as reference for those traits (do not use liquipedia.net). Then correct proportions first, details second.
   All geometry is our own work: do not download, extract, trace or port game models or textures; no logos or insignia of the
   game. Similar role, silhouette and signature features; own shapes.
2. **Three scales of form.** Strong primary masses; secondary forms (layered plates with gaps and visible thickness, joints,
   pistons, vents, muscles, ribs, spines); small details (bolts, hoses, grab handles, lights, seams, stripes, warts, teeth,
   veins). Details sit where they make sense: joints have joints, guns have breeches, feeds and muzzle brakes, wings have flaps.
   Break up big flat or evenly rounded surfaces. No floating or intersecting-by-accident parts, no visible primitive balls.
3. **Material separation.** Team-coloured plates, dark mechanics, bare metal, rubber, glass, light accents; on Zerg shell, flesh, membrane,
   bone, wet and glowing parts. About a third of the area seen from above carries team colour (`armor`/`chitinTeam`); not one uniform coat.
4. **Animation stays right or gets better**: weight, overlap, anticipation, idle life, recoil, feet that do not slide. Every pose must still
   work (idle, walk, attack, alt, work, cargo, death, build, busy where they apply). Keep `meta` (muzzles, exhausts, hover, radius,
   height) true to the new shape, and keep part names that `EntityRenderer.ts` or others rely on (grep before renaming).
5. **Readable at 60-100 px.** Check the lower row (game angle) every time; detail must not turn into noise there.

## Rules
- Read CLAUDE.md, src/render3d/models/README.md, the kit (src/render3d/kit/*) and your models first.
- New triangle budgets (they replace the README's): massed small units about 14k, medium 22k, huge units and structures 40k, tiny things 4k.
  There are automatic LODs. Build time of a model stays under about 200 ms.
- Edit only the files you own (your prompt lists them). Do NOT edit the kit, UnitMaterial.ts, viewer, README, groups/, or files owned by others:
  somebody else is reworking shading, materials and the kit in parallel. If you need a shared helper, put it in a new file next to your
  models. If a shared file you do not own has a real bug, mention it in your report.
- TypeScript strict; comments only where they help; no allocation-heavy animators (they run for every visible unit each frame).
- The shading you see now will be improved while you work. Judge form, layout and material assignment, not the final gloss. When told that
  the new shading is ready, merge the given commit (`git merge <commit>`) and do a final look and tuning pass on every model with it.

## Working
- Run everything from the root of your own worktree. Render with
  `/tmp/claude-0/s/666843797605/scratchpad/shot.sh unit:2 <out.png> idle,walk,attack 0.35 [width height]` (structure:22 for structures; ids in
  src/constants.ts). It links node_modules, starts and stops its own server and waits for a free render slot; do NOT start a dev server yourself.
  Around thirty agents share 4 cores: one shell command at a time, each under 100 s, no test suites or builds.
  Upper row: close-up. Lower row: game angle. Fewer poses and a larger size show more detail.
- You own one or a few models. Files may hold models of others too: then change only your model's function; if the file holds several models,
  first move yours into its own file and re-export or import it from the old place, so that merges stay clean.
- Never commit node_modules (a link appears in your worktree).
- Save images in /tmp/claude-0/s/666843797605/scratchpad/models/<your-name>/ : first `<model>-before.png`, at the end `<model>-after.png`.
- LOOK at each image with the Read tool and be a harsh art director: compare with your list of signature features, list three
  worst flaws, fix them, render again. At least five such rounds per model: you have plenty of budget and only this to do. Do not stop at "fine".
- Commit after each finished model, only your files (`git add <files>`, never `git add -A`), subject like "Rework the Marine model"; end every message with:
  Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01UwKMK2qy6Nij6Wo7aVthcJ
  Do not push. No model names of AI anywhere else.
- Before you report: `npx tsc -p tsconfig.tests.json --noEmit` clean.
- Report (short): branch, worktree path, last commit id, one line per model (what changed, triangles, what is still weak), after-image folder.
