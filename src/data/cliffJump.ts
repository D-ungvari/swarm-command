import { FASTER, faster } from './castTimes';

/**
 * How Reapers get over cliffs, from Blizzard's own data (CBehaviorJump "ReaperJump" in BehaviorData.xml and the mover "ReaperJumpDown", which it names
 * for both directions, in MoverData.xml of the liberty mod, as extracted in github.com/SC2Mapster/SC2GameData; no later mod changes either).
 * "Normal" seconds there, seconds of a match here; distances in tiles.
 */
export const CLIFF_JUMP = {
  /** DurationPreLaunch: standing before it takes off. */
  launch: faster(0.05),
  /** DurationPostLand and DurationMoveOut: standing after it has landed. */
  land: faster(0.075 + 0.08),
  /** MinSpeed and MaxSpeed of the mover, along the arc. */
  speed: 7 * FASTER,
  /** AdaptableParabolaClearance: how far above the higher end the arc leads. */
  clearance: 1.25,
  /** The height of one cliff level in StarCraft II. */
  level: 2,
  /** InitiateRangeUp, InitiateRangeDown: how far before the edge it takes off. */
  rangeUp: 1.5,
  rangeDown: 0.5,
  /** JumpRangeMax. */
  furthest: 12,
} as const;
