import { block, cylinder, kick, lathe, ModelBuilder, plate, S, sphere, type Model } from '../../../kit';
import { antenna, bayDoor, blink, chip, digits, dish, fanBlades, fanWell, hazard, lamp, loft, radial, railing, Rig, rod, roofPlate, slab, T, vent } from './parts';

/** Terraced octagonal headquarters on four landing legs: ribbed dome, bridge tower, radar, docking bays. */
export function commandCenter(): Model { return headquarters('plain'); }

/** The same hall with an uplink dish on the dome and four signal masts. */
export function orbitalCommand(): Model { return headquarters('orbital'); }

/** The hall under a heavy twin-gun turret, with armoured skirts. */
export function planetaryFortress(): Model { return headquarters('fortress'); }

function headquarters(kind: 'plain' | 'orbital' | 'fortress'): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('radar', [-1.12, 1.5, -1.12])
    .part('ring', [0, 1.98, 0])
    .part('fanL', [1.42, 1.1, 1.36])
    .part('fanR', [-1.42, 1.1, 1.36])
    .part('beacon', [0, 2.2, 0])
    .part('uplink', [0, 2.2, 0])
    .part('pulse', [0, 2.2, 0])
    .part('blinkers', [0, 1.1, 0])
    .part('glow', [0, 0.5, 2.0])
    .part('clampL', [0.62, 0.72, 2.12])
    .part('clampR', [-0.62, 0.72, 2.12])
    .part('pistons', [0, 0.9, 0])
    .part('doorL', [0.25, 0.32, 2.15])
    .part('doorR', [-0.25, 0.32, 2.15])
    .part('array', [1.12, 2.5, -1.1])
    .part('turret', [0, 2.1, 0])
    .part('gunL', [0.34, 2.62, 0.5], 'turret')
    .part('gunR', [-0.34, 2.62, 0.5], 'turret');
  const r = new Rig(b, 'body');

  // Landing legs: wide pads, hydraulic struts and an armoured cowl that ties into the hull corner
  radial(4, Math.PI / 4, (a) => {
    const leg = r.frame([0, 0, 0], a);
    leg.add(slab(0.8, 0.12, 0.66, 0.18, 0.03, 0.92), S.gunmetal, [0, 0.06, 2.36]);
    leg.add(slab(0.56, 0.1, 0.46, 0.12, 0.03, 0.85), S.steel, [0, 0.16, 2.36]);
    leg.add(cylinder(0.13, 0.17, 0.5, 12), S.gunmetal, [0, 0.36, 2.3]);
    leg.add(cylinder(0.09, 0.09, 0.62, 10), T.pale, [0.24, 0.42, 2.16], [-0.42, 0, 0], true);
    leg.add(block(0.78, 0.4, 0.6, { bevel: 0.06, taper: [0.8, 0.55], shear: [0, -0.1] }), S.armor, [0, 0.72, 2.2]);
    leg.add(block(0.4, 0.05, 0.3, { bevel: 0.015 }), S.gunmetal, [0, 0.9, 2.12], [0.12, 0, 0]);
    leg.add(chip(0.24, 0.04, 0.03), T.windowBlue, [0, 0.66, 2.48], [-0.2, 0, 0]);
    leg.add(block(0.1, 0.34, 0.5, { bevel: 0.025 }), S.hazard, [0.42, 0.66, 2.12], [0, 0, 0.1], true);
  });

  // Underbody, main hull and second terrace
  r.add(loft([[0.1, 2.9, 2.8, 0.8], [0.5, 3.3, 3.2, 0.95]]), S.frame);
  r.add(loft([[0.38, 3.4, 3.2, 0.95], [0.58, 4.05, 3.85, 1.15], [0.64, 4.12, 3.92, 1.17], [0.92, 4.12, 3.92, 1.17], [1.0, 3.98, 3.78, 1.13], [1.04, 3.9, 3.7, 1.1]]), T.pale);
  r.add(loft([[0.7, 4.2, 4.0, 1.19], [0.72, 4.22, 4.02, 1.2], [0.8, 4.22, 4.02, 1.2], [0.82, 4.2, 4.0, 1.19]]), S.gunmetal);
  r.add(loft([[1.0, 3.0, 2.9, 0.86], [1.3, 2.86, 2.76, 0.82], [1.36, 2.92, 2.82, 0.84], [1.44, 2.92, 2.82, 0.84], [1.5, 2.8, 2.7, 0.8]]), S.steel);
  // Armoured deck tiles around the terrace: straight sides carry the team colour
  for (const [x, z, yaw, w] of [[0, 1.62, 0, 1.5], [1.72, 0, Math.PI / 2, 1.36], [0, -1.62, Math.PI, 1.5], [-1.72, 0, -Math.PI / 2, 1.36]] as const) {
    roofPlate(r, [x, 1.06, z], w, 0.42, [0.12, yaw, 0]);
    const side = r.frame([0, 0, 0], yaw);
    const out = Math.abs(x) + Math.abs(z);
    // Window band and buttresses on the terrace wall
    for (let i = -3; i <= 3; i++) side.add(chip(0.12, 0.07, 0.03), i === 2 ? S.glass : T.window, [i * 0.18, 1.22, out - 0.2 + (z === 0 ? 0 : 0.01)]);
    side.add(block(0.09, 0.42, 0.2, { bevel: 0.02, taper: [1, 0.4] }), T.pale, [0.74, 1.24, out - 0.18], [0, 0, 0], true);
  }
  // Upper terrace tiles
  radial(8, 0, (a, i) => {
    const straight = i % 2 === 0;
    const f = r.frame([0, 0, 0], a);
    f.add(slab(straight ? 0.92 : 0.8, 0.06, 0.24, 0.05, 0.02), straight ? T.pale : S.armorDark, [0, 1.51, straight ? 1.24 : 1.29]);
    f.add(chip(0.05, 0.03, 0.16), S.gunmetal, [0.2, 1.545, 1.25], [0, 0, 0], true);
  });

  // Dome: smooth team-coloured shell held by heavy ribs
  r.add(lathe([[1.2, 1.46], [1.2, 1.56], [1.14, 1.62], [1.08, 1.62]], 32, true), S.steel);
  r.add(lathe([[1.12, 1.56], [1.08, 1.68], [0.98, 1.82], [0.82, 1.94], [0.6, 2.03], [0.34, 2.09], [0, 2.1]], 32), S.armor);
  radial(8, Math.PI / 8, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.13, 0.1, 0.34, { bevel: 0.025 }), T.pale, [0, 1.68, 1.06], [1.05, 0, 0]);
    f.add(block(0.115, 0.08, 0.34, { bevel: 0.02 }), T.pale, [0, 1.87, 0.92], [0.72, 0, 0]);
    f.add(block(0.1, 0.07, 0.36, { bevel: 0.02 }), T.pale, [0, 2.01, 0.65], [0.36, 0, 0]);
    f.add(block(0.2, 0.12, 0.16, { bevel: 0.03 }), S.gunmetal, [0, 1.59, 1.16]);
  });
  radial(8, 0, (a) => r.frame([0, 0, 0], a).add(chip(0.24, 0.02, 0.06), T.windowBlue, [0, 1.745, 1.055], [1.0, 0, 0]));
  r.add(cylinder(0.4, 0.46, 0.1, 24), S.gunmetal, [0, 2.1, 0]);
  r.add(cylinder(0.24, 0.3, 0.12, 16), S.steel, [0, 2.17, 0]);
  r.add(rod(0.15, 0.03, 16), T.windowBlue, [0, 2.235, 0]);
  // Rotating sensor collar on the dome crown
  const collar = r.on('ring');
  collar.add(lathe([[0.45, 2.06], [0.54, 2.07], [0.54, 2.13], [0.45, 2.15]], 24, true), S.steel);
  radial(3, 0, (a) => {
    const f = collar.frame([0, 0, 0], a);
    f.add(block(0.2, 0.12, 0.14, { bevel: 0.025 }), S.hazard, [0, 2.12, 0.55]);
    f.add(chip(0.1, 0.04, 0.03), T.windowBlue, [0, 2.13, 0.63]);
  });

  // Bridge tower, rear right
  const tower = r.frame([1.12, 0, -1.1]);
  tower.add(loft([[0.6, 0.86, 0.86, 0.2], [1.5, 0.7, 0.7, 0.17], [1.95, 0.62, 0.62, 0.15]]), T.pale);
  tower.add(loft([[1.86, 0.62, 0.62, 0.15], [2.04, 0.98, 0.94, 0.24], [2.1, 1.0, 0.96, 0.25]]), S.gunmetal);
  tower.add(loft([[2.08, 0.9, 0.86, 0.22], [2.28, 0.84, 0.8, 0.2]]), S.glass);
  tower.add(loft([[2.13, 0.885, 0.845, 0.216], [2.17, 0.88, 0.84, 0.214]]), T.window);
  radial(8, Math.PI / 8, (a) => tower.frame([0, 0, 0], a).add(chip(0.035, 0.22, 0.03), S.gunmetal, [0, 2.18, 0.462], [-0.12, 0, 0]));
  tower.add(loft([[2.26, 0.92, 0.88, 0.22], [2.29, 1.0, 0.96, 0.25], [2.35, 1.0, 0.96, 0.25], [2.42, 0.7, 0.66, 0.17]]), S.armor);
  tower.add(slab(0.4, 0.06, 0.36, 0.1), S.gunmetal, [0, 2.43, 0]);
  tower.add(block(0.14, 0.8, 0.12, { bevel: 0.03 }), S.armorDark, [0, 1.45, 0.38], [-0.07, 0, 0]);
  for (let i = 0; i < 4; i++) tower.add(chip(0.07, 0.05, 0.02), T.window, [0.2, 1.3 + i * 0.15, 0.36 - i * 0.012], [-0.07, 0, 0], true);
  tower.pipe([[0.36, 0.9, 0.2], [0.42, 1.4, 0.24], [0.38, 1.9, 0.2]], 0.035, S.brass);
  antenna(tower, [0.32, 2.38, -0.3], 0.42);
  antenna(tower, [-0.34, 2.38, -0.28], 0.3);
  const top = tower.on('array');
  top.add(cylinder(0.05, 0.07, 0.12, 8), S.steel, [0, 2.5, 0]);
  top.add(block(0.52, 0.12, 0.05, { bevel: 0.015 }), T.pale, [0, 2.58, 0.02]);
  top.add(chip(0.44, 0.03, 0.02), S.lightBlue, [0, 2.58, 0.05]);

  // Radar, rear left
  r.add(slab(0.8, 0.14, 0.8, 0.22), S.steel, [-1.12, 1.5, -1.12]);
  r.add(loft([[0.9, 0.9, 0.9, 0.26], [1.46, 0.7, 0.7, 0.2]]), T.pale, [-1.12, 0, -1.12]);
  const radar = r.on('radar').frame([-1.12, 0, -1.12]);
  radar.add(cylinder(0.12, 0.17, 0.16, 12), S.gunmetal, [0, 1.62, 0]);
  radar.add(block(0.08, 0.26, 0.12, { bevel: 0.02 }), S.steel, [0.13, 1.76, -0.02], [0, 0, 0], true);
  dish(radar, [0, 1.92, 0.02], 0.46, 0.62);
  radar.add(block(0.18, 0.14, 0.14, { bevel: 0.03 }), S.hazard, [0, 1.8, -0.2]);

  // Front docking bay with ramp, clamps and lit interior
  r.add(loft([[0, 1.78, 0.68, 0.12], [0.74, 1.74, 0.62, 0.14], [0.98, 1.5, 0.4, 0.12, 0, -0.08]]), T.pale, [0, 0, 1.78]);
  roofPlate(r, [0, 0.93, 1.94], 1.24, 0.34, [0.62, 0, 0]);
  bayDoor(r, [0, 0.06, 2.16], 1.0, 0.56, { frame: S.gunmetal, segments: 3, shutter: null });
  for (const [part, s] of [['doorL', 1], ['doorR', -1]] as const) {
    const leaf = r.on(part);
    leaf.add(block(0.5, 0.54, 0.05, { bevel: 0.018 }), T.pale, [0.25 * s, 0.33, 2.16]);
    leaf.add(block(0.3, 0.16, 0.03, { bevel: 0.01 }), T.mid, [0.26 * s, 0.42, 2.185]);
    leaf.add(block(0.3, 0.16, 0.03, { bevel: 0.01 }), T.mid, [0.26 * s, 0.22, 2.185]);
    leaf.add(chip(0.05, 0.5, 0.02), S.hazard, [0.045 * s, 0.33, 2.185]);
  }
  hazard(r, [0, 0.79, 2.185], 1.2, 0.08, [Math.PI / 2 - 0.12, 0, 0]);
  r.add(plate([[-0.62, -0.13], [0.62, -0.13], [0.5, 0.13], [-0.5, 0.13]], 0.05, 0.012), S.gunmetal, [0, 0.03, 2.2], [-Math.PI / 2 + 0.12, 0, 0]);
  r.on('glow').add(chip(0.98, 0.5, 0.02), T.furnace, [0, 0.33, 2.145]);
  for (const x of [-0.3, -0.1, 0.1, 0.3]) r.add(chip(0.04, 0.5, 0.02), S.frame, [x, 0.33, 2.153]);
  for (const [part, s] of [['clampL', 1], ['clampR', -1]] as const) {
    const c = r.on(part);
    c.add(block(0.14, 0.3, 0.18, { bevel: 0.03, taper: [0.8, 0.8] }), S.hazard, [0.66 * s, 0.58, 2.2]);
    c.add(cylinder(0.05, 0.05, 0.2, 8), S.steel, [0.66 * s, 0.72, 2.2], [0, 0, Math.PI / 2]);
  }

  // Side bays, back machinery
  for (const s of [1, -1]) {
    const side = r.frame([0, 0, 0], (Math.PI / 2) * s);
    side.add(loft([[0, 1.24, 0.5, 0.1], [0.64, 1.2, 0.42, 0.12], [0.8, 1.0, 0.2, 0.08, 0, -0.1]]), S.hull, [0, 0, 1.94]);
    bayDoor(side, [0, 0.05, 2.14], 0.7, 0.42, { segments: 3, frame: S.armorDark });
    vent(side, [0, 0.86, 2.02], 0.6, 0.18, 4, [1.1, 0, 0]);
  }
  const back = r.frame([0, 0, 0], Math.PI);
  back.add(loft([[0.05, 1.7, 0.5, 0.12], [0.8, 1.5, 0.36, 0.1]]), S.gunmetal, [0, 0, 1.94]);
  back.add(cylinder(0.2, 0.24, 0.24, 14), S.steel, [0.42, 0.44, 2.12], [Math.PI / 2, 0, 0], true);
  back.add(rod(0.14, 0.02, 14), T.furnace, [0.42, 0.44, 2.245], [Math.PI / 2, 0, 0], true);
  for (const x of [-0.6, 0, 0.6]) back.pipe([[x, 0.6, 2.1], [x, 1.0, 2.0], [x * 0.95, 1.16, 1.5]], 0.05, x === 0 ? S.brass : S.steel);

  // Deck fans on the front corners, railings, markings and lamps
  for (const [part, s] of [['fanL', 1], ['fanR', -1]] as const) {
    r.add(slab(0.84, 0.1, 0.84, 0.3), S.armorDark, [1.42 * s, 1.03, 1.36], [0, 0, 0]);
    fanWell(r, [1.42 * s, 1.1, 1.36], 0.29);
    fanBlades(r.on(part), [1.42 * s, 1.1, 1.36], 0.28, 6);
    railing(r, [2.02 * s, 1.04, 0], 1.0, 5, Math.PI / 2);
    r.add(rod(0.075, 0.46, 8), S.steel, [1.05 * s, 1.24, 1.05]);
    r.add(block(0.2, 0.2, 0.42, { bevel: 0.04 }), S.gunmetal, [0.5 * s, 1.12, -1.6]);
  }
  digits(r, [0, 1.115, 1.56], '01', 0.2);
  const lamps = r.on('blinkers');
  for (const [x, z] of [[1.98, 0.76], [-1.98, 0.76], [1.98, -0.76], [-1.98, -0.76], [0.84, 1.84], [-0.84, 1.84]] as const) {
    r.add(rod(0.05, 0.08, 8, 0.045), S.gunmetal, [x, 1.05, z]);
    lamps.add(rod(0.032, 0.05, 6, 0.025), S.lightRed, [x, 1.11, z]);
  }
  if (kind === 'orbital') uplink(r);
  else if (kind === 'fortress') guns(r);
  else r.on('beacon').add(rod(0.02, 0.34, 6, 0.012), S.steel, [0, 2.36, 0]).add(sphere(0.035, 8), S.lightRed, [0, 2.54, 0]);
  const pistons = r.on('pistons');
  radial(4, Math.PI / 4, (a) => pistons.frame([0, 0, 0], a).add(cylinder(0.07, 0.07, 0.16, 10), S.brass, [0.24, 1.08, 1.62]).add(cylinder(0.07, 0.07, 0.16, 10), S.brass, [-0.24, 1.08, 1.62]));
  lamp(r, [0.46, 1.0, 1.98], T.window);
  lamp(r, [-0.46, 1.0, 1.98], T.window);

  return b.build({ height: kind === 'plain' ? 2.6 : 3.2, radius: 2.55, muzzles: kind === 'fortress' ? [{ part: 'gunL', at: [0.34, 2.62, 2.3] }, { part: 'gunR', at: [-0.34, 2.62, 2.3] }] : [] }, (p, s) => {
    p.turret.ry = s.aim + Math.sin(s.time * 0.35 + s.seed * 6) * 0.5 * (1 - s.combat);
    p.gunL.z = -kick(s.sinceAttack, 0.5) * 0.28;
    p.gunR.z = -(s.sinceAttack > 0.12 ? kick(s.sinceAttack - 0.12, 0.5) : 0) * 0.28;
    p.uplink.ry = s.time * 0.22 + Math.sin(s.time * 0.5) * 0.4;
    p.pulse.y = blink(s.time, 1.1, 0.55) ? 0 : -0.12;
    const spin = s.time * (0.7 + s.busy * 9);
    p.fanL.ry = spin;
    p.fanR.ry = -spin - 0.4;
    p.radar.ry = s.time * 0.55;
    p.array.ry = Math.sin(s.time * 0.4) * 1.3;
    p.ring.ry = s.time * (0.12 + s.busy * 1.6);
    p.beacon.ry = s.time;
    p.blinkers.y = blink(s.time, 1.6, 0.4) ? 0 : -0.06;
    const pump = Math.sin(s.time * 5) * s.busy;
    p.pistons.y = 0.03 + pump * 0.06;
    const open = Math.min(1, s.busy) * (0.17 + 0.05 * Math.sin(s.time * 1.3));
    p.doorL.x = open;
    p.doorR.x = -open;
    p.doorL.sx = p.doorR.sx = 1 - s.busy * 0.42;
    const clamp = 0.12 * (0.5 + 0.5 * Math.sin(s.time * 2.4)) * s.busy;
    p.clampL.x = -clamp;
    p.clampR.x = clamp;
  });
}

function guns(r: Rig): void {
  const t = r.on('turret');
  t.add(lathe([[0.98, 2.04], [1.02, 2.1], [1.0, 2.22], [0.86, 2.28]], 28, true), S.gunmetal);
  t.add(loft([[2.24, 1.7, 1.6, 0.42], [2.5, 1.62, 1.5, 0.4], [2.86, 1.16, 1.0, 0.3, 0, -0.1]]), S.armor);
  t.add(slab(0.7, 0.08, 0.5, 0.14), T.pale, [0, 2.89, -0.14]);
  t.add(block(0.24, 0.42, 1.1, { bevel: 0.05, taper: [0.7, 0.8] }), T.pale, [0.86, 2.5, -0.06], [0, 0, 0.1], true);
  t.add(block(1.0, 0.36, 0.42, { bevel: 0.06 }), S.gunmetal, [0, 2.5, -0.86]);
  vent(t, [0, 2.7, -0.86], 0.7, 0.26, 4);
  t.add(chip(0.34, 0.05, 0.03), S.lightRed, [0, 2.76, 0.52], [-0.4, 0, 0]);
  hazard(t, [0, 2.3, 0.82], 0.9, 0.07, [Math.PI / 2 - 0.1, 0, 0]);
  antenna(t, [-0.42, 2.86, -0.4], 0.4);
  for (const [part, s] of [['gunL', 1], ['gunR', -1]] as const) {
    const gun = r.on(part);
    gun.add(block(0.34, 0.34, 0.5, { bevel: 0.05 }), S.steel, [0.34 * s, 2.62, 0.74]);
    gun.add(cylinder(0.11, 0.14, 1.2, 14), S.gunmetal, [0.34 * s, 2.62, 1.5], [Math.PI / 2, 0, 0]);
    gun.add(cylinder(0.16, 0.16, 0.24, 14), T.pale, [0.34 * s, 2.62, 2.12], [Math.PI / 2, 0, 0]);
    gun.add(rod(0.09, 0.02, 12), S.frame, [0.34 * s, 2.62, 2.245], [Math.PI / 2, 0, 0]);
  }
  // Armour slabs lean on the terrace between the legs
  radial(4, Math.PI / 4, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(1.0, 0.62, 0.2, { bevel: 0.05, taper: [0.8, 0.7] }), S.armor, [0, 1.3, 1.78], [-0.3, 0, 0]);
    f.add(block(0.5, 0.1, 0.24, { bevel: 0.03 }), S.hazard, [0, 1.62, 1.68], [-0.3, 0, 0]);
  });
}

function uplink(r: Rig): void {
  const head = r.on('uplink');
  head.add(cylinder(0.26, 0.32, 0.16, 16), S.gunmetal, [0, 2.3, 0]);
  head.add(block(0.12, 0.5, 0.2, { bevel: 0.03 }), T.pale, [0.27, 2.55, -0.04], [0, 0, 0.08], true);
  head.add(cylinder(0.09, 0.09, 0.62, 12), S.steel, [0, 2.7, -0.04], [0, 0, Math.PI / 2]);
  dish(head, [0, 2.72, 0.04], 0.92, 0.85, T.pale, 32);
  head.add(block(0.34, 0.26, 0.3, { bevel: 0.05 }), S.armor, [0, 2.6, -0.32]);
  head.add(chip(0.2, 0.05, 0.03), T.windowBlue, [0, 2.62, -0.48]);
  head.add(block(0.5, 0.05, 0.06, { bevel: 0.015 }), S.hazard, [0, 2.44, -0.2]);
  // Masts on the terrace corners carry the beam guides
  radial(4, Math.PI / 4, (a) => {
    const mast = r.frame([0, 0, 0], a);
    mast.add(slab(0.44, 0.14, 0.44, 0.12, 0.03), S.gunmetal, [0, 1.13, 1.72]);
    mast.add(block(0.2, 1.1, 0.18, { bevel: 0.035, taper: [0.55, 0.55], shear: [0, -0.16] }), S.armor, [0, 1.72, 1.64]);
    mast.add(block(0.26, 0.09, 0.24, { bevel: 0.02 }), S.steel, [0, 1.6, 1.66]);
    mast.add(block(0.05, 0.42, 0.3, { bevel: 0.015, taper: [1, 0.5] }), T.pale, [0.13, 2.2, 1.5], [0, 0, 0.12], true);
    mast.add(chip(0.05, 0.5, 0.02), T.windowBlue, [0, 1.85, 1.72], [-0.14, 0, 0]);
    const tip = r.on('pulse').frame([0, 0, 0], a);
    tip.add(sphere(0.07, 12), S.lightBlue, [0, 2.36, 1.48]);
  });
}
