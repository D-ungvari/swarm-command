import type { BufferAttribute, InstancedBufferAttribute } from 'three';
import { BuildingType, CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, TILE_SIZE, TileType, UnitType, UpgradeType } from '../../constants';
import { atkDamage, atkLastTime, burrowed, thorMode, cloaked, commandMode, energy, hpCurrent, hpMax, injectTimer, jumpFromX, jumpFromY, jumpToX, jumpToY, larvaCount, posX, posY, resetComponents, targetEntity, tumorReadyAt, vanished, zoneState } from '../../ecs/components';
import { disposeEntity } from '../../ecs/EntityLifecycle';
import { jumping } from '../../ecs/jumping';
import { createWorld } from '../../ecs/world';
import type { CameraView } from '../../input/CameraView';
import { CommandType } from '../../input/CommandQueue';
import { generateMap, getElevation, playerStart, type MapType } from '../../map/MapData';
import { sendTo } from '../../map/Routes';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../simulation/Orders';
import { SimulationEventQueue } from '../../simulation/SimulationEvents';
import { Simulation } from '../../simulation/Simulation';
import { Spawner } from '../../simulation/Spawner';
import { beginCast, breakOff } from '../../systems/CastSystem';
import { board } from '../../systems/CargoSystem';
import { FOG_EXPLORED, FOG_VISIBLE, fogGrid } from '../../systems/FogSystem';
import { toggleSiegeMode } from '../../systems/CommandSystem';
import { plantTumor } from '../../systems/CreepTumorSystem';
import { deployZone, dropAutoTurret, spawnLocusts, Zone } from '../../systems/SpecialistSystem';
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
  /** Seconds after the order at which an injection is ripe, instead of the long time of the rules. */
  ripens?: number;
  /** No spell: a base at work. The actors are more hands beside those of the start; `spot` is the place shown, from the town hall. */
  base?: boolean;
  /** No spell: all but the last `seen` of them vanish at once, cloaked or dug in; then they walk off after `leave` seconds. */
  hide?: 'cloak' | 'burrow';
  seen?: number;
  leave?: number;
  /** No spell: the first attacks the second, once; times count from the start of that attack. */
  duel?: boolean;
  /** A Thor with its Explosive Payload. */
  payload?: boolean;
  /** No spell: structures that are left with these shares of their health at a blow; times count from there. */
  bleed?: readonly number[];
  /** No spell: they are sent east over the nearest cliff; times count from the jump. */
  cliff?: boolean;
  /** Of a duel: the first fires out of the last, a Bunker. */
  within?: boolean;
  /** Of a duel: a Liberator over its zone, which covers the target. */
  zone?: boolean;
  /** Of a duel: the half of the picture that the player cannot see, everything else is in sight. */
  dark?: 'east' | 'west';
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
  inject: { title: 'Inject Larva', ability: CommandType.InjectLarva, actors: [[UnitType.Queen, Zerg, -2.7, 1.2], [B(BuildingType.Hatchery), Zerg, 1.2, 0]], times: [0.3, 0.6, 0.8, 1.2, 1.7, 2.5] },
  injectEnd: { title: 'Injected larvae', ability: CommandType.InjectLarva, ripens: 3, actors: [[UnitType.Queen, Zerg, -2.7, 1.2], [B(BuildingType.Hatchery), Zerg, 1.2, -0.8]], times: [2.9, 3.04, 3.2, 3.4, 3.65, 4.1] },
  jumpBroken: { title: 'Jump, broken off', ability: CommandType.TacticalJump, actors: [[UnitType.Battlecruiser, Terran, -2.1, 1]], spot: [2.1, 0.6], broken: 0.7, times: [0.4, 0.68, 0.75, 0.9, 1.1, 1.5] },
  snipeBroken: { title: 'Snipe, broken off', ability: CommandType.Snipe, actors: [[UnitType.Ghost, Terran, -2.9, 0.4], [UnitType.Infestor, Zerg, 2.4, -0.2]], broken: 0.9, times: [0.5, 0.88, 0.95, 1.05, 1.2, 1.5] },
  yamatoBroken: { title: 'Yamato, broken off', ability: CommandType.Yamato, actors: [[UnitType.Battlecruiser, Terran, -2.5, 0.8], [UnitType.Ultralisk, Zerg, 2.3, 0.6]], broken: 1.5, times: [0.8, 1.45, 1.55, 1.7, 1.9, 2.3] },
  mineTerran: { title: 'Mining', ability: CommandType.Move, base: true, spot: [-1, -6.6], actors: [[UnitType.MULE, Terran, -2, -4], [UnitType.MULE, Terran, 1, -4]], times: [3.6, 3.9, 4.1, 4.4, 4.7, 5] },
  mineZerg: { title: 'Mining', ability: CommandType.Move, base: true, spot: [-1, -6.6], actors: [[UnitType.Drone, Zerg, -2, -4]], times: [3.6, 3.9, 4.1, 4.4, 4.7, 5] },
  cloak: { title: 'Cloaked, own', ability: CommandType.Move, hide: 'cloak', leave: 2, actors: [[UnitType.Ghost, Terran, -2.2, 0.4], [UnitType.Banshee, Terran, 1.2, 1.6], [UnitType.Ghost, Terran, -3.4, -0.6]], times: [0.03, 0.15, 0.3, 0.6, 1.9, 2.6] },
  cloakSeen: { title: 'Cloaked, detected', ability: CommandType.Move, hide: 'cloak', leave: 2, seen: 1, actors: [[UnitType.Ghost, Zerg, -2.2, 0.4], [UnitType.Banshee, Zerg, 1.2, 1.6], [UnitType.Raven, Terran, 3.6, 3.4]], times: [0.03, 0.15, 0.3, 0.6, 1.9, 2.6] },
  cloakUnseen: { title: 'Cloaked, not detected', ability: CommandType.Move, hide: 'cloak', leave: 2, actors: [[UnitType.Ghost, Zerg, -2.2, 0.4], [UnitType.Banshee, Zerg, 1.2, 1.6], [UnitType.Ghost, Zerg, -3.4, -0.6]], times: [0.03, 0.15, 0.3, 0.6, 1.9, 2.6] },
  burrowTerran: { title: 'Dug in, own', ability: CommandType.Move, hide: 'burrow', actors: [[UnitType.WidowMine, Terran, -2.2, 0.2], [UnitType.WidowMine, Terran, 0, 0.6], [UnitType.WidowMine, Terran, 2.2, 0]], times: [0.1, 0.4, 0.8, 1.3, 2, 3] },
  burrowZerg: { title: 'Dug in, detected', ability: CommandType.Move, hide: 'burrow', seen: 1, actors: [[UnitType.Lurker, Zerg, -2.8, 0.2], [UnitType.Roach, Zerg, -0.9, 0.5], [UnitType.Zergling, Zerg, 0.6, 0.2], [UnitType.Infestor, Zerg, 2.4, 0.3], [UnitType.Raven, Terran, 3.8, 3.4]], times: [0.1, 0.4, 0.8, 1.3, 2, 3] },
  brood: { title: 'Broodlings', ability: CommandType.Move, duel: true, actors: [[UnitType.BroodLord, Zerg, -3.6, -0.8], [UnitType.Marauder, Terran, 2.8, 0.6]], times: [0.02, 0.08, 0.14, 0.22, 0.3, 0.38, 0.46, 0.6] },
  glaive: { title: 'Glaive', ability: CommandType.Move, duel: true, actors: [[UnitType.Mutalisk, Zerg, -1.8, 1.3], [UnitType.Marine, Terran, 1, 0.2], [UnitType.Marine, Terran, 2.1, 0.9], [UnitType.Marine, Terran, 2.9, -0.1]], times: [0.02, 0.07, 0.12, 0.2, 0.27, 0.34, 0.42, 0.5] },
  laser: { title: 'Laser batteries', ability: CommandType.Move, duel: true, actors: [[UnitType.Battlecruiser, Terran, -2.6, 1], [UnitType.Ultralisk, Zerg, 2.2, 0.4]], times: [0.02, 0.1, 0.19, 0.27, 0.36, 0.44] },
  spores: { title: 'Corruptor', ability: CommandType.Move, duel: true, actors: [[UnitType.Corruptor, Zerg, -2.4, 1], [UnitType.Viking, Terran, 1.8, 1.4]], times: [0.1, 0.2, 0.3, 0.4, 0.6, 1] },
  missiles: { title: 'Viking', ability: CommandType.Move, duel: true, actors: [[UnitType.Viking, Terran, -3, 1], [UnitType.Corruptor, Zerg, 2.6, 1.4]], times: [0.05, 0.1, 0.15, 0.22, 0.32, 0.5] },
  banshee: { title: 'Banshee', ability: CommandType.Move, duel: true, actors: [[UnitType.Banshee, Terran, -3, 1], [UnitType.Roach, Zerg, 2.4, 0.2]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  liberator: { title: 'Liberator', ability: CommandType.Move, duel: true, actors: [[UnitType.Liberator, Terran, -2.4, 1], [UnitType.Mutalisk, Zerg, 2.2, 1.4]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  thorAir: { title: 'Thor, Explosive Payload', ability: CommandType.Move, duel: true, payload: true, actors: [[UnitType.Thor, Terran, -3.4, 0], [UnitType.Mutalisk, Zerg, 2.6, 1.4]], times: [0.05, 0.12, 0.2, 0.28, 0.36, 0.44, 0.55, 0.8] },
  thorGround: { title: 'Thor', ability: CommandType.Move, duel: true, actors: [[UnitType.Thor, Terran, -2.8, 0], [UnitType.Ultralisk, Zerg, 2.8, 0.2]], times: [0.3, 0.62, 0.66, 0.72, 0.8, 0.9, 1, 1.2] },
  battery: { title: 'Missile Turret', ability: CommandType.Move, duel: true, actors: [[B(BuildingType.MissileTurret), Terran, -3, 0], [UnitType.Mutalisk, Zerg, 2.4, 1.4]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  sporeCrawler: { title: 'Spore Crawler', ability: CommandType.Move, duel: true, actors: [[B(BuildingType.SporeCrawler), Zerg, -3, 0], [UnitType.Viking, Terran, 2.4, 1.4]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  spine: { title: 'Spine Crawler', ability: CommandType.Move, duel: true, actors: [[B(BuildingType.SpineCrawler), Zerg, -3, 0], [UnitType.Marauder, Terran, 2.8, 0.2]], times: [0.1, 0.25, 0.33, 0.38, 0.43, 0.48, 0.58, 0.75] },
  queenAir: { title: 'Queen', ability: CommandType.Move, duel: true, actors: [[UnitType.Queen, Zerg, -2.6, 0.2], [UnitType.Viking, Terran, 2.2, 1.4]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  hydra: { title: 'Hydralisk', ability: CommandType.Move, duel: true, actors: [[UnitType.Hydralisk, Zerg, -2, 0.2], [UnitType.Marauder, Terran, 2, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  cyclone: { title: 'Cyclone', ability: CommandType.Move, duel: true, actors: [[UnitType.Cyclone, Terran, -2.4, 0.2], [UnitType.Roach, Zerg, 2.4, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  marauder: { title: 'Marauder', ability: CommandType.Move, duel: true, actors: [[UnitType.Marauder, Terran, -2.6, 0.2], [UnitType.Roach, Zerg, 2.4, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  roach: { title: 'Roach', ability: CommandType.Move, duel: true, actors: [[UnitType.Roach, Zerg, -1.6, 0.2], [UnitType.Marauder, Terran, 1.6, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  mine: { title: 'Widow Mine', ability: CommandType.Move, duel: true, actors: [[UnitType.WidowMine, Terran, -2.2, 0.2], [UnitType.Roach, Zerg, 2, 0]], times: [1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.15] },
  seed: { title: 'Creep seed', ability: CommandType.PlantTumor, actors: [[B(BuildingType.CreepTumor), Zerg, -3, 0]], spot: [3, 0.6], times: [0.06, 0.25, 0.5, 0.75, 0.98, 1.08, 1.25, 2.4] },
  turret: { title: 'Auto-Turret', ability: CommandType.AutoTurret, actors: [[UnitType.Raven, Terran, -1.2, 0.8]], spot: [0.8, 0.8], times: [0.03, 0.06, 0.09, 0.12, 0.16, 0.3, 0.5, 0.8] },
  locusts: { title: 'Locusts', ability: CommandType.SpawnLocusts, actors: [[UnitType.SwarmHost, Zerg, -1.6, 0.4]], spot: [5, 0.4], times: [0.2, 0.4, 0.7, 0.95, 1.1, 1.4, 1.7, 2] },
  bunker: { title: 'Marauder in a Bunker', ability: CommandType.Move, duel: true, within: true, actors: [[UnitType.Marauder, Terran, -2.6, 1.6], [UnitType.Roach, Zerg, 2.4, 0], [B(BuildingType.Bunker), Terran, -2.6, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  zoneGun: { title: 'Liberator, zone', ability: CommandType.Move, duel: true, zone: true, actors: [[UnitType.Liberator, Terran, -3.2, 1.2], [UnitType.Roach, Zerg, 2.2, 0.2]], times: [0.02, 0.05, 0.08, 0.12, 0.17, 0.24, 0.4, 0.8] },
  ravager: { title: 'Ravager', ability: CommandType.Move, duel: true, actors: [[UnitType.Ravager, Zerg, -2.4, 0.2], [UnitType.Marauder, Terran, 2.2, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  locust: { title: 'Locust', ability: CommandType.Move, duel: true, actors: [[UnitType.Locust, Zerg, -1.2, 0.2], [UnitType.Marauder, Terran, 1.4, 0]], times: [0.03, 0.07, 0.11, 0.15, 0.2, 0.27, 0.36, 0.5] },
  fogOut: { title: 'Into the fog', ability: CommandType.Move, duel: true, dark: 'east', actors: [[UnitType.Viking, Terran, -3, 1], [UnitType.Corruptor, Zerg, 2.6, 1.4]], times: [0.05, 0.12, 0.2, 0.28, 0.36, 0.45, 0.55, 0.8] },
  fogIn: { title: 'Out of the fog', ability: CommandType.Move, duel: true, dark: 'east', actors: [[UnitType.Hydralisk, Zerg, 2.4, 0.2], [UnitType.Marauder, Terran, -2, 0]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  fogInAir: { title: 'Out of the fog', ability: CommandType.Move, duel: true, dark: 'east', actors: [[B(BuildingType.SporeCrawler), Zerg, 3, 0], [UnitType.Viking, Terran, -2.6, 1.4]], times: [0.04, 0.1, 0.16, 0.22, 0.28, 0.35, 0.45, 0.6] },
  pistols: { title: 'P-45 pistols', ability: CommandType.Move, duel: true, actors: [[UnitType.Reaper, Terran, -2, 0.4], [UnitType.Roach, Zerg, 1.6, 0.2]], times: [0.01, 0.03, 0.05, 0.08, 0.11, 0.15, 0.2, 0.3] },
  siege: { title: 'Siege and back', ability: CommandType.SiegeToggle, actors: [[UnitType.SiegeTank, Terran, 0, 0.2]], broken: 3.4, times: [0.3, 0.8, 1.3, 1.9, 2.4, 2.8, 3.8, 4.6, 5.4, 6.2] },
  cliff: { title: 'Over the cliff', ability: CommandType.Move, cliff: true, actors: [[UnitType.Reaper, Terran, -2.4, 0], [UnitType.Reaper, Terran, -3.4, 0.8]], times: [0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1.05, 1.3] },
  bleed: { title: 'Hurt', ability: CommandType.Move, bleed: [0.6, 0.42, 0.2], actors: [[B(BuildingType.RoachWarren), Zerg, -3.4, 0], [B(BuildingType.SpawningPool), Zerg, 0, 0], [B(BuildingType.HydraliskDen), Zerg, 3.4, 0]], times: [0.3, 0.8, 1.3, 2.5, 8, 30] },
  bleedHatchery: { title: 'Hurt', ability: CommandType.Move, bleed: [0.2, 0.45, 0.2, 0.2], actors: [[B(BuildingType.Hatchery), Zerg, -1.6, -1], [B(BuildingType.SpineCrawler), Zerg, 2.6, -1.4], [B(BuildingType.SporeCrawler), Zerg, 2.6, 1.2], [B(BuildingType.CreepTumor), Zerg, 4, 0]], times: [0.3, 0.8, 1.3, 2.5, 8, 30] },
  bleedMore: { title: 'Hurt', ability: CommandType.Move, bleed: [0.2, 0.2, 0.2], actors: [[B(BuildingType.EvolutionChamber), Zerg, -3.4, 0], [B(BuildingType.Spire), Zerg, 0, 0], [B(BuildingType.Extractor), Zerg, 3.4, 0]], times: [0.3, 0.8, 1.3, 2.5, 8, 30] },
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

let dark: Scene['dark'];
function veil(): void {
  for (let i = 0; i < fogGrid.length; i++) fogGrid[i] = (i % map.cols > col) === (dark === 'east') ? FOG_EXPLORED : FOG_VISIBLE;
}

function step(kept: boolean): void {
  view.entities.capturePositions(world);
  time += STEP;
  const spawnUnit = (type: number, owner: number, x: number, y: number): number => spawner.spawnUnitAt(type, owner, x, y);
  simulation.step({
    dt: STEP, gameTime: time, commands: [], viewport: {} as CameraView, playerFaction: Terran, fogEnabled: dark !== undefined, fogViewer: Terran,
    spawnUnit, spawnProducedUnit: spawnUnit, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
  });
  if (dark) veil();
  (simulation.events as SimulationEventQueue).drain();
  keep = kept;
  view.render({ world, playerFaction: Terran, time, alpha: 1, dt: STEP, fogEnabled: dark !== undefined }, 16);
}

const made: ReadonlySet<number> = new Set([CommandType.PlantTumor, CommandType.AutoTurret, CommandType.SpawnLocusts]);

/** The spot nearest to the middle of the map where a cliff runs across the way east. */
function cliffEdge(): { x: number; y: number } {
  const open = (c: number, r: number): boolean => map.walkable[r * map.cols + c] === 1;
  let best = { x: 0, y: 0 };
  let nearest = Infinity;
  for (let r = 8; r < map.rows - 8; r++) for (let c = 10; c < map.cols - 10; c++) {
    const away = Math.hypot(c - map.cols / 2, r - map.rows / 2);
    if (away >= nearest || open(c, r) || map.tiles[r * map.cols + c] !== TileType.Unbuildable) continue;
    let wide = 1;
    while (wide < 7 && !open(c + wide, r) && map.tiles[r * map.cols + c + wide] === TileType.Unbuildable) wide++;
    if (wide === 7 || ![1, 2, 3].every((k) => open(c - k, r) && open(c + wide - 1 + k, r))) continue;
    if (getElevation(map, c - 2, r) === getElevation(map, c + wide + 1, r)) continue;
    nearest = away;
    best = { x: (c + 0.5) * TILE_SIZE, y: (r + 0.5) * TILE_SIZE };
  }
  if (nearest === Infinity) throw new Error('No cliff on this map');
  return best;
}

scenes.forEach((scene, line) => {
  const hall = scene.base ? playerStart(map) : { col, row };
  const at = { x: (hall.col + 0.5) * TILE_SIZE, y: (hall.row + 0.5) * TILE_SIZE };
  if (scene.cliff) { const edge = cliffEdge(); at.x = edge.x; at.y = edge.y; view.camera.snapTo(at.x, at.y); }
  const place = (x: number, z: number): [number, number] => [at.x + x * TILE_SIZE, at.y + z * TILE_SIZE];
  if (scene.base) {
    const side = scene.actors[0][1];
    spawner.spawnResourceNodes();
    if (side === Zerg) spawner.spawnZergBase(hall); else spawner.spawnTerranBase(hall);
    view.camera.snapTo(...place(...scene.spot!));
  }
  const cast = scene.actors.map(([kind, side, x, z]) => {
    const [px, py] = place(x, z);
    const eid = kind < 0 ? spawner.spawnCompletedBuilding(-kind as BuildingType, side, hall.col + Math.round(x), hall.row + Math.round(z)) : spawner.spawnUnitAt(kind, side, px, py);
    if (kind > 0) { posX[eid] = px; posY[eid] = py; commandMode[eid] = scene.base ? CommandMode.Idle : CommandMode.HoldPosition; }
    if (!scene.duel) atkDamage[eid] = 0;
    energy[eid] = 100;
    return eid;
  });
  const [caster, target = 0] = cast;
  if (scene.hurt) hpCurrent[target] = hpMax[target] - scene.hurt;
  dark = scene.dark;
  if (scene.base) spawner.sendWorkersToMine(scene.actors[0][1]);
  else for (let i = 0; i < 40; i++) step(false);
  if (scene.payload) thorMode[caster] = 1;
  if (scene.within && !board(world, cast[cast.length - 1], caster)) throw new Error('The Bunker takes nobody in');
  if (scene.zone) {
    deployZone(world, caster, posX[target], posY[target], time);
    for (let i = 0; i < 400 && zoneState[caster] !== Zone.Active; i++) step(false);
  }
  if (scene.duel) {
    for (const eid of cast.slice(1)) atkDamage[eid] = 0;
    hpCurrent[target] = hpMax[target] = 200;
    if (scene.actors[0][0] === UnitType.WidowMine) burrowed[caster] = 1;
    else if (!scene.within && !scene.zone) { commandMode[caster] = CommandMode.AttackTarget; targetEntity[caster] = target; }
    const before = atkLastTime[caster];
    for (let i = 0; i < 240 && atkLastTime[caster] === before; i++) step(false);
  }
  if (scene.cliff) {
    for (const eid of cast) { commandMode[eid] = CommandMode.Move; sendTo(eid, posX[eid] + 9 * TILE_SIZE, posY[eid], map); }
    for (let i = 0; i < 400 && !jumping(caster); i++) step(false);
    view.camera.snapTo((jumpFromX[caster] + jumpToX[caster]) / 2, (jumpFromY[caster] + jumpToY[caster]) / 2);
  }
  const start = time;
  const [x, y] = scene.spot ? place(...scene.spot) : [posX[target], posY[target]];
  const send = (way: number): void => cast.forEach((eid) => { commandMode[eid] = CommandMode.Move; sendTo(eid, posX[eid] + way * TILE_SIZE, posY[eid], map); });
  const hidden = scene.hide ? cast.slice(0, cast.length - (scene.seen ?? 0)) : [];
  for (const eid of hidden) { cloaked[eid] = 1; if (scene.hide === 'burrow') burrowed[eid] = 1; }
  let ripens = scene.ripens ? 1.8 : Infinity;
  let leaves = scene.leave ?? Infinity;
  if (scene.back) send(9);
  else if (scene.ability === CommandType.PlantTumor) {
    map.creepMap.fill(1);
    tumorReadyAt[caster] = 0.01;
    const refused = plantTumor(world, caster, x, y, map, time, (type, side, c, r) => spawner.spawnBuilding(type as BuildingType, side, c, r));
    if (refused) throw new Error(`No tumor: ${refused}`);
  } else if (scene.ability === CommandType.AutoTurret) dropAutoTurret(world, caster, x, y, map, time);
  else if (scene.ability === CommandType.SpawnLocusts) spawnLocusts(world, caster, x, y, time);
  else if (scene.ability === CommandType.SiegeToggle) toggleSiegeMode(world, [caster], time);
  else if (!scene.base && !scene.hide && !scene.duel && !scene.bleed && !scene.cliff) beginCast(world, caster, scene.ability, scene.spot ? 0 : target, x, y, time + STEP);
  scene.bleed?.forEach((share, i) => { hpCurrent[cast[i]] = hpMax[cast[i]] * share; });
  let broken = scene.broken ?? Infinity;
  let turned = scene.back ?? Infinity;
  scene.times.forEach((moment, i) => {
    while (time - start < moment - STEP / 2) {
      if (time - start >= broken) { broken = Infinity; if (scene.ability === CommandType.SiegeToggle) toggleSiegeMode(world, [caster], time); else breakOff(world, caster, time); }
      if (time - start >= ripens) { ripens = Infinity; injectTimer[target] = start + scene.ripens!; larvaCount[target] = 2; }
      if (time - start >= leaves) { leaves = Infinity; for (const eid of hidden) { commandMode[eid] = CommandMode.Move; sendTo(eid, posX[eid] + 5 * TILE_SIZE, posY[eid], map); } }
      if (time - start >= turned) { turned = Infinity; send(-9); }
      step(time + STEP - start >= moment - STEP / 2);
    }
    pen.drawImage(view.stage.canvas, i * width, line * height, width, height);
    pen.strokeRect(i * width + 0.5, line * height + 0.5, width - 1, height - 1);
    pen.font = '15px monospace';
    pen.fillStyle = '#fff';
    pen.fillText(`${i === 0 ? `${scene.title}  ` : ''}${(time - start).toFixed(2)} s`, i * width + 8, line * height + 18);
  });
  if (scene.base) for (let eid = 1; eid < world.nextEid; eid++) { if (world.generation[eid] > 0) disposeEntity(world, eid); }
  for (const eid of cast) if (world.generation[eid] > 0) disposeEntity(world, eid);
  dark = undefined;
  // And whatever they have made
  for (let eid = 1; eid < world.nextEid; eid++) if (made.has(scene.ability) && world.generation[eid] > 0 && hpCurrent[eid] > 0) disposeEntity(world, eid);
  if (scene.base || scene.cliff) view.camera.snapTo(middle.x, middle.y - (0.9 / Math.sin(GAME_PITCH)) * TILE_SIZE);
  // Let the smoke clear
  for (let i = 0; i < 150; i++) step(false);
});
simulation.dispose();
document.getElementById('info')!.textContent = `${scenes.length} scenes`;
(window as unknown as { viewerReady: boolean }).viewerReady = true;
