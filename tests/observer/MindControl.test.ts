import { afterEach, describe, expect, it } from 'vitest';
import { Faction, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING, energy, faction, hpCurrent, loadedInto, mindHome, neuralTarget, posX, posY, supplyCost, UNIT_TYPE } from '../../src/ecs/components';
import { hasComponents, hasComponentsIncludingDead } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { AiMatch } from '../../src/observer/AiMatch';
import { giveOrder } from '../../src/simulation/AiOrders';

let match: AiMatch;
afterEach(() => match.dispose());

describe('Computer players under Neural Parasite', () => {
  it('play on without the unit, and the supply of both stays right', () => {
    match = new AiMatch({ map: 0 as never, seed: 7, terran: 2, zerg: 2 });
    match.resources[Faction.Zerg].upgrades[UpgradeType.NeuralParasite] = 1;
    match.run(200);
    const { world, resources } = match;
    const supply = (side: Faction): number => {
      let sum = 0;
      for (let eid = 1; eid < world.nextEid; eid++) if (hasComponentsIncludingDead(world, eid, UNIT_TYPE) && !hasComponentsIncludingDead(world, eid, BUILDING) && faction[eid] === side) sum += supplyCost[eid];
      return sum;
    };
    let taken = 0;
    for (let round = 0; round < 10; round++) {
      const prey = Array.from({ length: world.nextEid }, (_, eid) => eid)
        .filter((eid) => eid > 0 && hasComponents(world, eid, UNIT_TYPE) && !hasComponents(world, eid, BUILDING) && faction[eid] === Faction.Terran && hpCurrent[eid] > 0 && loadedInto[eid] === 0);
      const victim = prey[(round * 7) % prey.length];
      const infestor = match['spawner'].spawnUnitAt(UnitType.Infestor, Faction.Zerg, posX[victim] + 40, posY[victim]);
      energy[infestor] = 200;
      hpCurrent[infestor] = 5000;
      giveOrder(world, { type: CommandType.NeuralParasite, units: [infestor], targetEid: victim, wx: posX[victim], wy: posY[victim] });
      match.run(2);
      if (mindHome[victim] !== 0) {
        taken++;
        expect(faction[victim]).toBe(Faction.Zerg);
      }
      match.run(4);
      if (round % 2) hpCurrent[infestor] = 0;
      match.run(2);
      for (const side of [Faction.Terran, Faction.Zerg] as const) expect(resources[side].supplyUsed, `round ${round}, side ${side}`).toBe(supply(side));
    }
    expect(taken).toBeGreaterThan(5);
    match.run(15);
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (mindHome[eid] === 0 || hpCurrent[eid] <= 0) continue;
      expect(Array.from({ length: world.nextEid }, (_, other) => neuralTarget[other])).toContain(eid);
    }
  }, 300_000);
});
