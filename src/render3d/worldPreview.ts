import { Faction, setActivePlayerFaction, SiegeMode, TILE_SIZE, UnitType, UpgradeType } from '../constants';
import { UNIT_DEFS } from '../data/units';
import { cloaked, isAir, siegeMode, zoneState } from '../ecs/components';
import { createWorld } from '../ecs/world';
import { generateMap, playerStart, type MapType } from '../map/MapData';
import { Spawner } from '../simulation/Spawner';
import type { PlayerResources } from '../types';
import { openGround } from './viewer/openGround';
import { modelPool } from './modelPool';
import { WorldView } from './WorldView';

/**
 * Development page: one map without a match. URL: ?map=0..5&x=&y=&zoom=&fog=1&quality=
 *   units   2,3,11,14: a line of units on open ground and the same line on creep below it; the picture shows them close (zoom,
 *           default 2.1) and, underneath, as at the start of a match
 *   swap    1 = in the other side's colour
 *   cloak   1 = Ghosts and Banshees are cloaked, as their owner sees them
 *   form    1 = Liberators stand over a zone, Vikings on the ground and Siege Tanks dug in; 2 = in every second place of the line
 *   bench   number of frames to draw and time; the result is in the page title
 */
const params = new URLSearchParams(location.search);
const map = generateMap(Number(params.get('map') ?? 0) as MapType);
const units = params.get('units')?.split(',').map(Number) ?? [];
const form = Number(params.get('form') ?? 0);
const place = units.length > 0 ? openGround(map) : playerStart(map);
const world = createWorld();
const t0 = performance.now();
// Pictures need every detail level at once
modelPool.active = false;
const view = await WorldView.create(map, () => undefined);
document.body.appendChild(view.stage.canvas);

const LINE_GAP = 4;
if (units.length > 0) {
  setActivePlayerFaction(Faction.None);
  const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 0, upgrades: new Uint8Array(UpgradeType.COUNT) });
  const spawner = new Spawner(world, map, { [Faction.Terran]: pool(), [Faction.Zerg]: pool() });
  const rooms = units.map((type) => Math.max(1.5, UNIT_DEFS[type].width / 13) + (UNIT_DEFS[type].isAir ? 0.9 : 0));
  const total = rooms.reduce((sum, room) => sum + room, 0);
  for (const line of [-0.5, 0.5]) {
    let x = place.col + 0.5 - total / 2;
    units.forEach((type, i) => {
      const own = UNIT_DEFS[type].faction;
      const owner = params.get('swap') !== '1' ? own : own === Faction.Terran ? Faction.Zerg : Faction.Terran;
      const second = form === 1 || (form === 2 && i % 2 === 1);
      const landed = second && type === UnitType.Viking;
      // Flyers hang above their shadow; bring them down into the line
      const drop = UNIT_DEFS[type].isAir && !landed ? 1.6 : 0;
      const eid = spawner.spawnUnitAt(type, owner, (x + rooms[i] / 2) * TILE_SIZE, (place.row + 0.5 + line * LINE_GAP + drop) * TILE_SIZE);
      if (params.get('cloak') === '1' && (type === UnitType.Ghost || type === UnitType.Banshee)) cloaked[eid] = 1;
      if (second && type === UnitType.Liberator) zoneState[eid] = 2;
      if (landed) isAir[eid] = 0;
      if (second && type === UnitType.SiegeTank) siegeMode[eid] = SiegeMode.Sieged;
      x += rooms[i];
    });
  }
}
if (params.get('creep') || units.length > 0) {
  for (let r = units.length > 0 ? 0 : -8; r <= 8; r++) for (let c = -12; c <= 12; c++) if (units.length > 0 || r * r + c * c < 64) map.creepMap[(place.row + r) * map.cols + place.col + c] = 1;
  view.terrain.settleCreep();
}

let clock = 3;
/** Draws a few frames so that light and fog settle. */
function draw(width: number, height: number, zoom: number, frames: number): void {
  view.stage.resize(width, height);
  view.camera.setZoom(zoom, true);
  view.camera.snapTo((Number(params.get('x') ?? place.col) + 0.5) * TILE_SIZE, (Number(params.get('y') ?? place.row) + 0.5) * TILE_SIZE);
  view.camera.update(1);
  for (let i = 0; i < frames; i++) {
    // The first step is a long one, so that a second form is complete
    const dt = i === 0 && form > 0 ? 2.7 : 1 / 60;
    clock += dt;
    view.render({ world, playerFaction: Faction.Terran, time: clock, alpha: 1, dt, fogEnabled: params.get('fog') === '1' }, 1000);
  }
}

const zoom = Number(params.get('zoom') ?? (units.length > 0 ? 2.1 : 1));
const bench = Number(params.get('bench') ?? 0);
if (bench > 0) {
  const gl = view.stage.renderer.getContext();
  const pixel = new Uint8Array(4);
  const finish = (): void => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  draw(innerWidth, innerHeight, zoom, 2);
  finish();
  const times: number[] = [];
  for (let i = 0; i < bench; i++) {
    const start = performance.now();
    draw(innerWidth, innerHeight, zoom, 1);
    finish();
    times.push(performance.now() - start);
  }
  times.sort((a, b) => a - b);
  document.title = `frame: median ${times[bench >> 1].toFixed(0)} ms, best ${times[0].toFixed(0)} ms`;
} else if (units.length > 0) {
  const sheet = document.createElement('canvas');
  sheet.width = innerWidth;
  sheet.height = innerHeight;
  const pen = sheet.getContext('2d')!;
  const near = Math.round(innerHeight * 0.62);
  draw(innerWidth, near, zoom, 3);
  pen.drawImage(view.stage.canvas, 0, 0, innerWidth, near);
  // Pixels per tile depend on the height of the window, so the far view is cut out of a full one
  draw(1920, 1080, 1, 2);
  const far = innerHeight - near;
  const ratio = view.stage.canvas.width / 1920;
  pen.drawImage(view.stage.canvas, ((1920 - innerWidth) / 2) * ratio, ((1080 - far) / 2) * ratio, innerWidth * ratio, far * ratio, 0, near, innerWidth, far);
  view.stage.canvas.remove();
  document.body.appendChild(sheet);
  document.title = `ready in ${Math.round(performance.now() - t0)} ms`;
} else {
  draw(innerWidth, innerHeight, zoom, Number(params.get('frames') ?? 3));
  document.title = `ready in ${Math.round(performance.now() - t0)} ms`;
}
(window as unknown as { viewerReady: boolean }).viewerReady = true;
