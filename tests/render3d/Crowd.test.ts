import { describe, expect, it } from 'vitest';
import { Crowd } from '../../src/render3d/fx/Crowd';
import { Particles, Sprite } from '../../src/render3d/fx/Particles';
import type { SharedUniforms } from '../../src/render3d/UnitMaterial';

describe('Room for effects', () => {
  it('leaves a lone shot as large as it is', () => {
    const crowd = new Crowd();
    expect(crowd.enter(40, 40, 1)).toBe(1);
    expect(crowd.enter(40, 40, 1)).toBe(1);
  });

  it('makes hits smaller the more of them come down in one place, but never nothing', () => {
    const crowd = new Crowd();
    let before = 1;
    for (let i = 0; i < 100; i++) {
      const room = crowd.enter(40, 40, 1);
      expect(room).toBeLessThanOrEqual(before);
      before = room;
    }
    expect(before).toBeLessThan(0.5);
    expect(before).toBeGreaterThan(0.3);
  });

  it('goes by place: a fight elsewhere is as it always is', () => {
    const crowd = new Crowd();
    for (let i = 0; i < 100; i++) crowd.enter(40, 40, 1);
    expect(crowd.room(50, 40)).toBe(1);
    expect(crowd.room(41, 41)).toBeLessThan(0.5);
  });

  it('gives the place back when the smoke has gone', () => {
    const crowd = new Crowd();
    for (let i = 0; i < 100; i++) crowd.enter(40, 40, 1);
    for (let i = 0; i < 180; i++) crowd.fade(1 / 60);
    expect(crowd.room(40, 40)).toBe(1);
  });

  it('keeps small beside a sign to react to, as long as that is there', () => {
    const crowd = new Crowd();
    for (let i = 0; i < 60; i++) { crowd.fade(1 / 60); crowd.claim(40, 40); }
    expect(crowd.room(40, 40)).toBeLessThan(0.7);
    for (let i = 0; i < 180; i++) crowd.fade(1 / 60);
    expect(crowd.room(40, 40)).toBe(1);
  });

  it('holds at the edges of the map and beyond', () => {
    const crowd = new Crowd();
    for (const [x, z] of [[-5, -5], [0, 0], [128, 128], [140, 3]]) expect(crowd.enter(x, z, 1)).toBeGreaterThan(0);
  });

  it('takes size from smoke and light, and none from a shot', () => {
    const uniforms = { uFog: { value: null }, uMapSize: { value: 128 } } as unknown as SharedUniforms;
    const particles = new Particles(uniforms);
    particles.begin(1);
    particles.room = 0.5;
    const smoke = particles.spawn(Sprite.Smoke, { x: 0, y: 0, z: 0, life: 1, size: 1, endSize: 2, color: 0 });
    const shot = particles.spawn(Sprite.Tracer, { x: 0, y: 0, z: 0, toX: 5, life: 1, size: 1, color: 0 });
    const { aShape, aMotion } = particles.mesh.geometry.attributes;
    expect([aShape.getX(smoke), aShape.getY(smoke)]).toEqual([0.5, 1]);
    expect(aMotion.getW(smoke)).toBeLessThan(1);
    expect(aShape.getX(shot)).toBe(1);
  });
});
