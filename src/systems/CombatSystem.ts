import { ArmorClass } from '../constants';
import { armorLost, flingBroodlings, jammed, rooted, Zone, zoneTarget } from './SpecialistSystem';
import { HELLION_FLAME_WIDTH, DEFENDER_ZONE, LURKER_SPINE_WIDTH } from '../constants';
import { cloaked, hellbatMode, moveSpeed, revealed, zoneState } from '../ecs/components';
import { garrisonReach, stowed } from './CargoSystem';
import { type World, hasComponents, entityExists } from '../ecs/world';
import {
  POSITION, HEALTH, ATTACK, BUILDING, MOVEMENT, WORKER,
  posX, posY, bodyRadius, buildingType, faction, hpCurrent, hpMax, loadedInto,
  atkDamage, atkCooldown, atkLastTime, atkSplash, atkMinRange, atkFlashTimer, blowStart, blowTarget,
  targetEntity, commandMode,
  movePathIndex, setPath,
  unitType,
  slowEndTime, slowFactor, siegeMode, lastCombatTime,
  snipeEnd, bonusDmg, bonusVsTag, armorClass, baseArmor, pendingDamage, killCount, veterancyLevel, nextAutoAcquireTime,
  burrowed,
  isAir, canTargetGround, canTargetAir,
  thorMode,
  blindingCloudEndTime,
  neuralStunEndTime,
} from '../ecs/components';
import { findBestTarget } from '../ecs/queries';
import { altForm, blowSlack, bonusStep, callOff, due, volleyBonus, volleyBonusTags, volleyDamage, volleyShots, weaponCooldown, weaponRange, windUp } from './weapons';
import { bodyGap } from '../ecs/bodies';
import { CommandMode, UnitType, SiegeMode, TILE_SIZE, MAX_ENTITIES, SLOW_DURATION, SLOW_FACTOR, activePlayerFaction, Faction, UpgradeType, veterancyEnabled } from '../constants';
import { getBonusDamage } from '../combat/damageCalc';
import { sendTo } from '../map/Routes';
import { closedByTank } from './SiegedGround';
import { worldToTile, type MapData } from '../map/MapData';
import { isTileVisible } from './FogSystem';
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

/** Attack-move units stop chasing after this distance (SC2 ~12 tiles) */
const CHASE_LEASH_RANGE = 12 * TILE_SIZE;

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

/** Units on the shared vehicle and ship upgrades. */
const VEHICLES = new Set<number>([
  UnitType.SiegeTank, UnitType.Hellion, UnitType.WidowMine, UnitType.Cyclone, UnitType.Thor, UnitType.Battlecruiser, UnitType.Viking,
  UnitType.Banshee, UnitType.Liberator, UnitType.Medivac, UnitType.Raven,
]);

/** Returns the weapon upgrade bonus for an attacker based on faction and unit type. */
function getWeaponBonus(resources: Record<number, PlayerResources>, attackerFaction: number, uType: UnitType): number {
  const upgrades = resources[attackerFaction]?.upgrades;
  if (!upgrades) return 0;
  if (attackerFaction === Faction.Terran) {
    if (VEHICLES.has(uType)) return upgrades[UpgradeType.VehicleWeapons];
    return upgrades[UpgradeType.InfantryWeapons]; // Marine, Marauder, Ghost, Reaper, SCV
  }
  // Zerg
  if (uType === UnitType.Zergling || uType === UnitType.Baneling || uType === UnitType.Ultralisk || uType === UnitType.Broodling) return upgrades[UpgradeType.ZergMelee];
  return upgrades[UpgradeType.ZergRanged]; // Hydralisk, Roach, Drone
}

/** Returns the armor upgrade bonus for a defender based on faction and unit type. */
function getArmorBonus(resources: Record<number, PlayerResources>, defenderFaction: number, uType?: UnitType): number {
  const upgrades = resources[defenderFaction]?.upgrades;
  if (!upgrades) return 0;
  if (defenderFaction === Faction.Terran) {
    if (uType !== undefined && VEHICLES.has(uType)) return upgrades[UpgradeType.VehicleArmor];
    return upgrades[UpgradeType.InfantryArmor];
  }
  return upgrades[UpgradeType.ZergCarapace]; // all Zerg units
}

/** A plain secondary hit: damage and bonus against armour, with upgrades, credit and the damage number. */
function strike(world: World, eid: number, victim: number, damage: number, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const armor = baseArmor[victim] + getArmorBonus(resources, faction[victim], unitType[victim] as UnitType) - armorLost(victim, gameTime);
  const dealt = Math.max(0.5, damage - armor);
  hpCurrent[victim] -= dealt;
  lastCombatTime[victim] = lastCombatTime[eid] = gameTime;
  events?.emit({ type: 'damage-indicator', damage: { x: posX[victim], y: posY[victim], amount: dealt, time: gameTime, color: faction[victim] === Faction.Terran ? 0xff4444 : 0xaaddff } });
  if (hpCurrent[victim] <= 0) { killCount[eid]++; updateVeterancy(eid); }
  else if (gameTime >= nextHelpCall[victim]) { nextHelpCall[victim] = gameTime + 0.5; callForHelp(world, victim, eid); }
}

/** Carried, stunned, jammed, changing shape or busy: no weapon to use now. */
function cannotFire(eid: number, gameTime: number): boolean {
  return stowed(eid) || neuralStunEndTime[eid] > gameTime || atkDamage[eid] === 0
    || siegeMode[eid] === SiegeMode.Packing || siegeMode[eid] === SiegeMode.Unpacking
    // A Lurker only attacks from the ground
    || (unitType[eid] === UnitType.Lurker && burrowed[eid] === 0)
    || jammed(eid, gameTime) || snipeEnd[eid] > 0;
}

function fireIntoZone(world: World, eid: number, dt: number, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  const hidden = (other: number): boolean => (cloaked[other] === 1 || burrowed[other] === 1) && revealed[other] === 0;
  const target = zoneTarget(world, eid, (other) => !hidden(other));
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
  strike(world, eid, target, DEFENDER_ZONE.damage + 5 * getWeaponBonus(resources, faction[eid], unitType[eid] as UnitType), gameTime, resources, events);
}

/** Lurker spines and Hellion flames run the full length of their reach and hit everything on the way; the target itself has been hit already. */
function impale(world: World, eid: number, target: number, range: number, width: number, weapon: number, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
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
    if (along < 0 || along > length + bodyRadius[other] || Math.abs(dx * uy - dy * ux) > (width / 2) * TILE_SIZE + bodyRadius[other]) continue;
    const bonus = getBonusDamage(bonusDmg[eid], bonusVsTag[eid], armorClass[other]);
    const growth = bonus > 0 ? getWeaponBonus(resources, faction[eid], unitType[eid] as UnitType) * bonusStep(eid) : 0;
    strike(world, eid, other, atkDamage[eid] + bonus + growth + weapon, gameTime, resources, events);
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
      if (zoneState[eid] === Zone.Active) fireIntoZone(world, eid, dt, gameTime, resources, events);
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
    const garrison = loadedInto[eid] > 0 ? garrisonReach(eid) : 0;
    let groundRange = weaponRange(eid, false) + garrison;
    let airRange = weaponRange(eid, true) + garrison;

    // Blinding Cloud: ground units have range clamped to melee (0.5 tiles)
    if (blindingCloudEndTime[eid] > 0 && gameTime < blindingCloudEndTime[eid] && isAir[eid] === 0) {
      groundRange = Math.min(groundRange, 0.5 * TILE_SIZE);
      airRange = Math.min(airRange, 0.5 * TILE_SIZE);
    } else if (blindingCloudEndTime[eid] > 0 && gameTime >= blindingCloudEndTime[eid]) {
      blindingCloudEndTime[eid] = 0; // expired — clear
    }

    // --- Target validation ---
    if (target >= 1) {
      if (!entityExists(world, target) || hpCurrent[target] <= 0 || loadedInto[target] > 0) {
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
        if (due(eid, flying, gameTime, dt)) { blowTarget[eid] = 0; land(world, eid, victim, reach, gameTime, resources, events); }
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

      // SC2 scans at least five tiles around a unit, further when the weapon reaches further.
      // Units holding position, or sieged, only look as far as they can shoot.
      const still = commandMode[eid] === CommandMode.HoldPosition || fixed;
      const enemy = findBestTarget(world, eid, still ? groundRange : Math.max(groundRange + TILE_SIZE, MIN_SCAN_RANGE), still ? airRange : Math.max(airRange + TILE_SIZE, MIN_SCAN_RANGE));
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
    if (gameTime - atkLastTime[eid] < cooldownSec) continue;

    // Stand still and swing
    movePathIndex[eid] = -1;
    windUp(eid, tgt, gameTime);
    if (due(eid, versusAir, gameTime, dt)) { blowTarget[eid] = 0; land(world, eid, tgt, range, gameTime, resources, events); }
  }
  burstDyingBanelings(world, gameTime, resources, events);
}

/** The damage point: shot, sound, damage, splash and credit all happen now. */
function land(world: World, eid: number, tgt: number, range: number, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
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
  const baseDmg = unitType[eid] === UnitType.Baneling && hasComponents(world, tgt, BUILDING) ? BANELING_BUILDING_DAMAGE : volleyDamage(eid, versusAir);
  const thorSplashActive = unitType[eid] === UnitType.Thor && versusAir && thorMode[eid] !== 0;
  const bonus = getBonusDamage(volleyBonus(eid, versusAir), volleyBonusTags(eid, versusAir), armorClass[tgt]);
  const weaponBonus = getWeaponBonus(resources, faction[eid], unitType[eid] as UnitType);
  const armorBonus = getArmorBonus(resources, faction[tgt], unitType[tgt] as UnitType);
  const vetBonus = veterancyEnabled ? veterancyLevel[eid] : 0; // 0-3 extra damage
  const vetArmor = veterancyEnabled ? veterancyLevel[tgt] : 0; // 0-3 extra armor
  const totalArmor = baseArmor[tgt] + armorBonus + vetArmor - armorLost(tgt, gameTime);
  // Multi-hit: split damage evenly, apply armor per hit
  const perHitDmg = baseDmg / hits;
  const perHitBonus = bonus / hits;
  // Heavier shots gain more per weapon level: +1 below 15 damage, +2 below 25, +3 below 40
  const perHitWeapon = weaponBonus * (perHitDmg < 15 ? 1 : perHitDmg < 25 ? 2 : perHitDmg < 40 ? 3 : 4);
  const perHitGrowth = bonus > 0 ? weaponBonus * bonusStep(eid) : 0;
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

  // Mutalisk glaive bounce — hits 2 additional targets at reduced damage (9→3→1)
  if (unitType[eid] === UnitType.Mutalisk) {
    const bounceRange = 1.5 * TILE_SIZE; // 1.5 tiles
    const bounceRangeSq = bounceRange * bounceRange;
    let lastX = posX[tgt];
    let lastY = posY[tgt];
    let lastDmg = rawDmg;
    const bounced = new Set([eid, tgt]);

    spatialHash.ensureBuilt(world);
    const myFac = faction[eid];

    for (let bounce = 0; bounce < 2; bounce++) {
      const bounceDmg = Math.max(1, Math.round(lastDmg / 3));
      // Find nearest enemy NOT already bounced to
      let nearestEid = 0;
      let nearestDist = Infinity;
      const bounceCandidates = spatialHash.queryRadius(lastX, lastY, bounceRange);
      for (const other of bounceCandidates) {
        if (bounced.has(other)) continue;
        if (!hasComponents(world, other, POSITION | HEALTH)) continue;
        if (faction[other] === myFac || faction[other] === 0) continue;
        if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
        const bdx = posX[other] - lastX;
        const bdy = posY[other] - lastY;
        const bDistSq = bdx * bdx + bdy * bdy;
        if (bDistSq < bounceRangeSq && bDistSq < nearestDist) {
          nearestDist = bDistSq;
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

      hpCurrent[nearestEid] -= bounceDmg;
      bounced.add(nearestEid);
      lastX = posX[nearestEid];
      lastY = posY[nearestEid];
      lastDmg = bounceDmg;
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

  // Retaliation: victim auto-targets attacker if idle, can fight, and can target their layer
  if (targetEntity[tgt] < 1 && atkDamage[tgt] > 0 &&
      commandMode[tgt] !== CommandMode.Move && !hasComponents(world, tgt, WORKER)) {
    const canTarget = isAir[eid] === 1 ? canTargetAir[tgt] === 1 : canTargetGround[tgt] === 1;
    if (canTarget) targetEntity[tgt] = eid;
  }

  if (gameTime >= nextHelpCall[tgt]) {
    nextHelpCall[tgt] = gameTime + 0.5;
    callForHelp(world, tgt, eid);
  }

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

  // Splash damage — SC2 uses 3 zones: inner 100%, middle 50%, outer 25%
  if (unitType[eid] === UnitType.BroodLord) flingBroodlings(world, eid, tgt, gameTime);
  const line = unitType[eid] === UnitType.Lurker ? LURKER_SPINE_WIDTH : unitType[eid] === UnitType.Hellion && hellbatMode[eid] === 0 ? HELLION_FLAME_WIDTH : 0;
  if (line > 0) impale(world, eid, tgt, range, line, perHitWeapon, gameTime, resources, events);
  else if (atkSplash[eid] > 0) {
    const splashRange = atkSplash[eid] * TILE_SIZE;
    const splashRangeSq = splashRange * splashRange;
    const innerSq = (splashRange * 0.4) * (splashRange * 0.4);   // 0-40% radius: 100%
    const middleSq = (splashRange * 0.7) * (splashRange * 0.7);  // 40-70% radius: 50%
    // 70-100% radius: 25%
    const myFac = faction[eid];
    const tx = posX[tgt];
    const ty = posY[tgt];

    for (let other = 1; other < world.nextEid; other++) {
      if (other === tgt || other === eid) continue;
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      // Siege shells do not tell friend from foe
      if (faction[other] === myFac && siegeMode[eid] !== SiegeMode.Sieged) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      // Splash respects air/ground targeting
      if (isAir[other] === 1 && canTargetAir[eid] === 0) continue;
      if (isAir[other] === 0 && canTargetGround[eid] === 0) continue;

      // A blast counts from the edge of the body it washes over
      const reached = Math.max(0, Math.hypot(posX[other] - tx, posY[other] - ty) - bodyRadius[other]);
      const distSq = reached * reached;
      if (distSq <= splashRangeSq) {
        const sBonus = getBonusDamage(bonusDmg[eid], bonusVsTag[eid], armorClass[other]);
        const sArmorBonus = getArmorBonus(resources, faction[other], unitType[other] as UnitType);
        const base = unitType[eid] === UnitType.Baneling && hasComponents(world, other, BUILDING) ? BANELING_BUILDING_DAMAGE : atkDamage[eid] + sBonus;
        const fullDmg = Math.max(0.5, (base + (sBonus > 0 ? weaponBonus * bonusStep(eid) : 0) + perHitWeapon) - (baseArmor[other] + sArmorBonus));
        // SC2 splash zones: inner 100%, middle 50%, outer 25%
        // Banelings hit evenly; an ultralisk's cleave is a third
        const splashMult = unitType[eid] === UnitType.Baneling ? 1 : unitType[eid] === UnitType.Ultralisk ? 0.33 : distSq <= innerSq ? 1.0 : distSq <= middleSq ? 0.5 : 0.25;
        const sDmg = Math.max(0.5, fullDmg * splashMult);
        hpCurrent[other] -= sDmg;
        lastCombatTime[other] = gameTime;

        const splashVictimFac = faction[other] as Faction;
        const splashColor = splashVictimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
        events?.emit({ type: 'damage-indicator', damage: {
          x: posX[other], y: posY[other], amount: Math.round(sDmg), time: gameTime, color: splashColor,
        } });

        if (hpCurrent[other] <= 0) {
          killCount[eid]++;
          updateVeterancy(eid);
        }
      }
    }
  }

  // Thor Explosive Payload splash (0.5 tile radius, air-only)
  if (thorSplashActive) {
    const thorSplashRange = 0.5 * TILE_SIZE;
    const thorSplashRangeSq = thorSplashRange * thorSplashRange;
    const myFac = faction[eid];
    const tx = posX[tgt];
    const ty = posY[tgt];

    for (let other = 1; other < world.nextEid; other++) {
      if (other === tgt || other === eid) continue;
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      if (faction[other] === myFac) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      // Explosive Payload only splashes air targets
      if (isAir[other] !== 1) continue;

      const sdx = posX[other] - tx;
      const sdy = posY[other] - ty;
      const dSq = sdx * sdx + sdy * sdy;
      if (dSq <= thorSplashRangeSq) {
        const sBonus = getBonusDamage(volleyBonus(eid, true), volleyBonusTags(eid, true), armorClass[other]);
        const sArmor = baseArmor[other] + getArmorBonus(resources, faction[other], unitType[other] as UnitType) - armorLost(other, gameTime);
        const sDmg = hits * Math.max(0.5, perHitDmg + sBonus / hits + perHitWeapon + (sBonus > 0 ? weaponBonus : 0) - sArmor);
        hpCurrent[other] -= sDmg;
        lastCombatTime[other] = gameTime;

        const splashVictimFac = faction[other] as Faction;
        const splashColor = splashVictimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
        events?.emit({ type: 'damage-indicator', damage: {
          x: posX[other], y: posY[other], amount: Math.round(sDmg), time: gameTime, color: splashColor,
        } });

        if (hpCurrent[other] <= 0) {
          killCount[eid]++;
          updateVeterancy(eid);
        }
      }
    }
  }

  // Baneling: suicide unit — dies after attacking
  if (unitType[eid] === UnitType.Baneling) {
    hpCurrent[eid] = 0;
    burst.add(eid);
  }
}

/** Pause between two looks around for something more worth shooting at. */
const RETHINK_SECONDS = 0.25;

const fightsBack = (world: World, eid: number): boolean => atkDamage[eid] > 0 && !hasComponents(world, eid, BUILDING | WORKER);

/**
 * A target that was picked automatically is only kept while nothing better turns up, as in SC2:
 * soldiers come before unarmed units and structures, and one that can be hit now before one that has to be chased.
 */
function betterTarget(world: World, eid: number, target: number, groundRange: number, airRange: number, still: boolean): number {
  const soldier = fightsBack(world, target);
  const reach = bodyGap(eid, target) <= (isAir[target] === 1 ? airRange : groundRange);
  if (soldier && reach) return 0;
  const scan = (range: number): number => (soldier || still ? range : Math.max(range + TILE_SIZE, MIN_SCAN_RANGE));
  const other = findBestTarget(world, eid, scan(groundRange), scan(airRange));
  return other > 0 && other !== target && (fightsBack(world, other) || (!soldier && !reach && bodyGap(eid, other) <= (isAir[other] === 1 ? airRange : groundRange))) ? other : 0;
}

const MIN_SCAN_RANGE = 5 * TILE_SIZE;
const HELP_RANGE = 5 * TILE_SIZE;
const nextHelpCall = new Float64Array(MAX_ENTITIES);

/** Idle fighters near a unit under fire turn on the attacker, even one beyond their own scan. */
function callForHelp(world: World, victim: number, attacker: number): void {
  for (const ally of spatialHash.queryRadius(posX[victim], posY[victim], HELP_RANGE)) {
    if (faction[ally] !== faction[victim] || commandMode[ally] !== CommandMode.Idle || targetEntity[ally] >= 1 || atkDamage[ally] <= 0 || hpCurrent[ally] <= 0
      || siegeMode[ally] === SiegeMode.Sieged || burrowed[ally] === 1 || !hasComponents(world, ally, ATTACK | MOVEMENT) || hasComponents(world, ally, WORKER)) continue;
    if ((isAir[attacker] === 1 ? canTargetAir[ally] : canTargetGround[ally]) !== 1) continue;
    if (Math.hypot(posX[ally] - posX[victim], posY[ally] - posY[victim]) > HELP_RANGE || bodyGap(ally, attacker) > CHASE_LEASH_RANGE) continue;
    targetEntity[ally] = attacker;
  }
}

const BANELING_BUILDING_DAMAGE = 80;
/** Banelings that already went off by attacking this tick. */
const burst = new Set<number>();

/** A baneling shot down still bursts over whatever stands next to it. */
function burstDyingBanelings(world: World, gameTime: number, resources: Record<number, PlayerResources>, events?: SimulationEventSink): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Baneling || hpCurrent[eid] > 0 || hpMax[eid] <= 0 || burst.has(eid)
      || !hasComponents(world, eid, POSITION | HEALTH)) continue;
    burst.add(eid);
    const reach = atkSplash[eid] * TILE_SIZE;
    const weapon = getWeaponBonus(resources, faction[eid], UnitType.Baneling) * 2;
    for (let other = 1; other < world.nextEid; other++) {
      if (faction[other] === faction[eid] || faction[other] === Faction.None || hpCurrent[other] <= 0 || isAir[other] === 1
        || !hasComponents(world, other, POSITION | HEALTH)) continue;
      if (Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) - bodyRadius[other] > reach) continue;
      const base = hasComponents(world, other, BUILDING) ? BANELING_BUILDING_DAMAGE : atkDamage[eid] + getBonusDamage(bonusDmg[eid], bonusVsTag[eid], armorClass[other]);
      const armor = baseArmor[other] + getArmorBonus(resources, faction[other], unitType[other] as UnitType);
      hpCurrent[other] -= Math.max(0.5, base + weapon - armor);
      lastCombatTime[other] = gameTime;
      if (hpCurrent[other] <= 0) { killCount[eid]++; }
      events?.emit({ type: 'damage-indicator', damage: { x: posX[other], y: posY[other], amount: base, time: gameTime, color: 0xff4444 } });
    }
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

