import type { MapType } from '../../map/MapData';
import { BuildingType, Faction, isTownHall, TILE_SIZE } from '../../constants';
import { BUILDING, buildingType, faction, hpCurrent, atkLastTime, posX, posY } from '../../ecs/components';
import { hasComponents } from '../../ecs/world';
import { AiMatch } from '../../observer/AiMatch';
import type { QualitySetting } from '../quality';
import { WorldView } from '../WorldView';

/**
 * A computer match, played without a screen up to a chosen moment and then drawn, for `tools/match-shot.mjs`. URL parameters:
 *   match    map:number as in `npm run observe`; home=zerg puts the Zerg upper left
 *   terran-build, zerg-build  opening/style as in `npm run observe`
 *   level    0..3 (default 2)        quality  low | medium | high (default) | ultra
 * `window.shoot(second, place, zoom)` plays on to that second and returns a picture. Seconds may only go up. Places: `terran` and `zerg`
 * (first town hall), `fight` (where most weapons fire) or `col,row`.
 */
const params = new URLSearchParams(location.search);
const [map, seed] = params.get('match')!.split(':').map(Number);
const level = Number(params.get('level') ?? 2) as 0 | 1 | 2 | 3;
const match = new AiMatch({ map: map as MapType, seed, terran: level, zerg: level, home: params.get('home') === 'zerg' ? Faction.Zerg : Faction.Terran, terranPlan: params.get('terran-build') ?? undefined, zergPlan: params.get('zerg-build') ?? undefined });
const STEP = 1 / 60;
/** Seconds played on screen before a picture, so that walks, shots and smoke are under way. */
const LEAD = 1.5;

const view = await WorldView.create(match.map, () => undefined, (params.get('quality') ?? 'high') as QualitySetting);
view.stage.resize(innerWidth, innerHeight);
document.body.replaceChildren(view.stage.canvas);
let keep = false;
const drawStage = view.stage.render.bind(view.stage);
view.stage.render = (ms) => { if (keep) drawStage(ms); };

function find(place: string): { x: number; y: number } {
  if (place.includes(',')) { const [col, row] = place.split(',').map(Number); return { x: col * TILE_SIZE, y: row * TILE_SIZE }; }
  const { world } = match;
  if (place === 'fight') {
    let best = { x: 0, y: 0 }; let most = 0;
    const firing: number[] = [];
    for (let eid = 1; eid < world.nextEid; eid++) if (hpCurrent[eid] > 0 && atkLastTime[eid] > match.time - 2) firing.push(eid);
    for (const eid of firing) {
      const near = firing.filter((other) => Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) < 6 * TILE_SIZE).length;
      if (near > most) { most = near; best = { x: posX[eid], y: posY[eid] }; }
    }
    if (most > 0) return best;
  }
  const owner = place === 'zerg' ? Faction.Zerg : Faction.Terran;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (faction[eid] === owner && hpCurrent[eid] > 0 && hasComponents(world, eid, BUILDING) && isTownHall(buildingType[eid] as BuildingType)) return { x: posX[eid], y: posY[eid] };
  }
  return { x: 0, y: 0 };
}

function shoot(second: number, place: string, zoom = 1): string {
  if (second - LEAD > match.time) match.run(second - LEAD - match.time);
  const { x, y } = find(place);
  view.camera.setZoom(zoom, true);
  view.camera.snapTo(x, y);
  const frames = Math.max(10, Math.round((second - match.time) * 60));
  for (let i = 1; i <= frames; i++) {
    view.entities.capturePositions(match.world);
    match.run(STEP);
    keep = i === frames;
    view.render({ world: match.world, playerFaction: Faction.Terran, time: match.time, alpha: 1, dt: STEP, fogEnabled: false }, 16);
  }
  return view.stage.canvas.toDataURL('image/jpeg', 0.93);
}
Object.assign(window, { shoot, viewerReady: true });
