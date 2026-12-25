import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import {
  armorClass, armorShredEnd, atkDamage, atkRange, baseArmor, blindingCloudEndTime, bodyRadius, burrowed, cargoCount, cloaked, energy, fungalEnd, hellbatMode, hpCurrent, isAir, loadedInto,
  parasiticBombCasterFaction, parasiticBombEndTime, resetComponents, siegeMode, targetEntity, thorMode,
} from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import type { MapData } from '../../src/map/MapData';
import { configureUnitOrders, DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { abilitySystem } from '../../src/systems/AbilitySystem';
import { armStructure } from '../../src/systems/BuildSystem';
import { combatSystem } from '../../src/systems/CombatSystem';
import { commandSystem } from '../../src/systems/CommandSystem';
import type { PlayerResources } from '../../src/types';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { UNIT_DEFS } from '../../src/data/units';
import { spawnBuilding, spawnUnit } from '../helpers';

const STEP = 1 / 60;
const SIZE = 64;
const LIFE = 5000;
const BODY = 0.25;
const at = (tile: number): number => tile * TILE_SIZE;

let world: World;
let time: number;
let map: MapData;
const player = (): PlayerResources => ({ minerals: 1000, gas: 1000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(32) });
let resources: Record<number, PlayerResources>;

beforeEach(() => {
  world = createWorld();
  configureUnitOrders(world, DEVELOPMENT_MAX_UNIT_ORDERS);
  time = 50;
  resources = { [Faction.Terran]: player(), [Faction.Zerg]: player() };
  map = {
    tiles: new Uint8Array(SIZE * SIZE), walkable: new Uint8Array(SIZE * SIZE).fill(1), destructibleHP: new Uint16Array(SIZE * SIZE),
    creepMap: new Uint8Array(SIZE * SIZE), elevation: new Uint8Array(SIZE * SIZE), watchtowerPositions: [], cols: SIZE, rows: SIZE,
  };
});
afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

function run(seconds: number, commands: GameCommand[] = []): void {
  for (let i = Math.round(seconds * 60); i > 0; i--) {
    time += STEP;
    commandSystem(world, commands, null as never, map, time, resources, Faction.Terran);
    commands = [];
    combatSystem(world, STEP, time, map, resources);
    abilitySystem(world, STEP, time, undefined, map);
  }
}
/** Something that stands there, bare and harmless, a quarter tile round. */
function body(side: Faction, x: number, y = 20, flies = false): number {
  const eid = spawnUnit(world, { x: at(x), y: at(y), unitTypeId: UnitType.Overlord, factionId: side, hp: LIFE });
  isAir[eid] = flies ? 1 : 0;
  bodyRadius[eid] = BODY * TILE_SIZE;
  baseArmor[eid] = armorClass[eid] = atkDamage[eid] = 0;
  energy[eid] = 200;
  return eid;
}
function wall(side: Faction, x: number, y = 20): number {
  const eid = spawnBuilding(world, { x: at(x), y: at(y), factionId: side, buildingTypeId: BuildingType.SupplyDepot, buildStateId: BuildState.Complete, hp: LIFE });
  bodyRadius[eid] = TILE_SIZE;
  baseArmor[eid] = 1;
  return eid;
}
function shooter(type: UnitType, side: Faction, x: number, y = 20): number {
  const def = UNIT_DEFS[type];
  const eid = spawnUnit(world, {
    x: at(x), y: at(y), unitTypeId: type, factionId: side, hp: LIFE, damage: def.damage, range: def.range * TILE_SIZE, cooldown: 60_000, splash: def.splashRadius,
  });
  energy[eid] = 200;
  return eid;
}
const lost = (eid: number): number => Math.round((LIFE - hpCurrent[eid]) * 100) / 100;
/** One attack on `target`; the attacker's long cooldown keeps it at one. */
function attack(eid: number, target: number): void {
  targetEntity[eid] = target;
  // Nobody clears away what has burst here
  for (let i = 0; i < 120 && hpCurrent[eid] > 0; i++) run(STEP);
}

describe('weapons with a splash', () => {
  it('a siege tank hits friend and foe on the ground in three zones, counted to the edge of a body, and nothing in the air', () => {
    const tank = shooter(UnitType.SiegeTank, Faction.Terran, 10);
    siegeMode[tank] = SiegeMode.Sieged;
    atkDamage[tank] = 40;
    atkRange[tank] = 13 * TILE_SIZE;
    const target = body(Faction.Zerg, 20);
    const [inner, middle, outer, clear] = [0.45, 0.75, 1.2, 1.3].map((gap) => body(Faction.Zerg, 20, 20 + gap + BODY));
    const friend = body(Faction.Terran, 20 - 0.45 - BODY);
    const flyer = body(Faction.Zerg, 20, 19.8, true);
    const depot = wall(Faction.Terran, 20 + 1 + 1.2);
    attack(tank, target);
    expect([target, inner, middle, outer, clear, friend, flyer].map(lost)).toEqual([40, 40, 20, 10, 0, 40, 0]);
    expect(lost(depot)).toBeGreaterThan(9);
    expect(lost(tank)).toBe(0);
  });

  it('a siege shell stays on its side of a cliff, except on a ramp', () => {
    const tank = shooter(UnitType.SiegeTank, Faction.Terran, 10);
    siegeMode[tank] = SiegeMode.Sieged;
    atkDamage[tank] = 40;
    atkRange[tank] = 13 * TILE_SIZE;
    const target = body(Faction.Zerg, 20.1);
    const above = body(Faction.Zerg, 19.6);
    const ramp = body(Faction.Zerg, 20.1, 19.6);
    map.elevation[20 * SIZE + 19] = 1;
    map.elevation[19 * SIZE + 20] = 2;
    attack(tank, target);
    expect([target, above, ramp].map(lost)).toEqual([40, 0, 40]);
  });

  it('a Planetary Fortress spares its own and uses three zones of its own', () => {
    const target = body(Faction.Zerg, 21);
    const fort = spawnBuilding(world, { x: at(16), y: at(20), factionId: Faction.Terran, buildingTypeId: BuildingType.PlanetaryFortress, buildStateId: BuildState.Complete, hp: 1500 });
    armStructure(world, fort, BUILDING_DEFS[BuildingType.PlanetaryFortress]);
    bodyRadius[fort] = 2.5 * TILE_SIZE;
    targetEntity[fort] = target;
    const others = [0.45, 0.75, 1.2, 1.3].map((gap) => body(Faction.Zerg, 21, 20 + gap + BODY));
    const friend = body(Faction.Terran, 21, 19.6);
    run(0.5);
    // One salvo or none: the shares are what counts
    const full = lost(target);
    expect(full).toBeGreaterThan(0);
    expect(others.map((eid) => lost(eid) / full)).toEqual([1, 0.75, 0.375, 0]);
    expect(lost(friend)).toBe(0);
  });

  it('a Baneling bursts around itself, over enemies on the ground, and takes no notice of the armor of structures', () => {
    const baneling = shooter(UnitType.Baneling, Faction.Zerg, 20);
    const target = body(Faction.Terran, 20.7);
    // 2.2 tiles from the Baneling to its edge, on the side away from the target
    const behind = body(Faction.Terran, 20 - 2.15 - BODY);
    const beyond = body(Faction.Terran, 20 + 2.3 + BODY);
    const depot = wall(Faction.Terran, 20, 20 + 2.1 + 1);
    const flyer = body(Faction.Terran, 20, 21, true);
    const friend = body(Faction.Zerg, 20, 21);
    attack(baneling, target);
    expect([target, behind, beyond, depot, flyer, friend].map(lost)).toEqual([16, 16, 0, 80, 0, 0]);
  });

  it('an Ultralisk cleaves for a third through the half circle behind its target', () => {
    const ultra = shooter(UnitType.Ultralisk, Faction.Zerg, 20);
    bodyRadius[ultra] = TILE_SIZE;
    const target = body(Faction.Terran, 22);
    const [side, behind, far, back] = [body(Faction.Terran, 22.1, 21.8), body(Faction.Terran, 24.1), body(Faction.Terran, 24.4), body(Faction.Terran, 20.9, 21.5)];
    attack(ultra, target);
    expect(lost(target)).toBe(35);
    expect([side, behind, far, back].map(lost)).toEqual([11.55, 11.55, 0, 0]);
  });

  it('a Hellbat burns everything in a narrow cone in front of it, in full', () => {
    const hellbat = shooter(UnitType.Hellion, Faction.Terran, 20);
    hellbatMode[hellbat] = 1;
    atkDamage[hellbat] = 18;
    atkRange[hellbat] = 2 * TILE_SIZE;
    const r = bodyRadius[hellbat] / TILE_SIZE;
    const target = body(Faction.Zerg, 21.2);
    const [behind, aside, beyond, back] = [body(Faction.Zerg, 20 + r + 2.2), body(Faction.Zerg, 21.2, 21.4), body(Faction.Zerg, 20 + r + 2.3), body(Faction.Zerg, 19)];
    attack(hellbat, target);
    expect([target, behind, aside, beyond, back].map(lost)).toEqual([18, 18, 0, 0, 0]);
  });

  it('missiles against flyers hit flyers only, everywhere alike', () => {
    for (const [type, reach] of [[UnitType.Thor, 0.5], [UnitType.Liberator, 1.5]] as const) {
      const eid = shooter(type, Faction.Terran, 16);
      thorMode[eid] = type === UnitType.Thor ? 1 : 0;
      const target = body(Faction.Zerg, 20, 20, true);
      const near = body(Faction.Zerg, 20, 20 + reach - 0.05 + BODY, true);
      const far = body(Faction.Zerg, 20, 20 + reach + 0.05 + BODY, true);
      const below = body(Faction.Zerg, 20, 19.9);
      const friend = body(Faction.Terran, 20, 19.9, true);
      attack(eid, target);
      expect(lost(target), UNIT_DEFS[type].name).toBeGreaterThan(0);
      expect([near, far, below, friend].map(lost), UNIT_DEFS[type].name).toEqual([lost(target), 0, 0, 0]);
      for (let other = eid; other < world.nextEid; other++) hpCurrent[other] = 0;
    }
  });

  it('Lurker spines are a tile wide, and miss friends', () => {
    const lurker = shooter(UnitType.Lurker, Faction.Zerg, 20);
    burrowed[lurker] = 1;
    const target = body(Faction.Terran, 24);
    const [edge, beside, friend] = [body(Faction.Terran, 25, 20.45 + BODY), body(Faction.Terran, 25, 20.55 + BODY), body(Faction.Zerg, 22)];
    attack(lurker, target);
    expect([target, edge, beside, friend].map(lost)).toEqual([20, 20, 0, 0]);
  });

  it('a glaive jumps three tiles, never to somebody unseen', () => {
    const mutalisk = shooter(UnitType.Mutalisk, Faction.Zerg, 20);
    const target = body(Faction.Terran, 22);
    const [hidden, next, far] = [body(Faction.Terran, 23), body(Faction.Terran, 24.9), body(Faction.Terran, 22, 23.4)];
    cloaked[hidden] = 1;
    attack(mutalisk, target);
    expect([target, hidden, next, far].map(lost)).toEqual([9, 0, 3, 0]);
  });
});

describe('a Widow Mine', () => {
  it('hits friends and flyers near its target, but no structures and none of its owner\'s mines', () => {
    const mine = shooter(UnitType.WidowMine, Faction.Terran, 20);
    burrowed[mine] = cloaked[mine] = 1;
    const target = body(Faction.Zerg, 23);
    const y = 20 + 1.45 + BODY;
    const [enemy, flyer, friend, far] = [body(Faction.Zerg, 23, y), body(Faction.Zerg, 23, 40 - y, true), body(Faction.Terran, 23 + 1.45 + BODY), body(Faction.Zerg, 23, y + 0.1)];
    const depot = wall(Faction.Zerg, 25.2, 21);
    const sister = shooter(UnitType.WidowMine, Faction.Terran, 22);
    run(2.5);
    expect([target, enemy, flyer, friend, far, depot, sister].map(lost)).toEqual([125, 40, 40, 40, 0, 0, 0]);
  });
});

describe('spells over an area', () => {
  const cast = (type: CommandType, eid: number, x: number): GameCommand => ({ type, units: [eid], wx: at(x), wy: at(20) });

  it('Corrosive Bile hits everything, friends, flyers and structures too', () => {
    const ravager = shooter(UnitType.Ravager, Faction.Terran, 14);
    atkDamage[ravager] = 0;
    const [enemy, friend, flyer] = [body(Faction.Zerg, 20), body(Faction.Terran, 20.6), body(Faction.Zerg, 20, 20, true)];
    const depot = wall(Faction.Terran, 20, 21.4);
    run(3, [cast(CommandType.CorrosiveBile, ravager, 20)]);
    expect([enemy, friend, flyer, depot].map(lost)).toEqual([60, 60, 60, 60]);
  });

  it('a KD8 Charge hits everybody on the ground within two tiles, its thrower included', () => {
    const reaper = shooter(UnitType.Reaper, Faction.Terran, 18.2);
    atkDamage[reaper] = 0;
    const [enemy, friend, flyer, far] = [body(Faction.Zerg, 20, 21.9 + BODY), body(Faction.Terran, 20), body(Faction.Zerg, 20, 20, true), body(Faction.Zerg, 20, 22.1 + BODY)];
    run(4, [cast(CommandType.KD8Charge, reaper, 20)]);
    expect([enemy, friend, flyer, far, reaper].map(lost)).toEqual([5, 5, 0, 0, 5]);
  });

  it('EMP takes the energy of friend and foe', () => {
    const ghost = shooter(UnitType.Ghost, Faction.Terran, 14);
    const [enemy, friend, far] = [body(Faction.Zerg, 20, 21.4 + BODY), body(Faction.Terran, 20), body(Faction.Zerg, 20, 21.6 + BODY)];
    run(2, [cast(CommandType.EMP, ghost, 20)]);
    expect([enemy, friend, far].map((eid) => energy[eid])).toEqual([100, 100, 200]);
  });

  it('Fungal Growth holds enemy units, no friends and no structures', () => {
    const infestor = shooter(UnitType.Infestor, Faction.Terran, 14);
    const [enemy, flyer, friend, far] = [body(Faction.Zerg, 20, 22.2 + BODY), body(Faction.Zerg, 20, 20, true), body(Faction.Terran, 20), body(Faction.Zerg, 20, 22.3 + BODY)];
    const depot = wall(Faction.Zerg, 20, 18.5);
    run(2, [cast(CommandType.FungalGrowth, infestor, 20)]);
    expect([enemy, flyer, friend, far, depot].map((eid) => fungalEnd[eid] > 0)).toEqual([true, true, false, false, false]);
  });

  it('an Anti-Armor Missile strips every unit near its target, friends too', () => {
    const raven = shooter(UnitType.Raven, Faction.Terran, 14);
    const target = body(Faction.Zerg, 20);
    const [enemy, friend, far] = [body(Faction.Zerg, 20, 22.8 + BODY), body(Faction.Terran, 21), body(Faction.Zerg, 20, 23 + BODY)];
    const depot = wall(Faction.Zerg, 18);
    run(3, [{ ...cast(CommandType.AntiArmorMissile, raven, 20), targetEid: target }]);
    expect([target, enemy, friend, far, depot].map((eid) => armorShredEnd[eid] > 0)).toEqual([true, true, true, false, false]);
  });

  it('a Blinding Cloud blinds friend and foe on the ground, structures, and whoever sits in a bunker', () => {
    const viper = shooter(UnitType.Viper, Faction.Terran, 14);
    const [enemy, friend, flyer, crew] = [body(Faction.Zerg, 20), body(Faction.Terran, 21), body(Faction.Zerg, 20, 20, true), body(Faction.Zerg, 20, 22)];
    const bunker = wall(Faction.Zerg, 20, 22);
    loadedInto[crew] = bunker;
    cargoCount[bunker] = 1;
    run(1, [cast(CommandType.BlindingCloud, viper, 20)]);
    expect([enemy, friend, flyer, bunker, crew].map((eid) => blindingCloudEndTime[eid] > time)).toEqual([true, true, false, true, true]);
  });

  it('a Parasitic Bomb bites enemy flyers within three tiles, no structures that fly', () => {
    const tagged = body(Faction.Zerg, 20, 20, true);
    const [near, far, ground] = [body(Faction.Zerg, 20, 22.9 + BODY, true), body(Faction.Zerg, 20, 23.1 + BODY, true), body(Faction.Zerg, 21)];
    const hall = wall(Faction.Zerg, 18);
    isAir[hall] = 1;
    parasiticBombEndTime[tagged] = time + 5;
    parasiticBombCasterFaction[tagged] = Faction.Terran;
    run(1);
    expect(lost(tagged)).toBeGreaterThan(5);
    expect([near, far, ground, hall].map((eid) => lost(eid) > 0)).toEqual([true, false, false, false]);
  });
});
