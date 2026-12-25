import { describe, expect, it } from 'vitest';
import {
  KD8_DELAY, NEURAL_PARASITE_DURATION, NEURAL_PARASITE_RANGE, FUNGAL_COST, LOCKON_DURATION, MULE_DROP_TIME, BLINDING_CLOUD_DURATION, BLINDING_CLOUD_TIME, SNIPE_CHANNEL_TIME, VIPER_CONSUME_STEP,
  AUTO_TURRET, BuildingType, BURROW_TIME, CAUSTIC_SPRAY_WARM_UP, LOCUST, SCAN_DURATION, SIEGE_PACK_TIME, SIEGE_UNPACK_TIME, UNBURROW_TIME, UnitType,
} from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { ABDUCT_PULL, BILE_FLIGHT, BILE_RADIUS, CAST_TIMES, castTimes, faster, flightSeconds, JUMP_INTERRUPTED_COOLDOWN, PARASITIC_BOMB_DELAY, TUMOR_FLIGHT_GROWTH } from '../../src/data/castTimes';
import { CommandType } from '../../src/input/CommandQueue';

/**
 * Seconds of a match, worked out by hand from the raw XML in github.com/SC2Mapster/SC2GameData (mods/*.sc2mod/base.sc2data/GameData, "voidmulti" where the
 * layers differ), 1.4 "normal" seconds each. In brackets: the entry and field. Where Blizzard's patch notes give a number, they agree:
 * 5.0.12 (news.blizzard.com article 24009150), 5.0.13 (24078322), 5.0.14 (24162754).
 */
const PREPARE: Partial<Record<CommandType, number>> = {
  [CommandType.Yamato]: 2.143, // AbilData Yamato PrepTime 3
  [CommandType.TacticalJump]: 1, // BattlecruiserHyperjump: 1.4 of charge, open to attack
  [CommandType.EMP]: 0.007, // EMP PrepTime 0.01
  [CommandType.Transfuse]: 0.143, // Transfusion CastIntroTime 0.2
  [CommandType.PlantTumor]: 1.429, // QueenBuild Build1 Delay 2
};
const CHANNEL: Partial<Record<CommandType, number>> = {
  [CommandType.Snipe]: 1.429, // ChannelSnipe: 32 periods of 0.0625
  [CommandType.NeuralParasite]: 10.714, // NeuralParasite: 30 periods of 0.5
  [CommandType.ViperConsume]: 14.286, // ViperConsumeStructure: 20 periods of 1
  [CommandType.CausticSpray]: 4.286, // CausticSpray: 6 until the stronger spray
};
const FINISH: Partial<Record<CommandType, number>> = {
  [CommandType.TacticalJump]: 3.857, // 0.6 to leave, 4.8 on the way
  [CommandType.EMP]: 0.045, // FinishTime 0.0625
  [CommandType.KD8Charge]: 0.25, // CastOutroTime 0.35
  [CommandType.InjectLarva]: 1.643, // behaviour QueenInjectStun, Duration 2.3
  [CommandType.Transfuse]: 0.571, // FinishTime 0.8
  [CommandType.Abduct]: 0.571, // Yoink CastOutroTime 0.8
};
const COOLDOWN: Partial<Record<CommandType, number>> = {
  [CommandType.Yamato]: 71.43, [CommandType.TacticalJump]: 71.43, [CommandType.KD8Charge]: 14.29, [CommandType.LockOn]: 4.29, [CommandType.CorrosiveBile]: 7.14,
  [CommandType.Transfuse]: 0.71, [CommandType.ViperConsume]: 0.71, [CommandType.CausticSpray]: 32.14,
};
/** Seconds on the way over so many tiles, from MoverData: MaxSpeed, and Acceleration where the missile starts slowly. */
const FLIGHT: [CommandType, number, number][] = [
  [CommandType.Yamato, 10, 0.357], // YamatoWeapon 20
  [CommandType.EMP, 10, 0.238], // EMP2Weapon 30
  [CommandType.FungalGrowth, 10, 0.595], // FungalGrowthWeapon 12
  [CommandType.ParasiticBomb, 8, 0.44], // ParasiticBombMissile 13
  [CommandType.Abduct, 9, 0.343], // YoinkMissile 18.75
  [CommandType.ViperConsume, 7, 0.267], // the same tongue
  [CommandType.NeuralParasite, 8, 0.69], // InfestorNeuralParasite 12, Acceleration 20
  [CommandType.InterferenceMatrix, 9, 0.758], // RavenScramblerMissile 30, Acceleration 16
  [CommandType.PlantTumor, 10, 1.786], // CreepTumorMissile 4
  [CommandType.AutoTurret, 2, 0.119], // AutoTurretReleaseWeapon 12
  [CommandType.AntiArmorMissile, 10, 1.597], // RavenShredderMissileDirect 16, Acceleration 4
];

describe('cast times are Blizzard\'s', () => {
  const abilities = Object.keys(CAST_TIMES).map(Number) as CommandType[];
  it.each([['preparation', 'prep', PREPARE], ['channel', 'channel', CHANNEL], ['recovery', 'finish', FINISH], ['cooldown', 'cooldown', COOLDOWN]] as const)('%s', (_, field, wanted) => {
    for (const ability of abilities) expect(faster(castTimes(ability)[field] ?? 0), `ability ${ability}`).toBeCloseTo(wanted[ability] ?? 0, 2);
  });

  it('flight', () => {
    for (const [ability, tiles, seconds] of FLIGHT) expect(flightSeconds(ability, tiles), `ability ${ability}`).toBeCloseTo(seconds, 2);
    expect(FLIGHT.map(([ability]) => ability).sort()).toEqual(abilities.filter((ability) => castTimes(ability).missile).sort());
  });

  it('what orders cannot interrupt', () => {
    // UninterruptibleArray of Prep, Cast, Channel; Finish alone for Transfusion, and the Queen's own stun after an inject
    expect(abilities.filter((ability) => castTimes(ability).firm).sort()).toEqual([
      CommandType.Yamato, CommandType.TacticalJump, CommandType.EMP, CommandType.Snipe, CommandType.NeuralParasite, CommandType.Abduct].sort());
    expect(abilities.filter((ability) => castTimes(ability).firmFinish).sort()).toEqual([CommandType.InjectLarva, CommandType.Transfuse].sort());
    expect(abilities.filter((ability) => castTimes(ability).cancelable).sort()).toEqual([CommandType.Snipe, CommandType.NeuralParasite].sort());
  });

  it('and the times around them', () => {
    expect(faster(BILE_FLIGHT)).toBeCloseTo(2.143, 2); // RavagerCorrosiveBile ExpireDelay 2, then a fall of 30 at 30
    expect(faster(JUMP_INTERRUPTED_COOLDOWN)).toBeCloseTo(85.71, 2);
    expect(faster(PARASITIC_BOMB_DELAY)).toBeCloseTo(0.714, 2); // ParasiticBombInitialDelay 1
    expect([faster(ABDUCT_PULL.delay), faster(ABDUCT_PULL.flight)]).toEqual([expect.closeTo(0.071, 3), expect.closeTo(0.714, 3)]); // YoinkDelayPersistent, FlightTime 1
    expect([KD8_DELAY, SNIPE_CHANNEL_TIME, CAUSTIC_SPRAY_WARM_UP]).toEqual([1.43, 1.43, 4.29]); // KD8 fuse 2
    expect([NEURAL_PARASITE_DURATION, NEURAL_PARASITE_RANGE, FUNGAL_COST]).toEqual([10.71, 8, 75]);
    expect(LOCKON_DURATION).toBe(14.29); // 20 periods of 1
    expect(MULE_DROP_TIME).toBe(2.86); // 4
    expect([BLINDING_CLOUD_TIME, BLINDING_CLOUD_DURATION]).toEqual([5.36, 0.45]); // 15 periods of 0.5, BlindingCloud Duration 0.625
    expect([VIPER_CONSUME_STEP.life * 20, VIPER_CONSUME_STEP.energy * 20]).toEqual([150, 50]);
    expect([LOCUST.flight, LOCUST.cooldown, LOCUST.unfold, LOCUST.life]).toEqual([0.36, 42.86, 1.43, 17.86]); // 0.5, 60, LocustMPStun 2, LocustMPTimedLife 25
    expect([BILE_RADIUS, TUMOR_FLIGHT_GROWTH]).toEqual([0.5, 0.1]); // RavagerCorrosiveBileSearch; PrecursorCreepTumor, RateMultiplierArray Progress
    expect(BUILDING_DEFS[BuildingType.CreepTumor].buildTime).toBe(10.71); // 15
    expect(AUTO_TURRET.life).toBe(7.86); // AutoTurretTimedLife 11
    expect(SCAN_DURATION).toBe(8.77); // ScannerSweep ExpireDelay 12.2775
    expect([SIEGE_PACK_TIME, SIEGE_UNPACK_TIME]).toEqual([2.89, 2.53]); // SiegeMode Stats 0.5 + 3.5417, Unsiege 3.5417
    expect([BURROW_TIME[UnitType.WidowMine], UNBURROW_TIME[UnitType.WidowMine]]).toEqual([2.23, 0.8]); // 3.125 and 1.125
    expect([BURROW_TIME[UnitType.Lurker], UNBURROW_TIME[UnitType.Lurker]]).toEqual([1.79, 0.45]); // 2.5 and 0.625
  });
});
