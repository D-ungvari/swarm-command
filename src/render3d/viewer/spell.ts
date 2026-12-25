import type { BufferAttribute, InstancedBufferAttribute } from 'three';
import { BuildingType, CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, TILE_SIZE, UnitType, UpgradeType } from '../../constants';
import { atkDamage, commandMode, energy, hpCurrent, hpMax, posX, posY, resetComponents, vanished } from '../../ecs/components';
import { disposeEntity } from '../../ecs/EntityLifecycle';
import { createWorld } from '../../ecs/world';
import type { CameraView } from '../../input/CameraView';
import { CommandType } from '../../input/CommandQueue';
import { generateMap, type MapType } from '../../map/MapData';
import { sendTo } from '../../map/Routes';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../simulation/Orders';
import { Simulation } from '../../simulation/Simulation';
import { Spawner } from '../../simulation/Spawner';
import { beginCast, breakOff } from '../../systems/CastSystem';
import type { PlayerResources } from '../../types';
import { seedRng } from '../../utils/SeededRng';
import { modelPool } from '../modelPool';
import type { QualitySetting } from '../quality';
import { WorldView } from '../WorldView';
import { openGround } from './openGround';

/**
 * Spells as they are seen in a match: one row for each, cast by the real rules, at the size of the game on a 1080p screen. URL parameters:
 *   spell    comma list of the names in SCENES, or all
 *   times    seconds after the order that are shown, e.g. 0.2,0.5,1 instead of the moments of the scene (for one spell)
 *   cell     width of a picture (default 520); its height is 0.62 of that
 *   zoom     1 (default) = the size in a match
 *   map      0..7 (default 6)        quality  low | medium | high (default) | ultra
 */
const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => (params.has(name) ? Number(params.get(name)) : fallback);
const Terran = Faction.Terran;
const Zerg = Faction.Zerg;
const STEP = 1 / 60;
const GAME_PITCH = (56 * Math.PI) / 180;
const CAMERA_DISTANCE = 34;
const PIXELS_PER_TILE = 64 * number('zoom', 1);

/** Kind (negative = a structure), side, and place in tiles from the middle. The first one casts, the second is the target. */
type Actor = readonly [kind: number, side: Faction, x: number, z: number];
interface Scene {
  title: string;
  ability: CommandType;
  actors: readonly Actor[];
  /** A spot instead of a target. */
  spot?: readonly [x: number, z: number];
  times: readonly number[];
  /** Seconds after which it is broken off. */
  broken?: number;
  /** Health taken from the target beforehand. */
  hurt?: number;
  /** No spell: where all of them fly, and when they are called back. */
  back?: number;
}
const B = (type: BuildingType): number => -type;
const marines = (x: number, z: number): Actor[] => [[0, 0], [0.9, 0.5], [0.8, -0.7], [-0.7, 0.7], [-0.6, -0.8]].map(([dx, dz]) => [UnitType.Marine, Terran, x + dx, z + dz] as const);

const SCENES: Record<string, Scene> = {
  yamato: { title: 'Yamato Cannon', ability: CommandType.Yamato, actors: [[UnitType.Battlecruiser, Terran, -2.5, 0.8], [UnitType.Ultralisk, Zerg, 2.3, 0.6]], times: [0.5, 1.4, 2.05, 2.28, 2.45, 2.7] },
  jump: { title: 'Tactical Jump', ability: CommandType.TacticalJump, actors: [[UnitType.Battlecruiser, Terran, -2.1, 1]], spot: [2.1, 0.6], times: [0.3, 0.92, 1.08, 4.4, 4.9, 5.1] },
  snipe: { title: 'Steady Targeting', ability: CommandType.Snipe, actors: [[UnitType.Ghost, Terran, -2.9, 0.4], [UnitType.Infestor, Zerg, 2.4, -0.2]], times: [0.15, 0.6, 1.1, 1.38, 1.46, 1.6] },
  emp: { title: 'EMP Round', ability: CommandType.EMP, actors: [[UnitType.Ghost, Terran, -3, 0.6], [UnitType.Infestor, Zerg, 1.4, 0], [UnitType.Viper, Zerg, 2.2, 0.8], [UnitType.Queen, Zerg, 0.7, 0.9]], spot: [1.4, 0.3], times: [0.1, 0.19, 0.3, 0.45, 0.7, 1.3] },
  charge: { title: 'KD8 Charge', ability: CommandType.KD8Charge, actors: [[UnitType.Reaper, Terran, -2.6, 0.4], [UnitType.Zergling, Zerg, 1.6, 0.6], [UnitType.Zergling, Zerg, 2.1, -0.4]], spot: [1.6, 0], times: [0.3, 0.5, 0.9, 1.3, 1.47, 1.65] },
  matrix: { title: 'Interference Matrix', ability: CommandType.InterferenceMatrix, actors: [[UnitType.Raven, Terran, -2.8, 0.8], [UnitType.Viper, Zerg, 2.2, 0.8]], times: [0.3, 0.5, 0.75, 1.1, 2, 3] },
  armor: { title: 'Anti-Armor Missile', ability: CommandType.AntiArmorMissile, actors: [[UnitType.Raven, Terran, -3, 0.8], [UnitType.Roach, Zerg, 1.8, 0], [UnitType.Roach, Zerg, 2.6, 0.9], [UnitType.Zergling, Zerg, 1, 0.8], [UnitType.Hydralisk, Zerg, 1.4, -1]], times: [0.5, 0.95, 1.2, 1.3, 1.6, 3] },
  bile: { title: 'Corrosive Bile', ability: CommandType.CorrosiveBile, actors: [[UnitType.Ravager, Zerg, -2.7, 0.8], ...marines(2, 0.4).slice(0, 3)], spot: [2, 0.4], times: [0.25, 0.8, 1.5, 1.95, 2.17, 2.4] },
  fungal: { title: 'Fungal Growth', ability: CommandType.FungalGrowth, actors: [[UnitType.Infestor, Zerg, -3, 0.5], ...marines(1.6, 0.3)], spot: [1.6, 0.3], times: [0.15, 0.4, 0.62, 0.8, 1.5, 3] },
  neural: { title: 'Neural Parasite', ability: CommandType.NeuralParasite, actors: [[UnitType.Infestor, Zerg, -2.6, 0.5], [UnitType.Thor, Terran, 2.2, 0.3]], times: [0.2, 0.4, 0.55, 0.8, 1.4, 2.4] },
  cloud: { title: 'Blinding Cloud', ability: CommandType.BlindingCloud, actors: [[UnitType.Viper, Zerg, -3, 1], ...marines(1.4, 0.3), [UnitType.SiegeTank, Terran, 2.4, 0.9]], spot: [1.4, 0.3], times: [0.06, 0.2, 0.5, 1.5, 3, 5.5] },
  bomb: { title: 'Parasitic Bomb', ability: CommandType.ParasiticBomb, actors: [[UnitType.Viper, Zerg, -3, 1.4], [UnitType.Viking, Terran, 1.6, 1], [UnitType.Viking, Terran, 2.8, 1.7], [UnitType.Medivac, Terran, 1.2, 2.4]], times: [0.12, 0.25, 0.5, 1, 2, 4] },
  abduct: { title: 'Abduct', ability: CommandType.Abduct, actors: [[UnitType.Viper, Zerg, -3, 1], [UnitType.SiegeTank, Terran, 2.8, 0.2]], times: [0.1, 0.2, 0.35, 0.6, 0.85, 1.1] },
  consume: { title: 'Consume', ability: CommandType.ViperConsume, actors: [[UnitType.Viper, Zerg, -2.4, 1], [B(BuildingType.EvolutionChamber), Zerg, 1.6, 0.2]], times: [0.1, 0.3, 0.8, 1.4, 2.4, 4] },
  caustic: { title: 'Caustic Spray', ability: CommandType.CausticSpray, actors: [[UnitType.Corruptor, Zerg, -2.6, 1], [B(BuildingType.SupplyDepot), Terran, 1.4, 0.3]], times: [0.1, 0.6, 1.5, 3, 4.5, 6] },
  transfuse: { title: 'Transfuse', ability: CommandType.Transfuse, actors: [[UnitType.Queen, Zerg, -1.8, 0.4], [UnitType.Ultralisk, Zerg, 1.8, 0.3]], hurt: 200, times: [0.08, 0.2, 0.4, 0.6, 0.85, 1.1] },
  inject: { title: 'Inject Larva', ability: CommandType.InjectLarva, actors: [[UnitType.Queen, Zerg, -2.7, 1.2], [B(BuildingType.Hatchery), Zerg, 1.2, 0]], times: [0.2, 0.5, 0.9, 1.3, 1.7, 2.5] },
  jumpBroken: { title: 'Jump, broken off', ability: CommandType.TacticalJump, actors: [[UnitType.Battlecruiser, Terran, -2.1, 1]], spot: [2.1, 0.6], broken: 0.7, times: [0.4, 0.68, 0.75, 0.9, 1.1, 1.5] },
  snipeBroken: { title: 'Snipe, broken off', ability: CommandType.Snipe, actors: [[UnitType.Ghost, Terran, -2.9, 0.4], [UnitType.Infestor, Zerg, 2.4, -0.2]], broken: 0.9, times: [0.5, 0.88, 0.95, 1.05, 1.2, 1.5] },
  yamatoBroken: { title: 'Yamato, broken off', ability: CommandType.Yamato, actors: [[UnitType.Battlecruiser, Terran, -2.5, 0.8], [UnitType.Ultralisk, Zerg, 2.3, 0.6]], broken: 1.5, times: [0.8, 1.45, 1.55, 1.7, 1.9, 2.3] },
  zergFlyers: { title: 'Off, on, and back', ability: CommandType.Move, back: 0.9, spot: [4, 0], actors: [[UnitType.Mutalisk, Zerg, -3, 0.2], [UnitType.BroodLord, Zerg, -2.6, 3.1]], times: [0.05, 0.2, 0.45, 0.85, 1, 1.15] },
  terranFlyers: { title: 'Off, on, and back', ability: CommandType.Move, back: 0.9, spot: [4, 0], actors: [[UnitType.Viking, Terran, -3, -0.2], [UnitType.Battlecruiser, Terran, -2.2, 3]], times: [0.05, 0.2, 0.45, 0.85, 1, 1.15] },
};

const wanted = params.get('spell')!;
const scenes = (wanted === 'all' ? Object.keys(SCENES) : wanted.split(',')).map((name): Scene => {
  const scene = SCENES[name];
  if (!scene) throw new Error(`No spell "${name}"; there are ${Object.keys(SCENES).join(', ')}`);
  return params.has('times') ? { ...scene, times: params.get('times')!.split(',').map(Number) } : scene;
});

for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid); // component arrays outlive a world
const world = createWorld();
const map = generateMap(number('map', 6) as MapType);
/** Research that spells wait for. */
const abilities: ReadonlySet<number> = new Set([UpgradeType.WeaponRefit, UpgradeType.InterferenceMatrix, UpgradeType.NeuralParasite]);
const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 100, upgrades: Uint8Array.from({ length: UpgradeType.COUNT }, (_, type) => (abilities.has(type) ? 1 : 0)) });
const resources = { [Terran]: pool(), [Zerg]: pool() };
const simulation = new Simulation({ world, map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
const spawner = new Spawner(world, map, resources);
seedRng(7);
setActivePlayerFaction(Faction.None);
const { col, row } = openGround(map);
const middle = { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
let time = 1;

modelPool.active = false; // Pictures need every detail level at once
const view = await WorldView.create(map, () => undefined, (params.get('quality') ?? 'high') as QualitySetting);
const width = number('cell', 520);
const height = Math.round(width * 0.62);
view.stage.resize(width, height);
view.camera.camera.fov = (2 * Math.atan(height / PIXELS_PER_TILE / 2 / CAMERA_DISTANCE) * 180) / Math.PI;
view.camera.camera.updateProjectionMatrix();
view.camera.setZoom(1, true);
view.camera.snapTo(middle.x, middle.y - (0.9 / Math.sin(GAME_PITCH)) * TILE_SIZE);

const columns = Math.max(...scenes.map((scene) => scene.times.length));
const sheet = document.createElement('canvas');
sheet.width = columns * width;
sheet.height = scenes.length * height;
document.body.replaceChildren(document.getElementById('info')!, sheet);
sheet.style.cssText = 'position:absolute;left:0;top:0';
const pen = sheet.getContext('2d')!;

// Only the frames that are kept go to the graphics card. Particles upload what changed since the frame before, so then everything has to go.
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

function step(kept: boolean): void {
  view.entities.capturePositions(world);
  time += STEP;
  const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
  simulation.step({
    dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Terran, fogEnabled: false,
    spawnUnit, spawnProducedUnit: spawnUnit, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
  });
  keep = kept;
  view.render({ world, playerFaction: Terran, time, alpha: 1, dt: STEP, fogEnabled: false }, 16);
}

scenes.forEach((scene, line) => {
  const place = (x: number, z: number): [number, number] => [middle.x + x * TILE_SIZE, middle.y + z * TILE_SIZE];
  const cast = scene.actors.map(([kind, side, x, z]) => {
    const [px, py] = place(x, z);
    const eid = kind < 0 ? spawner.spawnCompletedBuilding(-kind as BuildingType, side, col + Math.round(x), row + Math.round(z)) : spawner.spawnUnitAt(kind, side, px, py);
    if (kind > 0) { posX[eid] = px; posY[eid] = py; commandMode[eid] = CommandMode.HoldPosition; }
    atkDamage[eid] = 0;
    energy[eid] = 100;
    return eid;
  });
  const [caster, target = 0] = cast;
  if (scene.hurt) hpCurrent[target] = hpMax[target] - scene.hurt;
  for (let i = 0; i < 40; i++) step(false);
  const start = time;
  const [x, y] = scene.spot ? place(...scene.spot) : [posX[target], posY[target]];
  const send = (way: number): void => cast.forEach((eid) => { commandMode[eid] = CommandMode.Move; sendTo(eid, posX[eid] + way * TILE_SIZE, posY[eid], map); });
  if (scene.back) send(9);
  else beginCast(world, caster, scene.ability, scene.spot ? 0 : target, x, y, time + STEP);
  let broken = scene.broken ?? Infinity;
  let turned = scene.back ?? Infinity;
  scene.times.forEach((moment, i) => {
    while (time - start < moment - STEP / 2) {
      if (time - start >= broken) { broken = Infinity; breakOff(world, caster, time); }
      if (time - start >= turned) { turned = Infinity; send(-9); }
      step(time + STEP - start >= moment - STEP / 2);
    }
    pen.drawImage(view.stage.canvas, i * width, line * height, width, height);
    pen.strokeRect(i * width + 0.5, line * height + 0.5, width - 1, height - 1);
    pen.font = '15px monospace';
    pen.fillStyle = '#fff';
    pen.fillText(`${i === 0 ? `${scene.title}  ` : ''}${(time - start).toFixed(2)} s`, i * width + 8, line * height + 18);
  });
  for (const eid of cast) if (world.generation[eid] > 0) disposeEntity(world, eid);
  // Let the smoke clear
  for (let i = 0; i < 150; i++) step(false);
});
simulation.dispose();
document.getElementById('info')!.textContent = `${scenes.length} scenes`;
(window as unknown as { viewerReady: boolean }).viewerReady = true;
