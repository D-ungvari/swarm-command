import { spawn } from 'node:child_process';
import { existsSync, openSync, readSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { BuildingType, CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, SiegeMode, STARTING_MINERALS, TILE_SIZE, UnitType, UpgradeType, WorkerState } from '../src/constants';
import { commandMode, faction, hpCurrent, hpMax, posX, posY, resetComponents, siegeMode, vanished, workerBaseX, workerBaseY, workerState, workerTargetEid } from '../src/ecs/components';
import { createWorld } from '../src/ecs/world';
import type { CameraView } from '../src/input/CameraView';
import { CommandType } from '../src/input/CommandQueue';
import { enemyStart, expansionSites, findNearestWalkableTile, generateMap, type MapType, playerStart, tileToWorld } from '../src/map/MapData';
import { AiMatch } from '../src/observer/AiMatch';
import { giveOrder } from '../src/simulation/AiOrders';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../src/simulation/Orders';
import { Simulation } from '../src/simulation/Simulation';
import { Spawner } from '../src/simulation/Spawner';
import type { PlayerResources } from '../src/types';
import { seedRng } from '../src/utils/SeededRng';

/**
 * What a tick costs, by system: median, 99th percentile and the worst.
 *
 *   npm run profile -- bio mech air tanks late --runs 3
 *
 * The simulation always does the same, so every scene runs several times in processes of its own and each tick counts with
 * its cheapest run: that leaves out what other programs do to the machine and keeps what every player would feel, cold code
 * included. Time spent waiting for a processor is taken off. `state` is a sum over all places and hit points at the end: a
 * change that is only meant to make things faster must not move it.
 */
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { runs: { type: 'string', default: '3' }, one: { type: 'boolean', default: false }, worst: { type: 'string', default: '3' } },
});

type Laps = Record<string, number[]>;
interface Result { laps: Laps; state: string; from: number }

const STEP = 1 / 60;
const laps: Laps = { all: [] };
let last = 0;
let tick = -1;
let waited = 0;

/** Milliseconds this thread has been waiting for a processor that others were using; Linux counts them. */
const queue = existsSync('/proc/thread-self/schedstat') ? openSync('/proc/thread-self/schedstat', 'r') : -1;
const text = Buffer.alloc(80);
const waiting = (): number => (queue < 0 ? 0 : Number(text.toString('latin1', 0, readSync(queue, text, 0, 80, 0)).split(' ')[1]) / 1e6);

function begin(): void {
  tick++;
  waited = waiting();
  last = performance.now();
}
function lap(part: string): void {
  if (tick < 0) return;
  let cost = performance.now() - last;
  if (cost > 0.3) { const before = waited; waited = waiting(); cost = Math.max(0, cost - waited + before); }
  (laps[part] ??= [])[tick] = cost;
  laps.all[tick] = (laps.all[tick] ?? 0) + cost;
  last = performance.now();
}

/** FNV-1a over what makes up a match. */
function fingerprint(count: number): string {
  let hash = 0x811c9dc5;
  for (const list of [posX, posY, hpCurrent]) {
    for (const byte of new Uint8Array(list.buffer, list.byteOffset, count * 4)) hash = Math.imul(hash ^ byte, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

const ARMIES: Record<string, [Array<[UnitType, number]>, Array<[UnitType, number]>]> = {
  bio: [
    [[UnitType.Marine, 90], [UnitType.Marauder, 14], [UnitType.Medivac, 8], [UnitType.SiegeTank, 2]],
    [[UnitType.Roach, 30], [UnitType.Hydralisk, 20], [UnitType.Zergling, 80]],
  ],
  mech: [
    [[UnitType.SiegeTank, 14], [UnitType.Thor, 6], [UnitType.Hellion, 20], [UnitType.Cyclone, 8]],
    [[UnitType.Zergling, 160], [UnitType.Baneling, 100], [UnitType.Queen, 4]],
  ],
  air: [
    [[UnitType.Viking, 30], [UnitType.Banshee, 20], [UnitType.Battlecruiser, 3]],
    [[UnitType.Mutalisk, 40], [UnitType.Corruptor, 20], [UnitType.BroodLord, 5]],
  ],
  tanks: [[[UnitType.Marine, 20], [UnitType.Marauder, 20], [UnitType.Hellion, 20]], []],
};

/** Two sides with three mining bases, creep and 200 supply each, ordered about every half second. */
function battle(name: string): Result {
  for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
  const world = createWorld();
  const map = generateMap(2 as MapType);
  const pool = (): PlayerResources => ({ minerals: STARTING_MINERALS, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
  const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
  const simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS, events: { emit: () => { /* nobody listens */ } } });
  const spawner = new Spawner(world, map, resources);
  seedRng(7);
  spawner.setUpMatch(Faction.Terran, true);
  setActivePlayerFaction(Faction.Terran);
  const middle = map.cols / 2;
  const spots = [playerStart(map), enemyStart(map)];
  for (const [side, owner, hall, worker] of [['player', Faction.Terran, BuildingType.CommandCenter, UnitType.SCV], ['enemy', Faction.Zerg, BuildingType.Hatchery, UnitType.Drone]] as const) {
    const sites = [...expansionSites(map, side).slice(0, 2)];
    for (const site of sites) spawner.spawnCompletedBuilding(hall, owner, site.col, site.row);
    for (const [index, site] of [spots[side === 'player' ? 0 : 1], ...sites].entries()) {
      const at = tileToWorld(site.col, site.row);
      for (let i = index === 0 ? 12 : 0; i < 20; i++) {
        const eid = spawner.spawnUnitAt(worker, owner, at.x + (i % 5 - 2) * TILE_SIZE, at.y + (Math.floor(i / 5) - 6) * TILE_SIZE);
        workerBaseX[eid] = at.x;
        workerBaseY[eid] = at.y;
      }
      if (owner === Faction.Zerg) spawner.spawnBuilding(BuildingType.CreepTumor, owner, site.col - 5, site.row - 5);
    }
    spawner.sendWorkersToMine(owner);
  }
  const armies = ARMIES[name].map((army, side) => {
    const owner = side === 0 ? Faction.Terran : Faction.Zerg;
    const start = { col: Math.round(middle + (spots[side].col - middle) * 0.35), row: Math.round(middle + (spots[side].row - middle) * 0.35) };
    let i = 0;
    return army.flatMap(([type, count]) => Array.from({ length: count }, () => {
      const tile = findNearestWalkableTile(map, start.col + (i % 16) - 8, start.row + Math.floor(i / 16) - 4) ?? start;
      i++;
      const at = tileToWorld(tile.col, tile.row);
      const eid = spawner.spawnUnitAt(type, owner, at.x, at.y);
      // Long enough a battle to be worth measuring
      hpCurrent[eid] = hpMax[eid] *= 4;
      return eid;
    }));
  });
  if (name === 'tanks') {
    for (let i = 0; i < 12; i++) {
      const tile = findNearestWalkableTile(map, middle - 9 + (i % 6) * 3, middle - 1 + Math.floor(i / 6) * 3)!;
      const at = tileToWorld(tile.col, tile.row);
      const eid = spawner.spawnUnitAt(UnitType.SiegeTank, Faction.Terran, at.x, at.y);
      siegeMode[eid] = SiegeMode.Sieged;
      commandMode[eid] = CommandMode.HoldPosition;
    }
  }
  const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
  let time = 0;
  for (let i = 0; i < 40 * 60; i++) {
    time += STEP;
    for (const [side, army] of armies.entries()) {
      // The two hands do not click on the same tick
      if ((i + side * 7) % 30 !== 29) continue;
      const units = army.filter((eid) => hpCurrent[eid] > 0 && vanished[eid] === 0);
      if (units.length === 0) continue;
      const turn = Math.floor(i / 30);
      const away = spots[name === 'tanks' ? (turn % 8 < 4 ? 1 : 0) : 1 - side];
      const back = turn % 6 === 5;
      const share = back ? -0.2 : name === 'tanks' ? 0.5 : 0.1 + (turn % 4) * 0.08;
      const col = middle + (away.col - middle) * share, row = middle + (away.row - middle) * share;
      giveOrder(world, { type: back ? CommandType.Move : CommandType.AttackMove, units, wx: col * TILE_SIZE, wy: row * TILE_SIZE });
    }
    begin();
    simulation.step({
      dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: true,
      spawnUnit, spawnProducedUnit: spawnUnit, spawnBuilding: (type, owner, col, row) => spawner.spawnBuilding(type, owner, col, row),
      clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; }, lap,
    });
  }
  const busy = Array.from({ length: world.nextEid }, (_, eid) => eid).filter((eid) => workerState[eid] !== WorkerState.Idle && workerTargetEid[eid] > 0 && faction[eid] > 0).length;
  if (busy < 60) console.error(`${name}: only ${busy} workers at work`);
  return { laps, state: fingerprint(world.nextEid), from: 0 };
}

/** The last minutes of a match between two computer players. */
function late(name: string): Result {
  const [, map = '2', seed = '43', from = '10', to = '14'] = name.split(':');
  const match = new AiMatch({ map: Number(map) as MapType, seed: Number(seed), terran: 2, zerg: 2 });
  match.run(Number(from) * 60);
  match.lap = lap;
  while (match.time < Number(to) * 60) {
    begin();
    if (!match.run(STEP)) break;
  }
  return { laps, state: fingerprint(match.world.nextEid), from: Number(from) * 60 };
}

const play = (name: string): Result => (name.startsWith('late') ? late(name) : battle(name));
const child = (name: string): Promise<Result> => new Promise((resolve, reject) => {
  const run = spawn(process.execPath, [process.argv[1], name, '--one'], { stdio: ['ignore', 'pipe', 'inherit'] });
  let answer = '';
  run.stdout.on('data', (part) => { answer += part; });
  run.on('close', (code) => { if (code === 0) resolve(JSON.parse(answer) as Result); else reject(new Error(`${name} ended with ${code}`)); });
});

if (values.one) {
  process.stdout.write(JSON.stringify(play(positionals[0]), (_, value: unknown) => (typeof value === 'number' ? Math.round(value * 1000) / 1000 : value)));
} else {
  for (const name of positionals.length > 0 ? positionals : ['bio', 'mech', 'air', 'tanks', 'late']) {
    const results: Result[] = [];
    for (let i = 0; i < Number(values.runs); i++) results.push(await child(name));
    const states = new Set(results.map(({ state }) => state));
    console.log(`== ${name}: state ${[...states].join(' AND ')}${states.size > 1 ? ' (not the same every time!)' : ''}, milliseconds`);
    const rows = Object.keys(results[0].laps).map((part) => {
      const cost = results[0].laps[part].map((_, i) => Math.min(...results.map(({ laps: own }) => own[part][i] ?? 0)));
      const sorted = [...cost].sort((a, b) => a - b);
      const worst = cost.map((ms, i) => ({ ms, i })).sort((a, b) => b.ms - a.ms).slice(0, Number(values.worst)).map(({ ms, i }) => `${ms.toFixed(1)} at ${(results[0].from + i / 60).toFixed(2)}`);
      return { part, median: sorted[Math.floor(sorted.length / 2)], high: sorted[Math.floor(sorted.length * 0.99)], worst, late: cost.filter((ms) => ms > 8).length };
    });
    for (const { part, median, high, worst, late: slow } of rows.sort((a, b) => b.high - a.high)) {
      console.log(`${part.padEnd(16)} median ${median.toFixed(2).padStart(6)}  99 % ${high.toFixed(2).padStart(6)}  over 8 ms ${String(slow).padStart(4)}  worst ${worst.join(', ')}`);
    }
  }
}
