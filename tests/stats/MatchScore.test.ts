import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BuildingType, Difficulty, Faction, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING, energy, expiresAt, faction, hpCurrent } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { CommandType } from '../../src/input/CommandQueue';
import type { SimulationEventQueue } from '../../src/simulation/SimulationEvents';
import { checkAchievements, type Outcome } from '../../src/stats/Achievements';
import { GameStats, type GameStatsSnapshot } from '../../src/stats/GameStats';
import { MacroTracker, type MacroReport } from '../../src/training/MacroTracker';
import { macroReportHtml } from '../../src/ui/CoachPanel';
import { at, Bench } from '../bench';

describe('Losses and kills', () => {
  let bench: Bench;
  beforeEach(() => { bench = new Bench(Faction.Zerg); bench.map.creepMap.fill(1); });
  afterEach(() => bench.dispose());

  function score(player: Faction): GameStatsSnapshot {
    const stats = new GameStats();
    for (const event of (bench.simulation.events as SimulationEventQueue).drain()) if (event.type === 'death') stats.recordDeath(event, player);
    return stats.getSnapshot(60);
  }

  it('are counted for both sides, units and structures apart', () => {
    for (const eid of [bench.unit(UnitType.Drone, 10, 10), bench.unit(UnitType.Roach, 12, 10), bench.unit(UnitType.Marine, 40, 40, Faction.Terran), bench.structure(BuildingType.SpawningPool, 20, 20)]) hpCurrent[eid] = 0;
    bench.run(1);
    expect(score(Faction.Zerg)).toMatchObject({ unitsLost: 2, unitsKilled: 1, structuresLost: 1, structuresRazed: 0 });
  });

  it('leave out what is used up, called off or has had its time', () => {
    bench.structure(BuildingType.Hatchery, 45, 45);
    const drone = bench.unit(UnitType.Drone, 20, 20);
    bench.run(2, { type: CommandType.BuildPlace, units: [drone], data: BuildingType.EvolutionChamber, wx: at(20), wy: at(20), sx: 0, sy: 0 });
    const site = Array.from({ length: bench.world.nextEid }, (_, eid) => eid).find((eid) => hasComponents(bench.world, eid, BUILDING) && hpCurrent[eid] > 0 && hpCurrent[eid] < 500)!;
    bench.run(1, { type: CommandType.Cancel, units: [site] });
    const locust = bench.unit(UnitType.Locust, 30, 30);
    expiresAt[locust] = bench.time + 0.5;
    hpCurrent[locust] = 0;
    bench.run(1);
    expect(score(Faction.Zerg)).toMatchObject({ unitsLost: 0, structuresLost: 0 });
  });

  it('go to the side a unit came from, if it dies under a Neural Parasite', () => {
    bench.resources[Faction.Zerg].upgrades[UpgradeType.NeuralParasite] = 1;
    const infestor = bench.unit(UnitType.Infestor, 20, 20);
    energy[infestor] = 200;
    const tank = bench.unit(UnitType.SiegeTank, 27, 20, Faction.Terran);
    bench.run(1.5, { type: CommandType.NeuralParasite, units: [infestor], wx: at(27), wy: at(20), targetEid: tank, sx: 0, sy: 0 });
    expect(faction[tank]).toBe(Faction.Zerg);
    hpCurrent[tank] = 0;
    bench.run(1);
    expect(score(Faction.Zerg)).toMatchObject({ unitsLost: 0, unitsKilled: 1 });
  });
});

describe('Achievements', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => { store.set(key, value); } });
  });
  afterEach(() => { vi.unstubAllGlobals(); });
  const game: GameStatsSnapshot = { ...new GameStats().getSnapshot(600) };
  const earned = (outcome: Outcome, stats: Partial<GameStatsSnapshot> = {}): string[] => checkAchievements({ ...game, ...stats }, outcome);

  it('name the first win once, without any wave, and none for a loss', () => {
    expect(earned({ won: false, difficulty: Difficulty.Easy }, { wavesDefeated: 3, duration: 100 })).toEqual([]);
    expect(earned({ won: true, difficulty: Difficulty.Easy })).toEqual(["Hell, it's about time!"]);
    expect(earned({ won: true, difficulty: Difficulty.Easy })).toEqual([]);
  });

  it('can be had for a win on Brutal and for an S in a drill, which is no match', () => {
    expect(earned({ won: true, difficulty: Difficulty.Brutal })).toContain('No Mercy');
    expect(earned({ won: true, grade: 'A' }, { duration: 20 })).toEqual([]);
    expect(earned({ won: true, grade: 'S' }, { duration: 20 })).toEqual(['Perfect Score']);
  });
});

describe('Macro on the end screen', () => {
  const report = (over: Partial<MacroReport>): MacroReport => ({ ...new MacroTracker(Faction.Terran, null).report(), ...over });
  const steps = [17, 40, 90, 300, 400].map((target, i) => ({ label: `step ${i}`, supply: 14 + i, target, done: i === 0 ? 18 : null }));

  it('asks only for the build steps that were due while there was a base', () => {
    expect(macroReportHtml(report({ steps, standing: 271 }), false)).toContain('1 of 3');
    expect(macroReportHtml(report({ steps: steps.slice(3), standing: 100 }), false)).not.toContain('Build steps');
  });

  it('counts an idle town hall by the clock and only with minerals for a worker', () => {
    const bench = new Bench(Faction.Terran);
    bench.structure(BuildingType.CommandCenter, 10, 10);
    const second = bench.structure(BuildingType.CommandCenter, 30, 30);
    const tracker = new MacroTracker(Faction.Terran, null);
    const res = bench.resources[Faction.Terran];
    for (let t = 1; t <= 30; t++) tracker.update(bench.world, res, t);
    expect(tracker.report().townHallIdle).toBeCloseTo(30);
    res.minerals = 20;
    for (let t = 31; t <= 40; t++) tracker.update(bench.world, res, t);
    expect(tracker.report().townHallIdle).toBeCloseTo(30);
    expect(tracker.report().standing).toBe(40);
    hpCurrent[second] = hpCurrent[second - 1] = 0;
    bench.run(1);
    for (let t = 41; t <= 60; t++) tracker.update(bench.world, res, t);
    expect(tracker.report().standing).toBe(40);
    bench.dispose();
  });
});
