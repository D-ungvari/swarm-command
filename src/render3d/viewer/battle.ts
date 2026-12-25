import './steadyChance';
import type { BufferAttribute, InstancedBufferAttribute } from 'three';
import { CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, TILE_SIZE, UnitType as U, UpgradeType } from '../../constants';
import { energy, faction, hpCurrent, isAir, posX, posY, resetComponents, unitType, vanished } from '../../ecs/components';
import { createWorld } from '../../ecs/world';
import { unitRadius } from '../../data/bodies';
import type { CameraView } from '../../input/CameraView';
import { CommandType } from '../../input/CommandQueue';
import type { InputState } from '../../input/InputManager';
import { generateMap, type MapType } from '../../map/MapData';
import { BattlefieldOverlay } from '../../rendering/BattlefieldOverlay';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../simulation/Orders';
import type { SimulationEventQueue } from '../../simulation/SimulationEvents';
import { Simulation } from '../../simulation/Simulation';
import { Spawner } from '../../simulation/Spawner';
import { beginCast } from '../../systems/CastSystem';
import { issuePathCommand, toggleSiegeMode } from '../../systems/CommandSystem';
import type { PlayerResources } from '../../types';
import { seedRng } from '../../utils/SeededRng';
import { modelPool } from '../modelPool';
import type { QualitySetting } from '../quality';
import { WorldView } from '../WorldView';
import { openGround } from './openGround';

/**
 * Two whole armies that fight each other with their spells, at the camera of the game, for `tools/battle-shot.mjs`. The rules and all chances
 * are seeded, so the same moment can be compared before and after a change of the effects. URL parameters:
 *   battle   bio | mech | menu  endless  1 = whoever falls is replaced from behind, to see what a long battle leaves on the ground
 *   map      0..7 (default 6)  at       col,row of the middle instead of open ground near the middle of the map
 *   bars     0 = without the health bars of the game        quality  low | medium | high (default) | ultra
 *   zoom     1 (default) = the zoom a match starts with     pan   tiles the camera looks left of the fight
 * `window.shoot(second)` plays on to that second and returns a picture and what it cost; `window.cost(from, to)` measures the drawing side
 * alone, without the graphics card.
 */
const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => (params.has(name) ? Number(params.get(name)) : fallback);
const STEP = 1 / 60;
const Terran = Faction.Terran;
const Zerg = Faction.Zerg;

interface Army { line: ReadonlyArray<readonly [type: U, count: number]>; spells: ReadonlyArray<readonly [caster: U, ability: CommandType, first: number, every: number, air?: boolean]> }
const BATTLES: Record<string, readonly [Army, Army]> = {
  bio: [
    { line: [[U.Marine, 28], [U.Marauder, 12], [U.SiegeTank, 5], [U.Medivac, 8], [U.Viking, 4], [U.Ghost, 3]], spells: [[U.Ghost, CommandType.EMP, 3, 7]] },
    {
      line: [[U.Zergling, 26], [U.Baneling, 8], [U.Hydralisk, 12], [U.Mutalisk, 9], [U.Infestor, 3], [U.Viper, 2]],
      spells: [[U.Infestor, CommandType.FungalGrowth, 2.5, 3], [U.Viper, CommandType.BlindingCloud, 3.5, 5]],
    },
  ],
  mech: [
    { line: [[U.Hellion, 22], [U.Cyclone, 9], [U.WidowMine, 5], [U.SiegeTank, 10], [U.Thor, 4], [U.Banshee, 5], [U.Raven, 2], [U.Battlecruiser, 3]], spells: [[U.Raven, CommandType.AntiArmorMissile, 3, 5], [U.Battlecruiser, CommandType.Yamato, 4, 9]] },
    {
      line: [[U.Roach, 30], [U.Ravager, 14], [U.Queen, 4], [U.Corruptor, 6], [U.Infestor, 3], [U.Viper, 3]],
      spells: [[U.Ravager, CommandType.CorrosiveBile, 2, 1.1], [U.Infestor, CommandType.FungalGrowth, 3, 3], [U.Viper, CommandType.ParasiticBomb, 4, 5, true]],
    },
  ],
  // The clip behind the main menu (tools/menu-clip.mjs): fewer and bigger bodies, so each still reads
  // Its units stand in MELEE, below
  menu: [
    { line: [], spells: [[U.Battlecruiser, CommandType.Yamato, 2.5, 4]] },
    { line: [], spells: [[U.Ravager, CommandType.CorrosiveBile, 6, 5]] },
  ],
};
const armies = BATTLES[params.get('battle')!];
if (!armies) throw new Error(`No battle "${params.get('battle')}"; there are ${Object.keys(BATTLES).join(', ')}`);

for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
const world = createWorld();
const map = generateMap(number('map', 6) as MapType);
const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) });
const resources = { [Terran]: pool(), [Zerg]: pool() };
const simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
const spawner = new Spawner(world, map, resources);
seedRng(number('seed', 7));
setActivePlayerFaction(Faction.None);

const [col, row] = params.has('at') ? params.get('at')!.split(',').map(Number) : Object.values(openGround(map));
const middle = { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
/** Tiles from the topmost to the lowest of a line. */
const TALL = 13;
/** Front lines are 9 tiles apart, the first of an army in front; flyers hang over the rest. Whoever comes later starts `behind` tiles further back. */
function enlist(side: number, types: readonly U[], behind: number): void {
  const sign = side === 0 ? -1 : 1;
  const owner = side === 0 ? Terran : Zerg;
  const depth = [4.5 + behind, 5 + behind];
  const ids: number[] = [];
  for (let from = 0; from < types.length;) {
    let to = from;
    while (to < types.length && types[to] === types[from]) to++;
    const pitch = Math.max(0.8, (unitRadius(types[from]) / TILE_SIZE) * 2.15);
    const rows = Math.max(1, Math.floor(TALL / pitch));
    for (let i = from; i < to; i++) {
      const row = (i - from) % rows;
      const inRow = Math.min(rows, to - from - Math.floor((i - from) / rows) * rows);
      const eid = spawner.spawnUnitAt(types[i], owner, middle.x, middle.y);
      const level = isAir[eid];
      posX[eid] = middle.x + sign * (depth[level] + pitch / 2) * TILE_SIZE;
      posY[eid] = middle.y + (row - (inRow - 1) / 2) * (TALL / Math.max(inRow, rows * 0.7)) * TILE_SIZE;
      energy[eid] = 200;
      ids.push(eid);
      if (row === rows - 1 || i === to - 1) depth[level] += pitch;
    }
    from = to;
  }
  issuePathCommand(world, ids, middle.x, middle.y, map, CommandMode.AttackMove, false);
}
/**
 * A clump of one kind: `back` tiles behind the middle and `down` tiles below it, within `spread` tiles. It charges a point of its own, so
 * that the armies meet unevenly.
 */
type Clump = readonly [type: U, count: number, back: number, down: number, spread: number];
const MELEE: readonly [readonly Clump[], readonly Clump[]] = [
  [
    [U.Marine, 9, 3, -4, 1.8], [U.Marine, 11, 4.5, 0.8, 2.2], [U.Marine, 6, 2.5, 4.5, 1.4], [U.Marauder, 4, 3.5, -1.5, 1.3], [U.Marauder, 6, 5, 4, 1.8],
    [U.SiegeTank, 2, 8, -3.5, 1.5], [U.SiegeTank, 3, 9, 2.5, 2], [U.Thor, 1, 5, -2, 0], [U.Thor, 2, 6.5, 3, 1.6],
    [U.Viking, 3, 7, -5, 2], [U.Battlecruiser, 1, 6, -4, 0], [U.Battlecruiser, 1, 8.5, 4.5, 0],
  ],
  [
    [U.Zergling, 12, 2.5, -1.5, 2], [U.Zergling, 9, 4, 3.5, 1.8], [U.Zergling, 8, 1, -6, 1.5], [U.Zergling, 7, 0.5, 6, 1.5],
    [U.Roach, 7, 5.5, -3.5, 1.8], [U.Roach, 9, 5, 1.5, 2.2], [U.Ravager, 6, 7.5, -0.5, 3], [U.Hydralisk, 5, 6.5, 5, 1.6], [U.Hydralisk, 7, 7.5, -4.5, 2],
    [U.Ultralisk, 1, 4.5, -2, 0], [U.Ultralisk, 2, 5.5, 3, 1.6], [U.Mutalisk, 7, 8, 1, 2.5],
  ],
];
let shuffle = 1;
/** Of its own, so that the staging takes nothing from the chances of the fight. */
const chance = (): number => (shuffle = (shuffle * 48271) % 2147483647) / 2147483647;
function scatter(side: number): void {
  const sign = side === 0 ? -1 : 1;
  for (const [type, count, back, down, spread] of MELEE[side]) {
    const ids: number[] = [];
    for (let i = 0; i < count; i++) {
      const eid = spawner.spawnUnitAt(type, side === 0 ? Terran : Zerg, middle.x, middle.y);
      // A sunflower's seeds fill a disc evenly; the jitter takes the order out of it
      const out = count > 1 ? spread * Math.sqrt((i + 0.5) / count) : 0;
      const turn = i * 2.4;
      posX[eid] = middle.x + (sign * (back + Math.cos(turn) * out) + (chance() - 0.5) * 0.7) * TILE_SIZE;
      posY[eid] = middle.y + (down + Math.sin(turn) * out + (chance() - 0.5) * 0.7) * TILE_SIZE;
      energy[eid] = 200;
      ids.push(eid);
    }
    issuePathCommand(world, ids, middle.x - sign * chance() * 3 * TILE_SIZE, middle.y + (down * 0.4 + (chance() - 0.5) * 4) * TILE_SIZE, map, CommandMode.AttackMove, false);
  }
}
if (params.get('battle') === 'menu') { scatter(0); scatter(1); }
else armies.forEach((army, side) => enlist(side, army.line.flatMap(([type, count]) => Array.from({ length: count }, () => type)), 0));

modelPool.active = false;
const view = await WorldView.create(map, () => undefined, (params.get('quality') ?? 'high') as QualitySetting);
view.stage.resize(innerWidth, innerHeight);
view.camera.setZoom(number('zoom', 1), true);
// Tiles the camera looks left of the fight, so that the fight stands to the right of the middle
const look = middle.x - number('pan', 0) * TILE_SIZE;
view.camera.snapTo(look, middle.y);
document.body.replaceChildren(view.stage.canvas);
const overlay = new BattlefieldOverlay(document.body);
overlay.resize(innerWidth, innerHeight);
const idle = { altHeld: false, mouse: { leftDown: false, isDragging: false } } as InputState;

let keep = false;
const drawStage = view.stage.render.bind(view.stage);
view.stage.render = (ms) => {
  if (!keep) return;
  for (const attribute of Object.values(view.particles.mesh.geometry.attributes) as Array<BufferAttribute | InstancedBufferAttribute>) {
    attribute.clearUpdateRanges();
    attribute.needsUpdate = true;
  }
  drawStage(ms);
};

const start = 1;
let time = start;
const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
const alive = (eid: number): boolean => world.generation[eid] > 0 && hpCurrent[eid] > 0 && unitType[eid] > 0;

/** Where most enemies stand together, as a player would aim. */
function crowd(against: Faction, air: boolean, turn: number): number {
  let best = 0;
  let most = -1;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!alive(eid) || faction[eid] !== against || (isAir[eid] === 1) !== air) continue;
    let near = 0;
    for (let other = 1; other < world.nextEid; other++) if (alive(other) && faction[other] === against && Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) < 2 * TILE_SIZE) near++;
    // The next caster takes another crowd
    near += ((eid * 7 + turn * 5) % 11) * 0.8;
    if (near > most) { most = near; best = eid; }
  }
  return best;
}

const due = armies.map((army) => army.spells.map(([, , first]) => first));
const turns = [0, 0];
let sieged = false;
let relief = 1;

function command(): void {
  const at = time - start;
  if (!sieged && at > 1.6) {
    sieged = true;
    const tanks: number[] = [];
    for (let eid = 1; eid < world.nextEid; eid++) if (alive(eid) && unitType[eid] === U.SiegeTank) tanks.push(eid);
    toggleSiegeMode(world, tanks.filter((_, i) => i % 2 === 0), time);
  }
  armies.forEach((army, side) => army.spells.forEach(([type, ability, , every, air], i) => {
    if (at < due[side][i]) return;
    due[side][i] += every;
    const own = side === 0 ? Terran : Zerg;
    const casters: number[] = [];
    for (let eid = 1; eid < world.nextEid; eid++) if (alive(eid) && unitType[eid] === type && faction[eid] === own) casters.push(eid);
    if (casters.length === 0) return;
    const volley = ability === CommandType.CorrosiveBile ? 4 : 1;
    for (let k = 0; k < volley; k++) {
      const turn = turns[side]++;
      const caster = casters[turn % casters.length];
      const target = crowd(own === Terran ? Zerg : Terran, air === true, turn);
      if (target === 0) continue;
      energy[caster] = 200;
      beginCast(world, caster, ability, ability === CommandType.Yamato || ability === CommandType.ParasiticBomb || ability === CommandType.AntiArmorMissile ? target : 0, posX[target], posY[target], time);
    }
  }));
  if (params.get('endless') !== '1' || at < relief) return;
  relief += 1;
  armies.forEach((army, side) => {
    const missing = army.line.flatMap(([type, count]) => {
      let living = 0;
      for (let eid = 1; eid < world.nextEid; eid++) if (alive(eid) && unitType[eid] === type) living++;
      return Array.from({ length: Math.max(0, count - living) }, () => type);
    });
    enlist(side, missing, 5);
  });
}

function step(): void {
  view.entities.capturePositions(world);
  time += STEP;
  command();
  simulation.step({
    dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Terran, fogEnabled: false,
    spawnUnit, spawnProducedUnit: spawnUnit, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
  });
  (simulation.events as SimulationEventQueue).drain();
}
/** Draws the world `alpha` of the way from the last tick to this one, `dt` seconds after the picture before. */
const draw = (alpha = 1, dt = STEP): void => view.render({ world, playerFaction: Terran, time: time - (1 - alpha) * STEP, alpha, dt, fogEnabled: false }, 16);
let halfway = false;

/** What is in the air right now: how many particles, and how many square tiles of picture their matter and their light cover. */
function load(): string {
  const { aStart, aMotion, aColorA, aForce, aShape } = view.particles.mesh.geometry.attributes as Record<string, BufferAttribute>;
  let count = 0;
  let matter = 0;
  let light = 0;
  for (let i = 0; i < aStart.count; i++) {
    const age = (time - aStart.getW(i)) / aMotion.getW(i);
    if (age < 0 || age >= 1) continue;
    count++;
    const kind = aShape.getZ(i);
    if (kind === 5 || (kind >= 7 && kind <= 11)) continue;
    const size = aShape.getX(i) + (aShape.getY(i) - aShape.getX(i)) * age;
    const cover = size * size * 0.4 * aColorA.getW(i);
    matter += cover * (1 - aForce.getW(i));
    light += cover * aForce.getW(i);
  }
  let units = 0;
  for (let eid = 1; eid < world.nextEid; eid++) if (alive(eid)) units++;
  const { calls, triangles } = view.stage.renderer.info.render;
  return `units ${units} calls ${calls} triangles ${triangles} particles ${count} matter ${matter.toFixed(1)} light ${light.toFixed(1)} decals ${(view.decals.mesh.geometry as unknown as { instanceCount: number }).instanceCount}`;
}

function shoot(second: number): { picture: string; note: string } {
  const frames = Math.max(1, Math.round((second - (time - start)) * 60));
  for (let i = 1; i <= frames; i++) {
    step();
    keep = i === frames;
    draw();
  }
  keep = false;
  const note = load();
  const sheet = document.createElement('canvas');
  sheet.width = innerWidth;
  sheet.height = innerHeight;
  const pen = sheet.getContext('2d')!;
  pen.drawImage(view.stage.canvas, 0, 0, innerWidth, innerHeight);
  if (params.get('bars') !== '0') {
    overlay.render(world, view, idle, time, 0, Terran);
    pen.drawImage(overlay.canvas, 0, 0, innerWidth, innerHeight);
  }
  return { picture: sheet.toDataURL('image/jpeg', 0.93), note };
}

/**
 * One picture of a film without the bars of the game. It is half a tick of the rules, the first of each pair drawn between two ticks,
 * so played at 30 a second the fight runs at a quarter of its speed. `turn` runs from 0 to 1 over the length of the loop and
 * carries the camera once round a small ellipse, so it is back where it began when the film starts over.
 */
function frame(turn: number): string {
  view.camera.snapTo(look + Math.sin(turn * 2 * Math.PI) * TILE_SIZE, middle.y + Math.cos(turn * 2 * Math.PI) * 0.4 * TILE_SIZE);
  halfway = !halfway;
  if (halfway) step();
  keep = true;
  draw(halfway ? 0.5 : 1, STEP / 2);
  keep = false;
  return view.stage.canvas.toDataURL('image/jpeg', 0.95);
}

const heap = (): number => (performance as unknown as { memory: { usedJSHeapSize: number } }).memory.usedJSHeapSize;

function cost(from: number, to: number): string {
  const took: number[] = [];
  let grown = 0;
  let counted = 0;
  let live = 0;
  while (time - start < to) {
    step();
    const before = heap();
    const began = performance.now();
    draw();
    const ms = performance.now() - began;
    const more = heap() - before;
    if (time - start < from) continue;
    took.push(ms);
    if (more >= 0) { grown += more; counted++; }
    if (took.length % 30 === 0) live = Math.max(live, Number(/particles (\d+)/.exec(load())![1]));
  }
  took.sort((a, b) => a - b);
  const at = (share: number): string => took[Math.floor(took.length * share)].toFixed(2);
  return `KB a frame ${(grown / counted / 1024).toFixed(1)}; ms p10 ${at(0.1)} p25 ${at(0.25)} median ${at(0.5)}; most particles ${live}`;
}
Object.assign(window, { shoot, frame, cost, viewerReady: true });
