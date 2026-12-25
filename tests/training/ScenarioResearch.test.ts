import { describe, expect, it } from 'vitest';
import { UnitType, UpgradeType } from '../../src/constants';
import { TERRAN_CAMPAIGN, ZERG_CAMPAIGN } from '../../src/scenarios/campaign';
import { SCENARIOS } from '../../src/scenarios/scenarios';

/** What a drill tells the player to do, and the research it takes. */
const NEEDS: ReadonlyArray<readonly [words: RegExp, upgrade: UpgradeType]> = [
  [/\bstim\b/i, UpgradeType.StimPack], [/\bcloak ghosts/i, UpgradeType.PersonalCloaking], [/\bcloak banshees/i, UpgradeType.BansheeCloak], [/\byamato/i, UpgradeType.WeaponRefit],
  [/\bneural/i, UpgradeType.NeuralParasite], [/interference matrix/i, UpgradeType.InterferenceMatrix], [/\bburrow/i, UpgradeType.Burrow],
];

describe('practice drills', () => {
  it.each([...SCENARIOS, ...TERRAN_CAMPAIGN, ...ZERG_CAMPAIGN].map((scenario) => [scenario.id, scenario] as const))('%s asks for nothing that is locked', (_, scenario) => {
    const text = [scenario.description, ...scenario.tips].join(' ');
    for (const [words, upgrade] of NEEDS) if (words.test(text)) expect(scenario.setup.research ?? [], String(words)).toContain(upgrade);
  });

  it('has a Ghost drill that can cloak', () => expect(SCENARIOS.find(({ setup }) => setup.playerUnits.some(({ type }) => type === UnitType.Ghost))?.setup.research).toEqual([UpgradeType.PersonalCloaking]));
});
