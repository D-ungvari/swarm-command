import { AddonType, BuildingType } from '../constants';

/** How a structure leaves its place and settles again. Times in "Faster" seconds, speeds in tiles per second. */
export interface MobileForm {
  /** Flies when it is off the ground; the others walk. */
  readonly air: boolean;
  readonly leaveTime: number;
  readonly settleTime: number;
  readonly speed: number;
  /** Speed multiplier on creep. */
  readonly onCreep: number;
}

/*
 * From Blizzard's own data: abilities TerranBuildingLiftOff and TerranBuildingLand (2 s each), SpineCrawlerUproot and
 * SporeCrawlerUproot (1 s), SpineCrawlerRoot (12 s), SporeCrawlerRoot (4 s), units *Flying (speed 0.9375) and *Uprooted
 * (speed 1, 2.5 on creep). Times there are "Normal" seconds: divided by 1.4 here, speeds multiplied by it.
 */
const flying: MobileForm = { air: true, leaveTime: 2 / 1.4, settleTime: 2 / 1.4, speed: 0.9375 * 1.4, onCreep: 1 };
const crawling = (rootTime: number): MobileForm => ({ air: false, leaveTime: 1 / 1.4, settleTime: rootTime / 1.4, speed: 1.4, onCreep: 2.5 });

export const MOBILE_FORMS: Partial<Record<number, MobileForm>> = {
  [BuildingType.CommandCenter]: flying, [BuildingType.OrbitalCommand]: flying,
  [BuildingType.Barracks]: flying, [BuildingType.Factory]: flying, [BuildingType.Starport]: flying,
  [BuildingType.SpineCrawler]: crawling(12), [BuildingType.SporeCrawler]: crawling(4),
};

/** Structures that can have an add-on, which stands at this tile offset from their middle. */
export const takesAddon = (type: number): boolean => type === BuildingType.Barracks || type === BuildingType.Factory || type === BuildingType.Starport;
export const ADDON_OFFSET = { col: 3, row: 1 } as const;
export const ADDON_BUILDING: Record<AddonType.TechLab | AddonType.Reactor, BuildingType> = {
  [AddonType.TechLab]: BuildingType.TechLab, [AddonType.Reactor]: BuildingType.Reactor,
};
export const isAddon = (type: number): boolean => type === BuildingType.TechLab || type === BuildingType.Reactor;
