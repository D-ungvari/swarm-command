# Review of every model (its paused state), and what it needs next

Order of batches: 1 running · 2 other units that fight on the ground · 3 flyers · 4 workers, casters, static defence · 5 structures.
General: vertex counts of the Terran models are far too high for their triangles (hard edges split everywhere): 45,000 to 110,000. Aim for at most twice the triangles.
Several Zerg structures take over 0.5 s to build under load; the limit is 0.2 s on a quiet machine.

## Units
- **Marauder**: strong, broad. Heavy trudge, both arms recoil in turn, shell drums turn, vents steam after a salvo.
- **Reaper**: wings and jet read well. Runs in long leaps with jet puffs, lands on bent knees; pistols alternate left and right with spin; charge throw.
- **Ghost**: elegant, too dark from the game camera: brighter shoulders and eye glow. Low quick run; shoulders the rifle, long slow recoil; kneel for Steady Targeting; cloak pose.
- **Hellion / Hellbat**: suspension works over bumps, front wheels steer, body leans in turns, drift; flame arm sweeps; Hellbat stomps.
- **Cyclone**: became a tractor with two radiators: launcher pods must read as weapons. Suspension, pods tilt and recoil, lock-on tracking.
- **Siege Tank**: excellent. Barrel recoil with the hull rocking back on its tracks, track speed right, siege legs that slam into the ground and lift dust.
- **Thor**: not seen yet, its page failed. Ground-shaking steps, torso turns apart from the legs, arm guns recoil in turn, back guns for air.
- **Widow Mine**: legs look like boards; four pointed, jointed legs and quick crab gait; burrow by drilling; missile leaves with the lid flung open.
- **Auto-turret, MULE**: good; unfolding when dropped, MULE's heavy pounding.
- **SCV**: lost its round cockpit window and friendliness: bring the window back. Hops with jets, drill spins, sparks, claw grips the mineral.
- **Viking**: good. Banks into turns, gun barrels spin; landed form walks with weight.
- **Medivac**: good. The red emblem on white is too close to the protected Red Cross: use another sign and colour. Engines tilt, heal beam arm tracks, doors open to load.
- **Banshee, Raven, Liberator, Battlecruiser**: good shapes. Banking, engine tilt, hover sway, rocket pods recoil, Raven arms fiddle, Liberator unfolds, turrets of the Battlecruiser track one by one; slow, heavy inertia.
- **Queen**: rich but busy: calm the pattern so that head and egg sacs read. Stately six-legged walk with planted feet, inject and transfuse poses, slash up close and spines at range.
- **Mutalisk**: excellent. Wing beat with real down-stroke, body rises and sinks, bank, tail whips the glaive at contact.
- **Corruptor, Viper, Brood Lord, Overlord, Overseer**: good. Swimming motion, tentacles trail with delay, Viper abducts with a long tongue, Brood Lord's young detach at contact, Overlord breathes and drifts.
- **Infestor**: from behind only a pink ball; more slug, pulsing. **Swarm Host**: cage of eggs is a lovely idea; locusts push out of it. **Locust**: far below the others, needs a rework: tube legs, plain balls.

## Structures: mostly finished shapes; they need life
Idle: breathing, lights in sequence, fans, dishes, steam, dripping. Busy: visibly different from idle at a glance (doors open, cranes and sparks, sacs swell, glow pulses).
Being built and damaged states must fit the new shapes.
- **Command Center line, Factory, Barracks, Starport, Refinery, Bunker, Depot, Turret**: good. Doors open when a unit comes out, platform lights, crane; Depot sinks smoothly; Bunker shows gun ports lit when manned.
- **Engineering Bay, Armory, Ghost Academy, Fusion Core**: good; each needs one moving landmark visible from the game camera.
- **Hatchery, Lair, Hive**: excellent. Breathing in waves, larvae openings pulse, eyes blink.
- **Extractor, Evolution Chamber, Infestation Pit**: 1 to 2 s to build: much too slow. Evolution Chamber looks like a hand: rework the shape.
- **Roach Warren, Hydralisk Den, Lurker Den, Ultralisk Cavern, Baneling Nest, Spawning Pool, Spire**: good and distinct. Fine scale pattern flickers at game size: calmer.
- **Spine Crawler**: whip must uncoil and strike the target at contact, then recoil. **Spore Crawler**: barrel swells and coughs.
