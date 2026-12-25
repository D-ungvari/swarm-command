import { Difficulty } from '../constants';

/**
 * What sets the levels of the computer player apart. All of them play by the same rules, with the same income and the
 * same sight; an easier one thinks and acts less often, runs a smaller economy, and looks and answers less.
 */
export interface AiLevel {
  /** Commands per minute it can keep up. Whoever gave more than that waits until the hands have caught up. */
  readonly commands: number;
  /** Ticks between two looks at the match. */
  readonly thinksEvery: number;
  /** Seconds before a Zerg player does anything. */
  readonly wakesUp: number;
  /** Seconds between two workers at least. */
  readonly workerPause: number;
  /** Minerals and gas per second that it manages to turn into soldiers; the rest piles up. */
  readonly armySpending: number;
  readonly mostWorkers: number;
  readonly mostBases: number;
  /** Buildings of the kind that makes the army. */
  readonly mostProduction: number;
  /** How much later than planned bases and tech come. */
  readonly baseDelay: number;
  readonly techDelay: number;
  /** No attack sets out before this time of the match. */
  readonly attacksFrom: number;
  /** Price of the army for the first attack, and what each further one takes on top. */
  readonly attackWorth: readonly [number, number];
  /** Seconds between two attacks, and between two raids. */
  readonly attackPause: number;
  readonly raidPause: number;
  /** Scouts out at a time, how often one leaves, and from when on. */
  readonly scouts: number;
  readonly scoutPause: number;
  readonly scoutsFrom: number;
  /** Builds what works against the enemy units it has seen. */
  readonly answers: boolean;
  /** Money per second that should have gone into the army. */
  readonly armyPace: number;
  /** Share of a well-run production that it gives the enemy credit for. */
  readonly enemyPace: number;
  /** SCVs that may be busy with repairs, all together. */
  readonly repairCrew: number;
}

export const AI_LEVELS: Readonly<Record<Difficulty, AiLevel>> = {
  [Difficulty.Easy]: {
    commands: 25, thinksEvery: 60, wakesUp: 20, workerPause: 26, armySpending: 3, mostWorkers: 22, mostBases: 2, mostProduction: 2, baseDelay: 5, techDelay: 1.7,
    attacksFrom: 390, attackWorth: [350, 200], attackPause: 60, raidPause: Infinity, scouts: 0, scoutPause: Infinity, scoutsFrom: Infinity, answers: false, armyPace: 0, enemyPace: 0, repairCrew: 0,
  },
  [Difficulty.Normal]: {
    commands: 70, thinksEvery: 30, wakesUp: 8, workerPause: 15, armySpending: 9, mostWorkers: 38, mostBases: 3, mostProduction: 4, baseDelay: 1.7, techDelay: 1.2,
    attacksFrom: 270, attackWorth: [1000, 500], attackPause: 30, raidPause: 60, scouts: 1, scoutPause: 60, scoutsFrom: 180, answers: true, armyPace: 4, enemyPace: 0.55, repairCrew: 2,
  },
  [Difficulty.Hard]: {
    commands: 200, thinksEvery: 15, wakesUp: 3, workerPause: 0, armySpending: Infinity, mostWorkers: 60, mostBases: 9, mostProduction: 99, baseDelay: 1, techDelay: 1,
    attacksFrom: 0, attackWorth: [1300, 800], attackPause: 18, raidPause: 20, scouts: 2, scoutPause: 25, scoutsFrom: 95, answers: true, armyPace: 6, enemyPace: 0.9, repairCrew: 5,
  },
  [Difficulty.Brutal]: {
    commands: 400, thinksEvery: 15, wakesUp: 0, workerPause: 0, armySpending: Infinity, mostWorkers: 66, mostBases: 9, mostProduction: 99, baseDelay: 1, techDelay: 1,
    attacksFrom: 0, attackWorth: [1300, 900], attackPause: 12, raidPause: 10, scouts: 2, scoutPause: 25, scoutsFrom: 95, answers: true, armyPace: 6, enemyPace: 1, repairCrew: 8,
  },
};
