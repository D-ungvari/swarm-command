import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CommandMode, DEFENDER_ZONE, Faction, INTERFERENCE, LOCUST, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { UNIT_DEFS } from '../../src/data/units';
import { bodyRadius, burrowed, commandMode, energy, faction, hpCurrent, hpMax, jammedUntil, posX, resetComponents, targetEntity, unitType, zoneState } from '../../src/ecs/components';
import { createWorld, entityExists, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import type { PlayerResources } from '../../src/types';
import { spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 60;
const at = (tile: number): number => tile * TILE_SIZE + TILE_SIZE / 2;

let world: World;
let map: MapData;
let simulation: Simulation;
let time: number;
let owner: Faction;

beforeEach(() => {
  world = createWorld();
  const area = SIZE * SIZE;
  map = {
    tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
    creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
  const player = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 50, upgrades: new Uint8Array(UpgradeType.COUNT) });
  const resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  resources[Faction.Terran].upgrades[UpgradeType.InterferenceMatrix] = 1;
  simulation = new Simulation({ world, map, resources });
  time = 10;
  owner = Faction.Terran;
});

afterEach(() => {
  simulation.dispose();
  for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
});

/** A unit with its real stats. */
function unit(type: UnitType, side: number, x: number, y: number): number {
  const def = UNIT_DEFS[type]!;
  const eid = spawnUnit(world, {
    x, y, unitTypeId: type, factionId: side, hp: def.hp, damage: def.damage, range: def.range * TILE_SIZE, cooldown: def.attackCooldown, splash: def.splashRadius, speed: def.speed * TILE_SIZE,
    bonusDamage: def.bonusDamage, bonusVsTag: def.bonusVsTag, armorClassId: def.armorClass, isAirUnit: def.isAir === 1, canTargetGroundUnit: def.canTargetGround === 1, canTargetAirUnit: def.canTargetAir === 1,
  });
  bodyRadius[eid] = TILE_SIZE / 2;
  return eid;
}

function step(seconds = STEP, commands: GameCommand[] = []): void {
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    time += STEP;
    simulation.step({
      dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: null as never, playerFaction: owner, fogEnabled: false,
      spawnUnit: unit, spawnProducedUnit: unit, clearEntity: () => {},
    });
  }
}

const living = (type: UnitType): number[] => Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => eid > 0 && unitType[eid] === type && hpCurrent[eid] > 0 && entityExists(world, eid));
const dummy = (x: number, y: number, type = UnitType.Roach): number => {
  const eid = unit(type, owner === Faction.Terran ? Faction.Zerg : Faction.Terran, at(x), at(y));
  commandMode[eid] = CommandMode.Move;
  hpCurrent[eid] = 1000;
  return eid;
};

describe('burrowing fighters', () => {
  it('stay above ground until told, take time to dig, and then ignore move orders', () => {
    const mine = unit(UnitType.WidowMine, Faction.Terran, at(20), at(20));
    step(2);
    expect(burrowed[mine]).toBe(0);
    step(1, [{ type: CommandType.Burrow, data: 1, units: [mine] }]);
    expect(burrowed[mine]).toBe(0);
    step(1.5);
    expect(burrowed[mine]).toBe(1);
    step(1, [{ type: CommandType.Move, wx: at(30), wy: at(20), units: [mine] }]);
    expect(posX[mine]).toBe(at(20));
    step(3, [{ type: CommandType.Burrow, data: 2, units: [mine] }]);
    step(1, [{ type: CommandType.Move, wx: at(30), wy: at(20), units: [mine] }]);
    expect(posX[mine]).toBeGreaterThan(at(21));
  });

  it('lets a Lurker hit everything in a line and nothing beside it', () => {
    owner = Faction.Zerg;
    const lurker = unit(UnitType.Lurker, Faction.Zerg, at(20), at(20));
    const near = dummy(24, 20, UnitType.Marauder);
    const far = dummy(27, 20, UnitType.Marauder);
    const beside = dummy(26, 23, UnitType.Marauder);
    step(2.5, [{ type: CommandType.Burrow, data: 1, units: [lurker] }]);
    expect(hpCurrent[near]).toBeLessThan(1000);
    expect(hpCurrent[far]).toBeLessThan(1000);
    expect(hpCurrent[beside]).toBe(1000);
  });
});

describe('summoners', () => {
  it('sends two Locusts per cast, on a cooldown, that unfold out of reach and live 17.86 seconds from then', () => {
    owner = Faction.Zerg;
    const host = unit(UnitType.SwarmHost, Faction.Zerg, at(20), at(20));
    const cast: GameCommand = { type: CommandType.SpawnLocusts, wx: at(35), wy: at(20), units: [host] };
    step(0.3, [cast]);
    expect(living(UnitType.Locust)).toHaveLength(0);
    step(0.2, [cast]);
    const [first] = living(UnitType.Locust);
    expect(living(UnitType.Locust)).toHaveLength(2);
    const landed = posX[first];
    const enemy = dummy(23, 20, UnitType.Marine);
    step(1.2);
    expect(posX[first]).toBe(landed);
    expect(hpCurrent[first]).toBe(hpMax[first]);
    expect(targetEntity[enemy]).not.toBe(first);
    hpCurrent[enemy] = 0;
    step(1);
    expect(posX[first]).toBeGreaterThan(landed);
    step(LOCUST.life - 1.5);
    expect(living(UnitType.Locust)).toHaveLength(2);
    step(1);
    expect(living(UnitType.Locust)).toHaveLength(0);
  });

  it('drops two Broodlings with every Brood Lord attack', () => {
    owner = Faction.Zerg;
    unit(UnitType.BroodLord, Faction.Zerg, at(20), at(20));
    const target = dummy(27, 20, UnitType.Marauder);
    for (let i = 0; i < 90 && living(UnitType.Broodling).length === 0; i++) step(1 / 60);
    expect(living(UnitType.Broodling)).toHaveLength(2);
    step(0.4);
    const before = hpCurrent[target];
    step(0.5);
    expect(hpCurrent[target]).toBeLessThan(before);
  });
});

describe('Liberator', () => {
  it('deploys on an area, shoots ground units only inside it, and packs up', () => {
    const ship = unit(UnitType.Liberator, Faction.Terran, at(20), at(20));
    const inside = dummy(29, 20);
    const outside = dummy(20, 24);
    step(1, [{ type: CommandType.DefenderZone, wx: at(25), wy: at(20), units: [ship] }]);
    expect(hpCurrent[inside]).toBe(1000);
    step(DEFENDER_ZONE.deploy);
    expect(hpCurrent[inside]).toBeLessThan(1000);
    expect(hpCurrent[outside]).toBe(1000);
    step(1.2, [{ type: CommandType.FighterMode, units: [ship] }]);
    expect(zoneState[ship]).toBe(0);
    step(1, [{ type: CommandType.Move, wx: at(10), wy: at(20), units: [ship] }]);
    expect(posX[ship]).toBeLessThan(at(18));
  });

  it('flies into range first', () => {
    const ship = unit(UnitType.Liberator, Faction.Terran, at(10), at(20));
    step(0.5, [{ type: CommandType.DefenderZone, wx: at(30), wy: at(20), units: [ship] }]);
    expect(zoneState[ship]).toBe(0);
    step(4);
    expect(zoneState[ship]).not.toBe(0);
    // The middle of the circle lies at most five tiles away
    expect(posX[ship]).toBeGreaterThan(at(24));
    expect(posX[ship]).toBeLessThan(at(26));
  });
});

describe('Raven', () => {
  function raven(): number { const eid = unit(UnitType.Raven, Faction.Terran, at(20), at(20)); energy[eid] = 100; return eid; }

  it('drops an Auto-Turret that shoots and expires', () => {
    const caster = raven();
    const target = dummy(25, 20);
    step(2, [{ type: CommandType.AutoTurret, wx: at(21), wy: at(20), units: [caster] }]);
    const [turret] = living(UnitType.AutoTurret);
    expect(faction[turret]).toBe(Faction.Terran);
    expect(energy[caster]).toBeLessThan(55);
    expect(hpCurrent[target]).toBeLessThan(1000);
    step(8);
    expect(living(UnitType.AutoTurret)).toHaveLength(0);
  });

  it('silences casters and machines but not a Roach', () => {
    const caster = raven();
    const roach = dummy(24, 20);
    const queen = dummy(24, 24, UnitType.Queen);
    step(STEP, [{ type: CommandType.InterferenceMatrix, targetEid: roach, wx: at(24), wy: at(20), units: [caster] }]);
    expect(jammedUntil[roach]).toBe(0);
    step(STEP, [{ type: CommandType.InterferenceMatrix, targetEid: queen, wx: at(24), wy: at(24), units: [caster] }]);
    expect(jammedUntil[queen]).toBe(0);
    // Another one is not wasted on her while the first is on its way
    energy[caster] = 100;
    step(STEP, [{ type: CommandType.InterferenceMatrix, targetEid: queen, wx: at(24), wy: at(24), units: [caster] }]);
    expect(energy[caster]).toBeGreaterThan(99);
    step(0.8);
    expect(jammedUntil[queen] - time).toBeGreaterThan(INTERFERENCE.duration - 0.6);
  });

  it('strips two armour from units in the blast', () => {
    const shots = (shred: boolean): number => {
      const caster = raven();
      const target = dummy(24, 20, UnitType.Ultralisk);
      const marine = unit(UnitType.Marine, Faction.Terran, at(21), at(20));
      step(STEP, shred ? [{ type: CommandType.AntiArmorMissile, wx: at(24), wy: at(20), units: [caster] }] : []);
      step(1.2);
      hpCurrent[target] = 1000;
      step(1);
      const lost = 1000 - hpCurrent[target];
      for (const eid of [caster, target, marine]) hpCurrent[eid] = 0;
      step(2);
      return lost;
    };
    expect(shots(true)).toBeGreaterThan(shots(false));
  });
});
