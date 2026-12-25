import type { BufferAttribute, InstancedBufferAttribute } from 'three';
import { CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, TILE_SIZE, UnitType, UpgradeType } from '../../constants';
import { hpCurrent, resetComponents, unitType, vanished } from '../../ecs/components';
import { createWorld } from '../../ecs/world';
import type { CameraView } from '../../input/CameraView';
import { generateMap, type MapType } from '../../map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../simulation/Orders';
import { Simulation } from '../../simulation/Simulation';
import { Spawner } from '../../simulation/Spawner';
import { issuePathCommand, toggleSiegeMode } from '../../systems/CommandSystem';
import type { PlayerResources } from '../../types';
import { unitRadius } from '../../data/bodies';
import { UNIT_DEFS } from '../../data/units';
import { seedRng } from '../../utils/SeededRng';
import type { QualitySetting } from '../quality';
import { WorldView } from '../WorldView';
import { openGround } from './openGround';

/**
 * Two armies attack each other by the real rules, one frame at a time, for `tools/film-clip.mjs`. URL parameters:
 *   clip     left army,right army such as unit:2*8,unit:11*16; mix kinds with +: unit:2*8+unit:3*2,unit:11*16
 *   apart    tiles between the front lines (default 9)
 *   siege    1 = Siege Tanks dig in where they stand and stay there
 *   fps      pictures per second (default 30)
 *   fov      opening of the camera in degrees; smaller is closer (default 20)
 *   map      0..7 (default 6, a flat field)        quality  low | medium | high (default) | ultra
 * `window.nextFrame()` goes on by one picture and draws it.
 */
const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => (params.has(name) ? Number(params.get(name)) : fallback);
const STEP = 1 / 60;

const armies = params.get('clip')!.split(',').map((army) => army.split(/[ +]/).flatMap((text) => {
  const [, id, count] = /^unit:(\d+)(?:\*(\d+))?$/.exec(text) ?? [];
  if (!id || !UNIT_DEFS[Number(id)]) throw new Error(`Cannot read "${text}"; use unit:2*8,unit:11*16`);
  return Array.from({ length: Number(count ?? 1) }, () => Number(id));
}));
if (armies.length !== 2) throw new Error('A clip needs two armies: unit:2*8,unit:11*16');

for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid);
const world = createWorld();
const map = generateMap(number('map', 6) as MapType);
const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) });
const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
const simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
const spawner = new Spawner(world, map, resources);
seedRng(number('seed', 7));
setActivePlayerFaction(Faction.None);

const { col, row } = openGround(map);
const middle = { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
const front = (number('apart', 9) / 2) * TILE_SIZE;
const own = UNIT_DEFS[armies[0][0]]!.faction;
const owners = [own, own === Faction.Terran ? Faction.Zerg : Faction.Terran];
const lines = armies.map((army, side) => {
  const sign = side === 0 ? -1 : 1;
  const wide = Math.ceil(Math.sqrt(army.length * 1.8));
  const pitch = Math.max(TILE_SIZE, ...army.map((type) => unitRadius(type) * 2.4));
  return army.map((type, i) => spawner.spawnUnitAt(type, owners[side],
    middle.x + sign * (front + Math.floor(i / wide) * pitch), middle.y + ((i % wide) - (Math.min(wide, army.length) - 1) / 2) * pitch));
});
const digsIn = (eid: number): boolean => number('siege', 0) === 1 && unitType[eid] === UnitType.SiegeTank;
toggleSiegeMode(world, lines.flat().filter(digsIn), 0);
lines.forEach((line, side) => issuePathCommand(world, line.filter((eid) => !digsIn(eid)), middle.x + (side === 0 ? front : -front), middle.y, map, CommandMode.AttackMove, false));

const view = await WorldView.create(map, () => undefined, (params.get('quality') ?? 'high') as QualitySetting);
view.stage.resize(innerWidth, innerHeight);
view.camera.camera.fov = number('fov', 20);
view.camera.camera.updateProjectionMatrix();
view.camera.setZoom(1, true);
view.camera.snapTo(middle.x, middle.y);
document.body.replaceChildren(view.stage.canvas);

let keep = false;
const drawStage = view.stage.render.bind(view.stage);
view.stage.render = (ms) => {
  if (!keep) return;
  // Particles upload what changed since the last frame; some frames are skipped here, so everything has to go
  for (const attribute of Object.values(view.particles.mesh.geometry.attributes) as Array<BufferAttribute | InstancedBufferAttribute>) {
    attribute.clearUpdateRanges();
    attribute.needsUpdate = true;
  }
  drawStage(ms);
};

let time = 10; // Weapons count from 0 and are loaded by now
const steps = Math.max(1, Math.round(60 / number('fps', 30)));
const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
const draw = (): void => view.render({ world, playerFaction: Faction.Terran, time, alpha: 1, dt: STEP, fogEnabled: false }, 16);
// Light, fog of war and terrain fade in after a start
for (let i = 0; i < 100; i++) { view.entities.capturePositions(world); draw(); }

function nextFrame(): string {
  for (let i = 1; i <= steps; i++) {
    time += STEP;
    view.entities.capturePositions(world);
    simulation.step({
      dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit, spawnProducedUnit: spawnUnit, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
    });
    keep = i === steps;
    draw();
  }
  return view.stage.canvas.toDataURL('image/jpeg', 0.93);
}
Object.assign(window, { nextFrame, viewerReady: true });
