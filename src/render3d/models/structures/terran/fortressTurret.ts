import { cylinder, lathe, S, TAU, type Surface, type Vec3 } from '../../../kit';
import { antenna, arc, bolts, boltRow, box, chamfered, chip, hazard, loft, radial, rod, slab, T, vent, type Rig } from './parts';

const FORWARD: Vec3 = [Math.PI / 2, 0, 0];

/** Barbette, twin heavy guns and the armour skirts that dig the hall in. */
export function fortressTurret(r: Rig): void {
  skirts(r);
  // Barbette
  r.add(lathe([[1.0, 1.88], [1.0, 1.98], [0.94, 2.04], [0.6, 2.04]], 32, true), S.steel);
  const guard = arc(chamfered([[0.98, 1.9], [1.14, 1.86], [1.12, 2.04], [1.0, 2.1]], 0.02), TAU / 8 - 0.06, 4);
  radial(8, 0, (a, i) => r.frame([0, 0, 0], a).add(guard, i % 2 ? S.steel : T.pale));

  // Glowing collar, shown while the hall works
  r.on('heat').add(lathe([[1.2, 1.98], [1.18, 2.04], [1.13, 2.06], [1.11, 2.0]], 32, true), T.work);

  const m = r.on('mount');
  m.add(lathe([[0.94, 2.03], [0.96, 2.1], [0.94, 2.18], [0.84, 2.2]], 32, true), S.gunmetal);
  const t = r.on('turret');
  radial(20, 0, (a) => t.frame([0, 0, 0], a).add(chip(0.05, 0.05, 0.03), S.steel, [0, 2.13, 0.95]));
  // House: low, wide and faceted, open at the front for the gun cradle
  t.add(loft([[2.18, 1.7, 1.58, 0.42, 0, -0.1], [2.26, 1.86, 1.74, 0.46, 0, -0.1], [2.36, 1.86, 1.74, 0.46, 0, -0.1]]), S.gunmetal);
  t.add(loft([[2.34, 1.8, 1.68, 0.45, 0, -0.1], [2.38, 1.9, 1.78, 0.48, 0, -0.1], [2.46, 1.9, 1.78, 0.48, 0, -0.1], [2.73, 1.34, 1.2, 0.36, 0, -0.2], [2.76, 1.26, 1.12, 0.33, 0, -0.2]]), S.armor);
  // Seams, add-on plates and bolts on the sloped flanks
  for (const z of [-0.52, 0.12]) t.add(chip(0.44, 0.02, 0.035), S.frame, [0.81, 2.6, z], [0, 0, -0.77], true);
  t.add(box(0.32, 0.05, 0.44, { bevel: 0.018 }), T.shell, [0.82, 2.61, -0.2], [0, 0, -0.77], true);
  t.add(chip(0.16, 0.02, 0.3), S.armorDark, [0.84, 2.635, -0.2], [0, 0, -0.77], true);
  t.add(box(0.14, 0.24, 1.0, { bevel: 0.04, taper: [0.7, 0.9] }), T.shell, [0.97, 2.32, -0.12], [0, 0, 0.1], true);
  for (const z of [-0.45, -0.12, 0.21]) t.add(chip(0.03, 0.09, 0.2), S.armorDark, [1.035, 2.33, z], [0, 0, 0.18], true);
  t.add(slab(0.86, 0.08, 0.9, 0.2, 0.025), T.shell, [0, 2.79, -0.24]);
  for (const z of [-0.52, -0.42]) for (const s of [1, -1]) t.add(chip(0.26, 0.012, 0.045), S.armor, [0.1 * s, 2.832, z], [0, 0.5 * s, 0]);
  t.add(slab(0.2, 0.03, 0.34, 0.04, 0.01), S.gunmetal, [-0.27, 2.835, -0.1]);
  t.add(cylinder(0.13, 0.15, 0.06, 14), S.steel, [0.24, 2.84, -0.02]);
  t.add(chip(0.2, 0.02, 0.035), S.hazard, [0.24, 2.875, -0.02], [0, 0.5, 0]);
  // Commander's sight
  const sight = r.on('sight');
  sight.add(cylinder(0.12, 0.15, 0.08, 14), S.gunmetal, [0, 2.86, -0.2]);
  sight.add(box(0.2, 0.13, 0.22, { bevel: 0.03, taper: [0.85, 0.8] }), T.pale, [0, 2.95, -0.19]);
  sight.add(chip(0.13, 0.06, 0.02), S.lightRed, [0, 2.955, -0.075]);

  // Bustle with magazines and heat vents
  t.add(box(1.16, 0.36, 0.42, { bevel: 0.05, taper: [0.92, 0.8] }), S.armorDark, [0, 2.44, -1.02]);
  vent(t, [0, 2.63, -1.02], 0.5, 0.28, 5);
  for (const s of [1, -1]) {
    t.add(cylinder(0.12, 0.12, 0.32, 14), S.steel, [0.42 * s, 2.66, -1.02], FORWARD);
    t.add(rod(0.075, 0.02, 12), T.furnace, [0.42 * s, 2.66, -1.185], FORWARD);
    // Ammunition feed from the bustle to each breech
    t.pipe([[0.36 * s, 2.62, -0.84], [0.5 * s, 2.8, -0.5], [0.5 * s, 2.76, -0.08], [0.42 * s, 2.6, 0.2]], 0.055, S.brass, 7);
    antenna(t, [0.52 * s, 2.58, -1.12], 0.5 + s * 0.08);
    // Cheeks of the gun cradle
    t.add(box(0.1, 0.34, 0.5, { bevel: 0.03, taper: [1, 0.7] }), S.steel, [0.68 * s, 2.44, 0.76]);
  }
  t.add(box(0.32, 0.36, 0.54, { bevel: 0.05, taper: [0.8, 0.6], shear: [0, -0.1] }), S.armor, [0, 2.44, 0.74]);
  t.add(chip(0.16, 0.05, 0.03), S.lightRed, [0, 2.5, 0.98], [-0.5, 0, 0]);
  t.add(cylinder(0.09, 0.09, 1.3, 12), S.gunmetal, [0, 2.44, 0.66], [0, 0, Math.PI / 2]);
  hazard(t, [0, 2.33, 0.785], 1.3, 0.08, [Math.PI / 2, 0, 0]);

  for (const [part, s] of [['gunL', 1], ['gunR', -1]] as const) {
    const gun = r.on(part).frame([0.42 * s, 2.44, 0]);
    const tube = (r0: number, r1: number, length: number, z: number, surface: Surface, segments = 16): void => {
      gun.add(cylinder(r1, r0, length, segments), surface, [0, 0, z], FORWARD);
    };
    gun.add(box(0.4, 0.38, 0.5, { bevel: 0.05 }), T.pale, [0, 0, 0.62]);
    gun.add(box(0.3, 0.08, 0.36, { bevel: 0.02 }), S.armor, [0, 0.21, 0.62]);
    tube(0.215, 0.195, 0.34, 1.02, S.gunmetal);
    tube(0.155, 0.14, 0.86, 1.5, S.steel);
    for (const z of [1.22, 1.32, 1.42]) tube(0.19, 0.19, 0.045, z, S.gunmetal);
    tube(0.18, 0.18, 0.1, 1.72, S.hazard);
    // Muzzle brake with side ports
    tube(0.19, 0.215, 0.34, 2.08, S.gunmetal);
    tube(0.232, 0.232, 0.06, 1.95, T.pale);
    tube(0.232, 0.232, 0.05, 2.24, T.pale);
    gun.add(chip(0.44, 0.1, 0.07), T.black, [0, 0, 2.06]).add(chip(0.44, 0.1, 0.05), T.black, [0, 0, 2.16]);
    gun.add(rod(0.14, 0.02, 14), T.black, [0, 0, 2.262], FORWARD);
    // Recoil cylinders above the tube
    for (const x of [-0.09, 0.09]) gun.strut([x, 0.2, 0.84], [x, 0.19, 1.24], 0.035, T.chrome, 8);
    gun.add(box(0.26, 0.09, 0.08, { bevel: 0.02 }), S.steel, [0, 0.18, 1.24]);
  }
}

/** Sloped armour from the rim to the ground, heavier in front of the legs. */
function skirts(r: Rig): void {
  radial(4, Math.PI / 4, (a, i) => {
    const f = r.frame([0, 0, 0], a);
    // Bastion around the leg: footing, battered core, separate armour bricks on the outside
    f.add(loft([[0, 1.36, 1.14, 0.34, 0, 2.16], [0.1, 1.36, 1.14, 0.34, 0, 2.16], [0.14, 1.28, 1.06, 0.32, 0, 2.16]]), S.gunmetal);
    f.add(loft([[0.12, 1.2, 1.0, 0.3, 0, 2.15], [0.9, 1.0, 0.86, 0.25, 0, 2.12]]), S.steel);
    for (const x of [-0.24, 0.24]) {
      f.add(box(0.44, 0.4, 0.12, { bevel: 0.03, taper: [0.94, 0.9] }), S.hull, [x * 1.02, 0.36, 2.645], [-0.09, 0, 0]);
      f.add(box(0.41, 0.36, 0.12, { bevel: 0.03, taper: [0.94, 0.9] }), S.armor, [x * 0.94, 0.77, 2.6], [-0.09, 0, 0]);
    }
    f.add(box(0.09, 0.8, 0.14, { bevel: 0.02 }), T.pale, [0, 0.55, 2.65], [-0.09, 0, 0]);
    f.on('lights').add(chip(0.22, 0.05, 0.03), T.windowBlue, [0, 0.86, 2.69], [-0.09, 0, 0]);
    for (const s of [1, -1]) {
      const corner = f.frame([0.56 * s, 0, 2.48], 0.79 * s);
      corner.add(box(0.36, 0.76, 0.1, { bevel: 0.025, taper: [0.86, 0.9] }), T.pale, [0, 0.5, 0.01], [-0.1, 0, 0]);
      corner.add(chip(0.2, 0.03, 0.03), S.hazard, [0, 0.24, 0.085], [-0.1, 0, 0]);
      const flank = f.frame([0.62 * s, 0, 2.12], (Math.PI / 2) * s);
      flank.add(box(0.46, 0.7, 0.1, { bevel: 0.025, taper: [0.92, 0.9] }), S.hull, [0, 0.52, -0.05], [-0.13, 0, 0]);
      for (const y of [0.36, 0.5, 0.64]) flank.add(chip(0.24, 0.03, 0.03), S.gunmetal, [0, y, 0.035 - y * 0.13], [-0.13, 0, 0]);
    }
    // Armoured roof with a cooling grille; the front pair carries smoke launchers
    f.add(slab(1.02, 0.1, 0.9, 0.26, 0.035), S.hull, [0, 1.02, 2.13]);
    f.add(slab(0.78, 0.07, 0.68, 0.2, 0.025), i % 3 ? S.steel : S.armor, [0, 1.095, 2.13]);
    vent(f, [0, 1.13, 2.13], 0.4, 0.34, 5);
    const sign = f.on(i % 2 ? 'signB' : 'signA');
    for (const s of [1, -1]) sign.add(chip(0.07, 0.05, 0.42), T.work, [0.31 * s, 1.14, 2.13]);
    bolts(f, [0, 1.075, 2.13], 0.8, 0.7, 0.026);
    if (i === 0 || i === 3) for (const x of [-0.12, 0, 0.12]) f.add(cylinder(0.04, 0.045, 0.16, 8), S.gunmetal, [x, 1.13, 2.52], [0.7, 0, 0]);
    f.add(box(0.86, 0.34, 0.14, { bevel: 0.04, taper: [0.8, 0.8] }), T.pale, [0, 1.22, 1.6], [-0.42, 0, 0]);
    f.add(chip(0.5, 0.05, 0.03), S.hazard, [0, 1.23, 1.68], [-0.42, 0, 0]);
  });
  // Rim plates between the legs, leaving the hangar free
  const plate = arc(chamfered([[2.0, 0.1], [2.24, 0.1], [2.18, 0.62], [2.08, 0.66]], 0.025), 0.2, 3);
  for (let q = 0; q < 4; q++) {
    for (const s of [1, -1]) r.frame([0, 0, 0], (q * Math.PI) / 2 + s * 0.44).add(plate, S.hull);
  }
  boltRow(r, [-0.5, 1.345, 1.44], [0.5, 1.345, 1.44], 6);
}
