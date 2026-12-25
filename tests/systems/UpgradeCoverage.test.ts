import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Faction, UnitType, UpgradeType } from '../../src/constants';
import { hpCurrent, resetComponents, thorMode } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import { commandCard } from '../../src/input/CommandCard';
import { subgroupsOf } from '../../src/input/Subgroups';
import { commandSystem } from '../../src/systems/CommandSystem';
import { transformSystem } from '../../src/systems/Transform';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import type { PlayerResources } from '../../src/types';
import { combatSystem } from '../../src/systems/CombatSystem';
import { shotCount } from '../../src/systems/Shots';
import { createTestMap, spawnUnit, strikeBy } from '../helpers';

const player = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });

describe('which upgrade a unit uses', () => {
  let world: World;
  const map = createTestMap();
  beforeEach(() => { world = createWorld(); configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS); });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

  function hit(type: UnitType, owner: Faction, upgrade?: UpgradeType): number {
    const attacker = spawnUnit(world, { unitTypeId: type, factionId: owner, x: 400, y: 400, damage: 10, range: 200 });
    const enemy = spawnUnit(world, { unitTypeId: UnitType.Marine, factionId: owner === Faction.Terran ? Faction.Zerg : Faction.Terran, x: 420, y: 400, hp: 500 });
    const resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    if (upgrade !== undefined) resources[owner as 1 | 2].upgrades[upgrade] = 1;
    const before = hpCurrent[enemy];
    strikeBy(world, 1 / 60, 100, map, resources);
    for (let now = 100; shotCount > 0;) combatSystem(world, 1 / 60, now += 1 / 60, map, resources);
    const dealt = before - hpCurrent[enemy];
    resetComponents(attacker);
    resetComponents(enemy);
    return dealt;
  }

  it.each([
    ['Ultralisk', UnitType.Ultralisk, Faction.Zerg, UpgradeType.ZergMelee, UpgradeType.ZergRanged],
    ['Banshee', UnitType.Banshee, Faction.Terran, UpgradeType.ShipWeapons, UpgradeType.VehicleWeapons],
    ['Mutalisk', UnitType.Mutalisk, Faction.Zerg, UpgradeType.FlyerAttacks, UpgradeType.ZergRanged],
  ] as const)('%s', (_name, type, owner, right, wrong) => {
    const base = hit(type, owner);
    expect(base).toBeGreaterThan(0);
    expect(hit(type, owner, right)).toBeGreaterThan(base);
    expect(hit(type, owner, wrong)).toBe(base);
  });

  it('gives each Thor button the payload on its label', () => {
    const thor = spawnUnit(world, { unitTypeId: UnitType.Thor, factionId: Faction.Terran, x: 400, y: 400 });
    const resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
    const card = commandCard({ world, owner: Faction.Terran, page: 'main', groups: subgroupsOf(world, [thor]), resources: resources[Faction.Terran] });
    for (const [label, splash] of [['High Impact Payload', 0], ['Explosive Payload', 1], ['High Impact Payload', 0]] as const) {
      const action = card.find((button) => button.label === label)!.action as { data?: number };
      commandSystem(world, [{ type: CommandType.SiegeToggle, units: [thor], data: action.data }], null as never, map, 1, resources, Faction.Terran);
      transformSystem(world, 4, resources);
      expect(thorMode[thor], label).toBe(splash);
    }
  });
});
