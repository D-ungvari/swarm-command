/**
 * Whom an area effect hits, from Blizzard's EffectData.xml (core, liberty, swarm, void and their multiplayer mods, as extracted in
 * github.com/SC2Mapster/SC2GameData): AreaArray, SearchFilters and SearchFlags. Tiles; pinned in tests/data/Areas.test.ts.
 */
export interface Area {
  /** Reach and share of the damage, from the inside out. */
  readonly zones: readonly (readonly [radius: number, share: number])[];
  /** Also the owner's own units. */
  readonly friends?: boolean;
  /** Not at structures. */
  readonly unitsOnly?: boolean;
  readonly layer?: 'ground' | 'air';
  /** Nobody above or below a cliff (SameCliff, which is on for every damage effect that searches by itself). */
  readonly sameCliff?: boolean;
  /** Degrees of the circle, around the direction of the blow. */
  readonly arc?: number;
}

/** CrucioShockCannonBlast */
export const SIEGE_AREA: Area = { zones: [[0.4687, 1], [0.7812, 0.5], [1.25, 0.25]], friends: true, layer: 'ground', sameCliff: true };
/** TwinIbiksCannon, the Planetary Fortress */
export const FORTRESS_AREA: Area = { zones: [[0.5, 1], [0.8, 0.75], [1.25, 0.375]], layer: 'ground', sameCliff: true };
/** VolatileBurstU and U2: around the Baneling itself, not around its target */
export const BANELING_AREA: Area = { zones: [[2.2, 1]], layer: 'ground', sameCliff: true };
/** KaiserBladesDamage: the half circle behind the target */
export const ULTRALISK_AREA: Area = { zones: [[2, 0.33]], layer: 'ground', sameCliff: true, arc: 180 };
/** HellionTankSearch: from the Hellbat, whose own radius is added (ExtendByUnitRadius) */
export const HELLBAT_AREA: Area = { zones: [[2, 1]], layer: 'ground', arc: 45 };
/** JavelinMissileLaunchersDamage, the Thor's Explosive Payload */
export const THOR_AREA: Area = { zones: [[0.5, 1]], layer: 'air', sameCliff: true };
/** LiberatorMissileDamage */
export const LIBERATOR_AREA: Area = { zones: [[1.5, 1]], layer: 'air', sameCliff: true };
/** WidowMineExplodeSplashSearch; DontDamageOwnedWidowMines spares the owner's other mines */
export const MINE_AREA: Area = { zones: [[1.5, 1]], friends: true, unitsOnly: true };
/** RavagerCorrosiveBileSearch */
export const BILE_AREA: Area = { zones: [[0.5, 1]], friends: true };
/** KD8SearchArea */
export const KD8_AREA: Area = { zones: [[2, 1]], friends: true, layer: 'ground' };
/** EMPSearch */
export const EMP_AREA: Area = { zones: [[1.5, 1]], friends: true };
/** FungalGrowthSearch */
export const FUNGAL_AREA: Area = { zones: [[2.25, 1]], unitsOnly: true };
/** ParasiticBombSearchEffect */
export const PARASITIC_AREA: Area = { zones: [[3, 1]], unitsOnly: true, layer: 'air' };
/** RavenShredderMissileImpactSearchArea */
export const ANTI_ARMOR_AREA: Area = { zones: [[2.88, 1]], friends: true, unitsOnly: true };
/** BlindingCloudSearch */
export const CLOUD_AREA: Area = { zones: [[2, 1]], friends: true, layer: 'ground' };

export const reachOf = (area: Area): number => area.zones[area.zones.length - 1][0];

/** Half the width of what runs along a line: LurkerMPSearch and InfernalFlameThrowerE, the Hellion. Enemies on the ground, structures too. */
export const LURKER_LINE = 0.5;
export const HELLION_LINE = 0.15;
/** GlaiveWurmE1: how far a glaive jumps. */
export const GLAIVE_JUMP = 3;
