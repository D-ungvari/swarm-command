import { casting, stunned } from '../ecs/casting';
import { ArmorClass } from '../constants';
import { armorLost, hatchBroodling, jammed, rooted, Zone, zoneTarget } from './SpecialistSystem';
import {
  type Area, BANELING_AREA, FORTRESS_AREA, GLAIVE_JUMP, HELLBAT_AREA, HELLION_LINE, LIBERATOR_AREA, LURKER_LINE, MINE_AREA, SIEGE_AREA, THOR_AREA, ULTRALISK_AREA,
} from '../data/areas';
import { eachInArea } from './Areas';
import { BuildingType, DEFENDER_ZONE } from '../constants';
import { hellbatMode, moveSpeed, zoneState } from '../ecs/components';
import { standReach, stowed } from './CargoSystem';
import { type World, hasComponents, entityExists } from '../ecs/world';
import {
  POSITION, HEALTH, ATTACK, BUILDING, MOVEMENT, WORKER, posX, posY, bodyRadius, buildingType, faction, hpCurrent, hpMax, loadedInto, atkDamage, atkLastTime,
  atkSplash, atkMinRange, atkFlashTimer, blowStart, blowTarget, targetEntity, commandMode, movePathIndex, setPath, unitType, slowEndTime, slowFactor, siegeMode,
  lastCombatTime, bonusDmg, bonusVsTag, armorClass, baseArmor, pendingDamage, killCount, veterancyLevel, nextAutoAcquireTime, burrowed, isAir, canTargetGround,
  canTargetAir, thorMode, blindingCloudEndTime, nextHelpCall, workerState,
} from '../ecs/components';
import { findBestTarget, hidden, leavesAlone, rankOf, scanReach, TOP_RANK } from './Targeting';
import { CALL_FOR_HELP_PERIOD, CALL_FOR_HELP_RADIUS, FLEE_RANGE, FLEES, LEASH } from '../data/targeting';
import {
  flies, flyShots, load, passOn, send, shotAir, shotAway, shotBonus, shotBonusStep, shotDamage, shotForm, shotFrom, shotFromX, shotFromY, shotIndex, shotOwner, shotSkipA,
  shotSkipB, shotStep, shotStructure, shotTarget, shotToX, shotToY, shotVersus, shotWeapon,
} from './Shots';
import { altForm, armorBonus, blowSlack, callOff, due, levelOf, volleyBonus, volleyBonusTags, volleyDamage, volleyInUse, weaponCooldown, weaponLevel, weaponRange, weaponStep, windUp } from './weapons';
import { BANELING_BUILDING_STEP } from '../data/upgrades';
import { transforming } from './Transform';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import { CommandMode, UnitType, SiegeMode, WorkerState, TILE_SIZE, MAX_ENTITIES, MINE_DAMAGE, MINE_SPLASH_DAMAGE, SLOW_DURATION, SLOW_FACTOR, activePlayerFaction, Faction, UpgradeType, veterancyEnabled } from '../constants';
import { getBonusDamage } from '../combat/damageCalc';
import { jumping } from '../ecs/jumping';
import { sendTo } from '../map/Routes';
import { closedByTank } from './SiegedGround';
import { worldToTile, type MapData } from '../map/MapData';
import { isTileVisible, sideSees } from './FogSystem';
import { type PlayerResources } from '../types';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { spatialHash } from '../ecs/SpatialHash';

/** How far a target must move before we re-path to chase it */
const CHASE_REPATH_THRESHOLD = TILE_SIZE;
const CHASE_REPATH_SQ = CHASE_REPATH_THRESHOLD * CHASE_REPATH_THRESHOLD;

const CHASE_LEASH_RANGE = LEASH * TILE_SIZE;

/** Per-entity: last known target position we pathed toward */
const chaseTargetX = new Float32Array(MAX_ENTITIES);
const chaseTargetY = new Float32Array(MAX_ENTITIES);

/** Reset per-entity combat state (for tests / game restart) */
export function resetCombatEntity(eid: number): void {
  chaseTargetX[eid] = 0;
  chaseTargetY[eid] = 0;
  nextAutoAcquireTime[eid] = 0;
}

const FLASH_DURATION = 0.12; // seconds

/** Recompute veterancy level from kill count (called after each kill) */
function updateVeterancy(eid: number): void {
  if (!veterancyEnabled) return;
  const kills = killCount[eid];
  if (kills >= 20) veterancyLevel[eid] = 3;      // Hero
  else if (kills >= 10) veterancyLevel[eid] = 2;  // Elite
  else if (kills >= 4) veterancyLevel[eid] = 1;   // Veteran
}

// ── Damage events for floating damage indicators ──
export interface DamageEvent {
  x: number;
  y: number;
  amount: number;
  time: number;
  /** Color based on victim's faction: red = Terran hit, blue-white = Zerg hit */
  color: number;
  /** True if this attack missed due to low-ground penalty */
  isMiss?: boolean;
}

export const MAX_DAMAGE_EVENTS = 64;
export const DAMAGE_EVENT_LIFETIME = 0.8; // seconds
export const damageEvents: DamageEvent[] = [];

const armorNow = (eid: number, gameTime: number, resources: Record<number, PlayerResources>): number =>
  baseArmor[eid] + armorBonus(eid, resources) - armorLost(eid, gameTime);

/** What a shot does around its target. */
function areaOf(i: number): Area | null {
  if (shotStructure[i] === BuildingType.PlanetaryFortress) return FORTRESS_AREA;
  const form = shotForm[i] === 1;
  switch (shotWeapon[i]) {
    case UnitType.SiegeTank: return form ? SIEGE_AREA : null;
    case UnitType.Baneling: return BANELING_AREA;
    case UnitType.Ultralisk: return ULTRALISK_AREA;
    case UnitType.Hellion: return form ? HELLBAT_AREA : null;
    case UnitType.Thor: return shotAir[i] === 1 && form ? THOR_AREA : null;
    case UnitType.Liberator: return form ? null : LIBERATOR_AREA;
    default: return null;
  }
}

/** Somebody loses health to a weapon: credit, the number that floats up, and the answer. `from` is 0 when the attacker is dead by now. */
function wound(world: World, from: number, owner: number, victim: number, dealt: number, map: MapData, gameTime: number, events?: SimulationEventSink): void {
  hpCurrent[victim] -= dealt;
  lastCombatTime[victim] = gameTime;
  events?.emit({ type: 'damage-indicator', damage: { x: posX[victim], y: posY[victim], amount: dealt, time: gameTime, color: faction[victim] === Faction.Terran ? 0xff4444 : 0xaaddff } });
  if (hpCurrent[victim] <= 0) {
    if (from > 0 && faction[victim] !== owner) { killCount[from]++; updateVeterancy(from); }
    for (let a = 1; a < world.nextEid; a++) {
      if (targetEntity[a] !== victim) continue;
      targetEntity[a] = -1;
      // The next one at once
      nextAutoAcquireTime[a] = 0;
      // Return to previous command mode (idle or resume attack-move)
      if (commandMode[a] === CommandMode.AttackTarget) commandMode[a] = CommandMode.Idle;
    }
  } else if (from > 0 && faction[victim] !== owner) answer(world, victim, from, map, gameTime);
}

/** Carried, stunned, jammed, changing shape or busy: no weapon to use now. */
function cannotFire(eid: number, gameTime: number): boolean {
  return stowed(eid) || stunned(eid, gameTime) || atkDamage[eid] === 0
    || siegeMode[eid] === SiegeMode.Packing || siegeMode[eid] === SiegeMode.Unpacking
    || transforming(eid)
    // A Lurker only attacks from the ground, and nobody else does
    || (unitType[eid] === UnitType.Lurker) !== (burrowed[eid] === 1)
    || jammed(eid, gameTime) || casting(eid) || jumping(eid);
}

function fireIntoZone(world: World, eid: number, dt: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const target = zoneTarget(world, eid, (other) => (hidden(other) ? -1 : rankOf(eid, other)));
  targetEntity[eid] = target || -1;
  if (blowTarget[eid] !== target) callOff(eid);
  if (target === 0) return;
  if (blowTarget[eid] === 0) {
    if (gameTime - atkLastTime[eid] < DEFENDER_ZONE.cooldown) return;
    windUp(eid, target, gameTime);
  }
  if (!due(eid, false, gameTime, dt)) return;
  blowTarget[eid] = 0;
  events?.emit({ type: 'sound', cue: 'attack-at', x: posX[eid], y: posY[eid], unitType: unitType[eid], form: true, toX: posX[target], toY: posY[target] });
  shoot(world, eid, target, DEFENDER_ZONE.damage, map, gameTime, resources, events);
}

/** Lurker spines and Hellion flames run the full length of their reach and hit everything on the way; the target itself has been hit already. */
function impale(world: World, eid: number, target: number, range: number, halfWidth: number, weapon: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const length = range + bodyRadius[eid];
  const angle = Math.atan2(posY[target] - posY[eid], posX[target] - posX[eid]);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  for (let other = 1; other < world.nextEid; other++) {
    if (other === target || faction[other] === faction[eid] || faction[other] === 0 || isAir[other] === 1 || hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
    if (!hasComponents(world, other, POSITION | HEALTH)) continue;
    const dx = posX[other] - posX[eid];
    const dy = posY[other] - posY[eid];
    const along = dx * ux + dy * uy;
    if (along < 0 || along > length + bodyRadius[other] || Math.abs(dx * uy - dy * ux) > halfWidth * TILE_SIZE + bodyRadius[other]) continue;
    const bonus = getBonusDamage(bonusDmg[eid], bonusVsTag[eid], armorClass[other]);
    const growth = bonus > 0 ? weaponLevel(eid, resources) * weaponStep(eid, false)[1] : 0;
    wound(world, eid, faction[eid], other, Math.max(0.5, atkDamage[eid] + bonus + growth + weapon - armorNow(other, gameTime, resources)), map, gameTime, events);
  }
}

/**
 * Handles target acquisition, attack execution, damage, splash, and chase logic.
 * Runs every tick after MovementSystem.
 */
export function combatSystem(world: World, dt: number, gameTime: number, map: MapData, resources: Record<number, PlayerResources> = {}, events?: SimulationEventSink): void {

  const combatBits = POSITION | HEALTH | ATTACK;

  flyShots(world, dt, gameTime, (i) => hit(world, i, map, gameTime, resources, events));

  // Counted afresh every tick: attackers die and change their minds in too many places to keep books
  pendingDamage.fill(0, 0, world.nextEid);
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (targetEntity[eid] > 0 && hpCurrent[eid] > 0 && atkDamage[eid] > 0) pendingDamage[targetEntity[eid]] += atkDamage[eid];
  }

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, combatBits)) continue;
    if (hpCurrent[eid] <= 0) continue;

    // Decrement flash timer
    if (atkFlashTimer[eid] > 0) {
      atkFlashTimer[eid] = Math.max(0, atkFlashTimer[eid] - dt);
    }

    // A Widow Mine attacks with an ability (AbilitySystem)
    if (unitType[eid] === UnitType.WidowMine) continue;
    if (cannotFire(eid, gameTime)) { callOff(eid); continue; }

    if (zoneState[eid] !== Zone.None) {
      if (zoneState[eid] === Zone.Active) fireIntoZone(world, eid, dt, map, gameTime, resources, events);
      else callOff(eid);
      continue;
    }
    // Attack-moving again does not interrupt a blow
    if (blowTarget[eid] > 0 && targetEntity[eid] < 1 && commandMode[eid] === CommandMode.AttackMove) {
      targetEntity[eid] = blowTarget[eid];
      movePathIndex[eid] = -1;
    }
    const fixed = siegeMode[eid] === SiegeMode.Sieged || loadedInto[eid] > 0 || moveSpeed[eid] === 0 || rooted(eid);

    const target = targetEntity[eid];
    const stand = standReach(eid);
    let groundRange = weaponRange(eid, false) + stand;
    let airRange = weaponRange(eid, true) + stand;

    // Blinding Cloud: ground units have range clamped to melee (0.5 tiles)
    if (blindingCloudEndTime[eid] > 0 && gameTime < blindingCloudEndTime[eid] && isAir[eid] === 0) {
      groundRange = Math.min(groundRange, 0.5 * TILE_SIZE);
      airRange = Math.min(airRange, 0.5 * TILE_SIZE);
    } else if (blindingCloudEndTime[eid] > 0 && gameTime >= blindingCloudEndTime[eid]) {
      blindingCloudEndTime[eid] = 0; // expired — clear
    }

    // --- Target validation ---
    if (target >= 1) {
      if (!entityExists(world, target) || hpCurrent[target] <= 0 || loadedInto[target] > 0 || (hidden(target) && faction[target] !== faction[eid])) {
        targetEntity[eid] = -1;
        if (commandMode[eid] === CommandMode.AttackTarget) {
          commandMode[eid] = CommandMode.Idle;
        }
      } else if (
        (isAir[target] === 1 && !canTargetAir[eid]) ||
        (isAir[target] === 0 && !canTargetGround[eid])
      ) {
        targetEntity[eid] = -1;
        if (commandMode[eid] === CommandMode.AttackTarget) {
          commandMode[eid] = CommandMode.Idle;
        }
      }
    }

    // --- A blow under way: it lands at its damage point, on the target it was meant for or not at all ---
    if (blowTarget[eid] > 0) {
      const victim = blowTarget[eid];
      const flying = isAir[victim] === 1;
      const reach = flying ? airRange : groundRange;
      if (targetEntity[eid] !== victim || atkLastTime[eid] !== blowStart[eid] || bodyGap(eid, victim) > reach + blowSlack(eid)) {
        // With the weapon ready there is no reason to wait before the next look around
        callOff(eid);
        nextAutoAcquireTime[eid] = 0;
      } else {
        if (due(eid, flying, gameTime, dt)) { blowTarget[eid] = 0; land(world, eid, victim, reach, map, gameTime, resources, events); }
        continue;
      }
    }

    // --- Auto-acquire target ---
    if (targetEntity[eid] < 1) {
      // Move mode: don't auto-acquire — just go to destination (SC2 right-click behavior)
      if (commandMode[eid] === CommandMode.Move || commandMode[eid] === CommandMode.Gather || commandMode[eid] === CommandMode.Build) {
        continue;
      }

      // Target commitment: don't retarget too frequently (0.3s cooldown)
      if (gameTime < nextAutoAcquireTime[eid]) continue;

      // Workers leave fighting to the army unless told to attack
      if (hasComponents(world, eid, WORKER) && commandMode[eid] !== CommandMode.AttackMove) continue;

      // Units holding position, or sieged, only look as far as they can shoot
      const still = commandMode[eid] === CommandMode.HoldPosition || fixed;
      const enemy = findBestTarget(world, eid, still ? groundRange : scanReach(eid, false, groundRange), still ? airRange : scanReach(eid, true, airRange));
      if (enemy > 0) {
        // The player's units can't auto-acquire targets hidden in deep fog
        // But allow targeting enemies within weapon range even if fog hasn't refreshed yet
        if (faction[eid] === activePlayerFaction && !isTileVisible(posX[enemy], posY[enemy]) && bodyGap(eid, enemy) > (isAir[enemy] === 1 ? airRange : groundRange)) {
          continue;
        }
        targetEntity[eid] = enemy;
        pendingDamage[enemy] += atkDamage[eid];
        nextAutoAcquireTime[eid] = gameTime + 0.15; // 0.15s before next auto-acquire
        movePathIndex[eid] = -1;
      } else if (commandMode[eid] === CommandMode.Idle || commandMode[eid] === CommandMode.AttackTarget) {
        continue; // No target, nothing to do
      } else {
        continue; // AttackMove with no enemy nearby — keep moving
      }
    }

    if (targetEntity[eid] >= 1 && commandMode[eid] !== CommandMode.AttackTarget && commandMode[eid] !== CommandMode.Move && gameTime >= nextAutoAcquireTime[eid]) {
      nextAutoAcquireTime[eid] = gameTime + RETHINK_SECONDS;
      const better = betterTarget(world, eid, targetEntity[eid], groundRange, airRange, fixed || commandMode[eid] === CommandMode.HoldPosition);
      if (better > 0) {
        pendingDamage[targetEntity[eid]] -= atkDamage[eid];
        pendingDamage[better] += atkDamage[eid];
        targetEntity[eid] = better;
        movePathIndex[eid] = -1;
      } else if (bodyGap(eid, targetEntity[eid]) > (isAir[targetEntity[eid]] === 1 ? airRange : groundRange) && !sideSees(world, faction[eid], targetEntity[eid], map)) {
        // It got away into the fog
        targetEntity[eid] = -1;
      }
    }

    const tgt = targetEntity[eid];
    if (tgt < 1) continue;

    const versusAir = isAir[tgt] === 1;
    const range = versusAir ? airRange : groundRange;

    // --- Range check ---
    const gap = bodyGap(eid, tgt);
    if (gap > range) {
      // Sieged tanks can't chase — drop target and let auto-acquire find in-range one
      if (fixed) {
        targetEntity[eid] = -1;
        continue;
      }
      // HoldPosition: drop target instead of chasing — stay put
      if (commandMode[eid] === CommandMode.HoldPosition) {
        targetEntity[eid] = -1;
        continue;
      }
      // AttackTarget: chase the explicit target regardless of distance until it dies.
      // AttackMove: chase up to CHASE_LEASH_RANGE then drop target and resume path.
      if (commandMode[eid] !== CommandMode.Move) {
        if (commandMode[eid] !== CommandMode.AttackTarget && gap > CHASE_LEASH_RANGE) {
          targetEntity[eid] = -1;
        } else {
          chaseTarget(eid, tgt, range, map, gameTime);
        }
      }
      continue;
    }

    // --- Minimum range check (e.g. Siege Tank in siege mode) ---
    if (atkMinRange[eid] > 0 && gap < atkMinRange[eid]) {
      targetEntity[eid] = -1;
      continue;
    }

    // --- Attack execution ---
    // Convert cooldown from ms to seconds for comparison
    const cooldownSec = weaponCooldown(eid, versusAir) / 1000;
    if (gameTime - atkLastTime[eid] < cooldownSec) {
      // Near enough: the way of a chase ends here, not in the middle of the target
      if (commandMode[eid] !== CommandMode.Move) movePathIndex[eid] = -1;
      continue;
    }

    // Stand still and swing
    movePathIndex[eid] = -1;
    windUp(eid, tgt, gameTime);
    if (due(eid, versusAir, gameTime, dt)) { blowTarget[eid] = 0; land(world, eid, tgt, range, map, gameTime, resources, events); }
  }
  burstDyingBanelings(world, map, gameTime, resources, events);
}

/** The damage point: the weapon goes off. What it hits at once is hurt now, what flies does its harm on arrival. */
function land(world: World, eid: number, tgt: number, range: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const versusAir = isAir[tgt] === 1;
  atkFlashTimer[eid] = FLASH_DURATION;
  const flying = shoot(world, eid, tgt, volleyDamage(eid, versusAir), map, gameTime, resources, events);
  events?.emit({
    // The sound of what flies comes with its impact
    type: 'sound', cue: 'attack-at', x: posX[eid], y: posY[eid], unitType: unitType[eid], structureType: buildingType[eid], toX: flying ? undefined : posX[tgt],
    toY: flying ? undefined : posY[tgt], versusAir, form: altForm(eid),
  });
  if (siegeMode[eid] === SiegeMode.Sieged || unitType[eid] === UnitType.Baneling) events?.emit({ type: 'camera-shake', amount: atkSplash[eid] * 1.5 });
  // Track combat time for Roach regen
  lastCombatTime[eid] = gameTime;

  const line = unitType[eid] === UnitType.Lurker ? LURKER_LINE : unitType[eid] === UnitType.Hellion && hellbatMode[eid] === 0 ? HELLION_LINE : 0;
  if (line > 0) impale(world, eid, tgt, range, line, weaponLevel(eid, resources) * weaponStep(eid, versusAir)[0], map, gameTime, resources, events);

  // Baneling: suicide unit — dies after attacking
  if (unitType[eid] === UnitType.Baneling) {
    hpCurrent[eid] = 0;
    burst.add(eid);
  }
}

/** Every shot of a volley: hits now, flies, or waits for its turn. Whether any of them flies. */
function shoot(world: World, eid: number, target: number, damage: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): boolean {
  const versusAir = isAir[target] === 1;
  const type = unitType[eid] as UnitType;
  const volley = volleyInUse(eid, versusAir);
  const shots = volley.shots.length;
  const [step, bonusStep] = weaponStep(eid, versusAir);
  const versus = volleyBonusTags(eid, versusAir);
  const bonus = zoneState[eid] !== Zone.None ? 0 : volleyBonus(eid, versusAir) / shots;
  const each = (damage + (veterancyEnabled ? veterancyLevel[eid] : 0)) / shots;
  for (let n = 0; n < shots; n++) {
    const i = load(world, eid, target, volley, n, gameTime);
    shotWeapon[i] = type;
    shotStructure[i] = buildingType[eid];
    shotForm[i] = altForm(eid) || thorMode[eid] !== 0 ? 1 : 0;
    shotDamage[i] = each;
    shotBonus[i] = bonus;
    shotVersus[i] = versus;
    shotStep[i] = step;
    shotBonusStep[i] = bonusStep;
    if ((shotAway[i] === 1 && !flies(i)) || !send(i, gameTime)) hit(world, i, map, gameTime, resources, events);
  }
  return volley.missile !== undefined;
}

/** Damage of a shot to somebody, against armour. The acid of a Baneling does not care about the armor of a structure. */
function damageTo(world: World, i: number, victim: number, level: number, gameTime: number, resources: Record<number, PlayerResources>): number {
  if (shotWeapon[i] === UnitType.Baneling && hasComponents(world, victim, BUILDING)) return BANELING_BUILDING_DAMAGE + level * BANELING_BUILDING_STEP;
  const bonus = getBonusDamage(shotBonus[i], shotVersus[i], armorClass[victim]);
  const vetArmor = veterancyEnabled ? veterancyLevel[victim] : 0; // 0-3 extra armor
  return Math.max(0.5, shotDamage[i] + bonus + level * (shotStep[i] + (bonus > 0 ? shotBonusStep[i] : 0)) - armorNow(victim, gameTime, resources) - vetArmor);
}

/** A shot arrives: at its target, or where that was. Upgrades and armour count as they are now. */
function hit(world: World, i: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const from = shotFrom[i];
  const target = shotTarget[i];
  const owner = shotOwner[i];
  const type = shotWeapon[i];
  const x = shotToX[i];
  const y = shotToY[i];
  if (flies(i) && (target > 0 || areaOf(i) || type === UnitType.WidowMine)) {
    events?.emit({ type: 'sound', cue: 'hit-at', x, y, unitType: type, structureType: shotStructure[i], versusAir: shotAir[i] === 1, form: shotForm[i] === 1 });
  }
  if (type === UnitType.WidowMine) { sentinel(world, from, owner, target, x, y, map, gameTime, events); return; }

  const level = levelOf(type, owner, resources);
  if (type === UnitType.Mutalisk) {
    // Each jump does a third of the hit before, upgrades included
    if (target > 0) wound(world, from, owner, target, Math.max(0.5, (shotDamage[i] + level * shotStep[i]) / 3 ** shotIndex[i] - armorNow(target, gameTime, resources)), map, gameTime, events);
    if (shotIndex[i] < 2) bounce(world, i, x, y, gameTime);
    return;
  }
  if (target > 0) {
    // Marauder: Concussive Shells — slow the target (requires research; massive units shrug it off)
    if (type === UnitType.Marauder && (armorClass[target] & ArmorClass.Massive) === 0 && resources[owner]?.upgrades[UpgradeType.ConcussiveShells]) {
      slowEndTime[target] = gameTime + SLOW_DURATION;
      slowFactor[target] = SLOW_FACTOR;
    }
    wound(world, from, owner, target, damageTo(world, i, target, level, gameTime, resources), map, gameTime, events);
  }
  if (type === UnitType.BroodLord) hatchBroodling(world, owner, x, y, Math.atan2(shotFromY[i] - y, shotFromX[i] - x), shotIndex[i] === 0 ? -1 : 1, target, gameTime);

  const area = areaOf(i);
  if (!area) return;
  // Banelings burst where they are, and the flames of a Hellbat start at its own body; everything else spreads from the target
  const self = area === BANELING_AREA || area === HELLBAT_AREA;
  eachInArea(world, area, owner, self ? posX[from] : x, self ? posY[from] : y, map, (other, share) => {
    if (other !== from) wound(world, from, owner, other, Math.max(0.5, damageTo(world, i, other, level, gameTime, resources) * share), map, gameTime, events);
  }, target, Math.atan2(y - shotFromY[i], x - shotFromX[i]), area === HELLBAT_AREA ? bodyRadius[from] : 0);
}

/** The glaive jumps on: threats first, then by priority, then the nearest, and to nobody twice (GlaiveWurm's TargetSorts). */
function bounce(world: World, i: number, x: number, y: number, gameTime: number): void {
  const reach = GLAIVE_JUMP * TILE_SIZE;
  const last = shotTarget[i];
  let next = 0;
  let nearest = Infinity;
  let best = -1;
  spatialHash.ensureBuilt(world);
  for (const other of spatialHash.queryRadius(x, y, reach + 3 * TILE_SIZE)) {
    if (other === last || other === shotSkipA[i] || other === shotSkipB[i] || faction[other] === shotOwner[i] || faction[other] === 0 || hpCurrent[other] <= 0
      || loadedInto[other] > 0 || hidden(other) || !hasComponents(world, other, POSITION | HEALTH)) continue;
    const gap = gapToPoint(other, x, y);
    const rank = shotFrom[i] > 0 ? rankOf(shotFrom[i], other) : 0;
    if (gap <= reach && (rank > best || (rank === best && gap < nearest))) { best = rank; nearest = gap; next = other; }
  }
  if (next === 0) return;
  const jump = passOn(world, i, next, x, y, gameTime);
  shotSkipA[jump] = shotSkipB[i];
  shotSkipB[jump] = last;
  send(jump, gameTime);
}

/** The Sentinel Missile of a Widow Mine, which no armour stops: its target, and everyone near it, friends too, except the owner's other mines. */
function sentinel(world: World, from: number, owner: number, target: number, x: number, y: number, map: MapData, gameTime: number, events?: SimulationEventSink): void {
  if (target > 0) wound(world, from, owner, target, MINE_DAMAGE, map, gameTime, events);
  eachInArea(world, MINE_AREA, owner, x, y, undefined, (other) => {
    if (unitType[other] !== UnitType.WidowMine || faction[other] !== owner) wound(world, from, owner, other, MINE_SPLASH_DAMAGE, map, gameTime, events);
  }, target);
  events?.emit({ type: 'camera-shake', amount: 4 });
}

/** Pause between two looks around for something more worth shooting at. */
const RETHINK_SECONDS = 0.25;

/**
 * A target that was picked automatically is only kept while nothing better turns up: a higher rank anywhere it looks, or the
 * same rank within reach while this one has to be chased.
 */
function betterTarget(world: World, eid: number, target: number, groundRange: number, airRange: number, still: boolean): number {
  const reach = (other: number): boolean => bodyGap(eid, other) <= (isAir[other] === 1 ? airRange : groundRange);
  const rank = rankOf(eid, target);
  if (rank === TOP_RANK && reach(target)) return 0;
  const other = findBestTarget(world, eid, still ? groundRange : scanReach(eid, false, groundRange), still ? airRange : scanReach(eid, true, airRange));
  if (other === 0 || other === target) return 0;
  const gain = rankOf(eid, other) - rank;
  return gain > 0 || (gain === 0 && !reach(target) && reach(other)) ? other : 0;
}

/** Free to answer an attack: only somebody without orders is. Everyone on the way keeps to the enemies within its scan. */
const free = (world: World, eid: number): boolean => commandMode[eid] === CommandMode.Idle && targetEntity[eid] < 1 && hpCurrent[eid] > 0 && loadedInto[eid] === 0
  && moveSpeed[eid] > 0 && siegeMode[eid] === SiegeMode.Mobile && burrowed[eid] === 0 && !rooted(eid) && !casting(eid) && hasComponents(world, eid, MOVEMENT);

/** What an enemy hit sets off: the victim turns on the attacker or runs from it, and friends nearby come to help. */
function answer(world: World, victim: number, attacker: number, map: MapData, gameTime: number): void {
  if (free(world, victim) && workerState[victim] === WorkerState.Idle) {
    if (!FLEES.has(unitType[victim])) turnOn(world, victim, attacker, map);
    else flee(victim, attacker, map);
  }
  if (gameTime < nextHelpCall[victim]) return;
  nextHelpCall[victim] = gameTime + CALL_FOR_HELP_PERIOD;
  const radius = CALL_FOR_HELP_RADIUS * TILE_SIZE;
  for (const ally of spatialHash.queryRadius(posX[victim], posY[victim], radius)) {
    if (faction[ally] !== faction[victim] || FLEES.has(unitType[ally]) || !free(world, ally)) continue;
    if (Math.hypot(posX[ally] - posX[victim], posY[ally] - posY[victim]) <= radius && bodyGap(ally, attacker) <= CHASE_LEASH_RANGE) turnOn(world, ally, attacker, map);
  }
}

/** Return fire, even at one beyond its own scan, as long as somebody sees it. */
function turnOn(world: World, eid: number, attacker: number, map: MapData): void {
  if (atkDamage[eid] <= 0 || leavesAlone(eid, attacker) || !hasComponents(world, eid, ATTACK) || !sideSees(world, faction[eid], attacker, map) || unitType[eid] === UnitType.WidowMine || unitType[eid] === UnitType.Lurker) return;
  if ((isAir[attacker] === 1 ? canTargetAir[eid] : canTargetGround[eid]) === 1) targetEntity[eid] = attacker;
}

function flee(eid: number, attacker: number, map: MapData): void {
  const away = Math.atan2(posY[eid] - posY[attacker], posX[eid] - posX[attacker]);
  const inside = (value: number, tiles: number): number => Math.max(TILE_SIZE, Math.min((tiles - 1) * TILE_SIZE, value));
  if (sendTo(eid, inside(posX[eid] + Math.cos(away) * FLEE_RANGE * TILE_SIZE, map.cols), inside(posY[eid] + Math.sin(away) * FLEE_RANGE * TILE_SIZE, map.rows), map)) {
    commandMode[eid] = CommandMode.Move;
  }
}

const BANELING_BUILDING_DAMAGE = 80;
/** Banelings that already went off by attacking this tick. */
const burst = new Set<number>();

/** A baneling shot down still bursts over whatever stands next to it. */
function burstDyingBanelings(world: World, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Baneling || hpCurrent[eid] > 0 || hpMax[eid] <= 0 || burst.has(eid)
      || !hasComponents(world, eid, POSITION | HEALTH)) continue;
    burst.add(eid);
    spill(world, eid, map, gameTime, resources, events);
  }
  burst.clear();
}

/** A Baneling goes off where it is, on command. */
export function explode(world: World, eid: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  if (unitType[eid] !== UnitType.Baneling || hpCurrent[eid] <= 0) return;
  hpCurrent[eid] = 0;
  spill(world, eid, map, gameTime, resources, events);
}

/** The acid of a Baneling over whatever stands next to it. */
function spill(world: World, eid: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const level = weaponLevel(eid, resources);
  eachInArea(world, BANELING_AREA, faction[eid], posX[eid], posY[eid], map, (other) => {
    const wall = hasComponents(world, other, BUILDING);
    const base = wall ? BANELING_BUILDING_DAMAGE + level * BANELING_BUILDING_STEP
      : atkDamage[eid] + getBonusDamage(bonusDmg[eid], bonusVsTag[eid], armorClass[other]) + level * weaponStep(eid, false)[0];
    hpCurrent[other] -= Math.max(0.5, base - (wall ? 0 : armorNow(other, gameTime, resources)));
    lastCombatTime[other] = gameTime;
    if (hpCurrent[other] <= 0) killCount[eid]++;
    events?.emit({ type: 'damage-indicator', damage: { x: posX[other], y: posY[other], amount: base, time: gameTime, color: 0xff4444 } });
  });
}

/** Paths lead from tile to tile, which can end just short of a target; the last bit goes straight at it. */
function stepIntoReach(eid: number, tgt: number, range: number, map: MapData): boolean {
  const short = bodyGap(eid, tgt) - range;
  if (short > TILE_SIZE) return false;
  const half = buildingType[tgt] > 0 ? bodyRadius[tgt] : 0;
  const dx = Math.max(posX[tgt] - half, Math.min(posX[tgt] + half, posX[eid])) - posX[eid];
  const dy = Math.max(posY[tgt] - half, Math.min(posY[tgt] + half, posY[eid])) - posY[eid];
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return false;
  const step = Math.min(distance, short + TILE_SIZE * 0.35);
  const x = posX[eid] + (dx / distance) * step;
  const y = posY[eid] + (dy / distance) * step;
  const tile = worldToTile(x, y);
  if (map.walkable[tile.row * map.cols + tile.col] !== 1 && !closedByTank(map, tile.row * map.cols + tile.col)) return false;
  setPath(eid, [[x, y]]);
  return true;
}

function chaseTarget(eid: number, tgt: number, range: number, map: MapData, gameTime: number): void {
  // Air units fly in a straight line — no A* needed
  // Offset based on eid to prevent stacking on the same pixel
  if (isAir[eid]) {
    const angle = ((eid * 2654435769) & 0xffff) / 0xffff * Math.PI * 2; // hash-based spread
    const spread = 8 + (eid % 5) * 4; // 8-24px offset
    const destX = posX[tgt] + Math.cos(angle) * spread;
    const destY = posY[tgt] + Math.sin(angle) * spread;
    setPath(eid, [[destX, destY]]);
    chaseTargetX[eid] = posX[tgt];
    chaseTargetY[eid] = posY[tgt];
    return;
  }

  // Stagger re-path for large armies: only re-path every 4 ticks per unit
  if ((Math.floor(gameTime * 60) % 4) !== (eid % 4)) return;

  const tx = posX[tgt];
  const ty = posY[tgt];

  // Only re-path if target moved significantly
  const cdx = tx - chaseTargetX[eid];
  const cdy = ty - chaseTargetY[eid];
  if (movePathIndex[eid] >= 0 && cdx * cdx + cdy * cdy < CHASE_REPATH_SQ) {
    return; // Still pathing toward recent position
  }

  chaseTargetX[eid] = tx;
  chaseTargetY[eid] = ty;

  if (stepIntoReach(eid, tgt, range, map)) return;
  sendTo(eid, tx, ty, map);
}

