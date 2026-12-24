import { AddonType, BuildingType, Faction, UnitType, UpgradeType } from '../constants';

export type StepGoal =
  | { kind: 'structure'; type: BuildingType; count: number }
  | { kind: 'unit'; type: UnitType; count: number }
  | { kind: 'addon'; type: AddonType; count: number }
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
const addon = (supply: number, time: string, label: string, type: AddonType, count: number): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'addon', type, count } });
const research = (supply: number, time: string, label: string, type: UpgradeType): BuildStep => ({ supply, time: at(time), label, goal: { kind: 'research', type } });

/** Reference timings from published builds. */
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
      structure(23, '2:12', 'Refinery', BuildingType.Refinery, 2),
      addon(24, '2:23', 'Reactor', AddonType.Reactor, 1),
      structure(26, '2:53', 'Orbital Command', BuildingType.OrbitalCommand, 2),
      structure(27, '3:02', 'Starport', BuildingType.Starport, 1),
      addon(27, '3:04', 'Tech Lab', AddonType.TechLab, 1),
      unit(27, '3:06', '2 Hellions', UnitType.Hellion, 2),
      structure(34, '3:33', 'Supply Depot', BuildingType.SupplyDepot, 3),
      research(38, '3:35', 'Stimpack', UpgradeType.StimPack),
      unit(38, '3:39', 'Viking', UnitType.Viking, 1),
      unit(45, '3:54', 'Liberator', UnitType.Liberator, 1),
      structure(56, '4:29', 'Command Center', BuildingType.CommandCenter, 3),
      structure(59, '4:45', '2 more Barracks', BuildingType.Barracks, 3),
      structure(58, '4:50', '2 Engineering Bays', BuildingType.EngineeringBay, 2),
    ],
  },
  {
    id: 'hatch-gas-pool', name: '17 hatch, 18 gas, 17 pool', faction: Faction.Zerg, source: 'https://lotv.spawningtool.com/build/82658/',
    steps: [
      unit(13, '0:12', 'Overlord', UnitType.Overlord, 2),
      structure(17, '0:53', 'Hatchery', BuildingType.Hatchery, 2),
      structure(17, '0:58', 'Extractor', BuildingType.Extractor, 1),
      structure(17, '1:13', 'Spawning Pool', BuildingType.SpawningPool, 1),
      unit(19, '1:41', 'Overlord', UnitType.Overlord, 3),
      research(20, '2:06', 'Metabolic Boost', UpgradeType.MetabolicBoost),
      unit(20, '2:10', '2 Queens', UnitType.Queen, 2),
      unit(24, '2:11', '2 pairs of Zerglings', UnitType.Zergling, 4),
      unit(26, '2:20', 'Overlord', UnitType.Overlord, 4),
      unit(31, '2:50', '2 more Queens', UnitType.Queen, 4),
      unit(35, '2:59', 'Overlord', UnitType.Overlord, 5),
      unit(41, '3:18', 'Overlord', UnitType.Overlord, 6),
      structure(45, '3:37', 'Third Hatchery', BuildingType.Hatchery, 3),
      structure(44, '3:47', 'Roach Warren', BuildingType.RoachWarren, 1),
      structure(43, '3:48', '2 Evolution Chambers', BuildingType.EvolutionChamber, 2),
      structure(41, '3:49', '3 more Extractors', BuildingType.Extractor, 4),
      structure(38, '4:05', 'Lair', BuildingType.Lair, 1),
    ],
  },
];
