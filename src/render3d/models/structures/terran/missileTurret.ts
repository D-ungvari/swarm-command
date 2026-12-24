import { block, cylinder, kick, lathe, ModelBuilder, plate, S, type Model, type Vec3 } from '../../../kit';
import { blink, chip, dish, hazard, loft, radial, Rig, rod, slab, T } from './parts';

/** Twin missile racks on a rotating head. Scans when idle, tracks `aim` in combat and rocks back on launch. */
export function missileTurret(): Model {
  const b = new ModelBuilder();
  b.part('base').part('head', [0, 0.62, 0]).part('racks', [0, 0.9, 0], 'head').part('sensor', [0, 1.14, -0.12], 'head').part('lamps', [0, 0.2, 0]);
  const base = new Rig(b, 'base');

  base.add(loft([[0, 0.9, 0.9, 0.2], [0.07, 0.9, 0.9, 0.2], [0.11, 0.84, 0.84, 0.18]]), S.gunmetal);
  radial(4, Math.PI / 4, (a) => {
    const f = base.frame([0, 0, 0], a);
    f.add(block(0.2, 0.2, 0.3, { bevel: 0.035, taper: [0.8, 0.4], shear: [0, -0.05] }), S.armor, [0, 0.18, 0.4]);
    f.add(cylinder(0.03, 0.03, 0.32, 8), T.pale, [0, 0.36, 0.25], [-0.5, 0, 0]);
  });
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) hazard(base.frame([0, 0, 0], yaw), [0, 0.118, 0.39], 0.34, 0.05);
  base.add(cylinder(0.2, 0.28, 0.34, 18), T.pale, [0, 0.27, 0]);
  base.add(cylinder(0.25, 0.25, 0.05, 18), S.steel, [0, 0.36, 0]);
  base.add(cylinder(0.17, 0.17, 0.16, 16), S.gunmetal, [0, 0.5, 0]);
  base.add(block(0.14, 0.18, 0.05, { bevel: 0.015 }), S.gunmetal, [0, 0.24, 0.25]);
  base.add(chip(0.08, 0.03, 0.02), T.windowBlue, [0, 0.28, 0.28]);

  const head = base.on('head');
  head.add(cylinder(0.24, 0.21, 0.08, 20), S.steel, [0, 0.61, 0]);
  head.add(loft([[0.64, 0.34, 0.44, 0.08], [0.74, 0.38, 0.5, 0.09], [0.96, 0.32, 0.4, 0.08], [1.0, 0.26, 0.34, 0.06]]), S.armor);
  head.add(block(0.18, 0.09, 0.08, { bevel: 0.02 }), S.gunmetal, [0, 0.8, 0.23]);
  head.add(chip(0.13, 0.035, 0.02), S.lightRed, [0, 0.81, 0.275]);
  head.add(block(0.16, 0.16, 0.14, { bevel: 0.03 }), S.gunmetal, [0, 0.8, -0.26]);
  head.add(cylinder(0.06, 0.06, 0.62, 12), S.gunmetal, [0, 0.9, 0], [0, 0, Math.PI / 2]);
  head.pipe([[0.1, 0.72, -0.26], [0.2, 0.7, -0.24], [0.24, 0.84, -0.12]], 0.022, S.rubber);
  head.pipe([[-0.1, 0.72, -0.26], [-0.2, 0.7, -0.24], [-0.24, 0.84, -0.12]], 0.022, S.rubber);

  // Racks: pods of four tubes each, tilted up, warheads showing
  const racks = base.on('racks');
  const tilt = 0.42;
  const muzzles: { part: string; at: Vec3 }[] = [];
  for (const s of [1, -1]) {
    const local = (x: number, y: number, z: number): Vec3 => [
      x + 0.33 * s, 0.94 + y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt),
    ];
    const rot: Vec3 = [-tilt, 0, 0];
    racks.add(block(0.27, 0.27, 0.56, { bevel: 0.035 }), S.armor, local(0, 0, 0), rot);
    racks.add(block(0.29, 0.29, 0.06, { bevel: 0.02 }), T.pale, local(0, 0, 0.26), rot);
    racks.add(block(0.285, 0.285, 0.07, { bevel: 0.02 }), S.gunmetal, local(0, 0, -0.17), rot);
    racks.add(chip(0.24, 0.24, 0.012), T.black, local(0, 0, 0.288), rot);
    racks.add(chip(0.05, 0.012, 0.26), T.mark, local(0.05 * s, 0.138, 0.06), rot);
    racks.add(chip(0.18, 0.012, 0.045), S.hazard, local(0, 0.138, -0.09), rot);
    for (const x of [-0.06, 0.06]) for (const y of [-0.06, 0.06]) {
      const up: Vec3 = [Math.PI / 2 - tilt, 0, 0];
      racks.add(lathe([[0.042, -0.02], [0.055, -0.02], [0.055, 0.03], [0.042, 0.03]], 12, true), S.steel, local(x, y, 0.295), up);
      racks.add(cylinder(0.008, 0.036, 0.09, 10, 0), T.pale, local(x, y, 0.32), up);
      racks.add(rod(0.012, 0.03, 6, 0.004), S.lightRed, local(x, y, 0.37), up);
      racks.add(cylinder(0.045, 0.035, 0.05, 10), S.gunmetal, local(x, y, -0.3), up);
    }
    muzzles.push({ part: 'racks', at: local(0, 0, 0.4) });
  }
  // Crown sensor
  const sensor = base.on('sensor');
  sensor.add(cylinder(0.05, 0.07, 0.1, 10), S.gunmetal, [0, 1.04, -0.02]);
  dish(sensor, [0, 1.16, 0], 0.14, 0.35);
  head.add(plate([[-0.1, 0], [0.1, 0], [0.05, 0.12], [-0.05, 0.12]], 0.04, 0.01), S.armorDark, [0, 0.98, -0.16]);
  for (const [x, z] of [[0.36, 0], [-0.36, 0]] as const) base.on('lamps').add(rod(0.03, 0.05, 8, 0.022), S.lightRed, [x, 0.13, z]);

  return b.build({ height: 1.3, radius: 0.62, muzzles }, (p, s) => {
    const recoil = kick(s.sinceAttack, 0.35);
    const scan = Math.sin(s.time * 0.45 + s.seed * 6.28) * 1.7;
    p.head.ry = scan * (1 - s.combat) + s.aim * s.combat;
    p.racks.rx = 0.16 * (1 - s.combat) - recoil * 0.16;
    p.racks.z = -recoil * 0.07;
    p.head.rx = -recoil * 0.05;
    p.sensor.ry = s.time * (1.4 + s.combat * 3);
    p.lamps.y = blink(s.time, s.combat > 0.5 ? 0.4 : 1.7, 0.45, s.seed) ? 0 : -0.05;
  });
}
