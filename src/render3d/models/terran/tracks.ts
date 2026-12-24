import { BoxGeometry, type BufferGeometry } from 'three';
import { block, cylinder, ModelBuilder, S, tint, type Poses } from '../../kit';
import { DARK, fuse, HALF_PI, hub, MECH } from './parts';

/**
 * Tank track that really runs. The two end wraps are drums studded with links; the straight runs slide by
 * less than one link pitch and snap back, so the loop looks endless with four moving parts.
 */
export interface TrackSpec {
  /** Part name prefix and the part it hangs from. */
  name: string;
  parent: string;
  x: number;
  /** Track width, wrap centres along Z, axle height and links per full wrap. */
  width: number;
  z0: number;
  z1: number;
  y: number;
  linksPerTurn: number;
  pitch: number;
  roadWheels: number;
}

const LINK = tint(S.gunmetal, 0x474a4e, { metal: 0.6, rough: 0.55 });

export function trackRadius(spec: TrackSpec): number {
  return (spec.linksPerTurn * spec.pitch) / (Math.PI * 2);
}

export function declareTrack(b: ModelBuilder, t: TrackSpec): void {
  b.part(`${t.name}Top`, [t.x, t.y, 0], t.parent)
    .part(`${t.name}Low`, [t.x, t.y, 0], t.parent)
    .part(`${t.name}Front`, [t.x, t.y, t.z1], t.parent)
    .part(`${t.name}Back`, [t.x, t.y, t.z0], t.parent);
}

export function buildTrack(b: ModelBuilder, t: TrackSpec): void {
  const r = trackRadius(t);
  // Plate plus grouser bar; +Y is outward
  const link = fuse([
    [block(t.width, 0.03, t.pitch * 0.9, { bevel: 0.007 })],
    [new BoxGeometry(t.width * 0.94, 0.022, t.pitch * 0.26), { at: [0, 0.022, 0] }],
  ]);
  // The lower run is only glimpsed between the wheels
  const plain = new BoxGeometry(t.width, 0.04, t.pitch * 0.88);
  const count = Math.round((t.z1 - t.z0) / t.pitch);
  const run = (shape: BufferGeometry, outward: 1 | -1) => fuse(Array.from({ length: count }, (_, i) => [
    shape, { at: [t.x, t.y + r * outward, t.z0 + (i + 0.5) * t.pitch], rot: [outward > 0 ? 0 : Math.PI, 0, 0] },
  ] as const));
  b.add(`${t.name}Top`, run(link, 1), LINK);
  b.add(`${t.name}Low`, run(plain, -1), LINK);
  for (const [end, z] of [['Front', t.z1], ['Back', t.z0]] as const) {
    b.add(`${t.name}${end}`, fuse(Array.from({ length: t.linksPerTurn }, (_, i) => {
      const a = ((i + 0.5) / t.linksPerTurn) * Math.PI * 2;
      return [link, { at: [t.x, t.y + Math.cos(a) * r, z + Math.sin(a) * r], rot: [a, 0, 0] }] as const;
    })), LINK);
    b.add(`${t.name}${end}`, cylinder(r * 0.82, r * 0.82, t.width * 0.72, 14, 0.01).rotateZ(HALF_PI), DARK, { at: [t.x, t.y, z] });
    b.add(`${t.name}${end}`, hub(r * 0.72, t.width * 0.8), MECH, { at: [t.x + Math.sign(t.x) * t.width * 0.06, t.y, z], rot: [0, t.x > 0 ? 0 : Math.PI, 0] });
  }
  // Road wheels between the wraps never need to turn visibly: they are plain drums
  const inner = t.z1 - t.z0 - r * 1.6;
  const wheel = r * 0.72;
  for (let i = 0; i < t.roadWheels; i++) {
    const z = t.z0 + r * 0.8 + (inner * (i + 0.5)) / t.roadWheels;
    b.add(t.parent, cylinder(wheel, wheel, t.width * 0.78, 14, 0.012).rotateZ(HALF_PI), DARK, { at: [t.x, t.y - r + wheel + 0.02, z] });
    b.add(t.parent, cylinder(wheel * 0.55, wheel * 0.55, t.width * 0.86, 10, 0.012).rotateZ(HALF_PI), MECH, { at: [t.x, t.y - r + wheel + 0.02, z] });
  }
}

/** Advance the loop; `travel` is the distance the ground has moved past, in tiles. */
export function runTrack(p: Poses, t: TrackSpec, names: readonly [string, string, string, string], travel: number): void {
  const shift = travel - Math.floor(travel / t.pitch) * t.pitch;
  p[names[0]].z = shift;
  p[names[1]].z = -shift;
  const spin = travel / trackRadius(t);
  p[names[2]].rx = spin;
  p[names[3]].rx = spin;
}
