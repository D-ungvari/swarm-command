import { type Model, ModelBuilder, type Surface, type Vec3 } from '../../kit';
import { BONE, mix, tube } from '../zerg/anatomy';

const VENOM: Surface = { color: 0x9cf02a, metal: 0, rough: 0.25, glow: 0.7 };
const EDGE: Surface = { ...BONE, color: 0xf6ecc0, glow: 0.25 };
const BLADES = 3;

/** A glaive in flight, larger than in the tail that throws it: three hooked blades of bone around a core of venom. Lies flat; whoever draws it spins it. */
export function glaive(): Model {
  const b = new ModelBuilder();
  b.part('all');
  for (let i = 0; i < BLADES; i++) {
    const a = (i / BLADES) * Math.PI * 2;
    const point = (r: number, turn: number): Vec3 => [Math.cos(a + turn) * r, 0, Math.sin(a + turn) * r];
    b.addSculpt('all', tube([point(0.02, 0), point(0.13, 0.15), point(0.25, 0.6), point(0.3, 1.25)], [0.075, 0.062, 0.05, 0.002], (t) => mix(VENOM, EDGE, t * 2.2 - 0.35), { segments: 6, steps: 9, flat: { axis: [0, 1, 0], amount: 0.38 } }));
  }
  return b.build({ height: 0.1, radius: 0.3 });
}
