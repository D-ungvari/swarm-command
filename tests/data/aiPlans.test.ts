import { describe, expect, it } from 'vitest';
import { BuildingType, Difficulty, Faction } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { choosePlan, OPENINGS, planId, stylesOf } from '../../src/data/aiPlans';
import { answerTo } from '../../src/data/openingAnswers';
import { UNIT_DEFS } from '../../src/data/units';
import { getAIState, initAI } from '../../src/systems/AISystem';
import { seedRng } from '../../src/utils/SeededRng';

const RACES = [Faction.Terran, Faction.Zerg] as const;
const draws = (owner: Faction, level: Difficulty, wish?: string): string[] => {
  const found = new Set<string>();
  for (let a = 0; a < 1; a += 0.01) for (let b = 0; b < 1; b += 0.05) found.add(planId(choosePlan(owner, level, a, b, wish)));
  return [...found];
};

describe('computer build orders', () => {
  it('has at least five openings and four later armies for each race', () => {
    for (const race of RACES) {
      expect(OPENINGS.filter(({ owner }) => owner === race).length).toBeGreaterThanOrEqual(5);
      expect(stylesOf(race).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('has an answer to every opening for the end of the match', () => {
    for (const { id } of OPENINGS) expect(answerTo(`${id}/anything`), id).not.toBe('');
  });

  it('draws every combination, each opening equally often', () => {
    for (const race of RACES) {
      const all = OPENINGS.filter(({ owner }) => owner === race).flatMap((one) => one.styles.map((style) => `${one.id}/${style.id}`));
      expect(draws(race, Difficulty.Hard).sort()).toEqual(all.sort());
      const counts = new Map<string, number>();
      for (let i = 0; i < 1000; i++) { const { id } = choosePlan(race, Difficulty.Hard, i / 1000, 0).opening; counts.set(id, (counts.get(id) ?? 0) + 1); }
      for (const count of counts.values()) expect(count).toBe(1000 / counts.size);
    }
  });

  it('spares Easy the rushes, unless they are asked for', () => {
    expect(draws(Faction.Zerg, Difficulty.Easy).some((id) => id.startsWith('12-pool'))).toBe(false);
    expect(draws(Faction.Zerg, Difficulty.Easy, '12-pool/').every((id) => id.startsWith('12-pool/'))).toBe(true);
  });

  it('plays what was picked and leaves the rest to chance', () => {
    expect(draws(Faction.Terran, Difficulty.Normal, 'hellion-expand/mech')).toEqual(['hellion-expand/mech']);
    const mech = draws(Faction.Terran, Difficulty.Normal, '/mech');
    expect(mech.length).toBeGreaterThan(1);
    expect(mech.every((id) => id.endsWith('/mech'))).toBe(true);
    expect(draws(Faction.Zerg, Difficulty.Normal, '/').length).toBeGreaterThan(5);
    expect(draws(Faction.Zerg, Difficulty.Normal, 'gone/missing').length).toBeGreaterThan(5);
  });

  it('only plans structures and units of the right race, with their requirements', () => {
    for (const { owner, styles } of OPENINGS) for (const style of styles) {
      const due = new Set(style.schedule.map(({ type }) => type));
      for (const { type } of style.schedule) {
        expect(BUILDING_DEFS[type]!.faction).toBe(owner);
        const needs = BUILDING_DEFS[type]!.requires;
        if (needs !== null && needs !== BuildingType.Lair && needs !== BuildingType.Hive && needs !== BuildingType.Hatchery && needs !== BuildingType.CommandCenter && needs !== BuildingType.SupplyDepot) expect(due.has(needs)).toBe(true);
      }
      for (const [unit] of style.army) expect(UNIT_DEFS[unit]!.faction).toBe(owner);
    }
  });

  it('depends on the number of the match and nothing else', () => {
    const plays = (seed: number): string => { seedRng(seed); initAI(Difficulty.Hard, Faction.Zerg); return getAIState().plan; };
    const first = Array.from({ length: 40 }, (_, seed) => plays(seed + 1));
    expect(Array.from({ length: 40 }, (_, seed) => plays(seed + 1))).toEqual(first);
    expect(new Set(first).size).toBeGreaterThan(8);
    seedRng(5);
    initAI(Difficulty.Hard, Faction.Zerg, undefined, 'enemy', 'three-hatch/ling-ultra');
    expect(getAIState().plan).toBe('three-hatch/ling-ultra');
  });
});
