import { describe, expect, it } from 'vitest';
import { Keymap } from '../../src/input/Keymap';
import { commandCard, type CardContext } from '../../src/input/CommandCard';
import { addEntity, createWorld } from '../../src/ecs/world';
import { buildingType, buildState } from '../../src/ecs/components';
import { BuildingType, BuildState, Faction, UnitType } from '../../src/constants';

const GRID = 'QWERTASDFGZXCVB';

describe('grid layout', () => {
  it('gives every place on the card the key in the same place, Cancel and Back too', () => {
    const map = new Keymap('grid');
    for (let slot = 0; slot < 15; slot++) {
      expect(map.cardKeys([], slot, 'KeyM').keys[0]).toBe(`@Key${GRID[slot]}`);
      expect(map.cardKeys([], slot, 'Escape').keys).toEqual([`@Key${GRID[slot]}`, 'Escape']);
    }
  });

  it('leaves Back on Escape in the standard layout', () => {
    expect(new Keymap('standard').cardKeys([], 14, 'Escape').keys).toEqual(['Escape']);
  });
});

// Places from Blizzard's card layouts, read left to right along QWERT, ASDFG, ZXCVB
describe('cards have StarCraft II\'s places', () => {
  const places = (ctx: Omit<CardContext, 'keymap' | 'world'> & { world?: CardContext['world'] }, skip = 0): string =>
    commandCard({ world: createWorld(), keymap: new Keymap('grid'), ...ctx })
      .filter((button) => button.slot >= skip && button.slot < 14)
      .sort((a, b) => a.slot - b.slot)
      .map((button) => `${GRID[button.slot]} ${button.label}`)
      .join(', ');
  // Past the five orders every unit has
  const unit = (type: UnitType, owner = Faction.Terran): string => places({ owner, page: 'main', groups: [{ building: false, type, ids: [1] }] }, 5);
  const structure = (type: BuildingType, host?: BuildingType): string => {
    const world = createWorld();
    const id = addEntity(world);
    buildingType[id] = type;
    buildState[id] = BuildState.Complete;
    return places({ world, owner: type >= BuildingType.Hatchery ? Faction.Zerg : Faction.Terran, page: 'main', groups: [{ building: true, type, ids: [id], host }] });
  };
  const page = (name: 'build' | 'advanced' | 'larva', owner: Faction): string => places({
    owner, page: name,
    groups: [name === 'larva' ? { building: true, type: BuildingType.Hatchery, ids: [] } : { building: false, type: owner === Faction.Zerg ? UnitType.Drone : UnitType.SCV, ids: [1] }],
  });

  it('on the build pages', () => {
    expect(page('build', Faction.Terran)).toBe('Q Command Center, W Refinery, E Supply Depot, A Barracks, S Engineering Bay, Z Bunker, X Missile Turret, C Sensor Tower');
    expect(page('advanced', Faction.Terran)).toBe('Q Ghost Academy, A Factory, S Armory, Z Starport, X Fusion Core');
    expect(page('build', Faction.Zerg)).toBe('Q Hatchery, W Extractor, A Spawning Pool, S Evolution Chamber, D Roach Warren, F Baneling Nest, Z Spine Crawler, X Spore Crawler');
    expect(page('advanced', Faction.Zerg)).toBe('Q Hydralisk Den, W Infestation Pit, E Lurker Den, A Spire, Z Ultralisk Cavern');
  });

  it('where units are made', () => {
    expect(structure(BuildingType.Barracks)).toContain('Q Marine, W Reaper, E Marauder, R Ghost');
    expect(structure(BuildingType.Factory)).toContain('Q Hellion, W Widow Mine, E Cyclone, R Siege Tank, S Thor');
    expect(structure(BuildingType.Starport)).toContain('Q Viking, W Medivac, E Liberator, R Raven, T Banshee, A Battlecruiser');
    expect(page('larva', Faction.Zerg)).toBe('Q Drone, W Overlord, E Morph to Zerglings, R Roach, A Hydralisk, S Mutalisk, D Corruptor, F Infestor, G Swarm Host, Z Viper, X Ultralisk');
  });

  it('on structures', () => {
    expect(structure(BuildingType.CommandCenter)).toBe('Q SCV, R Upgrade to Orbital Command, T Upgrade to Planetary Fortress, G Set Rally Point, V Lift Off');
    expect(structure(BuildingType.SupplyDepot)).toBe('Z Lower');
    expect(structure(BuildingType.MissileTurret)).toBe('W Stop, T Attack');
    expect(structure(BuildingType.PlanetaryFortress)).toBe('Q SCV, R Stop, T Attack, G Set Rally Point');
    expect(structure(BuildingType.SpineCrawler)).toBe('W Stop, T Attack, X Uproot');
    expect(structure(BuildingType.Bunker)).toBe('G Set Rally Point, X Load, V Salvage (75% back)');
    expect(structure(BuildingType.TechLab, BuildingType.Starport)).toBe('Q Interference Matrix, W Cloaking Field, E Hyperflight Rotors');
  });

  it('on units', () => {
    expect(unit(UnitType.Queen, Faction.Zerg)).toBe('Z Creep Tumor, X Spawn Larva, C Transfusion, V Burrow');
    expect(unit(UnitType.Hellion)).toBe('Z Hellion Mode, X Hellbat Mode');
    expect(unit(UnitType.Infestor, Faction.Zerg)).toBe('X Fungal Growth, C Neural Parasite, V Burrow');
    expect(unit(UnitType.Viper, Faction.Zerg)).toBe('Z Consume, X Abduct, C Blinding Cloud, V Parasitic Bomb');
    expect(unit(UnitType.Zergling, Faction.Zerg)).toBe('Z Morph to Baneling, V Burrow');
    expect(unit(UnitType.Roach, Faction.Zerg)).toBe('Z Morph to Ravager, V Burrow');
    expect(unit(UnitType.Hydralisk, Faction.Zerg)).toBe('X Morph to Lurker, V Burrow');
    expect(unit(UnitType.Corruptor, Faction.Zerg)).toBe('Z Caustic Spray, X Morph to Brood Lord');
  });
});
