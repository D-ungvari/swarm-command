import { describe, expect, it } from 'vitest';
import { ANTI_ARMOR, BLINDING_CLOUD_RADIUS, EMP_RADIUS, FUNGAL_RADIUS, KD8_RADIUS, PARASITIC_BOMB_RADIUS, SIEGE_SPLASH, UnitType } from '../../src/constants';
import * as areas from '../../src/data/areas';
import { BILE_RADIUS } from '../../src/data/castTimes';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { BuildingType } from '../../src/constants';
import { UNIT_DEFS } from '../../src/data/units';

/** Blizzard's AreaArray and SearchFilters, the last mod that says something counting. */
describe('area effects have the zones and filters of the game data', () => {
  it.each([
    // "Ground;Self,Missile,..." and SameCliff by default
    ['CrucioShockCannonBlast', areas.SIEGE_AREA, { zones: [[0.4687, 1], [0.7812, 0.5], [1.25, 0.25]], friends: true, layer: 'ground', sameCliff: true }],
    // "Ground;Self,Player,Ally,Missile,..."
    ['TwinIbiksCannon', areas.FORTRESS_AREA, { zones: [[0.5, 1], [0.8, 0.75], [1.25, 0.375]], layer: 'ground', sameCliff: true }],
    // "Ground;Player,Ally,Structure,..." and for structures "Ground,Structure;Self,Player,Ally,..."
    ['VolatileBurstU', areas.BANELING_AREA, { zones: [[2.2, 1]], layer: 'ground', sameCliff: true }],
    // "Ground;Player,Ally,Neutral,..."
    ['KaiserBladesDamage', areas.ULTRALISK_AREA, { zones: [[2, 0.33]], layer: 'ground', sameCliff: true, arc: 180 }],
    // "Ground;Self,Player,Ally,Missile,..."
    ['HellionTankSearch', areas.HELLBAT_AREA, { zones: [[2, 1]], layer: 'ground', arc: 45 }],
    // "Air;Self,Player,Ally,Neutral,..."
    ['JavelinMissileLaunchersDamage', areas.THOR_AREA, { zones: [[0.5, 1]], layer: 'air', sameCliff: true }],
    // "Air;Player,Ally,Missile,..."
    ['LiberatorMissileDamage', areas.LIBERATOR_AREA, { zones: [[1.5, 1]], layer: 'air', sameCliff: true }],
    // "-;Structure,Missile,Item,..."
    ['WidowMineExplodeSplashSearch', areas.MINE_AREA, { zones: [[1.5, 1]], friends: true, unitsOnly: true }],
    // "-;Missile,Stasis,Dead,Hidden"
    ['RavagerCorrosiveBileSearch', areas.BILE_AREA, { zones: [[0.5, 1]], friends: true }],
    // "Ground;Missile,Stasis,Dead,Hidden,Invulnerable"
    ['KD8SearchArea', areas.KD8_AREA, { zones: [[2, 1]], friends: true, layer: 'ground' }],
    // "-;Hidden,Invulnerable"
    ['EMPSearch', areas.EMP_AREA, { zones: [[1.5, 1]], friends: true }],
    // "-;Player,Ally,Neutral,Structure,Missile,..."
    ['FungalGrowthSearch', areas.FUNGAL_AREA, { zones: [[2.25, 1]], unitsOnly: true }],
    // "Air;Player,Ally,Neutral,Structure,Missile,..."
    ['ParasiticBombSearchEffect', areas.PARASITIC_AREA, { zones: [[3, 1]], unitsOnly: true, layer: 'air' }],
    // "-;Structure,Missile,..."
    ['RavenShredderMissileImpactSearchArea', areas.ANTI_ARMOR_AREA, { zones: [[2.88, 1]], friends: true, unitsOnly: true }],
    // "Ground;Self,Neutral,Missile,Dead"
    ['BlindingCloudSearch', areas.CLOUD_AREA, { zones: [[2, 1]], friends: true, layer: 'ground' }],
  ] as const)('%s', (_, area, data) => { expect(area).toEqual(data); });

  it('lines and glaives', () => { expect([areas.LURKER_LINE, areas.HELLION_LINE, areas.GLAIVE_JUMP]).toEqual([0.5, 0.15, 3]); });

  it('what the screen shows is what the rules use', () => {
    expect([BILE_RADIUS, KD8_RADIUS, EMP_RADIUS, FUNGAL_RADIUS, PARASITIC_BOMB_RADIUS, ANTI_ARMOR.radius, BLINDING_CLOUD_RADIUS, SIEGE_SPLASH]).toEqual(
      [areas.BILE_AREA, areas.KD8_AREA, areas.EMP_AREA, areas.FUNGAL_AREA, areas.PARASITIC_AREA, areas.ANTI_ARMOR_AREA, areas.CLOUD_AREA, areas.SIEGE_AREA].map(areas.reachOf));
    expect([UnitType.Baneling, UnitType.Ultralisk, UnitType.WidowMine, UnitType.Liberator].map((type) => UNIT_DEFS[type].splashRadius)).toEqual(
      [areas.BANELING_AREA, areas.ULTRALISK_AREA, areas.MINE_AREA, areas.LIBERATOR_AREA].map(areas.reachOf));
    expect(BUILDING_DEFS[BuildingType.PlanetaryFortress].splashRadius).toBe(areas.reachOf(areas.FORTRESS_AREA));
  });
});
