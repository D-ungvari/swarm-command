import { block, cylinder, horn, lathe, ModelBuilder, plate, S, sphere, tint, type Model } from '../../../kit';
import { antenna, blink, chip, digits, dish, loft, radial, Rig, rod, slab, T, vent } from './parts';

const VIOLET = tint(S.biolume, 0x7a2cff, { glow: 1.9 });
const VIOLET_SOFT = tint(S.biolume, 0x6a34e0, { glow: 1.1 });
const DARK_GLASS = tint(S.glass, 0x1a1030, { metal: 0.7, rough: 0.06 });

/** Covert training site: faceted stealth hall with a swept fin and listening dish, curled round a black glass dome. */
export function ghostAcademy(): Model {
  const b = new ModelBuilder();
  b.part('body')
    .part('dish', [-0.86, 1.5, -0.86])
    .part('scan', [0.12, 0.34, 0.52]).part('iris', [0.12, 0.9, 0.52])
    .part('lamps', [0, 0.5, 0]).part('probeL', [1.16, 0.7, 0.96]).part('probeR', [-1.02, 0.7, 0.96]);
  const r = new Rig(b, 'body');

  r.add(loft([[0, 2.74, 2.74, 0.74], [0.08, 2.74, 2.74, 0.74], [0.13, 2.64, 2.64, 0.71]]), S.gunmetal);
  r.add(loft([[0.12, 2.4, 2.4, 0.64], [0.16, 2.36, 2.36, 0.63]]), T.mid);

  // Faceted hall across the back: low, wide and undercut like a stealth hull
  const hall = r.frame([0.1, 0, -0.68]);
  hall.add(loft([[0.12, 2.0, 1.0, 0.26], [0.36, 2.34, 1.24, 0.4]]), S.frame);
  hall.add(loft([[0.36, 2.34, 1.24, 0.4], [0.42, 2.36, 1.26, 0.41], [0.84, 1.62, 0.62, 0.2, 0, -0.08], [0.88, 1.52, 0.52, 0.17, 0, -0.08]]), S.armor);
  hall.add(loft([[0.33, 2.38, 1.28, 0.415], [0.35, 2.4, 1.3, 0.42], [0.39, 2.4, 1.3, 0.42], [0.41, 2.38, 1.28, 0.415]]), T.pale);
  hall.add(slab(1.2, 0.08, 0.34, 0.1, 0.025), S.gunmetal, [0.1, 0.9, -0.08]);
  digits(hall, [0.02, 0.945, -0.08], '09', 0.16);
  // Swept panels breaking up the sloped faces
  const swept = plate([[-0.34, -0.17], [0.3, -0.17], [0.2, 0.17], [-0.24, 0.17]], 0.045, 0.014);
  for (const x of [-0.62, 0.02, 0.62]) {
    hall.add(swept, x === 0.02 ? T.pale : S.armorDark, [x, 0.665, 0.415], [-0.76, 0, 0]);
    r.frame([0.1, 0, -0.68]).add(chip(0.36, 0.03, 0.02), VIOLET, [x, 0.7, 0.42], [-0.76, 0, 0]);
  }
  for (const s of [1, -1]) hall.add(plate([[-0.26, -0.2], [0.26, -0.2], [0.14, 0.2], [-0.14, 0.2]], 0.045, 0.014), T.pale, [0.985 * s, 0.63, -0.04], [-0.86, (Math.PI / 2) * s, 0]);

  // Swept fin along the roof line
  const fin = plate([[-0.55, 0], [0.5, 0], [0.34, 0.22], [-0.1, 0.42], [-0.42, 1.0], [-0.62, 1.04]], 0.1, 0.03);
  r.add(fin, S.armor, [0.72, 0.84, -0.82], [0, -Math.PI / 2, 0]);
  r.add(plate([[-0.42, 0.12], [0.06, 0.12], [-0.14, 0.3], [-0.4, 0.66]], 0.115, 0.01), S.gunmetal, [0.72, 0.84, -0.82], [0, -Math.PI / 2, 0]);
  for (const s of [1, -1]) r.add(chip(0.02, 0.03, 0.4), VIOLET, [0.72 + 0.07 * s, 1.0, -0.74]);
  r.add(block(0.24, 0.1, 1.0, { bevel: 0.03 }), T.pale, [0.72, 0.9, -0.76]);

  // Listening dish on a slim mast at the rear left
  const mast = r.frame([-0.86, 0, -0.86]);
  mast.add(loft([[0.1, 0.62, 0.62, 0.18], [0.9, 0.42, 0.42, 0.12], [1.3, 0.3, 0.3, 0.09]]), T.pale);
  mast.add(loft([[1.02, 0.4, 0.4, 0.12], [1.06, 0.44, 0.44, 0.13], [1.12, 0.44, 0.44, 0.13], [1.16, 0.36, 0.36, 0.1]]), S.gunmetal);
  for (const yaw of [0, Math.PI / 2, -Math.PI / 2]) mast.frame([0, 0, 0], yaw).add(chip(0.04, 0.3, 0.02), VIOLET, [0, 1.0 - 0.28, 0.255], [-0.12, 0, 0]);
  const d = r.on('dish').frame([-0.86, 0, -0.86]);
  d.add(cylinder(0.1, 0.14, 0.12, 12), S.gunmetal, [0, 1.36, 0]);
  d.add(block(0.06, 0.24, 0.1, { bevel: 0.015 }), S.steel, [0.1, 1.48, -0.02], [0, 0, 0], true);
  dish(d, [0, 1.62, 0.02], 0.46, 0.62, S.armor);
  radial(8, 0, (a) => d.add(chip(0.02, 0.02, 0.02), T.pale, [Math.sin(a) * 0.12, 1.36, Math.cos(a) * 0.12]));

  // Training dome: black glass in a claw setting, ringed by a horseshoe wall
  const dome = r.frame([0.12, 0, 0.52]);
  dome.add(cylinder(0.66, 0.72, 0.14, 32), S.steel, [0, 0.21, 0]);
  dome.add(lathe([[0.57, 0.26], [0.565, 0.4], [0.51, 0.58], [0.4, 0.74], [0.24, 0.84], [0, 0.88]], 32), DARK_GLASS);
  dome.add(lathe([[0.57, 0.27], [0.62, 0.28], [0.62, 0.32], [0.57, 0.33]], 32, true), VIOLET_SOFT);
  radial(6, Math.PI / 6, (a) => {
    const f = dome.frame([0, 0, 0], a);
    f.add(horn([[0, 0.24, 0.68], [0, 0.48, 0.62], [0, 0.7, 0.48], [0, 0.86, 0.26]], 0.05, 0.022, 6, 8), T.pale);
    f.add(block(0.16, 0.16, 0.14, { bevel: 0.03 }), S.gunmetal, [0, 0.3, 0.68]);
  });
  const iris = r.on('iris').frame([0.12, 0, 0.52]);
  iris.add(cylinder(0.17, 0.22, 0.06, 18), S.gunmetal, [0, 0.89, 0]);
  iris.add(rod(0.09, 0.03, 12), VIOLET, [0, 0.925, 0]);
  radial(3, 0, (a) => iris.add(block(0.08, 0.04, 0.12, { bevel: 0.012 }), S.steel, [Math.sin(a) * 0.17, 0.92, Math.cos(a) * 0.17], [0, a, 0]));
  r.on('scan').frame([0.12, 0, 0.52]).add(lathe([[0.585, 0.32], [0.61, 0.325], [0.61, 0.35], [0.585, 0.355]], 32, true), VIOLET);

  // Horseshoe wall, open at the front where the entry gate stands
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI * 0.5 - 0.62 + ((i + 0.5) / 7 - 0.5) * 1.25;
    for (const m of [a, -a]) {
      const f = dome.frame([0, 0, 0], m);
      f.add(block(0.215, 0.3 + i * 0.035, 0.18, { bevel: 0.03, taper: [0.96, 0.5], shear: [0, -0.03] }), i % 3 === 1 ? T.pale : S.armor, [0, 0.29 + i * 0.017, 0.98]);
    }
  }
  // Entry gate and approach
  r.add(block(0.62, 0.06, 0.4, { bevel: 0.02 }), S.gunmetal, [0.12, 0.16, 1.22]);
  for (const s of [1, -1]) {
    r.add(plate([[-0.16, 0], [0.16, 0], [0.06, 0.5], [-0.06, 0.5]], 0.1, 0.025), S.armor, [0.12 + 0.38 * s, 0.14, 1.2], [0, (Math.PI / 2) * s, 0]);
    r.add(chip(0.02, 0.26, 0.03), VIOLET, [0.12 + 0.318 * s, 0.36, 1.2]);
  }
  for (let i = 0; i < 3; i++) r.add(chip(0.3, 0.012, 0.04), T.mark, [0.12, 0.197, 1.1 + i * 0.1]);
  // Hovering target probes on the front corners
  for (const [part, x] of [['probeL', 1.16], ['probeR', -1.02]] as const) {
    r.add(cylinder(0.12, 0.16, 0.12, 12), S.gunmetal, [x, 0.18, 0.96]);
    r.add(rod(0.07, 0.02, 12), VIOLET_SOFT, [x, 0.245, 0.96]);
    const probe = r.on(part);
    probe.add(sphere(0.095, 12), T.pale, [x, 0.7, 0.96]);
    probe.add(lathe([[0.1, 0.68], [0.14, 0.685], [0.14, 0.715], [0.1, 0.72]], 14, true), S.armor, [x, 0, 0.96]);
    probe.add(rod(0.035, 0.02, 10), VIOLET, [x, 0.7, 1.055], [Math.PI / 2, 0, 0]);
    probe.add(rod(0.012, 0.16, 5, 0.004), S.steel, [x, 0.85, 0.96]);
  }
  vent(r, [0.0, 0.62, -1.22], 0.7, 0.2, 4, [-1.0, 0, 0]);
  antenna(r, [0.36, 0.92, -0.86], 0.5);
  antenna(r, [1.06, 0.62, -0.9], 0.36);
  for (const [x, z] of [[1.22, 0.1], [1.22, -0.2], [-1.22, -0.1], [-1.22, 0.3]] as const) {
    r.add(cylinder(0.04, 0.05, 0.16, 8), S.gunmetal, [x, 0.2, z]);
    r.on('lamps').add(rod(0.03, 0.05, 8, 0.022), VIOLET, [x, 0.295, z]);
  }

  return b.build({ height: 1.95, radius: 1.62 }, (p, s) => {
    const w = s.busy;
    p.dish.ry = Math.sin(s.time * 0.32) * 1.5 + 0.35;
    // The scan ring climbs the dome, shrinking to follow its curve
    const t = 0.5 - 0.5 * Math.cos(s.time * (0.5 + w * 1.6));
    const climb = t * (0.12 + 0.38 * w);
    p.scan.y = climb;
    p.scan.sx = p.scan.sz = Math.sqrt(Math.max(0.05, 1 - (climb / 0.6) ** 2)) * 1.02;
    p.iris.ry = s.time * (0.25 + w * 2.5);
    p.probeL.y = Math.sin(s.time * 1.3) * 0.05;
    p.probeR.y = Math.sin(s.time * 1.1 + 2) * 0.05;
    p.probeL.ry = Math.sin(s.time * 0.7) * 1.2 - 0.5;
    p.probeR.ry = Math.sin(s.time * 0.6 + 1) * 1.2 + 0.5;
    p.probeL.x = Math.sin(s.time * 1.9) * 0.1 * w;
    p.probeR.x = Math.sin(s.time * 2.1) * 0.1 * w;
    if (s.build < 1) {
      // Overhanging pieces would be printed in mid-air, so they arrive with the finished building
      p.probeL.sx = p.probeL.sy = p.probeL.sz = p.probeR.sx = p.probeR.sy = p.probeR.sz = 0.001;
    }
    p.lamps.y = blink(s.time, 2.2, 0.55, s.seed) ? 0 : -0.05;
  });
}
