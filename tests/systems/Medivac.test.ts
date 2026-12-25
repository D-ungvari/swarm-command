import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Difficulty, Faction, MAX_ENTITIES, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { atkDamage, energy, hpCurrent, hpMax, movePathIndex, moveSpeed, posX, posY, resetComponents, vanished, velX } from '../../src/ecs/components';
import { bodyGap } from '../../src/ecs/bodies';
import { createWorld, type World } from '../../src/ecs/world';
import type { CameraView } from '../../src/input/CameraView';
import { CommandType, type GameCommand } from '../../src/input/CommandQueue';
import { generateMap, type MapData } from '../../src/map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../src/simulation/Orders';
import { Simulation } from '../../src/simulation/Simulation';
import { Spawner } from '../../src/simulation/Spawner';
import { aiSystem, getAIState, initAI } from '../../src/systems/AISystem';
import type { PlayerResources } from '../../src/types';
import { seedRng } from '../../src/utils/SeededRng';

const STEP = 1 / 60;
const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

describe('Medivacs', () => {
  let world: World;
  let map: MapData;
  let resources: Record<number, PlayerResources>;
  let simulation: Simulation;
  let spawner: Spawner;
  let time: number;
  let think: (() => void) | undefined;

  beforeEach(() => {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
    world = createWorld();
    map = generateMap(0);
    const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
    resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
    spawner = new Spawner(world, map, resources);
    time = 0;
    think = undefined;
  });
  afterEach(() => { simulation.dispose(); });

  const unit = (type: UnitType, owner: Faction, col: number, row: number): number => spawner.spawnUnitAt(type, owner, at(col), at(row));
  function run(seconds: number, commands: GameCommand[] = [], watch?: () => void): void {
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      time += STEP;
      simulation.step({
        dt: STEP, gameTime: time, commands: i === 0 ? commands : [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
        spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => spawner.spawnBuilding(type, owner, col, row),
        clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; }, afterDeath: () => think?.(),
      });
      watch?.();
    }
  }
  /** A Medivac at 40,60 and a hurt Marine beside its way east, this many tiles off the line. */
  function patientBeside(off: number): [number, number] {
    map.walkable.fill(1);
    const medivac = unit(UnitType.Medivac, Faction.Terran, 40, 60);
    energy[medivac] = 100;
    const marine = unit(UnitType.Marine, Faction.Terran, 50, 60 + off);
    hpCurrent[marine] = 15;
    return [medivac, marine];
  }

  it('on an attack-move turns off to a hurt friend, heals him, and flies on', () => {
    const [medivac, marine] = patientBeside(5.8);
    run(6, [{ type: CommandType.AttackMove, units: [medivac], wx: at(70), wy: at(60) }]);
    expect(hpCurrent[marine]).toBe(hpMax[marine]);
    run(10);
    expect(Math.hypot(posX[medivac] - at(70), posY[medivac] - at(60))).toBeLessThan(TILE_SIZE);
  });

  it('on a plain move heals nobody on the way, and starts when it has arrived', () => {
    const [medivac, marine] = patientBeside(2);
    run(5.5, [{ type: CommandType.Move, units: [medivac], wx: at(60), wy: at(60) }]);
    expect(hpCurrent[marine]).toBe(15);
    hpCurrent[marine] = 15;
    run(4, [{ type: CommandType.Move, units: [medivac], wx: at(50), wy: at(60) }]);
    run(3);
    expect(hpCurrent[marine]).toBe(hpMax[marine]);
  });

  it('holding its position heals who is in reach and stays where it is', () => {
    const [medivac, marine] = patientBeside(6);
    run(4, [{ type: CommandType.HoldPosition, units: [medivac] }]);
    expect(hpCurrent[marine]).toBe(15);
    posX[marine] = posX[medivac] + 3 * TILE_SIZE;
    posY[marine] = posY[medivac];
    run(4);
    expect(hpCurrent[marine]).toBe(hpMax[marine]);
    expect(Math.hypot(posX[medivac] - at(40), posY[medivac] - at(60))).toBeLessThan(1);
  });

  it('keeps up with a patient that walks, without starting and stopping all the time', () => {
    map.walkable.fill(1);
    const medivac = unit(UnitType.Medivac, Faction.Terran, 40, 60);
    const marine = unit(UnitType.Marine, Faction.Terran, 42, 60);
    let starts = 0, still = true, gap = 0;
    run(8, [{ type: CommandType.Move, units: [marine], wx: at(70), wy: at(60) }], () => {
      energy[medivac] = 100;
      hpCurrent[marine] = 20;
      if (still && velX[medivac] !== 0) starts++;
      still = velX[medivac] === 0;
      gap = Math.max(gap, bodyGap(medivac, marine));
    });
    expect(gap).toBeLessThan(4.2 * TILE_SIZE);
    // A tile in hand at 0.35 tiles a second faster: about one stop every three seconds
    expect(starts).toBeLessThan(8);
  });

  it('of the computer player stay with their army and do not fly over the enemy alone', () => {
    spawner.setUpMatch(Faction.Zerg, true);
    seedRng(5);
    initAI(Difficulty.Hard, Faction.Terran, map, 'enemy', 'three-rax/bio-mine');
    time = 170; // before the computer starts to guess what the enemy has
    think = () => aiSystem(world, STEP, time, map, resources);
    const soldiers = [
      ...Array.from({ length: 24 }, (_, i) => unit(UnitType.Marine, Faction.Terran, 84 + (i % 6), 84 + Math.floor(i / 6))),
      ...Array.from({ length: 6 }, (_, i) => unit(UnitType.Marauder, Faction.Terran, 84 + i, 89)),
    ];
    const medivacs = Array.from({ length: 4 }, (_, i) => unit(UnitType.Medivac, Faction.Terran, 85 + i, 86));
    // Something to shoot at that neither dies nor hurts: nobody needs healing
    for (let i = 0; i < 6; i++) {
      const eid = unit(UnitType.Roach, Faction.Zerg, 60 + i, 60);
      hpCurrent[eid] = hpMax[eid] = 1e6;
      moveSpeed[eid] = 0;
      atkDamage[eid] = 1e-3;
    }
    let alone = 0;
    run(45, [], () => {
      for (const eid of soldiers) hpCurrent[eid] = hpMax[eid];
      for (const eid of medivacs) alone = Math.max(alone, Math.min(...soldiers.map((other) => Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]))) / TILE_SIZE);
    });
    expect(['marching', 'attacking']).toContain(getAIState().phase);
    expect(alone).toBeLessThan(6);
  }, 300_000);

  it('of the computer player hang over an army that stands, instead of being called back whenever they drift apart', () => {
    spawner.setUpMatch(Faction.Zerg, true);
    seedRng(5);
    initAI(Difficulty.Hard, Faction.Terran, map, 'enemy', 'three-rax/bio-mine');
    time = 170;
    think = () => aiSystem(world, STEP, time, map, resources);
    const soldiers = Array.from({ length: 30 }, (_, i) => unit(UnitType.Marine, Faction.Terran, 84 + (i % 6), 84 + Math.floor(i / 6)));
    const medivacs = Array.from({ length: 12 }, (_, i) => unit(UnitType.Medivac, Faction.Terran, 84 + (i % 6), 86 + Math.floor(i / 6)));
    for (const eid of soldiers) moveSpeed[eid] = 0;
    run(12);
    let starts = 0;
    const flying = new Map<number, boolean>();
    run(20, [], () => {
      for (const eid of medivacs) {
        const now = movePathIndex[eid] >= 0;
        if (now && !flying.get(eid)) starts++;
        flying.set(eid, now);
      }
    });
    expect(['marching', 'attacking']).toContain(getAIState().phase);
    expect(starts).toBeLessThan(6);
  }, 300_000);
});
