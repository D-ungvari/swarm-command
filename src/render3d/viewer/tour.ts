import { BuildingType, Faction, TILE_SIZE } from '../../constants';
import { hpMax, resourceRemaining } from '../../ecs/components';
import type { MapType } from '../../map/MapData';
import { AiMatch } from '../../observer/AiMatch';
import { simplifierReady } from '../kit/lodCore';
import { modelPool } from '../modelPool';
import type { QualitySetting } from '../quality';
import { Spawner } from '../../simulation/Spawner';
import { WorldView } from '../WorldView';

/**
 * A map at the start of a match, for `tools/world-tour.mjs`. `window.look(x, y, zoom)` photographs a place, `window.costs()` says what the
 * world costs. Only models that are seen get built, so this is much quicker than a match. URL parameters:
 *   tour     map number        quality  low | medium | high (default) | ultra
 *   creep    col,row,radius;...: round patches of creep round a tumor, or a hatchery if larger than 9
 *   zerg     1 = the Zerg start at the upper left
 *   mined    1 = the patches of a mineral line are emptier from one to the next
 */
const params = new URLSearchParams(location.search);
modelPool.active = false;
await simplifierReady;
const match = new AiMatch({ map: Number(params.get('tour')) as MapType, seed: 1, home: params.get('zerg') === '1' ? Faction.Zerg : Faction.Terran });
match.run(0.5);
const { map } = match;
const spawner = new Spawner(match.world, map, match.resources);
for (const patch of params.get('creep')?.split(';') ?? []) {
  const [col, row, radius] = patch.split(',').map(Number);
  spawner.spawnCompletedBuilding(radius > 9 ? BuildingType.Hatchery : BuildingType.CreepTumor, Faction.Zerg, col, row);
  for (let r = -radius; r <= radius; r++) for (let c = -radius; c <= radius; c++) if (r * r + c * c <= radius * radius) map.creepMap[(row + r) * map.cols + col + c] = 1;
}
if (params.has('mined')) for (let eid = 1; eid < match.world.nextEid; eid++) if (hpMax[eid] > 0 && resourceRemaining[eid] > 0) resourceRemaining[eid] *= 1 - (eid % 8) / 7.5;
const started = performance.now();
const view = new WorldView(map, (params.get('quality') ?? 'high') as QualitySetting);
view.terrain.settleCreep();
const built = performance.now() - started;
view.stage.resize(innerWidth, innerHeight);
document.body.replaceChildren(view.stage.canvas);

let clock = 3;
/** A long frame, so that the fog of war is gone at once. */
function frame(): void {
  clock += 1 / 60;
  view.entities.capturePositions(match.world);
  view.render({ world: match.world, playerFaction: Faction.Terran, time: clock, alpha: 1, dt: 1 / 60, fogEnabled: false }, 1000);
}

function look(x: number, y: number, zoom = 1, frames = 3): string {
  view.camera.setZoom(zoom, true);
  view.camera.snapTo(x * TILE_SIZE, y * TILE_SIZE);
  view.camera.update(1);
  for (let i = 0; i < frames; i++) frame();
  return view.stage.canvas.toDataURL('image/jpeg', 0.93);
}

/** Of the picture taken last. */
function costs(): string {
  const { render, memory } = view.stage.renderer.info;
  return `world built in ${Math.round(built)} ms; ${render.calls} draw calls, ${render.triangles} triangles, ${memory.textures} textures, ${memory.geometries} geometries`;
}

Object.assign(window, { look, costs, view, match, viewerReady: true });
