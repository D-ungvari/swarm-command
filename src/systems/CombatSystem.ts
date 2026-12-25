import { casting, stunned } from '../ecs/casting';
import { ArmorClass } from '../constants';
import { armorLost, flingBroodlings, jammed, rooted, Zone, zoneTarget } from './SpecialistSystem';
import {
  type Area, BANELING_AREA, FORTRESS_AREA, GLAIVE_JUMP, HELLBAT_AREA, HELLION_LINE, LIBERATOR_AREA, LURKER_LINE, SIEGE_AREA, THOR_AREA, ULTRALISK_AREA,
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
import { findBestTarget, hidden, rankOf, scanReach, TOP_RANK } from './Targeting';
import { CALL_FOR_HELP_PERIOD, CALL_FOR_HELP_RADIUS, FLEE_RANGE, FLEES, LEASH } from '../data/targeting';
import { altForm, armorBonus, blowSlack, callOff, due, volleyBonus, volleyBonusTags, volleyDamage, volleyShots, weaponCooldown, weaponLevel, weaponRange, weaponStep, windUp } from './weapons';
import { BANELING_BUILDING_STEP } from '../data/upgrades';
import { transforming } from './Transform';
import { bodyGap, gapToPoint } from '../ecs/bodies';
import { CommandMode, UnitType, SiegeMode, WorkerState, TILE_SIZE, MAX_ENTITIES, SLOW_DURATION, SLOW_FACTOR, activePlayerFaction, Faction, UpgradeType, veterancyEnabled } from '../constants';
import { getBonusDamage } from '../combat/damageCalc';
import { jumping } from '../ecs/jumping';
import { sendTo } from '../map/Routes';
import { closedByTank } from './SiegedGround';
import { worldToTile, type MapData } from '../map/MapData';
import { isTileVisible, sideSees } from './FogSystem';
import { type PlayerResources } from '../types';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { spatialHash } from '../ecs/SpatialHash';

const PROJECTILE_SPEEDS: Partial<Record<UnitType, number>> = {
  [UnitType.Marine]: 700,
  [UnitType.Marauder]: 500,
  [UnitType.SiegeTank]: 350,
  [UnitType.SCV]: 600,
  [UnitType.Zergling]: 0,    // melee — no projectile
  [UnitType.Baneling]: 0,    // contact — no projectile
  [UnitType.Hydralisk]: 550,
  [UnitType.Roach]: 450,
  [UnitType.Drone]: 400,
  [UnitType.Mutalisk]: 600,
  [UnitType.Ghost]: 650,
  [UnitType.Hellion]: 550,
  [UnitType.Reaper]: 700,
  [UnitType.Viking]: 500,
  [UnitType.Cyclone]: 600,
  [UnitType.Thor]: 300,
  [UnitType.Battlecruiser]: 400,
  [UnitType.WidowMine]: 0, // no visual projectile (it's a mine)
};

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

/** What the weapon that it uses now does around its target. */
function areaOf(eid: number, versusAir: boolean): Area | null {
  if (buildingType[eid] === BuildingType.PlanetaryFortress) return FORTRESS_AREA;
  switch (unitType[eid]) {
    case UnitType.SiegeTank: return siegeMode[eid] === SiegeMode.Sieged ? SIEGE_AREA : null;
    case UnitType.Baneling: return BANELING_AREA;
    case UnitType.Ultralisk: return ULTRALISK_AREA;
    case UnitType.Hellion: return hellbatMode[eid] === 1 ? HELLBAT_AREA : null;
    case UnitType.Thor: return versusAir && thorMode[eid] !== 0 ? THOR_AREA : null;
    case UnitType.Liberator: return versusAir ? LIBERATOR_AREA : null;
    default: return null;
  }
}

/** A plain secondary hit: damage and bonus against armour, with upgrades, credit and the damage number. */
function strike(world: World, eid: number, victim: number, damage: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const dealt = Math.max(0.5, damage - armorNow(victim, gameTime, resources));
  hpCurrent[victim] -= dealt;
  lastCombatTime[victim] = lastCombatTime[eid] = gameTime;
  events?.emit({ type: 'damage-indicator', damage: { x: posX[victim], y: posY[victim], amount: dealt, time: gameTime, color: faction[victim] === Faction.Terran ? 0xff4444 : 0xaaddff } });
  if (hpCurrent[victim] <= 0) { killCount[eid]++; updateVeterancy(eid); }
  else answer(world, victim, eid, map, gameTime);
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
  strike(world, eid, target, DEFENDER_ZONE.damage + weaponStep(eid, false)[0] * weaponLevel(eid, resources), map, gameTime, resources, events);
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
    strike(world, eid, other, atkDamage[eid] + bonus + growth + weapon, map, gameTime, resources, events);
  }
}

/**
 * Handles target acquisition, attack execution, damage, splash, and chase logic.
 * Runs every tick after MovementSystem.
 */
export function combatSystem(world: World, dt: number, gameTime: number, map: MapData, resources: Record<number, PlayerResources> = {}, events?: SimulationEventSink): void {

  const combatBits = POSITION | HEALTH | ATTACK;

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

/** The damage point: shot, sound, damage, splash and credit all happen now. */
function land(world: World, eid: number, tgt: number, range: number, map: MapData, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const versusAir = isAir[tgt] === 1;
  atkFlashTimer[eid] = FLASH_DURATION;
  events?.emit({
    type: 'sound', cue: 'attack-at', x: posX[eid], y: posY[eid], unitType: unitType[eid], structureType: buildingType[eid], toX: posX[tgt], toY: posY[tgt], versusAir,
    form: altForm(eid),
  });

  if (siegeMode[eid] === SiegeMode.Sieged || unitType[eid] === UnitType.Baneling) {
    events?.emit({ type: 'camera-shake', amount: atkSplash[eid] * 1.5 });
  }

  // Emit projectile visual (cosmetic only — damage already applied below)
  const projSpeed = PROJECTILE_SPEEDS[unitType[eid] as UnitType] ?? 500;
  if (projSpeed > 0) {
    events?.emit({ type: 'projectile',
      fromX: posX[eid], fromY: posY[eid],
      toX: posX[tgt], toY: posY[tgt],
      unitType: unitType[eid],
      speed: projSpeed,
      time: gameTime,
      attacker: eid,
    });
  }

  // Compute actual damage with SC2 bonus-damage model and armor reduction
  // Multi-hit: armor applies per-hit (Reaper 4×2, Queen ground 4×2, Thor Javelin 6×4)
  const hits = volleyShots(eid, versusAir);
  const acid = unitType[eid] === UnitType.Baneling && hasComponents(world, tgt, BUILDING);
  const baseDmg = acid ? BANELING_BUILDING_DAMAGE : volleyDamage(eid, versusAir);
  const bonus = getBonusDamage(volleyBonus(eid, versusAir), volleyBonusTags(eid, versusAir), armorClass[tgt]);
  const level = weaponLevel(eid, resources);
  const [step, bonusStep] = weaponStep(eid, versusAir);
  const vetBonus = veterancyEnabled ? veterancyLevel[eid] : 0; // 0-3 extra damage
  const vetArmor = veterancyEnabled ? veterancyLevel[tgt] : 0; // 0-3 extra armor
  // The acid of a Baneling does not care about the armor of a structure
  const totalArmor = acid ? 0 : armorNow(tgt, gameTime, resources) + vetArmor;
  // Multi-hit: split damage evenly, apply armor per hit
  const perHitDmg = baseDmg / hits;
  const perHitBonus = bonus / hits;
  const perHitWeapon = level * (acid ? BANELING_BUILDING_STEP : step);
  const perHitGrowth = bonus > 0 ? level * bonusStep : 0;
  const perHitVet = vetBonus / hits;
  let rawDmg = 0;
  for (let h = 0; h < hits; h++) {
    rawDmg += Math.max(0.5, (perHitDmg + perHitBonus + perHitGrowth + perHitWeapon + perHitVet) - totalArmor);
  }

  // Apply damage
  hpCurrent[tgt] -= rawDmg;


  // Push damage event for floating indicator
  // Color based on victim faction: red if Terran got hit, blue-white if Zerg got hit
  const victimFac = faction[tgt] as Faction;
  const dmgColor = victimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
  events?.emit({ type: 'damage-indicator', damage: {
    x: posX[tgt], y: posY[tgt], amount: rawDmg, time: gameTime, color: dmgColor,
  } });

  if (hpCurrent[tgt] <= 0) {
    killCount[eid]++;
    updateVeterancy(eid);
    for (let a = 1; a < world.nextEid; a++) {
      if (targetEntity[a] === tgt) {
        targetEntity[a] = -1;
        // Return to previous command mode (idle or resume attack-move)
        if (commandMode[a] === CommandMode.AttackTarget) {
          commandMode[a] = CommandMode.Idle;
        }
      }
    }
  }

  // Mutalisk glaive bounce: two more targets, each for a third of the hit before, upgrades included
  if (unitType[eid] === UnitType.Mutalisk) {
    const bounceRange = GLAIVE_JUMP * TILE_SIZE;
    let lastX = posX[tgt];
    let lastY = posY[tgt];
    let thrown = perHitDmg + perHitWeapon;
    const bounced = new Set([eid, tgt]);

    spatialHash.ensureBuilt(world);
    const myFac = faction[eid];

    for (let bounce = 0; bounce < 2; bounce++) {
      thrown /= 3;
      // Threats first, then by priority, then the nearest, and nobody twice (GlaiveWurm's TargetSorts)
      let nearestEid = 0;
      let nearestDist = Infinity;
      let bestRank = -1;
      const bounceCandidates = spatialHash.queryRadius(lastX, lastY, bounceRange + 3 * TILE_SIZE);
      for (const other of bounceCandidates) {
        if (bounced.has(other)) continue;
        if (!hasComponents(world, other, POSITION | HEALTH)) continue;
        if (faction[other] === myFac || faction[other] === 0) continue;
        if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
        if (hidden(other)) continue;
        const gap = gapToPoint(other, lastX, lastY);
        const rank = rankOf(eid, other);
        if (gap <= bounceRange && (rank > bestRank || (rank === bestRank && gap < nearestDist))) {
          bestRank = rank;
          nearestDist = gap;
          nearestEid = other;
        }
      }
      if (nearestEid === 0) break;

      // Emit bounce projectile from previous bounce position
      events?.emit({ type: 'projectile',
        fromX: lastX, fromY: lastY,
        toX: posX[nearestEid], toY: posY[nearestEid],
        unitType: UnitType.Mutalisk,
        speed: 600,
        time: gameTime,
      });

      const bounceDmg = Math.max(0.5, thrown - armorNow(nearestEid, gameTime, resources));
      hpCurrent[nearestEid] -= bounceDmg;
      bounced.add(nearestEid);
      lastX = posX[nearestEid];
      lastY = posY[nearestEid];
      lastCombatTime[nearestEid] = gameTime;

      // Floating damage indicator for bounce hit
      const bounceVicFac = faction[nearestEid] as Faction;
      const bounceColor = bounceVicFac === Faction.Terran ? 0xff4444 : 0xaaddff;
      events?.emit({ type: 'damage-indicator', damage: {
        x: posX[nearestEid], y: posY[nearestEid], amount: bounceDmg, time: gameTime, color: bounceColor,
      } });

      if (hpCurrent[nearestEid] <= 0) {
        killCount[eid]++;
        updateVeterancy(eid);
      }
    }
  }

  answer(world, tgt, eid, map, gameTime);

  // Track combat time for Roach regen
  lastCombatTime[eid] = gameTime;
  lastCombatTime[tgt] = gameTime;

  // Marauder: Concussive Shells — slow the target (requires research; massive units shrug it off)
  if (unitType[eid] === UnitType.Marauder && (armorClass[tgt] & ArmorClass.Massive) === 0) {
    const fac = faction[eid];
    if (resources[fac]?.upgrades[UpgradeType.ConcussiveShells]) {
      slowEndTime[tgt] = gameTime + SLOW_DURATION;
      slowFactor[tgt] = SLOW_FACTOR;
    }
  }

  if (unitType[eid] === UnitType.BroodLord) flingBroodlings(world, eid, tgt, gameTime);
  const line = unitType[eid] === UnitType.Lurker ? LURKER_LINE : unitType[eid] === UnitType.Hellion && hellbatMode[eid] === 0 ? HELLION_LINE : 0;
  if (line > 0) impale(world, eid, tgt, range, line, perHitWeapon, map, gameTime, resources, events);
  const area = areaOf(eid, versusAir);
  if (area) {
    // Banelings burst where they are, and the flames of a Hellbat start at its own body; everything else spreads from the target
    const self = area === BANELING_AREA || area === HELLBAT_AREA;
    const [x, y] = self ? [posX[eid], posY[eid]] : [posX[tgt], posY[tgt]];
    eachInArea(world, area, faction[eid], x, y, map, (other, share) => {
      if (other === eid) return;
      const wall = area === BANELING_AREA && hasComponents(world, other, BUILDING);
      const extra = getBonusDamage(volleyBonus(eid, versusAir), volleyBonusTags(eid, versusAir), armorClass[other]);
      const armor = wall ? 0 : armorNow(other, gameTime, resources);
      const each = (wall ? BANELING_BUILDING_DAMAGE : perHitDmg + extra / hits + (extra > 0 ? level * bonusStep : 0)) + level * (wall ? BANELING_BUILDING_STEP : step);
      const dealt = Math.max(0.5, hits * Math.max(0.5, each - armor) * share);
      hpCurrent[other] -= dealt;
      lastCombatTime[other] = gameTime;
      events?.emit({ type: 'damage-indicator', damage: {
        x: posX[other], y: posY[other], amount: Math.round(dealt), time: gameTime, color: faction[other] === Faction.Terran ? 0xff4444 : 0xaaddff,
      } });
      if (faction[other] === faction[eid]) return;
      if (hpCurrent[other] <= 0) { killCount[eid]++; updateVeterancy(eid); }
      else answer(world, other, eid, map, gameTime);
    }, tgt, Math.atan2(posY[tgt] - posY[eid], posX[tgt] - posX[eid]), area === HELLBAT_AREA ? bodyRadius[eid] : 0);
  }

  // Baneling: suicide unit — dies after attacking
  if (unitType[eid] === UnitType.Baneling) {
    hpCurrent[eid] = 0;
    burst.add(eid);
  }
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
  if (atkDamage[eid] <= 0 || !hasComponents(world, eid, ATTACK) || !sideSees(world, faction[eid], attacker, map) || unitType[eid] === UnitType.WidowMine || unitType[eid] === UnitType.Lurker) return;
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
  burst.clear();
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

