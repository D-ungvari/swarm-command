import type { BufferAttribute } from 'three';
import { expect, it, vi } from 'vitest';
import { Particles, Sprite } from '../../src/render3d/fx/Particles';
import type { SharedUniforms } from '../../src/render3d/UnitMaterial';

const NAMES = ['aStart', 'aMotion', 'aColorA', 'aColorB', 'aShape', 'aForce'];
const slot = (p: Particles, i: number): number[][] => NAMES.map((name) => [...(p.mesh.geometry.getAttribute(name) as BufferAttribute).array.slice(i * 4, i * 4 + 4)]);

it('draws the same from a draft as from an object', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  const p = new Particles({} as SharedUniforms);
  p.begin(3);
  const o = p.draft();
  o.x = 1; o.y = 2; o.z = 3; o.toX = 4; o.toY = 5; o.toZ = 6; o.life = 0.4; o.size = 0.3; o.color = 0xff8040; o.gain = 1.5; o.flight = 0.2; o.length = 0.7;
  const tracer = p.emit(Sprite.Tracer);
  // Used again for a burst: only what differs is set
  o.vx = 7; o.gravity = 11; o.endSize = 0.1; o.endColor = 0x204060; o.floor = 0.5;
  const drop = p.emit(Sprite.Drop);
  const common = { x: 1, y: 2, z: 3, life: 0.4, size: 0.3, color: 0xff8040, gain: 1.5 };
  expect(slot(p, tracer)).toEqual(slot(p, p.spawn(Sprite.Tracer, { ...common, toX: 4, toY: 5, toZ: 6, flight: 0.2, length: 0.7 })));
  expect(slot(p, drop)).toEqual(slot(p, p.spawn(Sprite.Drop, { ...common, vx: 7, gravity: 11, endSize: 0.1, endColor: 0x204060, floor: 0.5 })));
  // One frame only: the same as `link`
  const q = p.draft();
  q.x = 1; q.toX = 2; q.toY = 3; q.toZ = 4; q.size = 0.2; q.endSize = 0.1; q.color = 0x857d48; q.endColor = 0xb4aa70; q.additive = q.angle = 0;
  p.show(Sprite.Cord);
  p.link(Sprite.Cord, 1, 0, 0, 2, 3, 4, 0.2, 0x857d48, 1, 1, 0, 0.1, 0xb4aa70);
  const [shown, linked] = [slot(p, 0), slot(p, 1)];
  for (const i of [0, 1, 2, 4, 5]) expect(shown[i]).toEqual(linked[i]);
  expect(shown[3].slice(0, 3)).toEqual(linked[3].slice(0, 3));
});
