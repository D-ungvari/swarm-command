import { Faction, UnitType, UpgradeType } from '../constants';
import { MapType } from '../map/MapData';

export type ScenarioCategory = 'micro' | 'macro' | 'build-order' | 'timing' | 'survival';
export type ScenarioGrade = 'S' | 'A' | 'B' | 'C' | 'D' | 'F';

export interface ScenarioUnit {
  type: UnitType;
  col: number;
  row: number;
  energy?: number;  // override starting energy (e.g. Queens for transfuse)
}

export interface ScenarioWave {
  delay: number;           // seconds after scenario start
  unitIndices: number[];   // indices into setup.enemyUnits array
  targetCol: number;       // attack-move destination tile
  targetRow: number;
}

export interface ScenarioSetup {
  playerFaction: Faction;
  mapType: MapType;
  playerUnits: ScenarioUnit[];
  enemyUnits: ScenarioUnit[];
  playerMinerals?: number;
  playerGas?: number;
  disableAI?: boolean;        // no AI waves — static enemy units only
  disableBuilding?: boolean;  // cannot place buildings
  disableProduction?: boolean; // cannot train units
  /** Finished upgrades the player starts with, for the abilities the drill is about. */
  research?: readonly UpgradeType[];
  timeLimit?: number;         // seconds — scenario ends when exceeded
  countdownDuration?: number;  // pre-game countdown in seconds (default 10)
  /** Control groups and saved views handed to the player at the start of a hotkey drill. */
  controlGroups?: ReadonlyArray<{ index: number; name: string; units: readonly number[] }>;
  views?: ReadonlyArray<{ index: number; name: string; col: number; row: number }>;
  enemyWaves?: ScenarioWave[];  // timed enemy attack-move commands
}

export interface ScenarioObjective {
  type: 'kill_all' | 'survive' | 'kill_without_losing' | 'time_attack' | 'hotkeys';
  targetValue?: number;  // e.g. survive 60 seconds, or lose < 4 units
  label: string;
}

export interface Scenario {
  id: string;
  title: string;
  description: string;
  category: ScenarioCategory;
  difficulty: 1 | 2 | 3;
  sc2Concept: string;       // e.g. "Marine splitting vs Banelings"
  setup: ScenarioSetup;
  objective: ScenarioObjective;
  tips: string[];
}

export function gradeFromScore(score: number, maxScore: number): ScenarioGrade {
  if (maxScore <= 0) return 'F';
  const pct = score / maxScore;
  if (pct >= 0.95) return 'S';
  if (pct >= 0.85) return 'A';
  if (pct >= 0.70) return 'B';
  if (pct >= 0.50) return 'C';
  if (pct >= 0.30) return 'D';
  return 'F';
}
