import { AddonType, BuildingType, Faction, UnitType, UpgradeType } from '../constants';

export type StepGoal =
  | { kind: 'structure'; type: BuildingType; count: number }
  | { kind: 'unit'; type: UnitType; count: number }
  /** `by`: which structure puts it up, `goesTo`: which one then lands beside it. */
  | { kind: 'addon'; type: AddonType; count: number; by: BuildingType; goesTo?: BuildingType }
  | { kind: 'research'; type: UpgradeType };

export interface BuildStep {
  supply: number;
  /** Seconds at which the reference player starts this step. */
  time: number;
  label: string;
  /** Totals, counting what the match starts with. */
  goal: StepGoal;
}

export interface BuildOrder {
  id: string;
  name: string;
  faction: Faction.Terran | Faction.Zerg;
  source: string;
  steps: readonly BuildStep[];
}

const at = (time: string): number => { const [m, s] = time.split(':').map(Number); return m * 60 + s; };
const structure = (supply: number, time: string, label: string, type: BuildingType, count: number): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'structure', type, count } });
const unit = (supply: number, time: string, label: string, type: UnitType, count: number): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'unit', type, count } });
const addon = (supply: number, time: string, label: string, type: AddonType, count: number, by = BuildingType.Barracks, goesTo?: BuildingType): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'addon', type, count, by, goesTo } });
const research = (supply: number, time: string, label: string, type: UpgradeType): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'research', type } });

/**
 * Published builds, with the times of their pages. Where `tests/buildPlayer.ts`, who plays every one of them by our rules, starts a step more than three
 * seconds later, the time is that player's. The first of a race is the one that is chosen unless the player chooses another.
 */
export const BUILD_ORDERS: readonly BuildOrder[] = [
  {
    id: 'reaper-expand', name: 'Reaper expand', faction: Faction.Terran, source: 'https://lotv.spawningtool.com/build/97594/',
    steps: [
      structure(14, '0:17', 'Supply Depot', BuildingType.SupplyDepot, 1),
      structure(15, '0:40', 'Barracks', BuildingType.Barracks, 1),
      structure(16, '0:45', 'Refinery', BuildingType.Refinery, 1),
      unit(19, '1:28', 'Reaper', UnitType.Reaper, 1),
      structure(19, '1:28', 'Orbital Command', BuildingType.OrbitalCommand, 1),
      structure(20, '1:41', 'Command Center', BuildingType.CommandCenter, 2),
      structure(20, '1:50', 'Supply Depot', BuildingType.SupplyDepot, 2),
      unit(21, '2:00', 'Marine', UnitType.Marine, 1),
      structure(23, '2:09', 'Factory', BuildingType.Factory, 1),
      structure(23, '2:17', 'Refinery', BuildingType.Refinery, 2),
      addon(24, '2:30', 'Reactor for the Factory', AddonType.Reactor, 1, BuildingType.Barracks, BuildingType.Factory),
      structure(26, '2:53', 'Orbital Command', BuildingType.OrbitalCommand, 2),
      structure(27, '3:02', 'Starport', BuildingType.Starport, 1),
      addon(27, '3:14', 'Barracks Tech Lab', AddonType.TechLab, 1),
      unit(27, '3:14', '2 Hellions', UnitType.Hellion, 2),
      structure(34, '3:33', 'Supply Depot', BuildingType.SupplyDepot, 3),
      research(38, '3:35', 'Stimpack', UpgradeType.StimPack),
      unit(38, '3:39', 'Viking', UnitType.Viking, 1),
      unit(45, '4:01', 'Liberator', UnitType.Liberator, 1),
      structure(56, '4:46', 'Command Center', BuildingType.CommandCenter, 3),
      structure(59, '4:52', '2 more Barracks', BuildingType.Barracks, 3),
      structure(58, '4:58', '2 Engineering Bays', BuildingType.EngineeringBay, 2),
    ],
  },
  {
    id: '2-1-1', name: '2-1-1 Medivacs', faction: Faction.Terran, source: 'https://lotv.spawningtool.com/build/96314/',
    steps: [
      structure(14, '0:17', 'Supply Depot', BuildingType.SupplyDepot, 1),
      structure(16, '0:39', 'Barracks', BuildingType.Barracks, 1),
      structure(17, '0:42', 'Refinery', BuildingType.Refinery, 1),
      unit(19, '1:28', 'Reaper', UnitType.Reaper, 1),
      structure(19, '1:28', 'Orbital Command', BuildingType.OrbitalCommand, 1),
      structure(20, '1:43', 'Command Center', BuildingType.CommandCenter, 2),
      structure(20, '1:58', 'Second Barracks', BuildingType.Barracks, 2),
      addon(20, '2:00', 'Barracks Reactor', AddonType.Reactor, 1),
      structure(21, '2:11', 'Supply Depot', BuildingType.SupplyDepot, 2),
      structure(22, '2:15', 'Refinery', BuildingType.Refinery, 2),
      structure(23, '2:31', 'Factory', BuildingType.Factory, 1),
      addon(25, '2:44', 'Barracks Tech Lab', AddonType.TechLab, 1),
      structure(27, '2:52', 'Orbital Command', BuildingType.OrbitalCommand, 2),
      research(27, '3:02', 'Stimpack', UpgradeType.StimPack),
      structure(31, '3:20', 'Starport', BuildingType.Starport, 1),
      addon(31, '3:29', 'Reactor for the Starport', AddonType.Reactor, 2, BuildingType.Factory, BuildingType.Starport),
      structure(37, '3:40', 'Supply Depot', BuildingType.SupplyDepot, 3),
      structure(42, '3:46', 'Supply Depot', BuildingType.SupplyDepot, 4),
      unit(43, '4:14', '2 Medivacs', UnitType.Medivac, 2),
      structure(53, '4:17', 'Supply Depot', BuildingType.SupplyDepot, 5),
      structure(53, '4:29', '2 Engineering Bays', BuildingType.EngineeringBay, 2),
    ],
  },
  {
    id: 'cloak-banshee', name: 'Cloaked Banshee', faction: Faction.Terran, source: 'https://lotv.spawningtool.com/build/97510/',
    steps: [
      structure(14, '0:18', 'Supply Depot', BuildingType.SupplyDepot, 1),
      structure(15, '0:40', 'Barracks', BuildingType.Barracks, 1),
      structure(16, '0:46', 'Refinery', BuildingType.Refinery, 1),
      unit(19, '1:28', 'Marine', UnitType.Marine, 1),
      structure(19, '1:28', 'Orbital Command', BuildingType.OrbitalCommand, 1),
      structure(19, '1:30', 'Supply Depot', BuildingType.SupplyDepot, 2),
      structure(21, '1:59', 'Factory', BuildingType.Factory, 1),
      addon(21, '2:11', 'Reactor for the Factory', AddonType.Reactor, 1, BuildingType.Barracks, BuildingType.Factory),
      structure(22, '2:16', 'Refinery', BuildingType.Refinery, 2),
      structure(23, '2:32', 'Supply Depot', BuildingType.SupplyDepot, 3),
      addon(24, '2:52', 'Tech Lab for the Starport', AddonType.TechLab, 1, BuildingType.Barracks, BuildingType.Starport),
      structure(24, '2:54', 'Starport', BuildingType.Starport, 1),
      unit(24, '2:55', '2 Hellions', UnitType.Hellion, 2),
      structure(30, '3:12', 'Supply Depot', BuildingType.SupplyDepot, 4),
      unit(30, '3:17', '2 more Hellions', UnitType.Hellion, 4),
      addon(35, '3:33', 'Barracks Tech Lab', AddonType.TechLab, 2),
      research(36, '3:38', 'Cloaking Field', UpgradeType.BansheeCloak),
      unit(36, '3:38', 'Banshee', UnitType.Banshee, 1),
      structure(44, '3:50', 'Supply Depot', BuildingType.SupplyDepot, 5),
      structure(45, '4:15', 'Command Center', BuildingType.CommandCenter, 2),
      unit(45, '4:21', 'Second Banshee', UnitType.Banshee, 2),
    ],
  },
  {
    id: 'hatch-gas-pool', name: 'Hatchery first', faction: Faction.Zerg, source: 'https://lotv.spawningtool.com/build/82658/',
    steps: [
      unit(13, '0:12', 'Overlord', UnitType.Overlord, 2),
      structure(17, '0:53', 'Hatchery', BuildingType.Hatchery, 2),
      structure(17, '0:58', 'Extractor', BuildingType.Extractor, 1),
      structure(17, '1:13', 'Spawning Pool', BuildingType.SpawningPool, 1),
      unit(19, '1:48', 'Overlord', UnitType.Overlord, 3),
      research(20, '2:06', 'Metabolic Boost', UpgradeType.MetabolicBoost),
      unit(20, '2:14', '2 Queens', UnitType.Queen, 2),
      unit(24, '2:22', '2 pairs of Zerglings', UnitType.Zergling, 4),
      unit(26, '2:28', 'Overlord', UnitType.Overlord, 4),
      unit(31, '3:04', '2 more Queens', UnitType.Queen, 4),
      unit(35, '3:08', 'Overlord', UnitType.Overlord, 5),
      unit(41, '3:18', 'Overlord', UnitType.Overlord, 6),
      structure(45, '3:44', 'Third Hatchery', BuildingType.Hatchery, 3),
      structure(44, '3:47', 'Roach Warren', BuildingType.RoachWarren, 1),
      structure(43, '3:53', '2 Evolution Chambers', BuildingType.EvolutionChamber, 2),
      structure(41, '3:57', '3 more Extractors', BuildingType.Extractor, 4),
      structure(38, '4:05', 'Lair', BuildingType.Lair, 1),
    ],
  },
  {
    id: 'gas-pool-lings', name: 'Early pool', faction: Faction.Zerg, source: 'https://lotv.spawningtool.com/build/111909/',
    steps: [
      structure(12, '0:03', 'Extractor', BuildingType.Extractor, 1),
      structure(11, '0:21', 'Spawning Pool', BuildingType.SpawningPool, 1),
      unit(11, '0:40', 'Overlord', UnitType.Overlord, 2),
      unit(12, '1:14', '3 pairs of Zerglings', UnitType.Zergling, 6),
      research(15, '1:22', 'Metabolic Boost', UpgradeType.MetabolicBoost),
      unit(15, '1:26', 'Zerglings', UnitType.Zergling, 8),
      unit(16, '1:41', 'Queen', UnitType.Queen, 1),
      unit(16, '1:49', '2 pairs of Zerglings', UnitType.Zergling, 12),
      unit(20, '1:58', 'Overlord', UnitType.Overlord, 3),
      unit(20, '2:08', 'Zerglings', UnitType.Zergling, 14),
      unit(21, '2:18', 'Zerglings', UnitType.Zergling, 16),
      structure(22, '2:32', 'Hatchery', BuildingType.Hatchery, 2),
      unit(21, '2:40', '2 pairs of Zerglings', UnitType.Zergling, 20),
    ],
  },
  {
    id: 'roach-timing', name: 'Roach timing', faction: Faction.Zerg, source: 'https://lotv.spawningtool.com/build/69276/',
    steps: [
      unit(13, '0:12', 'Overlord', UnitType.Overlord, 2),
      structure(17, '0:53', 'Hatchery', BuildingType.Hatchery, 2),
      structure(18, '1:04', 'Extractor', BuildingType.Extractor, 1),
      structure(17, '1:15', 'Spawning Pool', BuildingType.SpawningPool, 1),
      unit(19, '1:48', 'Overlord', UnitType.Overlord, 3),
      unit(20, '2:05', '2 Queens', UnitType.Queen, 2),
      unit(24, '2:07', '2 pairs of Zerglings', UnitType.Zergling, 4),
      unit(26, '2:15', 'Overlord', UnitType.Overlord, 4),
      research(26, '2:22', 'Metabolic Boost', UpgradeType.MetabolicBoost),
      structure(30, '2:58', 'Third Hatchery', BuildingType.Hatchery, 3),
      structure(40, '3:26', 'Roach Warren', BuildingType.RoachWarren, 1),
      unit(40, '3:42', '3 Overlords', UnitType.Overlord, 7),
      structure(44, '3:42', '2 more Extractors', BuildingType.Extractor, 3),
      unit(48, '4:34', '10 Roaches', UnitType.Roach, 10),
    ],
  },
];
