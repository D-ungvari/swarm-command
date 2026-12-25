import { CommandType } from '../input/CommandQueue';

/**
 * How long StarCraft II's abilities take, from Blizzard's own ability, effect, behaviour and mover data (AbilData.xml, EffectData.xml, BehaviorData.xml
 * and MoverData.xml of the core, liberty, swarm, void and their multiplayer mods, as extracted in github.com/SC2Mapster/SC2GameData).
 * Written here as it stands there, in "normal" seconds and tiles per normal second; 1.4 of them pass in one "faster" second.
 */
export const FASTER = 1.4;
/** "Normal" seconds of the data in seconds of a match. */
export const faster = (normal: number): number => normal / FASTER;

export interface CastTimes {
  /** PrepTime and CastIntroTime: the caster stands and gets ready. Nothing has been paid yet; whoever breaks it off in time keeps energy and cooldown. */
  prep?: number;
  /** The caster holds its spell for this long. */
  channel?: number;
  /** It goes on holding it after that until something stops it; the channel is the time to its full strength. */
  endless?: boolean;
  /** FinishTime and CastOutroTime: the caster recovers once its spell is out. */
  finish?: number;
  /** What flies: top speed, and how fast it gets there when it does not start at that speed. */
  missile?: { speed: number; acceleration?: number };
  /** The caster holds on to its missile until that arrives: tongues and tentacles. It has paid by then. */
  tethered?: boolean;
  /** Orders wait until the cast is over ("UninterruptibleArray"); otherwise an order breaks it off. */
  firm?: boolean;
  /** The recovery alone cannot be interrupted. */
  firmFinish?: boolean;
  /** The player can still call the firm part off with the Cancel button; Stop does it here. */
  cancelable?: boolean;
  /** TimeUse. */
  cooldown?: number;
  /** Tiles that the target may get out of range before the cast breaks off (RangeSlop). */
  slop?: number;
  /** Used on an enemy that has to stay in sight ("RequireTargetVision", with the stage in "ValidatedArray"). */
  sight?: boolean;
}

export const CAST_TIMES: Partial<Record<CommandType, CastTimes>> = {
  // Broken off by death, a stun or a target that is gone, it costs its cooldown all the same (InterruptCost)
  [CommandType.Yamato]: { prep: 3, missile: { speed: 20 }, firm: true, cooldown: 100, slop: 10, sight: true },
  // CastIntroTime 0, FinishTime 6: 0.6 to get away, 4.8 on the way, 0.6 to arrive; the 1.4 before that is the charge
  [CommandType.TacticalJump]: { prep: 1.4, finish: 5.4, firm: true, cooldown: 100 },
  [CommandType.EMP]: { prep: 0.01, finish: 0.0625, missile: { speed: 30 }, firm: true },
  // 32 periods of 0.0625; its energy comes back when it is broken off
  [CommandType.Snipe]: { channel: 2, firm: true, cancelable: true, slop: 4, sight: true },
  [CommandType.KD8Charge]: { finish: 0.35, cooldown: 20 },
  [CommandType.LockOn]: { cooldown: 6 },
  [CommandType.InterferenceMatrix]: { missile: { speed: 30, acceleration: 16 } },
  [CommandType.AntiArmorMissile]: { missile: { speed: 16, acceleration: 4 } },
  [CommandType.CorrosiveBile]: { cooldown: 10 },
  [CommandType.FungalGrowth]: { missile: { speed: 12 } },
  [CommandType.NeuralParasite]: { missile: { speed: 12, acceleration: 20 }, tethered: true, channel: 15, firm: true, cancelable: true, slop: 5, sight: true },
  // QueenInjectStun, a behaviour on the Queen herself
  [CommandType.InjectLarva]: { finish: 2.3, firmFinish: true },
  [CommandType.Transfuse]: { prep: 0.2, finish: 0.8, firmFinish: true, cooldown: 1, slop: 1 },
  [CommandType.Abduct]: { missile: { speed: 18.75 }, tethered: true, finish: 0.8, firm: true },
  [CommandType.BlindingCloud]: {},
  [CommandType.ParasiticBomb]: { missile: { speed: 13 } },
  [CommandType.ViperConsume]: { missile: { speed: 18.75 }, tethered: true, channel: 20, cooldown: 1, slop: 1 },
  // QueenBuild, Delay 2; the missile is that of a tumor that spreads
  [CommandType.PlantTumor]: { prep: 2, missile: { speed: 4 } },
  [CommandType.AutoTurret]: { missile: { speed: 12 } },
  // The cooldown counts from the end of the spray
  [CommandType.CausticSpray]: { channel: 6, endless: true, cooldown: 45, slop: 2 },
};

/** Cooldown of a jump that a stun has broken off. */
export const JUMP_INTERRUPTED_COOLDOWN = 120;
/** What a caught unit goes through once the tongue is on it: a moment's hold, then the flight to the Viper. */
export const ABDUCT_PULL = { delay: 0.1, flight: 1 } as const;
/** From the shot of a Corrosive Bile to its landing: 2 to climb, 1 to fall from 30 up at 30. */
export const BILE_FLIGHT = 3;
/** Tiles around the spot that a Corrosive Bile hits; a unit counts as far as its body reaches. */
export const BILE_RADIUS = 0.5;
/** How fast a Creep Tumor grows while it is still in the air, against its usual pace (PrecursorCreepTumor). */
export const TUMOR_FLIGHT_GROWTH = 0.1;
/** Between the hit of a Parasitic Bomb and its first damage. */
export const PARASITIC_BOMB_DELAY = 1;

export const castTimes = (ability: number): CastTimes => CAST_TIMES[ability as CommandType] ?? NONE;
const NONE: CastTimes = {};

/** Seconds that an ability's missile needs for a way of so many tiles. */
export function flightSeconds(ability: number, tiles: number): number {
  const missile = castTimes(ability).missile;
  if (!missile) return 0;
  const { speed, acceleration } = missile;
  if (!acceleration) return faster(tiles / speed);
  const run = speed ** 2 / (2 * acceleration);
  return faster(tiles < run ? Math.sqrt((2 * tiles) / acceleration) : speed / acceleration + (tiles - run) / speed);
}

/** Abilities that need no hands: they go off at once, whatever else the unit is doing, and disturb nothing. */
export const TRANSIENT: ReadonlySet<CommandType> = new Set([
  CommandType.Stim, CommandType.MedivacBoost, CommandType.Cloak, CommandType.GenerateCreep, CommandType.SetRally, CommandType.LockOn, CommandType.DepotLower, CommandType.ToggleAutocast,
]);

