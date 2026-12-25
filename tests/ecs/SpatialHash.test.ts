import { describe, expect, it } from 'vitest';
import { MAP_HEIGHT, MAP_WIDTH, MAX_ENTITIES } from '../../src/constants';
import { HEALTH, POSITION, posX, posY } from '../../src/ecs/components';
import { SpatialHash } from '../../src/ecs/SpatialHash';
import { addEntity, createWorld } from '../../src/ecs/world';

const CELL = 128;

describe('the spatial hash', () => {
  it('finds everybody in the cells around a spot, row by row and then by number, in a buffer of the caller', () => {
    const world = createWorld();
    let seed = 11;
    const roll = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
    for (let i = 0; i < 500; i++) {
      const eid = addEntity(world);
      world.mask[eid] = i % 9 === 0 ? POSITION : POSITION | HEALTH;
      posX[eid] = roll(MAP_WIDTH);
      posY[eid] = roll(MAP_HEIGHT);
    }
    const hash = new SpatialHash();
    hash.rebuild(world);
    const outer = new Int32Array(MAX_ENTITIES), inner = new Int32Array(MAX_ENTITIES);
    for (let trip = 0; trip < 200; trip++) {
      const x = roll(MAP_WIDTH + 400) - 200, y = roll(MAP_HEIGHT + 400) - 200, radius = 1 + roll(500);
      const expected: number[] = [];
      for (let row = Math.floor((y - radius) / CELL); row <= Math.floor((y + radius) / CELL); row++) {
        for (let col = Math.floor((x - radius) / CELL); col <= Math.floor((x + radius) / CELL); col++) {
          for (let eid = 1; eid < world.nextEid; eid++) if (world.mask[eid] === (POSITION | HEALTH) && Math.floor(posX[eid] / CELL) === col && Math.floor(posY[eid] / CELL) === row) expected.push(eid);
        }
      }
      const count = hash.queryInto(outer, x, y, radius);
      // A question asked in the middle of another leaves the first answer alone
      hash.queryInto(inner, roll(MAP_WIDTH), roll(MAP_HEIGHT), 300);
      expect(Array.from(outer.subarray(0, count))).toEqual(expected);
      expect(hash.queryRadius(x, y, radius)).toEqual(expected);
    }
  });
});
