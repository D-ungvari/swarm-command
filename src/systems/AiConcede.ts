/** What a computer player knows about its chances. Worth is money, as in `fightingWorth`. */
export interface Outlook {
  /** Town halls standing, going up or in the air. */
  halls: number;
  /** Most town halls it ever had. */
  mostHalls: number;
  /** Workers, or the money for the first one at a town hall. */
  canWork: boolean;
  /** A worker and the money for another town hall. */
  canRebuild: boolean;
  /** A building, the money and the room for at least one more soldier. */
  canTrain: boolean;
  /** Soldiers and armed structures it still has, with those in training. */
  own: number;
  /** Money in the bank. */
  bank: number;
  /** Enemy soldiers that it has seen lately. */
  enemy: number;
}

/** An enemy army of this size, seen with one's own eyes, wins the match against next to nothing. */
const OVERWHELMING = 2500;

/**
 * Whether a person would type "gg" now. A computer that could still win never does: if the enemy has not
 * shown an army that beats the rest of it, it plays on, even without a base.
 */
export function isLost({ halls, mostHalls, canWork, canRebuild, canTrain, own, bank, enemy }: Outlook): boolean {
  // Nothing that fights, and no way to get it
  if (own <= 0 && !canTrain && !canRebuild && (halls === 0 || !canWork)) return true;
  // No base and none to come
  if (halls === 0 && !canRebuild) return enemy > 0 && own + (canTrain ? bank : 0) < enemy * 0.35;
  // Down to the last base with a whole army in it: little of the money becomes soldiers in time, and none without a building for them
  return enemy >= OVERWHELMING && halls <= 1 && mostHalls > 1 && own + (canTrain ? bank : 0) * 0.25 < enemy * 0.1;
}
