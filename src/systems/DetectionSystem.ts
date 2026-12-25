import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, HEALTH,
  posX, posY, faction, hpCurrent,
  cloaked, burrowed, revealed,
  isDetector, detectionRange, atkLastTime, blowTarget, unitType, fungalEnd, empRevealEnd, shownUntil, shownByAttack,
} from '../ecs/components';
import { MINE_COOLDOWN, SCAN_RADIUS, TILE_SIZE, UnitType } from '../constants';
import { Trait } from '../data/upgrades';
import { hasTrait } from './UnitTraits';
import { activeScans } from './OrbitalSystem';

/**
 * Each tick: clear all revealed flags, then for each detector entity,
 * reveal cloaked/burrowed enemies within detection range.
 */
export function detectionSystem(world: World, gameTime = 0): void {
  const bits = POSITION | HEALTH;

  // Phase 1: clear all revealed flags
  for (let eid = 1; eid < world.nextEid; eid++) {
    // Patch 5.0.13: a Widow Mine that reloads lies in the open until Drilling Claws are done
    revealed[eid] = unitType[eid] === UnitType.WidowMine && burrowed[eid] === 1 && blowTarget[eid] === 0 && atkLastTime[eid] > 0
      && gameTime - atkLastTime[eid] < MINE_COOLDOWN && !hasTrait(eid, Trait.DrillingClaws) ? 1 : 0;
  }

  for (let eid = 1; eid < world.nextEid; eid++) shownByAttack[eid] = shownUntil[eid] > gameTime ? 1 : 0;

  // Fungal Growth shows up whoever it holds
  for (let eid = 1; eid < world.nextEid; eid++) if (fungalEnd[eid] > gameTime) revealed[eid] = 1;
  // EMP does the same to the cloaked, but does not reach into the ground
  for (let eid = 1; eid < world.nextEid; eid++) if (empRevealEnd[eid] > gameTime && burrowed[eid] === 0) revealed[eid] = 1;

  const scans = activeScans(world);
  if (scans.length > 0) {
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (cloaked[eid] === 0 && burrowed[eid] === 0) continue;
      if (scans.some((scan) => scan.faction !== faction[eid] && (posX[eid] - scan.x) ** 2 + (posY[eid] - scan.y) ** 2 <= (SCAN_RADIUS * TILE_SIZE) ** 2)) revealed[eid] = 1;
    }
  }

  // Phase 2: for each detector, reveal nearby cloaked/burrowed enemies
  for (let det = 1; det < world.nextEid; det++) {
    if (isDetector[det] !== 1) continue;
    if (!hasComponents(world, det, POSITION)) continue;
    if (hpCurrent[det] <= 0) continue;

    const dx0 = posX[det];
    const dy0 = posY[det];
    const range = detectionRange[det];
    const rangeSq = range * range;
    const detFac = faction[det];

    for (let eid = 1; eid < world.nextEid; eid++) {
      if (eid === det) continue;
      if (!hasComponents(world, eid, bits)) continue;
      if (faction[eid] === detFac || faction[eid] === 0) continue;
      if (hpCurrent[eid] <= 0) continue;
      if (cloaked[eid] === 0 && burrowed[eid] === 0) continue;

      const ddx = posX[eid] - dx0;
      const ddy = posY[eid] - dy0;
      if (ddx * ddx + ddy * ddy <= rangeSq) {
        revealed[eid] = 1;
      }
    }
  }
}
