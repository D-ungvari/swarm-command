import { afterEach, describe, expect, it } from 'vitest';
import { BuildState, BuildingType, Difficulty, Faction } from '../../src/constants';
import { buildState, buildingType, faction, hpCurrent, hpMax } from '../../src/ecs/components';
import { AiMatch } from '../../src/observer/AiMatch';

let match: AiMatch | undefined;
afterEach(() => match?.dispose());

describe('the computer and a damaged Refinery', () => {
  it('mends it, where a click on it would only send the SCV to mine', () => {
    match = new AiMatch({ map: 0, seed: 9, terran: Difficulty.Hard, zerg: Difficulty.Easy });
    const { world } = match;
    let refinery = 0;
    for (let second = 0; second < 240 && !refinery; second++) {
      match.run(1);
      for (let eid = 1; eid < world.nextEid; eid++) if (faction[eid] === Faction.Terran && buildingType[eid] === BuildingType.Refinery && buildState[eid] === BuildState.Complete && hpCurrent[eid] > 0) refinery = eid;
    }
    expect(refinery).toBeGreaterThan(0);
    hpCurrent[refinery] = hpMax[refinery] * 0.4;
    match.run(40);
    expect(hpCurrent[refinery]).toBeGreaterThan(hpMax[refinery] * 0.9);
  });
});
