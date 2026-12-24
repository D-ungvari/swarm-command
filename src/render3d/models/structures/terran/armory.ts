import { block, cylinder, lathe, ModelBuilder, plate, S, type Model } from '../../../kit';
import { bayDoor, blink, chip, hazard, lamp, loft, radial, Rig, rod, slab, T, vent } from './parts';

/** Squat bunker under overlapping armour shingles, flanked by shell racks and a pair of drop hammers. */
export function armory(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('cap', [0, 1.36, 0]).part('hamL', [1.12, 0.9, 0.42]).part('hamR', [-1.12, 0.9, 0.42])
    .part('glow', [0, 0.4, 0]).part('lamps', [0, 0.7, 0]).part('petalN', [0, 1.22, -0.42]).part('petalS', [0, 1.22, 0.42]).part('petalE', [0.42, 1.22, 0]).part('petalW', [-0.42, 1.22, 0]);
  const r = new Rig(b, 'body');

  r.add(loft([[0, 2.74, 2.74, 0.62], [0.12, 2.74, 2.74, 0.62], [0.18, 2.62, 2.62, 0.6]]), S.gunmetal);
  r.add(loft([[0.12, 2.3, 2.3, 0.56], [0.62, 2.14, 2.14, 0.52]]), T.pale);

  // Three shingled tiers; straight sides in team colour, corners in bare plate
  const tiers = [[1.0, 0.6, 1.36, 0.46, 0.62], [0.74, 0.86, 1.0, 0.42, 0.6], [0.48, 1.1, 0.66, 0.36, 0.52]] as const;
  r.add(loft([[0.5, 2.0, 2.0, 0.5], [1.12, 0.9, 0.9, 0.24]]), S.gunmetal);
  radial(4, 0, (a) => {
    const f = r.frame([0, 0, 0], a);
    tiers.forEach(([z, y, w, d, pitch], i) => {
      const shingle = plate([[-w / 2, -d / 2], [w / 2, -d / 2], [w * 0.4, d / 2], [-w * 0.4, d / 2]], 0.085, 0.022);
      f.add(shingle, S.armor, [0, y + 0.06, z], [-Math.PI / 2 + pitch, 0, 0]);
      f.add(chip(w * 0.86, 0.035, 0.05), T.pale, [0, y - 0.02, z + d * 0.4], [pitch, 0, 0]);
      for (const x of [-0.36, 0.36]) f.add(rod(0.026, 0.03, 6), T.pale, [x * w, y + 0.02, z + d * 0.26], [pitch, 0, 0]);
      if (i === 0) f.add(chip(w * 0.3, 0.02, 0.06), S.gunmetal, [0, y + 0.115, z], [pitch, 0, 0]);
    });
  });
  radial(4, Math.PI / 4, (a) => {
    const f = r.frame([0, 0, 0], a);
    f.add(block(0.5, 0.1, 0.62, { bevel: 0.035, taper: [0.7, 1] }), T.pale, [0, 0.66, 1.12], [0.62, 0, 0]);
    f.add(block(0.34, 0.1, 0.5, { bevel: 0.03 }), S.hull, [0, 0.92, 0.78], [0.6, 0, 0]);
    f.add(block(0.62, 0.52, 0.24, { bevel: 0.05, taper: [0.9, 0.5] }), S.armor, [0, 0.36, 1.38]);
    f.add(chip(0.26, 0.05, 0.03), T.windowBlue, [0, 0.42, 1.458], [-0.12, 0, 0]);
  });
  // Crown: missile silo hatch, four petals over a lit core
  r.add(loft([[1.04, 1.0, 1.0, 0.3], [1.14, 1.0, 1.0, 0.3], [1.18, 0.92, 0.92, 0.28]]), S.steel);
  r.add(rod(0.36, 0.03, 20), T.black, [0, 1.18, 0]);
  r.on('glow').add(rod(0.3, 0.03, 20), T.furnace, [0, 1.19, 0]);
  const cap = r.on('cap');
  for (const x of [-0.12, 0.12]) for (const z of [-0.12, 0.12]) {
    cap.add(cylinder(0.075, 0.075, 0.3, 12), T.mark, [x, 1.08, z]);
    cap.add(cylinder(0.012, 0.075, 0.14, 12, 0.004), S.hazard, [x, 1.3, z]);
  }
  for (const [part, a] of [['petalS', 0], ['petalE', Math.PI / 2], ['petalN', Math.PI], ['petalW', -Math.PI / 2]] as const) {
    const f = r.on(part).frame([0, 0, 0], a);
    f.add(plate([[-0.38, 0], [0.38, 0], [0.03, 0.36], [-0.03, 0.36]], 0.06, 0.016), S.armor, [0, 1.24, 0.38], [-Math.PI / 2 + 0.18, 0, 0]);
    f.add(chip(0.24, 0.012, 0.04), S.hazard, [0, 1.285, 0.28], [0.18, 0, 0]);
    r.frame([0, 0, 0], a).add(cylinder(0.04, 0.04, 0.6, 8), S.gunmetal, [0, 1.22, 0.42], [0, 0, Math.PI / 2]);
  }

  // Front gate and rear vents
  r.add(loft([[0.1, 1.24, 0.5, 0.1], [0.66, 1.16, 0.42, 0.1], [0.8, 0.96, 0.24, 0.06, 0, -0.08]]), S.hull, [0, 0, 1.04]);
  bayDoor(r, [0, 0.12, 1.36], 0.72, 0.42, { segments: 3, frame: S.gunmetal, shutter: T.mid });
  hazard(r, [0, 0.13, 1.42], 0.7, 0.08);
  r.add(block(0.9, 0.4, 0.2, { bevel: 0.05, taper: [0.9, 0.6] }), S.gunmetal, [0, 0.36, -1.24]);
  vent(r, [0, 0.58, -1.2], 0.7, 0.14, 4);

  // Flanks: shell racks at the back, drop hammers at the front
  for (const s of [1, -1]) {
    r.add(block(0.34, 0.1, 1.0, { bevel: 0.025 }), S.steel, [1.2 * s, 0.2, -0.28]);
    r.add(block(0.08, 0.5, 0.08, { bevel: 0.015 }), S.steel, [1.32 * s, 0.4, -0.76]).add(block(0.08, 0.5, 0.08, { bevel: 0.015 }), S.steel, [1.32 * s, 0.4, 0.18]);
    r.add(block(0.07, 0.07, 1.02, { bevel: 0.015 }), S.hazard, [1.3 * s, 0.52, -0.29]);
    for (let i = 0; i < 4; i++) {
      const z = -0.64 + i * 0.235;
      r.add(cylinder(0.085, 0.09, 0.4, 12), i % 2 ? S.brass : T.pale, [1.17 * s, 0.44, z]);
      r.add(cylinder(0.02, 0.085, 0.2, 12, 0.01), i % 2 ? S.hazard : S.armor, [1.17 * s, 0.74, z]);
      r.add(cylinder(0.094, 0.094, 0.04, 12), S.gunmetal, [1.17 * s, 0.34, z]);
    }
    // Hammer frame
    for (const z of [0.42, 0.82]) r.add(block(0.12, 0.8, 0.1, { bevel: 0.02 }), S.gunmetal, [1.16 * s, 0.5, z]);
    r.add(block(0.32, 0.14, 0.56, { bevel: 0.035 }), S.armor, [1.16 * s, 0.94, 0.62]);
    r.add(cylinder(0.08, 0.09, 0.14, 12), S.gunmetal, [1.16 * s, 1.06, 0.62]);
    r.add(block(0.26, 0.12, 0.26, { bevel: 0.03 }), S.steel, [1.16 * s, 0.22, 0.62]);
    r.add(chip(0.14, 0.03, 0.14), T.furnace, [1.16 * s, 0.29, 0.62]);
    const ham = r.on(s > 0 ? 'hamL' : 'hamR');
    ham.add(cylinder(0.045, 0.045, 0.34, 10), T.pale, [1.16 * s, 0.78, 0.62]);
    ham.add(block(0.22, 0.15, 0.24, { bevel: 0.03 }), S.hazard, [1.16 * s, 0.58, 0.62]);
  }
  for (const s of [1, -1]) {
    r.add(lathe([[0.05, 0.12], [0.07, 0.14], [0.06, 0.34], [0.045, 0.36]], 10, true), S.gunmetal, [0.62 * s, 0, 1.28]);
    r.on('lamps').add(rod(0.035, 0.06, 8, 0.026), S.lightRed, [0.62 * s, 0.38, 1.28]);
    lamp(r, [0.3 * s, 1.17, 0.42], T.windowBlue, 0.02);
  }

  return b.build({ height: 1.4, radius: 1.62 }, (p, s) => {
    const w = s.busy;
    const slam = (phase: number): number => {
      const t = s.time * 1.1 + phase;
      const u = t - Math.floor(t);
      return u < 0.12 ? 1 - (u / 0.12) ** 2 : u < 0.3 ? 0 : (u - 0.3) / 0.7;
    };
    p.hamL.y = -0.14 + 0.18 * slam(0) * w + 0.06 * (1 - w);
    p.hamR.y = -0.14 + 0.18 * slam(0.5) * w + 0.06 * (1 - w);
    // Idle: petals breathe slightly; busy: they fold open and the warheads rise
    const open = w * 2.05 + (1 - w) * 0.05 * (1 + Math.sin(s.time * 0.8));
    p.petalS.rx = open;
    p.petalN.rx = -open;
    p.petalE.rz = -open;
    p.petalW.rz = open;
    p.cap.y = -0.3 + w * (0.26 + 0.05 * Math.sin(s.time * 1.2));
    p.cap.ry = s.time * 0.6 * w;
    p.lamps.y = blink(s.time, 1.4, 0.4, s.seed) ? 0 : -0.06;
  });
}
