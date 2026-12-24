import { blowTarget, hellbatMode, targetEntity } from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { jammed } from './SpecialistSystem';
import { callOff, due, windUp } from './weapons';
import { revealed } from '../ecs/components';
import { loadedInto } from '../ecs/components';
import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, HEALTH, ABILITY, UNIT_TYPE, BUILDING,
  posX, posY, hpCurrent, hpMax, faction, unitType,
  moveSpeed, atkCooldown, atkDamage, atkRange, atkSplash, atkMinRange, atkLastTime,
  stimEndTime, slowEndTime, slowFactor,
  siegeMode, siegeTransitionEnd,
  lastCombatTime, movePathIndex,
  energy, cloaked, burrowed,
  injectTimer, buildingType, buildState,
  bileLandTime, bileLandX, bileLandY,
  fungalLandTime, fungalLandX, fungalLandY,
  kd8LandTime, kd8LandX, kd8LandY,
  bonusDmg, bonusVsTag,
  armorClass, atkFlashTimer, causticOn, causticSince, causticTarget, fungalEnd, killCount, snipeEnd, snipeHealth, snipeTarget,
  lockOnTarget, lockOnEndTime,
  isAir,
  parasiticBombEndTime, parasiticBombCasterFaction,
  neuralTarget, neuralEndTime, neuralStunEndTime,
  boostEndTime, boostCooldownEnd,
  jumpChannelEnd, jumpTargetX, jumpTargetY,
} from '../ecs/components';
import { entityExists } from '../ecs/world';
import { UNIT_DEFS } from '../data/units';
import {
  UnitType, Faction, SiegeMode, TILE_SIZE,
  SIEGE_DAMAGE, SIEGE_RANGE, SIEGE_SPLASH, SIEGE_BONUS_DAMAGE, SIEGE_COOLDOWN, SIEGE_MIN_RANGE, ArmorClass,
  MEDIVAC_ENERGY_MAX, MEDIVAC_ENERGY_REGEN, MEDIVAC_HEAL_PER_ENERGY, MEDIVAC_HEAL_RATE, MEDIVAC_HEAL_RANGE, MEDIVAC_BOOST_DURATION, MEDIVAC_BOOST_COOLDOWN,
  ROACH_REGEN_COMBAT, ROACH_REGEN_IDLE, ROACH_COMBAT_TIMEOUT,
  REAPER_REGEN_RATE, REAPER_REGEN_TIMEOUT,
  QUEEN_ENERGY_MAX, QUEEN_ENERGY_REGEN,
  INJECT_LARVA_COST, INJECT_LARVA_TIME,
  BuildState, isHatchType,
  CAUSTIC_SPRAY_DPS, CAUSTIC_SPRAY_FULL_DPS, CAUSTIC_SPRAY_RANGE, CAUSTIC_SPRAY_WARM_UP,
  SNIPE_DAMAGE, SNIPE_ENERGY_COST, SNIPE_LEASH, SNIPE_PSIONIC_BONUS,
  LOCKON_TOTAL_DAMAGE, LOCKON_DURATION, LOCKON_BREAK_RANGE,
  PARASITIC_BOMB_RADIUS, PARASITIC_BOMB_DPS,
  KD8_DAMAGE, KD8_RADIUS,
  NEURAL_PARASITE_RANGE,
} from '../constants';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { spatialHash } from '../ecs/SpatialHash';
import { resolveOrderRelationship, setOrderRelationship } from '../simulation/OrderTransitions';

function emitDamageIndicator(events: SimulationEventSink | undefined, damage: { x: number; y: number; amount: number; time: number; color: number }): void {
  events?.emit({ type: 'damage-indicator', damage });
}

/**
 * Processes all unit abilities each tick.
 * Runs after CombatSystem and before DeathSystem.
 */
export function abilitySystem(world: World, dt: number, gameTime: number, events?: SimulationEventSink): void {
  processStimExpiry(world, gameTime);
  processSlowExpiry(world, gameTime);
  processSiegeTransitions(world, gameTime);
  processMedivacHeal(world, dt, gameTime);
  processRoachRegen(world, dt, gameTime);
  processReaperRegen(world, dt, gameTime);
  processGhostCloak(world, dt);
  processQueenEnergyRegen(world, dt);
  processWidowMineSentinel(world, dt, gameTime, events);
  processInfestorEnergyRegen(world, dt);
  processViperEnergyRegen(world, dt);
  processCorrosiveBile(world, gameTime, events);
  processKD8Charge(world, gameTime, events);
  processFungalGrowth(world, gameTime, events);
  processFungalDamage(world, dt, gameTime);
  processSnipes(world, gameTime, events);
  processCausticSpray(world, dt, gameTime, events);
  processLockOn(world, dt, gameTime, events);
  processParasiticBomb(world, dt, gameTime, events);
  processNeuralParasite(world, gameTime);
  processBoostExpiry(world, gameTime);
  processTacticalJump(world, gameTime);
}

/** Medivac Boost: clear boost when it expires */
function processBoostExpiry(world: World, gameTime: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (boostEndTime[eid] <= 0) continue;
    if (gameTime >= boostEndTime[eid]) {
      boostEndTime[eid] = 0;
    }
  }
}

/** BC Tactical Jump: teleport when channel completes */
function processTacticalJump(world: World, gameTime: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (jumpChannelEnd[eid] <= 0) continue;
    if (gameTime < jumpChannelEnd[eid]) continue;
    // Channel complete — teleport
    posX[eid] = jumpTargetX[eid];
    posY[eid] = jumpTargetY[eid];
    jumpChannelEnd[eid] = 0;
    jumpTargetX[eid] = 0;
    jumpTargetY[eid] = 0;
  }
}

/** Activate Medivac Boost for given units */
export function activateMedivacBoost(units: number[], gameTime: number): void {
  for (const eid of units) {
    if (unitType[eid] !== UnitType.Medivac) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (boostEndTime[eid] > 0) continue; // already boosting
    if (boostCooldownEnd[eid] > gameTime) continue; // on cooldown
    boostEndTime[eid] = gameTime + MEDIVAC_BOOST_DURATION;
    boostCooldownEnd[eid] = gameTime + MEDIVAC_BOOST_COOLDOWN;
  }
}

function processGhostCloak(world: World, dt: number): void {
  const bits = ABILITY | UNIT_TYPE;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (unitType[eid] !== UnitType.Ghost && unitType[eid] !== UnitType.Banshee) continue;
    if (hpCurrent[eid] <= 0) continue;

    // Regenerate energy when not cloaked (0.7875/s)
    if (cloaked[eid] === 0 && energy[eid] < 200) {
      energy[eid] = Math.min(200, energy[eid] + dt * 0.7875);
    }

    // Drain energy while cloaked (0.9/s)
    if (cloaked[eid] === 1) {
      energy[eid] = Math.max(0, energy[eid] - dt * 0.9);
      if (energy[eid] <= 0) {
        cloaked[eid] = 0; // auto-uncloak
      }
    }
  }
}

function processStimExpiry(world: World, gameTime: number): void {
  const bits = ABILITY | UNIT_TYPE;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (stimEndTime[eid] <= 0) continue;
    if (gameTime < stimEndTime[eid]) continue;

    // Stim expired — restore original stats
    stimEndTime[eid] = 0;
    const def = UNIT_DEFS[unitType[eid]];
    if (def) {
      moveSpeed[eid] = def.speed * TILE_SIZE;
      atkCooldown[eid] = def.attackCooldown;
    }
  }
}

function processSlowExpiry(world: World, gameTime: number): void {
  const bits = ABILITY;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (slowEndTime[eid] <= 0) continue;
    if (gameTime < slowEndTime[eid]) continue;

    slowEndTime[eid] = 0;
    slowFactor[eid] = 0;
  }
}

function processSiegeTransitions(world: World, gameTime: number): void {
  const bits = ABILITY | UNIT_TYPE;
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (unitType[eid] !== UnitType.SiegeTank) continue;

    const mode = siegeMode[eid] as SiegeMode;
    if (mode !== SiegeMode.Packing && mode !== SiegeMode.Unpacking) continue;
    if (gameTime < siegeTransitionEnd[eid]) continue;

    if (mode === SiegeMode.Unpacking) {
      // Transition complete → Sieged
      siegeMode[eid] = SiegeMode.Sieged;
      atkDamage[eid] = SIEGE_DAMAGE;
      atkRange[eid] = SIEGE_RANGE * TILE_SIZE;
      atkSplash[eid] = SIEGE_SPLASH;
      bonusDmg[eid] = SIEGE_BONUS_DAMAGE;
      bonusVsTag[eid] = ArmorClass.Armored;
      atkCooldown[eid] = SIEGE_COOLDOWN;
      atkMinRange[eid] = SIEGE_MIN_RANGE * TILE_SIZE;
    } else {
      // Packing complete → Mobile
      siegeMode[eid] = SiegeMode.Mobile;
      const def = UNIT_DEFS[unitType[eid]];
      if (def) {
        atkDamage[eid] = def.damage;
        atkRange[eid] = def.range * TILE_SIZE;
        atkSplash[eid] = def.splashRadius;
        bonusDmg[eid] = def.bonusDamage;
        bonusVsTag[eid] = def.bonusVsTag;
        atkCooldown[eid] = def.attackCooldown;
        atkMinRange[eid] = 0;
      }
    }
  }
}

const PATIENTS: ReadonlySet<number> = new Set([UnitType.Marine, UnitType.Marauder, UnitType.SCV, UnitType.Ghost, UnitType.Reaper]);

function canHeal(world: World, medivac: number, other: number): boolean {
  if (other <= 0 || other === medivac || faction[other] !== faction[medivac] || hpCurrent[other] <= 0 || hpCurrent[other] >= hpMax[other] || loadedInto[other] > 0) return false;
  if (!hasComponents(world, other, POSITION | HEALTH | UNIT_TYPE) || hasComponents(world, other, BUILDING)) return false;
  if (!PATIENTS.has(unitType[other]) && !(unitType[other] === UnitType.Hellion && hellbatMode[other] === 1)) return false;
  return bodyGap(medivac, other) <= MEDIVAC_HEAL_RANGE * TILE_SIZE;
}

/** One patient per Medivac, kept until whole; the patient is its `targetEntity`, so the model turns its emitter that way. */
function processMedivacHeal(world: World, dt: number, gameTime: number): void {
  attended.clear();
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Medivac || hpCurrent[eid] <= 0 || !hasComponents(world, eid, POSITION | ABILITY | UNIT_TYPE | HEALTH) || hasComponents(world, eid, BUILDING)) continue;
    energy[eid] = Math.min(MEDIVAC_ENERGY_MAX, energy[eid] + MEDIVAC_ENERGY_REGEN * dt);
    // Out of energy: wait until there is enough for a worthwhile heal instead of flickering
    let patient = targetEntity[eid];
    if (!canHeal(world, eid, patient) || attended.has(patient) || energy[eid] <= 0.1) {
      patient = 0;
      if (energy[eid] >= 1) {
        let nearest = Infinity;
        for (let other = 1; other < world.nextEid; other++) {
          if (attended.has(other) || !canHeal(world, eid, other)) continue;
          const gap = bodyGap(eid, other);
          if (gap < nearest) { nearest = gap; patient = other; }
        }
      }
    }
    if (jammed(eid, gameTime)) patient = 0;
    targetEntity[eid] = patient > 0 ? patient : -1;
    if (patient <= 0) continue;
    attended.add(patient);
    const amount = Math.min(MEDIVAC_HEAL_RATE * dt, hpMax[patient] - hpCurrent[patient], energy[eid] * MEDIVAC_HEAL_PER_ENERGY);
    hpCurrent[patient] += amount;
    energy[eid] -= amount / MEDIVAC_HEAL_PER_ENERGY;
    atkLastTime[eid] = gameTime;
  }
}
const attended = new Set<number>();

function processRoachRegen(world: World, dt: number, gameTime: number): void {
  const bits = ABILITY | UNIT_TYPE | HEALTH;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (unitType[eid] !== UnitType.Roach) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (hpCurrent[eid] >= hpMax[eid]) continue;

    const isInCombat = gameTime - lastCombatTime[eid] < ROACH_COMBAT_TIMEOUT;
    // SC2: fast regen (7 HP/s) only while burrowed; combat regen always active
    const rate = isInCombat ? ROACH_REGEN_COMBAT : (burrowed[eid] === 1 ? ROACH_REGEN_IDLE : ROACH_REGEN_COMBAT);
    hpCurrent[eid] = Math.min(hpMax[eid], hpCurrent[eid] + rate * dt);
  }
}

function processReaperRegen(world: World, dt: number, gameTime: number): void {
  const bits = ABILITY | UNIT_TYPE | HEALTH;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, bits)) continue;
    if (unitType[eid] !== UnitType.Reaper) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (hpCurrent[eid] >= hpMax[eid]) continue;

    const isInCombat = gameTime - lastCombatTime[eid] < REAPER_REGEN_TIMEOUT;
    if (isInCombat) continue;
    hpCurrent[eid] = Math.min(hpMax[eid], hpCurrent[eid] + REAPER_REGEN_RATE * dt);
  }
}

function processQueenEnergyRegen(world: World, dt: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, ABILITY)) continue;
    if (unitType[eid] !== UnitType.Queen) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (energy[eid] < QUEEN_ENERGY_MAX) {
      energy[eid] = Math.min(QUEEN_ENERGY_MAX, energy[eid] + QUEEN_ENERGY_REGEN * dt);
    }
  }
}

const SENTINEL_RANGE = 5 * TILE_SIZE;

function mineCanHit(world: World, mine: number, other: number): boolean {
  return faction[other] !== faction[mine] && faction[other] !== 0 && hpCurrent[other] > 0 && loadedInto[other] === 0 && hasComponents(world, other, UNIT_TYPE) && !hasComponents(world, other, BUILDING)
    && ((cloaked[other] === 0 && burrowed[other] === 0) || revealed[other] === 1) && (posX[other] - posX[mine]) ** 2 + (posY[other] - posY[mine]) ** 2 <= SENTINEL_RANGE * SENTINEL_RANGE;
}

/** Targets a Widow Mine has locked on to; the next one looks for another. */
const locked = new Set<number>();

/** Widow Mine Sentinel Missile: while burrowed it locks on to the nearest enemy and fires after its damage point, 29s cooldown. The lock breaks if the target gets out of reach or the mine digs up. */
function processWidowMineSentinel(world: World, dt: number, gameTime: number, events?: SimulationEventSink): void {
  const SENTINEL_DAMAGE = 125;
  const SENTINEL_SPLASH = 1.5 * TILE_SIZE;
  const SENTINEL_SPLASH_DAMAGE = 40;
  const SENTINEL_COOLDOWN = 29.0;             // seconds
  const SENTINEL_PROJ_SPEED = 400;            // px/s for visual

  locked.clear();
  for (let eid = 1; eid < world.nextEid; eid++) if (unitType[eid] === UnitType.WidowMine && hpCurrent[eid] > 0 && blowTarget[eid] > 0) locked.add(blowTarget[eid]);

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.WidowMine) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (burrowed[eid] === 0 || jammed(eid, gameTime) || neuralStunEndTime[eid] > gameTime) { callOff(eid); continue; }
    if (blowTarget[eid] > 0 && !mineCanHit(world, eid, blowTarget[eid])) callOff(eid);

    const mx = posX[eid];
    const my = posY[eid];
    if (blowTarget[eid] === 0) {
      // Cooldown check (atkLastTime stores gameTime of last fire)
      if (atkLastTime[eid] > 0 && gameTime - atkLastTime[eid] < SENTINEL_COOLDOWN) continue;

      // Find nearest enemy within range using spatial hash
      spatialHash.ensureBuilt(world);
      let nearest = 0;
      let nearestDistSq = Infinity;
      for (const other of spatialHash.queryRadius(mx, my, SENTINEL_RANGE)) {
        if (locked.has(other) || !mineCanHit(world, eid, other)) continue;
        const distSq = (posX[other] - mx) ** 2 + (posY[other] - my) ** 2;
        if (distSq < nearestDistSq) { nearestDistSq = distSq; nearest = other; }
      }
      if (nearest === 0) continue;
      windUp(eid, nearest, gameTime);
      locked.add(nearest);
    }
    if (!due(eid, false, gameTime, dt)) continue;
    const nearestEid = blowTarget[eid];
    blowTarget[eid] = 0;

    // Deal 125 raw damage to primary target
    hpCurrent[nearestEid] = Math.max(0, hpCurrent[nearestEid] - SENTINEL_DAMAGE);

    // Push damage event for floating indicator
    const victimFac = faction[nearestEid] as Faction;
    const dmgColor = victimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
    emitDamageIndicator(events, {
        x: posX[nearestEid],
        y: posY[nearestEid],
        amount: SENTINEL_DAMAGE,
        time: gameTime,
        color: dmgColor,
    });

    // Splash: everyone near the target, friends included
    const splashSq = SENTINEL_SPLASH * SENTINEL_SPLASH;
    const splashCandidates = spatialHash.queryRadius(posX[nearestEid], posY[nearestEid], SENTINEL_SPLASH);
    for (const other of splashCandidates) {
      if (other === nearestEid) continue;
      if (other === eid) continue; // don't damage self (the mine)
      if (faction[other] === 0) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      const sdx = posX[other] - posX[nearestEid];
      const sdy = posY[other] - posY[nearestEid];
      if (sdx * sdx + sdy * sdy <= splashSq) {
        hpCurrent[other] = Math.max(0, hpCurrent[other] - SENTINEL_SPLASH_DAMAGE);
        const splashFac = faction[other] as Faction;
        const splashColor = splashFac === Faction.Terran ? 0xff4444 : 0xaaddff;
        emitDamageIndicator(events, {
            x: posX[other],
            y: posY[other],
            amount: SENTINEL_SPLASH_DAMAGE,
            time: gameTime,
            color: splashColor,
        });
      }
    }

    // Emit projectile visual
    events?.emit({ type: 'projectile',
      fromX: mx, fromY: my,
      toX: posX[nearestEid], toY: posY[nearestEid],
      unitType: UnitType.WidowMine,
      speed: SENTINEL_PROJ_SPEED,
      time: gameTime,
    });

    // Sound + camera shake
    events?.emit({ type: 'sound', cue: 'attack-at', x: mx, y: my, unitType: UnitType.WidowMine, toX: posX[nearestEid], toY: posY[nearestEid] });
    events?.emit({ type: 'camera-shake', amount: 4 }); // Medium shake for sentinel missile
  }
}

function processInfestorEnergyRegen(world: World, dt: number): void {
  const INFESTOR_ENERGY_MAX = 200;
  const INFESTOR_ENERGY_REGEN = 0.5625; // per second
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, ABILITY)) continue;
    if (unitType[eid] !== UnitType.Infestor) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (energy[eid] < INFESTOR_ENERGY_MAX) {
      energy[eid] = Math.min(INFESTOR_ENERGY_MAX, energy[eid] + INFESTOR_ENERGY_REGEN * dt);
    }
  }
}

function processViperEnergyRegen(world: World, dt: number): void {
  const VIPER_ENERGY_MAX = 200;
  const VIPER_ENERGY_REGEN = 0.5625; // per second
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, ABILITY)) continue;
    if (unitType[eid] !== UnitType.Viper) continue;
    if (hpCurrent[eid] <= 0) continue;
    if (energy[eid] < VIPER_ENERGY_MAX) {
      energy[eid] = Math.min(VIPER_ENERGY_MAX, energy[eid] + VIPER_ENERGY_REGEN * dt);
    }
  }
}

function processCorrosiveBile(world: World, gameTime: number, events?: SimulationEventSink): void {
  const BILE_DAMAGE = 60;
  const BILE_RADIUS = 1.5 * TILE_SIZE;
  const BILE_RADIUS_SQ = BILE_RADIUS * BILE_RADIUS;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Ravager) continue;
    if (bileLandTime[eid] <= 0 || gameTime < bileLandTime[eid]) continue;

    const bx = bileLandX[eid];
    const by = bileLandY[eid];
    const myFac = faction[eid];

    // Apply splash to all enemies (can hit air and ground) in radius
    for (let other = 1; other < world.nextEid; other++) {
      if (faction[other] === myFac || faction[other] === 0) continue;
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      const dx = posX[other] - bx;
      const dy = posY[other] - by;
      if (dx * dx + dy * dy <= BILE_RADIUS_SQ) {
        hpCurrent[other] = Math.max(0, hpCurrent[other] - BILE_DAMAGE);
      }
    }

    events?.emit({ type: 'sound', cue: 'bile-impact', x: bx, y: by });
    events?.emit({ type: 'camera-shake', amount: 5 }); // Bile impact — medium shake

    // Reset bile state
    bileLandTime[eid] = 0;
    bileLandX[eid] = 0;
    bileLandY[eid] = 0;
  }
}

function processKD8Charge(world: World, gameTime: number, events?: SimulationEventSink): void {
  const KD8_RADIUS_PX = KD8_RADIUS * TILE_SIZE;
  const KD8_RADIUS_SQ = KD8_RADIUS_PX * KD8_RADIUS_PX;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Reaper) continue;
    if (kd8LandTime[eid] <= 0 || gameTime < kd8LandTime[eid]) continue;

    const kx = kd8LandX[eid];
    const ky = kd8LandY[eid];
    const myFac = faction[eid];

    // Apply splash damage to all enemies in radius
    for (let other = 1; other < world.nextEid; other++) {
      if (faction[other] === myFac || faction[other] === 0) continue;
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      const dx = posX[other] - kx;
      const dy = posY[other] - ky;
      if (dx * dx + dy * dy <= KD8_RADIUS_SQ) {
        hpCurrent[other] = Math.max(0, hpCurrent[other] - KD8_DAMAGE);
      }
    }

    events?.emit({ type: 'sound', cue: 'hit-small', x: kx, y: ky });
    events?.emit({ type: 'camera-shake', amount: 3 }); // KD8 Charge — light shake

    // Reset KD8 state
    kd8LandTime[eid] = 0;
    kd8LandX[eid] = 0;
    kd8LandY[eid] = 0;
  }
}

const FUNGAL = { damage: 25, duration: 3, slow: 0.75 } as const;

/** Whoever stood in a fungal cloud loses its damage bit by bit. */
function processFungalDamage(world: World, dt: number, gameTime: number): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (fungalEnd[eid] <= 0) continue;
    if (gameTime >= fungalEnd[eid] || hpCurrent[eid] <= 0) { fungalEnd[eid] = 0; continue; }
    hpCurrent[eid] = Math.max(0, hpCurrent[eid] - (FUNGAL.damage / FUNGAL.duration) * dt);
    lastCombatTime[eid] = gameTime;
  }
}

/** Steady Targeting: Ghosts aim for a moment, then fire. Damage, a new order or a target out of reach breaks it off at no cost. */
function processSnipes(world: World, gameTime: number, events?: SimulationEventSink): void {
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (snipeEnd[eid] <= 0) continue;
    const target = snipeTarget[eid];
    if (hpCurrent[eid] <= 0 || hpCurrent[eid] < snipeHealth[eid] || !entityExists(world, target) || hpCurrent[target] <= 0 || loadedInto[target] > 0
      || (armorClass[target] & ArmorClass.Biological) === 0 || bodyGap(eid, target) > SNIPE_LEASH * TILE_SIZE) {
      snipeEnd[eid] = 0;
      continue;
    }
    snipeHealth[eid] = hpCurrent[eid];
    if (gameTime < snipeEnd[eid]) continue;
    snipeEnd[eid] = 0;
    energy[eid] -= SNIPE_ENERGY_COST;
    const damage = SNIPE_DAMAGE + ((armorClass[target] & ArmorClass.Psionic) !== 0 ? SNIPE_PSIONIC_BONUS : 0);
    hpCurrent[target] = Math.max(0, hpCurrent[target] - damage);
    lastCombatTime[target] = gameTime;
    if (hpCurrent[target] <= 0) killCount[eid]++;
    atkFlashTimer[eid] = 0.12;
    events?.emit({ type: 'projectile', fromX: posX[eid], fromY: posY[eid], toX: posX[target], toY: posY[target], unitType: UnitType.Ghost, speed: 900, time: gameTime });
    emitDamageIndicator(events, { x: posX[target], y: posY[target], amount: damage, time: gameTime, color: 0x00ccff });
    events?.emit({ type: 'sound', cue: 'snipe', x: posX[eid], y: posY[eid] });
  }
}

function processFungalGrowth(world: World, gameTime: number, events?: SimulationEventSink): void {
  const FUNGAL_RADIUS = 2.25 * TILE_SIZE;
  const FUNGAL_RADIUS_SQ = FUNGAL_RADIUS * FUNGAL_RADIUS;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Infestor) continue;
    if (fungalLandTime[eid] <= 0 || gameTime < fungalLandTime[eid]) continue;

    const fx = fungalLandX[eid];
    const fy = fungalLandY[eid];
    const myFac = faction[eid];

    // Apply damage and root all enemies in radius
    for (let other = 1; other < world.nextEid; other++) {
      if (faction[other] === myFac || faction[other] === 0) continue;
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      const dx = posX[other] - fx;
      const dy = posY[other] - fy;
      if (dx * dx + dy * dy <= FUNGAL_RADIUS_SQ) {
        // A second cloud starts the time again but does not bite twice as hard
        fungalEnd[other] = gameTime + FUNGAL.duration;
        // Ultralisks cannot be slowed (Frenzied)
        if (unitType[other] !== UnitType.Ultralisk) {
          slowFactor[other] = FUNGAL.slow;
          slowEndTime[other] = gameTime + FUNGAL.duration;
        }
      }
    }

    events?.emit({ type: 'sound', cue: 'fungal-growth', x: fx, y: fy });
    events?.emit({ type: 'camera-shake', amount: 3 }); // Fungal — light shake

    // Reset fungal state
    fungalLandTime[eid] = 0;
    fungalLandX[eid] = 0;
    fungalLandY[eid] = 0;
  }
}

/** Caustic Spray: Corruptor channels DPS against a single enemy building */
function processCausticSpray(world: World, dt: number, gameTime: number, events?: SimulationEventSink): void {
  // Half a tile of grace, so standing exactly at the edge does not cut the stream
  const reach = (CAUSTIC_SPRAY_RANGE + 0.5) * TILE_SIZE;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Corruptor) continue;
    if (hpCurrent[eid] <= 0) continue;

    const tgt = resolveOrderRelationship(world, 'caustic', eid) ?? causticTarget[eid];
    if (tgt < 1) { causticOn[eid] = -1; continue; }
    if (causticOn[eid] !== tgt) { causticOn[eid] = tgt; causticSince[eid] = gameTime; }

    // Validate target is still alive and is a building
    if (hpCurrent[tgt] <= 0 || !hasComponents(world, tgt, BUILDING | HEALTH)) {
      setOrderRelationship(world, 'caustic', eid, -1);
      continue;
    }

    // Range check
    if (bodyGap(eid, tgt) > reach) {
      setOrderRelationship(world, 'caustic', eid, -1);
      continue;
    }

    // Deal channeled damage
    const dps = gameTime - causticSince[eid] < CAUSTIC_SPRAY_WARM_UP ? CAUSTIC_SPRAY_DPS : CAUSTIC_SPRAY_FULL_DPS;
    hpCurrent[tgt] = Math.max(0, hpCurrent[tgt] - dps * dt);

    // Push periodic damage events (throttle to once per second for visual clarity)
    if (Math.random() < dt * 2) {
      const victimFac = faction[tgt] as Faction;
      const dmgColor = victimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
      emitDamageIndicator(events, {
        x: posX[tgt],
        y: posY[tgt],
        amount: dps,
        time: gameTime,
        color: dmgColor,
      });
    }

    // If target died, clear channel
    if (hpCurrent[tgt] <= 0) {
      setOrderRelationship(world, 'caustic', eid, -1);
    }
  }
}

/** Cyclone Lock-On: channeled damage over time while allowing movement. Breaks on range or death. */
function processLockOn(world: World, dt: number, gameTime: number, events?: SimulationEventSink): void {
  const BREAK_RANGE_PX = LOCKON_BREAK_RANGE * TILE_SIZE;
  const DPS = LOCKON_TOTAL_DAMAGE / LOCKON_DURATION;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Cyclone) continue;
    const tgt = resolveOrderRelationship(world, 'lock-on', eid) ?? lockOnTarget[eid];
    if (tgt < 0) continue;

    // Caster dead — break lock
    if (hpCurrent[eid] <= 0) {
      setOrderRelationship(world, 'lock-on', eid, -1);
      lockOnEndTime[eid] = 0;
      continue;
    }

    // Target dead or doesn't exist — break lock
    if (!entityExists(world, tgt) || hpCurrent[tgt] <= 0) {
      setOrderRelationship(world, 'lock-on', eid, -1);
      lockOnEndTime[eid] = 0;
      continue;
    }

    // Lock expired — break
    if (gameTime >= lockOnEndTime[eid]) {
      setOrderRelationship(world, 'lock-on', eid, -1);
      lockOnEndTime[eid] = 0;
      continue;
    }

    // Range check — break if target is more than 15 tiles away
    if (bodyGap(eid, tgt) > BREAK_RANGE_PX) {
      setOrderRelationship(world, 'lock-on', eid, -1);
      lockOnEndTime[eid] = 0;
      continue;
    }

    // Deal damage this tick
    const dmg = DPS * dt;
    hpCurrent[tgt] = Math.max(0, hpCurrent[tgt] - dmg);

    // Push damage event (throttled for visual clarity)
    if (Math.random() < dt * 2) {
      const victimFac = faction[tgt] as Faction;
      const dmgColor = victimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
      emitDamageIndicator(events, {
        x: posX[tgt],
        y: posY[tgt],
        amount: Math.round(DPS),
        time: gameTime,
        color: dmgColor,
      });
    }

    // If target died, break lock
    if (hpCurrent[tgt] <= 0) {
      setOrderRelationship(world, 'lock-on', eid, -1);
      lockOnEndTime[eid] = 0;
    }
  }
}

/** Parasitic Bomb: ticking AoE damage centered on a tagged enemy air unit */
function processParasiticBomb(world: World, dt: number, gameTime: number, events?: SimulationEventSink): void {
  const PB_RADIUS_PX = PARASITIC_BOMB_RADIUS * TILE_SIZE;
  const PB_RADIUS_SQ = PB_RADIUS_PX * PB_RADIUS_PX;
  const dmgThisTick = PARASITIC_BOMB_DPS * dt;

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (parasiticBombEndTime[eid] <= 0 || gameTime >= parasiticBombEndTime[eid]) {
      // Clear expired bombs
      if (parasiticBombEndTime[eid] > 0 && gameTime >= parasiticBombEndTime[eid]) {
        parasiticBombEndTime[eid] = 0;
        parasiticBombCasterFaction[eid] = 0;
      }
      continue;
    }

    // Tagged unit must be alive and an air unit
    if (hpCurrent[eid] <= 0) {
      parasiticBombEndTime[eid] = 0;
      parasiticBombCasterFaction[eid] = 0;
      continue;
    }

    const casterFac = parasiticBombCasterFaction[eid];
    const bombX = posX[eid];
    const bombY = posY[eid];

    // Damage all enemy air units within radius (including the tagged unit itself)
    spatialHash.ensureBuilt(world);
    const candidates = spatialHash.queryRadius(bombX, bombY, PB_RADIUS_PX);
    for (const other of candidates) {
      if (faction[other] === casterFac || faction[other] === 0) continue;
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0) continue;
      if (isAir[other] !== 1) continue; // air only
      if (!hasComponents(world, other, POSITION | HEALTH)) continue;
      const dx = posX[other] - bombX;
      const dy = posY[other] - bombY;
      if (dx * dx + dy * dy > PB_RADIUS_SQ) continue;
      hpCurrent[other] = Math.max(0, hpCurrent[other] - dmgThisTick);

      // Push damage event (throttled for visual clarity)
      if (Math.random() < dt * 2) {
        const victimFac = faction[other] as Faction;
        const dmgColor = victimFac === Faction.Terran ? 0xff4444 : 0xaaddff;
        emitDamageIndicator(events, {
          x: posX[other],
          y: posY[other],
          amount: Math.round(PARASITIC_BOMB_DPS),
          time: gameTime,
          color: dmgColor,
        });
      }
    }
  }
}

/** Neural Parasite: Infestor channels on an enemy, stunning it. Channel breaks on death, movement, range, or expiry. */
function processNeuralParasite(world: World, gameTime: number): void {
  const BREAK_RANGE_PX = (NEURAL_PARASITE_RANGE + 2) * TILE_SIZE; // 11 tiles break range

  for (let eid = 1; eid < world.nextEid; eid++) {
    if (unitType[eid] !== UnitType.Infestor) continue;
    const tgt = resolveOrderRelationship(world, 'neural', eid) ?? neuralTarget[eid];
    if (tgt < 0) continue;

    let shouldBreak = false;

    // Infestor dead — break channel
    if (hpCurrent[eid] <= 0) shouldBreak = true;

    // Target dead or doesn't exist — break channel
    if (!shouldBreak && (!entityExists(world, tgt) || hpCurrent[tgt] <= 0)) shouldBreak = true;

    // Infestor moved (has a path) — break channel
    if (!shouldBreak && movePathIndex[eid] >= 0) shouldBreak = true;

    // Duration expired — break channel
    if (!shouldBreak && gameTime >= neuralEndTime[eid]) shouldBreak = true;

    // Range check — break if target is more than 11 tiles away
    if (!shouldBreak && bodyGap(eid, tgt) > BREAK_RANGE_PX) shouldBreak = true;

    if (shouldBreak) {
      // End the stun immediately on the victim (if victim exists and is alive)
      if (entityExists(world, tgt) && hpCurrent[tgt] > 0) {
        neuralStunEndTime[tgt] = gameTime;
      }
      setOrderRelationship(world, 'neural', eid, -1);
      neuralEndTime[eid] = 0;
      continue;
    }

    // Keep the stun alive — refresh stun end time each tick
    neuralStunEndTime[tgt] = gameTime + 0.1;
  }
}

export function applyInjectLarva(world: World, queenEids: number[], gameTime: number): void {
  for (const qEid of queenEids) {
    if (unitType[qEid] !== UnitType.Queen) continue;
    if (hpCurrent[qEid] <= 0) continue;
    if (energy[qEid] < INJECT_LARVA_COST) continue;

    // Find nearest friendly Hatchery with no active inject
    let nearestHatch = 0;
    let nearestDist = Infinity;
    const myFac = faction[qEid];
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (!hasComponents(world, eid, BUILDING)) continue;
      if (faction[eid] !== myFac) continue;
      if (!isHatchType(buildingType[eid])) continue;
      if (buildState[eid] !== BuildState.Complete) continue;
      if (injectTimer[eid] > 0) continue; // already injecting
      const dx = posX[eid] - posX[qEid];
      const dy = posY[eid] - posY[qEid];
      const dist = dx * dx + dy * dy;
      if (dist < nearestDist) { nearestDist = dist; nearestHatch = eid; }
    }
    if (nearestHatch === 0) continue;
    energy[qEid] -= INJECT_LARVA_COST;
    injectTimer[nearestHatch] = gameTime + INJECT_LARVA_TIME;
  }
}
