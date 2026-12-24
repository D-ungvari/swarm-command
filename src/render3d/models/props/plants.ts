import { horn, ModelBuilder, type Model, type Surface, type Vec3 } from '../../kit';
import { sway } from './foliage';

const DEADWOOD: Surface = { color: 0x6b5d4e, metal: 0, rough: 0.92, detail: 4 };

/** Blasted trunk with clawing bare limbs. */
export function deadTree(): Model {
  const b = new ModelBuilder();
  b.part('root').part('top', [0, 0.4, 0], 'root');
  b.add('root', horn([[0, -0.05, 0], [0.05, 0.42, 0.02], [-0.04, 0.85, 0.04], [0.06, 1.25, -0.02], [0.02, 1.62, 0.05]], 0.12, 0.018, 7, 8), DEADWOOD);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26 + 0.6;
    b.add('root', horn([[0, 0.2, 0], [Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15], [Math.cos(a + 0.3) * 0.33, -0.03, Math.sin(a + 0.3) * 0.33]], 0.055, 0.01, 5, 3), DEADWOOD);
  }
  const limbs: ReadonlyArray<readonly [Vec3, number, number, number]> = [
    [[0.02, 0.6, 0.03], 0.4, 0.55, 0.045], [[-0.03, 0.82, 0.04], 2.7, 0.6, 0.042], [[0.02, 1.02, 0.02], 4.6, 0.46, 0.034], [[0.05, 1.2, 0], 1.4, 0.36, 0.026], [[0.04, 1.36, 0], 3.5, 0.26, 0.02],
  ];
  for (const [at, a, length, r] of limbs) {
    const x = Math.sin(a); const z = Math.cos(a);
    const elbow: Vec3 = [at[0] + x * length * 0.55, at[1] + length * 0.18, at[2] + z * length * 0.55];
    b.add('top', horn([at, elbow, [at[0] + x * length * 0.75, at[1] + length * 0.62, at[2] + z * length * 0.8]], r, 0.006, 5, 5), DEADWOOD);
    b.add('top', horn([elbow, [elbow[0] + x * length * 0.3 + z * 0.08, elbow[1] + 0.03, elbow[2] + z * length * 0.3 - x * 0.08], [elbow[0] + x * length * 0.5 + z * 0.13, elbow[1] + length * 0.22, elbow[2] + z * length * 0.45 - x * 0.13]], r * 0.55, 0.004, 4, 3), DEADWOOD);
  }
  return b.build({ height: 1.6, radius: 0.4 }, (p, s) => sway(p.top, s, 0.008, 1.3));
}
