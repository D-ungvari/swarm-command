import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, BuildState, Faction, RADAR_RANGE, setActivePlayerFaction, UnitType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { buildState, burrowed, cloaked, hpCurrent, posX, posY } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { resetFogSystem, sightOf } from '../../src/systems/FogSystem';
import { memories } from '../../src/systems/Memory';
import { blips, heard, radars, radarSystem } from '../../src/systems/Radar';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { resetFogSystem(); bench = new Bench(Faction.Terran, 128); bench.fog = true; });
afterEach(() => { bench.dispose(); resetFogSystem(); setActivePlayerFaction(Faction.Terran); });

/** What the player hears after a moment. */
function listen(viewer: Faction | null = Faction.Terran): number[] {
  bench.run(0.5);
  radarSystem(bench.world, viewer);
  return Array.from(blips.subarray(0, heard.blips)).sort((a, b) => a - b);
}

describe('Sensor Tower', () => {
  it('has the values of the current multiplayer data', () => {
    expect(BUILDING_DEFS[BuildingType.SensorTower]).toMatchObject({ hp: 200, costMinerals: 100, costGas: 50, buildTime: 18, tileWidth: 1, tileHeight: 1, requires: BuildingType.EngineeringBay });
    expect(RADAR_RANGE).toBe(22);
    expect(sightOf(true, bench.structure(BuildingType.SensorTower, 40, 40))).toBe(12);
  });

  it('hears enemies up to 22 tiles away that nobody sees, on the ground and in the air', () => {
    bench.structure(BuildingType.SensorTower, 40, 40);
    const ling = bench.unit(UnitType.Zergling, 61, 40, Faction.Zerg);
    const lord = bench.unit(UnitType.Overlord, 40, 60, Faction.Zerg);
    bench.unit(UnitType.Overlord, 63, 40, Faction.Zerg);   // out of range
    bench.unit(UnitType.Overlord, 46, 40, Faction.Zerg);   // in sight
    bench.unit(UnitType.Marine, 40, 25);                   // one of its own
    expect(listen()).toEqual([ling, lord]);
  });

  it('hears neither cloaked nor dug in enemies, and nothing at all before it is finished or for the other side', () => {
    const tower = bench.structure(BuildingType.SensorTower, 40, 40);
    const roach = bench.unit(UnitType.Roach, 60, 40, Faction.Zerg);
    expect(listen()).toEqual([roach]);
    burrowed[roach] = 1;
    expect(listen()).toEqual([]);
    burrowed[roach] = 0;
    cloaked[roach] = 1;
    expect(listen()).toEqual([]);
    cloaked[roach] = 0;
    radarSystem(bench.world, Faction.Zerg);
    expect([heard.blips, heard.radars]).toEqual([0, 1]);
    buildState[tower] = BuildState.UnderConstruction;
    radarSystem(bench.world, Faction.Terran);
    expect([heard.blips, heard.radars]).toEqual([0, 0]);
  });

  it('shows its circle to both sides, and goes silent when it falls', () => {
    const tower = bench.structure(BuildingType.SensorTower, 40, 40);
    for (const viewer of [Faction.Terran, Faction.Zerg, null]) {
      radarSystem(bench.world, viewer);
      expect(Array.from(radars.subarray(0, heard.radars))).toEqual([tower]);
    }
    hpCurrent[tower] = 0;
    radarSystem(bench.world, Faction.Terran);
    expect(heard.radars).toBe(0);
  });

  it('hears a structure too, but not one that the player remembers', () => {
    bench.structure(BuildingType.SensorTower, 40, 40);
    const pool = bench.structure(BuildingType.SpawningPool, 58, 40, Faction.Zerg);
    expect(listen()).toEqual([pool]);
    const marine = bench.unit(UnitType.Marine, 55, 40);
    expect(listen()).toEqual([]);
    posX[marine] = at(100);
    expect(listen()).toEqual([]);
    expect(memories).toHaveLength(1);
  });

  it('can be salvaged for three quarters of minerals and gas', () => {
    const tower = bench.structure(BuildingType.SensorTower, 40, 40);
    const hands = new Hands(bench, [tower]);
    expect(hands.button('Salvage (75% back)')?.slot).toBe(12);
    const { minerals, gas } = bench.resources[Faction.Terran];
    bench.run(5, { type: CommandType.Salvage, units: [tower] });
    expect(hpCurrent[tower]).toBe(0);
    expect([bench.resources[Faction.Terran].minerals - minerals, bench.resources[Faction.Terran].gas - gas]).toEqual([75, 38]);
  });

  it('is on the first build page of an SCV and waits for the Engineering Bay', () => {
    const scv = bench.unit(UnitType.SCV, 30, 30);
    const button = new Hands(bench, [scv]).processor.card('build').find((b) => b.label === 'Sensor Tower');
    expect(button?.key).toBe('KeyN');
    expect(button?.locked).toContain('Engineering Bay');
  });
});
