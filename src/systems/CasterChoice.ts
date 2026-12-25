import {
  ABDUCT_COST, ANTI_ARMOR, AUTO_TURRET, BLINDING_CLOUD_COST, BuildingType, BuildState, CREEP_TUMOR_COOLDOWN, CREEP_TUMOR_COST, CREEP_TUMOR_RANGE, EMP_ENERGY_COST, FUNGAL_COST, INJECT_LARVA_COST,
  INTERFERENCE, LOCUST, MEDIVAC_BOOST_COOLDOWN, NEURAL_PARASITE_COST, ORBITAL_CALL_COST, PARASITIC_BOMB_COST, SNIPE_ENERGY_COST, TILE_SIZE, TRANSFUSE_ENERGY_COST, UnitType, MINE_COOLDOWN,
} from '../constants';
import { castTimes, faster } from '../data/castTimes';
import {
  abilityReadyAt, atkLastTime, blowTarget, burrowed, boostCooldownEnd, BUILDING, buildingType, buildState, cargoCount, castAbility, castStage, energy, fungalEnd, hpCurrent, jumpCooldownEnd, loadedInto, lockOnTarget, posX, posY, tumorReadyAt, UNIT_TYPE, unitType,
} from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { casting, CastStage, stunned } from '../ecs/casting';
import { hasComponents, type World } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';
import { isTumor, tumorReady } from './CreepTumorSystem';
import { adrift } from './MobileStructures';
import { jammed, rooted } from './SpecialistSystem';

/**
 * Who answers when a group is told to use an ability. In StarCraft II that is one unit per click, the nearest that can, for every ability aimed at something
 * (flag "BestUnit", set for all CAbilEffectTarget in the core data). Three of ours have it switched off there and go to the whole group: Hyperjump,
 * SpawnLocustsTargeted and ViperConsumeStructure. Abilities without an aim (Stim, sieging, burrowing, cloaking) go to everybody and are not in this table.
 */
interface Casters {
  readonly unit?: UnitType;
  readonly structure?: BuildingType;
  readonly energy?: number;
  /** Everybody who can. */
  readonly all?: boolean;
  /** Done once, it cannot be done again until something else has happened. */
  readonly once?: boolean;
}
export const CASTERS: Partial<Record<CommandType, Casters>> = {
  [CommandType.Yamato]: { unit: UnitType.Battlecruiser },
  [CommandType.TacticalJump]: { unit: UnitType.Battlecruiser, all: true },
  [CommandType.Snipe]: { unit: UnitType.Ghost, energy: SNIPE_ENERGY_COST },
  [CommandType.EMP]: { unit: UnitType.Ghost, energy: EMP_ENERGY_COST },
  [CommandType.KD8Charge]: { unit: UnitType.Reaper },
  [CommandType.LockOn]: { unit: UnitType.Cyclone },
  [CommandType.DefenderZone]: { unit: UnitType.Liberator, once: true },
  [CommandType.AutoTurret]: { unit: UnitType.Raven, energy: AUTO_TURRET.energy },
  [CommandType.InterferenceMatrix]: { unit: UnitType.Raven, energy: INTERFERENCE.energy },
  [CommandType.AntiArmorMissile]: { unit: UnitType.Raven, energy: ANTI_ARMOR.energy },
  [CommandType.CalldownMule]: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  [CommandType.ScannerSweep]: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  [CommandType.ExtraSupplies]: { structure: BuildingType.OrbitalCommand, energy: ORBITAL_CALL_COST },
  [CommandType.CorrosiveBile]: { unit: UnitType.Ravager },
  [CommandType.Transfuse]: { unit: UnitType.Queen, energy: TRANSFUSE_ENERGY_COST },
  [CommandType.InjectLarva]: { unit: UnitType.Queen, energy: INJECT_LARVA_COST },
  [CommandType.PlantTumor]: { unit: UnitType.Queen, structure: BuildingType.CreepTumor },
  [CommandType.FungalGrowth]: { unit: UnitType.Infestor, energy: FUNGAL_COST },
  [CommandType.NeuralParasite]: { unit: UnitType.Infestor, energy: NEURAL_PARASITE_COST },
  [CommandType.Abduct]: { unit: UnitType.Viper, energy: ABDUCT_COST },
  [CommandType.BlindingCloud]: { unit: UnitType.Viper, energy: BLINDING_CLOUD_COST },
  [CommandType.ParasiticBomb]: { unit: UnitType.Viper, energy: PARASITIC_BOMB_COST },
  [CommandType.ViperConsume]: { unit: UnitType.Viper, all: true },
  [CommandType.CausticSpray]: { unit: UnitType.Corruptor },
  [CommandType.Heal]: { unit: UnitType.Medivac, energy: 1 },
  [CommandType.MineAttack]: { unit: UnitType.WidowMine },
};

const costOf = (ability: number, eid: number): number => (ability === CommandType.PlantTumor && !isTumor(eid) ? CREEP_TUMOR_COST : CASTERS[ability as CommandType]?.energy ?? 0);
export const energyCost = (ability: number): number => CASTERS[ability as CommandType]?.energy ?? 0;

/** A cooldown so short that a queued cast waits for it. */
export const briefly = (ability: number): boolean => (castTimes(ability).cooldown ?? 0) <= 1;
/** When an ability can be used again, wherever its clock is kept. Whoever wants to know asks here. */
export function readyAt(eid: number, ability: number): number {
  switch (ability) {
    case CommandType.TacticalJump: return jumpCooldownEnd[eid];
    case CommandType.MedivacBoost: return boostCooldownEnd[eid];
    case CommandType.MineAttack: return atkLastTime[eid] > 0 && blowTarget[eid] === 0 ? atkLastTime[eid] + MINE_COOLDOWN : 0;
    case CommandType.SpawnLocusts: return atkLastTime[eid] > 0 ? atkLastTime[eid] + LOCUST.cooldown : 0;
    case CommandType.PlantTumor: return isTumor(eid) ? tumorReadyAt[eid] : 0;
    default: return abilityReadyAt[eid];
  }
}
/** Seconds from one use to the next, or 0. */
function cooldownOf(ability: number): number {
  switch (ability) {
    case CommandType.MedivacBoost: return MEDIVAC_BOOST_COOLDOWN;
    case CommandType.MineAttack: return MINE_COOLDOWN;
    case CommandType.SpawnLocusts: return LOCUST.cooldown;
    case CommandType.PlantTumor: return CREEP_TUMOR_COOLDOWN;
    default: return faster(castTimes(ability).cooldown ?? 0);
  }
}

export interface Standing {
  /** Why nobody of them can use it now. */
  readonly refusal?: 'insufficient-energy' | 'on-cooldown' | 'no-cargo';
  /** 1 to 0: how much of the cooldown is left for the one who is ready first. */
  readonly cooldown?: number;
}
const READY: Standing = {};

/** What a button shows for a group: whether any of them could use an ability right now. */
export function standing(world: World, ids: readonly number[], ability: CommandType, gameTime: number): Standing {
  if (ability === CommandType.UnloadTransport) return ids.some((eid) => cargoCount[eid] > 0) ? READY : { refusal: 'no-cargo' };
  const length = cooldownOf(ability);
  // A click waits for a very short one by itself
  const short = length <= 1;
  let left = Infinity;
  let refusal: Standing['refusal'];
  for (const eid of ids) {
    const wait = !short ? readyAt(eid, ability) - gameTime : 0;
    const why = CASTERS[ability] ? unfit(world, eid, ability, {}, [], gameTime) : wait > 0 ? 'on-cooldown' : null;
    if (why === null || (why === 'on-cooldown' && length > 0 && short)) return READY;
    if (why === 'insufficient-energy') refusal ??= why;
    if (why === 'on-cooldown') { refusal = why; if (wait > 0) left = Math.min(left, wait); }
  }
  if (refusal === undefined) return READY;
  return left < Infinity ? { refusal, cooldown: Math.min(1, left / length) } : { refusal };
}

/** A second cast is out of the question while the first is on its way. */
const onlyOnce = (ability: number): boolean => CASTERS[ability as CommandType]?.once === true || !briefly(ability);

export type Unfit = 'insufficient-energy' | 'on-cooldown' | 'invalid-location' | 'unavailable';

/**
 * Why a unit cannot use an ability, or null if it can. `ahead` are the casts that it has been told to do but has not paid for: their energy is spoken for.
 */
export function unfit(world: World, eid: number, ability: CommandType, at: { x?: number; y?: number; target?: number }, ahead: readonly CommandType[], gameTime: number): Unfit | null {
  const casters = CASTERS[ability];
  if (!casters || hpCurrent[eid] <= 0 || loadedInto[eid] > 0 || eid === at.target) return 'unavailable';
  if (hasComponents(world, eid, BUILDING)) {
    if (casters.structure === undefined || buildingType[eid] !== casters.structure || buildState[eid] !== BuildState.Complete || adrift(eid)) return 'unavailable';
    if (isTumor(eid)) {
      if (!tumorReady(eid, gameTime) || ahead.includes(ability)) return 'on-cooldown';
      return Math.hypot((at.x ?? posX[eid]) - posX[eid], (at.y ?? posY[eid]) - posY[eid]) > (CREEP_TUMOR_RANGE + 0.5) * TILE_SIZE ? 'invalid-location' : null;
    }
  } else if (casters.unit === undefined || !hasComponents(world, eid, UNIT_TYPE) || unitType[eid] !== casters.unit) return 'unavailable';
  if (stunned(eid, gameTime) || jammed(eid, gameTime)) return 'unavailable';
  if (ability === CommandType.TacticalJump && fungalEnd[eid] > gameTime) return 'unavailable';
  if (ability === CommandType.DefenderZone && rooted(eid)) return 'unavailable';
  if (ability === CommandType.MineAttack && (burrowed[eid] === 0 || blowTarget[eid] > 0)) return 'unavailable';
  if (ability === CommandType.LockOn && lockOnTarget[eid] >= 0) return 'on-cooldown';
  let spoken = 0;
  let again = false;
  if (casting(eid)) {
    const now = castAbility[eid];
    again = now === ability && castStage[eid] !== CastStage.Finish;
    if (castStage[eid] === CastStage.Prepare && !castTimes(now).tethered) spoken += costOf(now, eid);
  }
  for (const other of ahead) { spoken += costOf(other, eid); again ||= other === ability; }
  if (energy[eid] < spoken + costOf(ability, eid)) return 'insufficient-energy';
  if (castTimes(ability).cooldown !== undefined && readyAt(eid, ability) > gameTime + (briefly(ability) && ahead.length > 0 ? faster(1) : 0)) return 'on-cooldown';
  return again && onlyOnce(ability) ? 'on-cooldown' : null;
}

/** Casts that a unit has been given and not begun. */
export type Ahead = (eid: number) => readonly CommandType[];

/**
 * Hand each ability to its casters: the best placed unit alone, or each of the group on its own where all answer. The commands stay in their places, those that nobody
 * can serve without units; what the others of a group get follows at the end.
 */
export function assignCasters(world: World, commands: readonly GameCommand[], gameTime: number, ahead: Ahead, placed: (eid: number, ability: CommandType) => boolean = () => true): GameCommand[] {
  /** Casts given out in this very step: two clicks may arrive together. */
  let given = null as Map<number, CommandType[]> | null;
  const more: GameCommand[] = [];
  const note = (eid: number, ability: CommandType): void => {
    given ??= new Map();
    const list = given.get(eid);
    if (list) list.push(ability); else given.set(eid, [ability]);
  };
  const out = commands.map((command) => {
    const { type, units } = command;
    const casters = CASTERS[type];
    if (!casters || !units?.length) return command;
    if (units.length === 1) { note(units[0], type); return command; }
    const at = { x: command.wx, y: command.wy, target: command.targetEid };
    const able: number[] = [];
    let best = 0;
    let bestLoad = Infinity;
    let bestWay = Infinity;
    for (const eid of units) {
      const now = given?.get(eid) ?? [];
      const before = ahead(eid);
      // Where a unit stands may rule it out
      if (!placed(eid, type)) continue;
      // Without Shift the new order takes the place of what was waiting
      if (unfit(world, eid, type, at, command.shiftHeld ? [...before, ...now] : now, gameTime) !== null) continue;
      if (casters.all) { able.push(eid); continue; }
      // Calls from orbit reach everywhere: spend from the fullest
      const orbital = casters.structure === BuildingType.OrbitalCommand;
      const load = orbital ? 0 : before.length + now.length + (casting(eid) ? 1 : 0);
      const way = orbital ? now.length * energyCost(type) - energy[eid]
        : (command.targetEid ?? 0) > 0 ? bodyGap(eid, command.targetEid!) : Math.hypot((command.wx ?? posX[eid]) - posX[eid], (command.wy ?? posY[eid]) - posY[eid]);
      if (load < bestLoad || (load === bestLoad && way < bestWay)) { best = eid; bestLoad = load; bestWay = way; }
    }
    if (best > 0) able.push(best);
    for (const eid of able) note(eid, type);
    for (let i = 1; i < able.length; i++) more.push({ ...command, units: [able[i]] });
    // Structures say for themselves why they cannot
    return able.length > 0 ? { ...command, units: [able[0]] } : casters.structure !== undefined ? { ...command, units: [units[0]] } : { ...command, units: [] };
  });
  return more.length > 0 ? [...out, ...more] : out;
}
