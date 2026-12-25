import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { OPENINGS, RESEARCH_OCCASIONS } from '../../src/data/aiPlans';
import { burrowed, canTargetAir, canTargetGround, cloaked, detectionRange, energy, hpCurrent, hpMax, isAir, isDetector } from '../../src/ecs/components';
import type { World } from '../../src/ecs/world';
import { HIDES, hidingWish } from '../../src/systems/AiHiding';
import { cleanupEntities, createTestWorld, spawnUnit } from '../helpers';

let world: World;
let eids: number[] = [];
const all = new Uint8Array(64).fill(1);
beforeEach(() => { world = createTestWorld(); });
afterEach(() => { cleanupEntities(eids); eids = []; });

function unit(type: UnitType, col: number, owner: Faction, hp = 100): number {
  const eid = spawnUnit(world, { unitTypeId: type, factionId: owner, x: col * TILE_SIZE, y: 10 * TILE_SIZE, hp });
  hpMax[eid] = 100;
  canTargetGround[eid] = canTargetAir[eid] = 1;
  isAir[eid] = type === UnitType.Banshee || type === UnitType.Raven || type === UnitType.Overseer ? 1 : 0;
  isDetector[eid] = 0;
  eids.push(eid);
  return eid;
}
function detector(type: UnitType, col: number, owner: Faction): number {
  const eid = unit(type, col, owner);
  isDetector[eid] = 1;
  detectionRange[eid] = 11 * TILE_SIZE;
  return eid;
}

describe('a computer Roach', () => {
  it('digs in when it is badly hurt near an enemy, and comes up when it has healed', () => {
    const roach = unit(UnitType.Roach, 10, Faction.Zerg, 90);
    unit(UnitType.Marine, 14, Faction.Terran);
    expect(hidingWish(world, roach, all)).toBeNull();
    hpCurrent[roach] = 30;
    expect(hidingWish(world, roach, all)).toBe('hide');
    expect(hidingWish(world, roach, new Uint8Array(64))).toBeNull();
    burrowed[roach] = 1;
    expect(hidingWish(world, roach, all)).toBeNull();
    hpCurrent[roach] = 95;
    expect(hidingWish(world, roach, all)).toBe('show');
  });

  it('does not dig in under the eyes of a detector, and comes up when one arrives', () => {
    const roach = unit(UnitType.Roach, 10, Faction.Zerg, 30);
    unit(UnitType.Marine, 14, Faction.Terran);
    const raven = detector(UnitType.Raven, 15, Faction.Terran);
    expect(hidingWish(world, roach, all)).toBeNull();
    burrowed[roach] = 1;
    expect(hidingWish(world, roach, all)).toBe('show');
    hpCurrent[raven] = 0;
    expect(hidingWish(world, roach, all)).toBeNull();
  });
});

describe.each([UnitType.Banshee, UnitType.Ghost])('a computer unit with a cloak (%i)', (type) => {
  it('cloaks for a fight with energy to spare, and saves the energy afterwards', () => {
    const eid = unit(type, 10, Faction.Terran);
    energy[eid] = 100;
    expect(hidingWish(world, eid, all)).toBeNull();
    const hydralisk = unit(UnitType.Hydralisk, 15, Faction.Zerg);
    expect(hidingWish(world, eid, all)).toBe('hide');
    energy[eid] = 20;
    expect(hidingWish(world, eid, all)).toBeNull();
    cloaked[eid] = 1;
    expect(hidingWish(world, eid, all)).toBeNull();
    detector(UnitType.Overseer, 14, Faction.Zerg);
    expect(hidingWish(world, eid, all)).toBe('show');
    hpCurrent[hydralisk] = 0;
    expect(hidingWish(world, eid, all)).toBe('show');
  });
});

it('no style researches something for units that its army does not have', () => {
  for (const { styles } of OPENINGS) for (const style of styles) for (const [type] of style.research) {
    const wanted = RESEARCH_OCCASIONS[type]?.units?.[0];
    if (wanted !== undefined) expect(style.army.some(([unitType]) => unitType === wanted), `${style.id}: research ${type}`).toBe(true);
  }
  for (const type of Object.values(HIDES)) expect(RESEARCH_OCCASIONS[type!]).toBeDefined();
});
