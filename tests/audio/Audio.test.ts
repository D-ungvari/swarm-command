import { existsSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Mobility, BuildState, BuildingType, Faction, SiegeMode, UnitType } from '../../src/constants';
import type { AudioEngine, PlayOptions } from '../../src/audio/AudioEngine';
import { deathCue, EFFECTS, hasCue, shotFor, structureCue } from '../../src/audio/cues';
import { Speech } from '../../src/audio/Speech';
import { WorldEars } from '../../src/audio/WorldEars';
import { UNIT_DEFS } from '../../src/data/units';
import { isAir, mobility, BUILDING, buildState, buildingType, faction, hpCurrent, lastCombatTime, posX, POSITION, siegeMode, UNIT_TYPE, unitType } from '../../src/ecs/components';
import { addEntity, createWorld } from '../../src/ecs/world';

/** Units that can't be given orders. */
const MUTE: ReadonlySet<number> = new Set([UnitType.MULE, UnitType.AutoTurret, UnitType.Locust, UnitType.Broodling]);
const UNITS = Object.keys(UNIT_DEFS).map(Number);

/** An engine that plays every line for one second. */
function engine() {
  const played: { file: string; clip: string; options: PlayOptions }[] = [];
  const fake = {
    now: 100, load: vi.fn(), makeRoom: vi.fn(),
    play(sprite: { file: string }, clip: string, options: PlayOptions) {
      played.push({ file: sprite.file, clip, options });
      const voice = { weight: 1, ends: fake.now + 1, stop: () => { voice.ends = fake.now; } };
      return voice;
    },
  };
  return { fake, played, speech: new Speech(fake as unknown as AudioEngine) };
}

describe('sound files', () => {
  it('has a clip for every weapon, impact, death and structure', () => {
    for (const type of UNITS) {
      for (const [form, air] of [[false, false], [true, false], [false, true]]) {
        const shot = shotFor(type, 0, form, air);
        expect(hasCue(shot.cue), shot.cue).toBe(true);
        if (shot.hit) expect(hasCue(shot.hit), shot.hit).toBe(true);
      }
      expect(hasCue(deathCue(type, type >= UnitType.Drone))).toBe(true);
    }
    for (const zerg of [true, false]) expect(hasCue(structureCue(BuildingType.Barracks, zerg)) && hasCue(deathCue(0, zerg))).toBe(true);
  });

  it('ships every file the manifest names', () => {
    for (const { file } of [EFFECTS, ...Object.values(Speech.casts()), ...Object.values(Speech.announcers())]) expect(existsSync(`public/audio/${file}`), file).toBe(true);
  });

  it('gives every unit a voice for the lines the game asks for', () => {
    const casts = Speech.casts();
    for (const type of UNITS) {
      if (MUTE.has(type)) continue;
      expect(casts[type], UNIT_DEFS[type]!.name).toBeDefined();
      for (const kind of ['select', 'move', 'death']) expect(casts[type].clips[`${kind}.0`], `${UNIT_DEFS[type]!.name} ${kind}`).toBeDefined();
    }
  });
});

describe('speech', () => {
  it('lets an order cut in on the answer to a click, and drops a second click', () => {
    const { speech, played } = engine();
    speech.selected(UnitType.Marine);
    speech.selected(UnitType.Marine);
    expect(played).toHaveLength(1);
    speech.ordered(UnitType.Marine, 'attack');
    expect(played.map(({ clip }) => clip.split('.')[0])).toEqual(['select', 'attack']);
  });

  it('loses patience after many clicks on the same unit', () => {
    const { speech, played, fake } = engine();
    for (let i = 0; i < 6; i++) { speech.selected(UnitType.Marine); fake.now += 1.1; }
    expect(played[played.length - 1].clip).toMatch(/^annoyed/);
  });

  it('keeps quiet when the same control group is tapped again and again', () => {
    const { speech, played, fake } = engine();
    for (let i = 0; i < 8; i++) { speech.selected(UnitType.Marine, true); fake.now += 1.1; }
    expect(played).toHaveLength(1);
  });

  it('does not repeat a notice at once and lets news wait its turn', () => {
    const { speech, played, fake } = engine();
    expect(speech.announce('research', false)).toBe(true);
    expect(speech.announce('structure', false)).toBe(true);
    expect(speech.announce('structure', false)).toBe(false);
    expect(played).toHaveLength(1);
    fake.now += 1.2;
    speech.update(false);
    expect(played[1].clip).toMatch(/^structure/);
  });
});

describe('WorldEars', () => {
  const at = vi.fn();
  const notice = vi.fn();
  const host = { at, notice, hurt: vi.fn(), expect: vi.fn() };
  beforeEach(() => { vi.clearAllMocks(); });
  const cues = (): string[] => at.mock.calls.map(([cue]) => cue as string);

  function scene() {
    const world = createWorld();
    const tank = addEntity(world);
    world.mask[tank] = POSITION | UNIT_TYPE;
    unitType[tank] = UnitType.SiegeTank; faction[tank] = Faction.Terran; hpCurrent[tank] = 100; posX[tank] = 64; siegeMode[tank] = SiegeMode.Mobile; lastCombatTime[tank] = 0;
    const depot = addEntity(world);
    world.mask[depot] = POSITION | BUILDING;
    buildingType[depot] = BuildingType.Barracks; faction[depot] = Faction.Terran; hpCurrent[depot] = 100; buildState[depot] = BuildState.UnderConstruction; lastCombatTime[depot] = 0;
    return { world, tank, depot, ears: new WorldEars(host) };
  }

  it('is silent about everything that stands there at the start', () => {
    const { world, ears } = scene();
    ears.update(world, 0, Faction.Terran);
    ears.update(world, 1, Faction.Terran);
    expect(cues()).toEqual([]);
    expect(host.expect).toHaveBeenCalledWith(UnitType.SiegeTank);
  });

  it('hears a structure lift off and land once each', () => {
    const { world, ears, depot } = scene();
    buildState[depot] = BuildState.Complete;
    ears.update(world, 1, Faction.Terran);
    for (const [state, air] of [[Mobility.Rising, 0], [Mobility.Loose, 1], [Mobility.Settling, 1], [Mobility.Fixed, 0]]) {
      mobility[depot] = state; isAir[depot] = air;
      ears.update(world, 2 + state, Faction.Terran);
    }
    expect(cues()).toEqual(['transform-up', 'transform-down']);
  });

  it('hears a tank dig in and a structure finish', () => {
    const { world, ears, tank, depot } = scene();
    ears.update(world, 1, Faction.Terran);
    at.mockClear();
    siegeMode[tank] = SiegeMode.Unpacking;
    ears.update(world, 2, Faction.Terran);
    expect(cues()).toEqual(['siege-up']);
    siegeMode[tank] = SiegeMode.Sieged;
    buildState[depot] = BuildState.Complete;
    ears.update(world, 5, Faction.Terran);
    expect(cues()).toEqual(['siege-up', 'built']);
    expect(notice).toHaveBeenCalledWith('structure', posX[depot], expect.any(Number));
  });

  it('reports attacks on the own side only, for either race', () => {
    const { world, ears, tank } = scene();
    ears.update(world, 1, Faction.Zerg);
    hpCurrent[tank] = 80; lastCombatTime[tank] = 2;
    ears.update(world, 2, Faction.Zerg);
    expect(notice).not.toHaveBeenCalled();
    faction[tank] = Faction.Zerg; hpCurrent[tank] = 60;
    ears.update(world, 2.1, Faction.Zerg);
    expect(notice).toHaveBeenCalledWith('army-attacked', 64, expect.any(Number));
  });
});
