import { Faction } from '../constants';
import { createWorld } from '../ecs/world';
import { generateMap, playerStart, type MapType } from '../map/MapData';
import { WorldView } from './WorldView';

/** Development page: one map without a match. URL: ?map=0..5&x=&y=&zoom=&fog=1&quality= */
const params = new URLSearchParams(location.search);
const map = generateMap(Number(params.get('map') ?? 0) as MapType);
const start = playerStart(map);
const world = createWorld();
const t0 = performance.now();
const view = await WorldView.create(map, () => undefined);
document.body.appendChild(view.stage.canvas);
view.stage.resize(innerWidth, innerHeight);
view.camera.setZoom(Number(params.get('zoom') ?? 1), true);
view.camera.snapTo((Number(params.get('x') ?? start.col) + 0.5) * 32, (Number(params.get('y') ?? start.row) + 0.5) * 32);
if (params.get('creep')) {
  for (let r = -8; r <= 8; r++) for (let c = -8; c <= 8; c++) if (r * r + c * c < 64) map.creepMap[(start.row + r) * map.cols + start.col + c] = 1;
  view.terrain.settleCreep();
}
view.camera.update(1);
document.title = `ready in ${Math.round(performance.now() - t0)} ms`;
const frames = Number(params.get('frames') ?? 3);
for (let i = 0; i < frames; i++) {
  view.render({ world, playerFaction: Faction.Terran, time: 3 + i / 60, alpha: 1, dt: 1 / 60, fogEnabled: params.get('fog') === '1' }, 1000);
  await new Promise(requestAnimationFrame);
}
(window as unknown as { viewerReady: boolean }).viewerReady = true;
