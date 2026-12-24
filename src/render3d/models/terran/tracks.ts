import { BoxGeometry } from 'three';
import { cylinder, type ModelBuilder, S, tint, type Poses } from '../../kit';
import { DARK, fuse, HALF_PI, MECH } from './parts';

/**
 * Tank track that really runs, around two wheels of different size. The wheels are drums studded with links; the
 * sloping top run slides by less than one link pitch and snaps back, so the loop looks endless with three moving parts.
 */
export interface TrackSpec {
  /** Part name prefix and the part it hangs from. */
  name: string;
  parent: string;
  x: number;
  width: number;
  pitch: number;
  /** Wheel centres along Z and links per full turn of each. */
  front: { z: number; links: number };
  back: { z: number; links: number };
}

export interface TrackLayout {
  frontR: number;
  backR: number;
  frontY: number;
  backY: number;
  /** Pitch of the top run and the length of one link on it. */
  slope: number;
  topPitch: number;
}

const LINK = tint(S.gunmetal, 0x8b8a88, { metal: 0.4, rough: 0.6 });
const PAD = tint(S.rubber, 0x3c3c3e);
/** Link centre line to the outside of the pads. */
const THICKNESS = 0.034;

export function trackLayout(t: TrackSpec): TrackLayout {
  const frontR = (t.front.links * t.pitch) / (Math.PI * 2);
  const backR = (t.back.links * t.pitch) / (Math.PI * 2);
  const d = t.front.z - t.back.z;
  const tangent = Math.asin((frontR - backR) / d);
  const length = d * Math.cos(tangent);
  return {
    frontR, backR, frontY: frontR + THICKNESS, backY: backR + THICKNESS,
    slope: tangent * 2, topPitch: length / Math.round(length / t.pitch),
  };
}

export function declareTrack(b: ModelBuilder, t: TrackSpec): void {
  const l = trackLayout(t);
  b.part(`${t.name}Top`, [t.x, l.backY + l.backR, t.back.z], t.parent)
    .part(`${t.name}Front`, [t.x, l.frontY, t.front.z], t.parent)
    .part(`${t.name}Back`, [t.x, l.backY, t.back.z], t.parent);
}

export function buildTrack(b: ModelBuilder, t: TrackSpec): void {
  const l = trackLayout(t);
  // Steel shoe with two offset rubber pads; +Y is outward
  const shoe = new BoxGeometry(t.width, 0.028, t.pitch * 0.88);
  const pad = new BoxGeometry(t.width * 0.43, 0.024, t.pitch * 0.5);
  const side = t.width * 0.25;
  const pads = fuse([[pad, { at: [side, 0.023, t.pitch * 0.12] }], [pad, { at: [-side, 0.023, -t.pitch * 0.12] }]]);
  for (const [end, z, y, r, links] of [
    ['Front', t.front.z, l.frontY, l.frontR, t.front.links], ['Back', t.back.z, l.backY, l.backR, t.back.links],
  ] as const) {
    const part = `${t.name}${end}`;
    const places = Array.from({ length: links }, (_, i) => {
      const a = ((i + 0.5) / links) * Math.PI * 2;
      return { at: [t.x, y + Math.cos(a) * r, z + Math.sin(a) * r], rot: [a, 0, 0] } as const;
    });
    b.add(part, fuse(places.map((p) => [shoe, p] as const)), LINK);
    b.add(part, fuse(places.map((p) => [pads, p] as const)), PAD);
    b.add(part, cylinder(r - 0.02, r - 0.02, t.width * 0.8, 14, 0.01).rotateZ(HALF_PI), DARK, { at: [t.x, y, z] });
    b.add(part, cylinder(r * 0.5, r * 0.5, t.width * 0.94, 10, 0.01).rotateZ(HALF_PI), MECH, { at: [t.x, y, z] });
  }
  // The top run leans along the upper tangent of the two wheels
  const cs = Math.cos(l.slope);
  const sn = Math.sin(l.slope);
  const count = Math.round((t.front.z - t.back.z) * Math.cos(l.slope / 2) / l.topPitch);
  const top = Array.from({ length: count }, (_, i) => {
    const s = (i + 0.5) * l.topPitch;
    return { at: [t.x, l.backY + l.backR * cs + s * sn, t.back.z - l.backR * sn + s * cs], rot: [-l.slope, 0, 0] } as const;
  });
  b.add(`${t.name}Top`, fuse(top.map((p) => [shoe, p] as const)), LINK);
  b.add(`${t.name}Top`, fuse(top.map((p) => [pads, p] as const)), PAD);
  // The run on the ground is only glimpsed, so it stands still
  b.add(t.parent, new BoxGeometry(t.width, 0.05, t.front.z - t.back.z), LINK, { at: [t.x, 0.03, (t.front.z + t.back.z) / 2] });
}

/**
 * Advance the loop; `travel` is the distance the ground has moved past, in tiles. `names`: top, front, back.
 * The pads touch the ground, so it is their outer face that keeps its speed, not the links they sit on.
 */
export function runTrack(p: Poses, l: TrackLayout, names: readonly [string, string, string], travel: number): void {
  const run = travel * (l.frontR / l.frontY);
  const shift = run - Math.floor(run / l.topPitch) * l.topPitch;
  p[names[0]].z = shift * Math.cos(l.slope);
  p[names[0]].y = shift * Math.sin(l.slope);
  p[names[1]].rx = travel / l.frontY;
  p[names[2]].rx = travel / l.backY;
}
