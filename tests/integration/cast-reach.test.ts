import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import {
  causticTarget, cloaked, commandMode, energy, hpCurrent, hpMax, injectTimer, loadedInto, posX, posY, resetComponents,
} from '../../src/ecs/components';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { createWorld, type World } from '../../src/ecs/world';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { generateMap, type MapData } from '../../src/map/MapData';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import type { PlayerResources } from '../../src/types';

/**
 * Orders on real structures: walls block the ground, bodies have their real size, and the click goes
 * through the same gateway as in a match. A caster that stops short of a wall shows up here.
 */
const SITE = { col: 64, row: 64 };
const SIDES = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);
const DT = 1 / 60;

interface Field { world: World; map: MapData; spawner: Spawner; sim: Simulation; resources: Record<number, PlayerResources>; run(owner: Faction, seconds: number, commands: GameCommand[], done: () => boolean): boolean }

let field: Field | null = null;

function openField(): Field {
  const map = generateMap();
  // Flat, open ground in the middle
  for (let row = SITE.row - 20; row <= SITE.row + 20; row++) {
    for (let col = SITE.col - 20; col <= SITE.col + 20; col++) { map.walkable[row * map.cols + col] = 1; map.tiles[row * map.cols + col] = 0; map.creepMap[row * map.cols + col] = 1; }
  }
  const pool = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) });
  const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
  resources[Faction.Terran].upgrades[UpgradeType.WeaponRefit] = 1;
  const world = createWorld();
  const spawner = new Spawner(world, map, resources);
  const sim = new Simulation({ world, map, resources, unitOrderCapacity: 32 });
  let time = 100;
  return field = {
    world, map, spawner, sim, resources,
    run(owner, seconds, commands, done) {
      let queue = commands;
      for (let i = 0; i < seconds * 60; i++) {
        time += DT;
        const batch = queue.map((command) => {
          const admission = sim.commandGateway.admit(command, { playerFaction: owner });
          if (admission.status !== 'accepted') throw new Error(admission.reason);
          return admission.envelope;
        });
        queue = [];
        sim.step({
          dt: DT, gameTime: time, commands: batch, viewport: null as never, playerFaction: owner, fogEnabled: false,
          spawnUnit: (type, side, x, y) => spawner.spawnUnitAt(type, side, x, y), spawnProducedUnit: (type, side, x, y) => spawner.spawnUnitAt(type, side, x, y),
          spawnBuilding: (type, side, col, row) => spawner.spawnBuilding(type, side, col, row), clearEntity: (eid) => { hpCurrent[eid] = 0; },
        });
        if (done()) return true;
      }
      return false;
    },
  };
}

afterEach(() => {
  field?.sim.dispose();
  for (let eid = 1; eid < (field?.world.nextEid ?? 0); eid++) resetComponents(eid);
  field = null;
});

interface Case { name: string; owner: Faction; caster: UnitType; structure: BuildingType; foreign?: boolean; order: CommandType; load?: boolean; effect: (caster: number, structure: number) => boolean; prepare?: (caster: number, structure: number) => void }
const charge = (eid: number): void => { energy[eid] = 150; };
const CASES: Case[] = [
  ...[BuildingType.Hatchery, BuildingType.Lair, BuildingType.Hive].map((structure): Case => ({
    name: `Queen injects ${BUILDING_DEFS[structure].name}`, owner: Faction.Zerg, caster: UnitType.Queen, structure, order: CommandType.InjectLarva, prepare: charge, effect: (_, hall) => injectTimer[hall] > 0,
  })),
  { name: 'Queen heals a structure', owner: Faction.Zerg, caster: UnitType.Queen, structure: BuildingType.Hatchery, order: CommandType.Transfuse, prepare: (q, b) => { charge(q); hpCurrent[b] = 300; }, effect: (q) => energy[q] < 110 },
  { name: 'Viper drains a structure', owner: Faction.Zerg, caster: UnitType.Viper, structure: BuildingType.EvolutionChamber, order: CommandType.ViperConsume, prepare: (v) => { energy[v] = 10; }, effect: (_, b) => hpCurrent[b] < hpMax[b] },
  { name: 'Corruptor sprays a structure', owner: Faction.Zerg, caster: UnitType.Corruptor, structure: BuildingType.CommandCenter, foreign: true, order: CommandType.CausticSpray, effect: (c, b) => causticTarget[c] === b },
  { name: 'Battlecruiser fires Yamato at a structure', owner: Faction.Terran, caster: UnitType.Battlecruiser, structure: BuildingType.Hatchery, foreign: true, order: CommandType.Yamato, effect: (_, b) => hpCurrent[b] <= hpMax[b] - 240 },
  { name: 'Marine enters a Bunker', owner: Faction.Terran, caster: UnitType.Marine, structure: BuildingType.Bunker, order: CommandType.LoadTransport, load: true, effect: (m, b) => loadedInto[m] === b },
];

describe('orders on structures work from every side', () => {
  for (const test of CASES) {
    it(test.name, () => {
      const stuck: string[] = [];
      for (const angle of SIDES) {
        const { spawner, run, sim, world } = openField();
        const other = test.owner === Faction.Zerg ? Faction.Terran : Faction.Zerg;
        const structure = spawner.spawnCompletedBuilding(test.structure, test.foreign ? other : test.owner, SITE.col, SITE.row);
        const caster = spawner.spawnUnitAt(test.caster, test.owner, posX[structure] + Math.cos(angle) * 15 * TILE_SIZE, posY[structure] + Math.sin(angle) * 15 * TILE_SIZE);
        test.prepare?.(caster, structure);
        const order: GameCommand = test.load
          ? { type: test.order, units: [structure], data: caster }
          : { type: test.order, units: [caster], wx: posX[structure] + 20, wy: posY[structure] - 20 };
        if (!run(test.owner, 25, [order], () => test.effect(caster, structure))) {
          stuck.push(`${Math.round((angle * 180) / Math.PI)} deg: stopped at ${((posX[caster] - posX[structure]) / TILE_SIZE).toFixed(1)}, ${((posY[caster] - posY[structure]) / TILE_SIZE).toFixed(1)}`);
        }
        sim.dispose();
        for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid);
      }
      expect(stuck).toEqual([]);
    });
  }

  it('sends a unit to the near side of a structure it is told to move to', () => {
    const { spawner, run } = openField();
    const hall = spawner.spawnCompletedBuilding(BuildingType.CommandCenter, Faction.Terran, SITE.col, SITE.row);
    const marine = spawner.spawnUnitAt(UnitType.Marine, Faction.Terran, posX[hall], posY[hall] + 12 * TILE_SIZE);
    expect(cloaked[marine]).toBe(0);
    let north = false;
    run(Faction.Terran, 10, [{ type: CommandType.Move, units: [marine], wx: posX[hall], wy: posY[hall] }], () => { north ||= posY[marine] < posY[hall]; return commandMode[marine] === CommandMode.Idle; });
    expect(north).toBe(false);
    expect(posY[marine] - posY[hall]).toBeLessThan(4 * TILE_SIZE);
  });
});
