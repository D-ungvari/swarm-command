import { answer } from './Answer';
import { ANTI_ARMOR_AREA, BILE_AREA, CLOUD_AREA, EMP_AREA, FUNGAL_AREA, KD8_AREA } from '../data/areas';
import { eachInArea } from './Areas';
import {
  ANTI_ARMOR, ArmorClass, BLINDING_CLOUD_DURATION, BLINDING_CLOUD_TIME, CommandMode, EMP_ENERGY_DRAIN, INJECT_LARVA_TIME, INTERFERENCE, KD8_DAMAGE, KD8_DELAY,
  PARASITIC_BOMB_DURATION, SNIPE_DAMAGE, SNIPE_ENERGY_COST, SNIPE_PSIONIC_BONUS, TILE_SIZE, TRANSFUSE_HEAL, TRANSFUSE_OVER_TIME, UnitType, VIPER_CONSUME_STEP, YAMATO_DAMAGE,
} from '../constants';
import { ABDUCT_PULL, BILE_FLIGHT, castTimes, faster, flightSeconds, JUMP_INTERRUPTED_COOLDOWN, PARASITIC_BOMB_DELAY } from '../data/castTimes';
import {
  abilityReadyAt, armorClass, armorShredEnd, cargoCount, atkFlashTimer, bileLandTime, bileLandX, bileLandY, blindingCloudEndTime, burrowed, castAbility, castLength,
  BUILDING, UNIT_TYPE, morphTarget, castStage, castStart, castTarget, castTargetGeneration, castX, castY, causticTarget, cloaked, commandMode, digState, draggedBy, draggedSince, draggedUntil, energy,
  empRevealEnd, transfuseEnd, faction, fungalEnd, fungalLandTime, fungalLandX, fungalLandY, hpCurrent, hpMax, injectQueue, injectTimer, isAir, jammedUntil, jumpChannelEnd, jumpCooldownEnd,
  jumpTargetX, jumpTargetY, kd8LandTime, kd8LandX, kd8LandY, killCount, lastCombatTime, loadedInto, movePathIndex, moveTargetX, moveTargetY, neuralEndTime,
  neuralTarget, parasiticBombCasterFaction, parasiticBombEndTime, POSITION, posX, posY, slowEndTime, slowFactor, snipeEnd, snipeHealth,
  snipeTarget, targetEntity, unitType, velX, velY,
} from '../ecs/components';
import { bodyGap } from '../ecs/bodies';
import { casting, CastStage, inTransit, stunned } from '../ecs/casting';
import { entityRef, hasComponents, resolveEntityRef, type EntityRef, type World } from '../ecs/world';
import { CommandType } from '../input/CommandQueue';
import { findNearestWalkableTile, tileToWorld, worldToTile, type MapData } from '../map/MapData';
import { cancelChannels, cancelWorkerActivity, setOrderRelationship } from '../simulation/OrderTransitions';
import { unitOrders } from '../simulation/Orders';
import type { SimulationEventSink } from '../simulation/SimulationEvents';
import { energyCost, readyAt } from './CasterChoice';
import { castRange } from './castRanges';
import { stowed } from './CargoSystem';
import { sideSees } from './FogSystem';
import { launch, moveProjectiles, type Projectile } from './Projectiles';
import { jammed } from './SpecialistSystem';
import { callOff } from './weapons';

/**
 * Abilities that take time. A cast has a stage of preparation, one of channelling and one of recovery, each with the length that Blizzard's data gives it
 * (data/castTimes.ts), and the unit stands all the while. Energy and cooldown are paid when the spell goes out, at the end of the preparation; a tongue or tentacle
 * goes out at the start. What flies is a projectile with a life of its own. Which orders wait and which break a cast off is settled in CastOrders.
 */

/** Alive, free, with the energy and past the cooldown. */
export function mayCast(eid: number, ability: CommandType, gameTime: number): boolean {
  if (hpCurrent[eid] <= 0 || casting(eid) || stunned(eid, gameTime) || jammed(eid, gameTime) || energy[eid] < energyCost(ability)) return false;
  return castTimes(ability).cooldown === undefined || readyAt(eid, ability) <= gameTime;
}

function pay(eid: number, ability: CommandType, gameTime: number): void {
  energy[eid] -= energyCost(ability);
  const { cooldown } = castTimes(ability);
  if (cooldown === undefined) return;
  if (ability === CommandType.TacticalJump) jumpCooldownEnd[eid] = gameTime + faster(cooldown);
  else abilityReadyAt[eid] = gameTime + faster(cooldown);
}

function stand(world: World, eid: number): void {
  unitOrders(world).clear(eid);
  cancelWorkerActivity(world, eid);
  cancelChannels(world, eid);
  setOrderRelationship(world, 'target', eid, -1);
  callOff(eid);
  targetEntity[eid] = -1;
  commandMode[eid] = CommandMode.Idle;
  moveTargetX[eid] = moveTargetY[eid] = -1;
  movePathIndex[eid] = -1;
  velX[eid] = velY[eid] = 0;
}

function enter(eid: number, stage: CastStage, length: number, gameTime: number): void {
  castStage[eid] = stage;
  castStart[eid] = gameTime;
  castLength[eid] = length;
}

/** Start a cast; the caller has seen to it that the unit may and that the target is right. `target` 0 = a spot. */
export function beginCast(world: World, eid: number, ability: CommandType, target: number, x: number, y: number, gameTime: number, events?: SimulationEventSink): void {
  const times = castTimes(ability);
  if (times.prep || times.channel || times.finish || times.tethered) {
    stand(world, eid);
    castAbility[eid] = ability;
    castTarget[eid] = target > 0 ? target : -1;
    castTargetGeneration[eid] = target > 0 ? world.generation[target] : 0;
    castX[eid] = x;
    castY[eid] = y;
    if (ability === CommandType.Snipe) snipeHealth[eid] = hpCurrent[eid];
    if (ability === CommandType.TacticalJump) { jumpTargetX[eid] = x; jumpTargetY[eid] = y; jumpChannelEnd[eid] = gameTime + faster(times.prep!); }
    if (times.tethered) {
      pay(eid, ability, gameTime);
      enter(eid, CastStage.Prepare, flightSeconds(ability, bodyGap(eid, target) / TILE_SIZE), gameTime);
      if (ability === CommandType.Abduct) events?.emit({ type: 'sound', cue: 'abduct', x: posX[eid], y: posY[eid] });
      return;
    }
    if (times.prep) { enter(eid, CastStage.Prepare, faster(times.prep), gameTime); return; }
  }
  goOff(world, eid, ability, target, x, y, gameTime, events);
}

/** The cast is over: the unit is free again. */
function release(eid: number): void {
  castAbility[eid] = castStage[eid] = 0;
  castStart[eid] = castLength[eid] = 0;
  castTarget[eid] = -1;
  snipeEnd[eid] = 0;
  jumpChannelEnd[eid] = 0;
}

/** Break a cast off, whoever or whatever does it, and settle what it costs. */
export function breakOff(world: World, eid: number, gameTime: number): void {
  const ability = castAbility[eid] as CommandType;
  if (ability === 0 || inTransit(eid)) return;
  const stage = castStage[eid];
  if (stage === CastStage.Prepare && ability === CommandType.Yamato) pay(eid, ability, gameTime);
  if (stage === CastStage.Prepare && ability === CommandType.TacticalJump) jumpCooldownEnd[eid] = gameTime + faster(JUMP_INTERRUPTED_COOLDOWN);
  if (stage === CastStage.Channel) {
    if (ability === CommandType.Snipe) energy[eid] += SNIPE_ENERGY_COST;
    if (ability === CommandType.CausticSpray) pay(eid, ability, gameTime);
    // Lets go of the mind it holds and stops the spray
    cancelChannels(world, eid);
  }
  release(eid);
}

/** The spell goes out. */
function goOff(world: World, eid: number, ability: CommandType, target: number, x: number, y: number, gameTime: number, events?: SimulationEventSink): void {
  const times = castTimes(ability);
  // What goes on until it is stopped has a cooldown that counts from there
  if (!times.tethered && !times.endless) pay(eid, ability, gameTime);
  switch (ability) {
    case CommandType.Yamato: case CommandType.ParasiticBomb: case CommandType.InterferenceMatrix: case CommandType.AntiArmorMissile: case CommandType.EMP:
      launch(world, ability, eid, target, target > 0 ? posX[target] : x, target > 0 ? posY[target] : y, gameTime, events);
      break;
    case CommandType.FungalGrowth:
      launch(world, ability, eid, 0, x, y, gameTime, events);
      fungalLandTime[eid] = gameTime + flightSeconds(ability, Math.hypot(x - posX[eid], y - posY[eid]) / TILE_SIZE);
      fungalLandX[eid] = x;
      fungalLandY[eid] = y;
      break;
    case CommandType.CorrosiveBile:
      bileLandTime[eid] = gameTime + faster(BILE_FLIGHT);
      bileLandX[eid] = x;
      bileLandY[eid] = y;
      launch(world, ability, eid, 0, x, y, gameTime, events, bileLandTime[eid]);
      break;
    case CommandType.KD8Charge:
      kd8LandTime[eid] = gameTime + KD8_DELAY;
      kd8LandX[eid] = x;
      kd8LandY[eid] = y;
      launch(world, ability, eid, 0, x, y, gameTime, events, kd8LandTime[eid]);
      break;
    case CommandType.BlindingCloud: {
      const clouds = cloudsByWorld.get(world) ?? [];
      cloudsByWorld.set(world, clouds);
      clouds.push({ x, y, owner: faction[eid], start: gameTime, end: gameTime + BLINDING_CLOUD_TIME });
      events?.emit({ type: 'sound', cue: 'cloud', x, y });
      break;
    }
    case CommandType.Transfuse:
      hpCurrent[target] = Math.min(hpMax[target], hpCurrent[target] + TRANSFUSE_HEAL);
      transfuseEnd[target] = gameTime + TRANSFUSE_OVER_TIME;
      events?.emit({ type: 'sound', cue: 'transfuse', x: posX[target], y: posY[target] });
      break;
    case CommandType.InjectLarva:
      if (injectTimer[target] > 0) injectQueue[target]++; else injectTimer[target] = gameTime + INJECT_LARVA_TIME;
      break;
    case CommandType.Abduct: catchPrey(world, eid, target, gameTime); break;
    case CommandType.NeuralParasite:
      setOrderRelationship(world, 'neural', eid, target);
      neuralEndTime[eid] = gameTime + faster(times.channel!);
      break;
    case CommandType.Snipe:
      snipeTarget[eid] = target;
      snipeEnd[eid] = gameTime + faster(times.channel!);
      break;
    case CommandType.CausticSpray: setOrderRelationship(world, 'caustic', eid, target); break;
    case CommandType.ViperConsume: events?.emit({ type: 'sound', cue: 'consume', x: posX[target], y: posY[target] }); break;
    case CommandType.TacticalJump:
      events?.emit({ type: 'warp', x: posX[eid], y: posY[eid], leaves: true });
      jumpChannelEnd[eid] = 0;
      loadedInto[eid] = eid;
      break;
    default: break;
  }
  if (castAbility[eid] !== ability) return;
  if (times.channel) enter(eid, CastStage.Channel, faster(times.channel), gameTime);
  else if (times.finish) enter(eid, CastStage.Finish, faster(times.finish), gameTime);
  else release(eid);
}

/** The target of a cast as long as the spell can still have it, or 0. */
function heldTarget(world: World, eid: number, map?: MapData): number {
  const target = castTarget[eid];
  if (target < 1 || world.generation[target] !== castTargetGeneration[eid] || hpCurrent[target] <= 0 || loadedInto[target] > 0 || !hasComponents(world, target, POSITION)) return 0;
  const ability = castAbility[eid];
  const { slop, sight } = castTimes(ability);
  if (slop !== undefined && bodyGap(eid, target) > (castRange(ability) + slop) * TILE_SIZE) return 0;
  return sight && !sideSees(world, faction[eid], target, map) ? 0 : target;
}

/** What a unit holding a spell does each step. False = it has to let go. */
function hold(world: World, eid: number, target: number, dt: number, gameTime: number): boolean {
  switch (castAbility[eid]) {
    case CommandType.Snipe:
      // Any damage spoils the aim
      if (hpCurrent[eid] < snipeHealth[eid] || (armorClass[target] & ArmorClass.Biological) === 0) return false;
      snipeHealth[eid] = hpCurrent[eid];
      return true;
    case CommandType.CausticSpray: return causticTarget[eid] === target;
    case CommandType.NeuralParasite: return neuralTarget[eid] === target;
    case CommandType.ViperConsume: {
      const { seconds, life, energy: gain } = VIPER_CONSUME_STEP;
      const meals = Math.floor((gameTime + dt / 2 - castStart[eid]) / seconds) - Math.floor((gameTime - dt / 2 - castStart[eid]) / seconds);
      if (meals > 0) {
        if (hpCurrent[target] <= life) return false;
        hpCurrent[target] -= life;
        energy[eid] = Math.min(200, energy[eid] + gain);
      }
      return energy[eid] < 200;
    }
    default: return true;
  }
}

function finishChannel(world: World, eid: number, target: number, gameTime: number, map?: MapData, events?: SimulationEventSink): void {
  if (castAbility[eid] === CommandType.Snipe) {
    const damage = SNIPE_DAMAGE + ((armorClass[target] & ArmorClass.Psionic) !== 0 ? SNIPE_PSIONIC_BONUS : 0);
    hpCurrent[target] = Math.max(0, hpCurrent[target] - damage);
    lastCombatTime[target] = gameTime;
    if (hpCurrent[target] <= 0) killCount[eid]++;
    answer(world, target, eid, map, gameTime);
    atkFlashTimer[eid] = 0.12;
    events?.emit({ type: 'projectile', fromX: posX[eid], fromY: posY[eid], toX: posX[target], toY: posY[target], unitType: UnitType.Ghost, speed: 900, time: gameTime });
    events?.emit({ type: 'damage-indicator', damage: { x: posX[target], y: posY[target], amount: damage, time: gameTime, color: 0x00ccff } });
    events?.emit({ type: 'sound', cue: 'snipe', x: posX[eid], y: posY[eid] });
  }
  cancelChannels(world, eid);
  release(eid);
}

export interface Cloud { readonly x: number; readonly y: number; readonly owner: number; readonly start: number; readonly end: number }
const cloudsByWorld = new WeakMap<World, Cloud[]>();
const NO_CLOUDS: readonly Cloud[] = [];
/** Blinding Clouds hanging in the air, for the rules and for whoever draws them. */
export const activeClouds = (world: World): readonly Cloud[] => cloudsByWorld.get(world) ?? NO_CLOUDS;

function processClouds(world: World, gameTime: number): void {
  const clouds = cloudsByWorld.get(world);
  if (!clouds) return;
  for (let i = clouds.length - 1; i >= 0; i--) {
    const cloud = clouds[i];
    if (gameTime >= cloud.end) { clouds.splice(i, 1); continue; }
    eachInArea(world, CLOUD_AREA, cloud.owner, cloud.x, cloud.y, undefined, (eid) => {
      blindingCloudEndTime[eid] = gameTime + BLINDING_CLOUD_DURATION;
      // Whoever shoots out of a bunker cannot see either
      if (cargoCount[eid] > 0) for (let crew = 1; crew < world.nextEid; crew++) if (loadedInto[crew] === eid) blindingCloudEndTime[crew] = gameTime + BLINDING_CLOUD_DURATION;
    });
  }
}

const EMP_REVEAL_TIME = faster(10);

/** A spell has arrived. `target` is the unit it was meant for, 0 when there is none or it got away. */
function land(world: World, flight: Projectile, target: number, gameTime: number, map?: MapData, events?: SimulationEventSink): void {
  const { owner } = flight;
  const x = flight.toX;
  const y = flight.toY;
  const caster = resolveEntityRef(world, flight.caster) ?? 0;
  switch (flight.ability) {
    case CommandType.Yamato:
      if (target === 0) return;
      hpCurrent[target] = Math.max(0, hpCurrent[target] - YAMATO_DAMAGE);
      lastCombatTime[target] = gameTime;
      if (hpCurrent[target] <= 0 && caster > 0) killCount[caster]++;
      answer(world, target, caster, map, gameTime);
      events?.emit({ type: 'damage-indicator', damage: { x, y, amount: YAMATO_DAMAGE, time: gameTime, color: 0xff6600 } });
      events?.emit({ type: 'camera-shake', amount: 8 }); // Yamato is the biggest gun — heavy shake
      events?.emit({ type: 'sound', cue: 'yamato', x, y });
      return;
    case CommandType.EMP:
      eachInArea(world, EMP_AREA, owner, x, y, undefined, (eid) => { energy[eid] = Math.max(0, energy[eid] - EMP_ENERGY_DRAIN); if (burrowed[eid] === 0) empRevealEnd[eid] = gameTime + EMP_REVEAL_TIME; answer(world, eid, caster, map, gameTime); });
      events?.emit({ type: 'sound', cue: 'emp', x, y });
      return;
    case CommandType.FungalGrowth:
      eachInArea(world, FUNGAL_AREA, owner, x, y, undefined, (eid) => {
        // A second cloud starts the time again but does not bite twice as hard
        fungalEnd[eid] = gameTime + FUNGAL_TIME;
        // Ultralisks cannot be slowed (Frenzied)
        if (unitType[eid] !== UnitType.Ultralisk) { slowFactor[eid] = FUNGAL_SLOW; slowEndTime[eid] = gameTime + FUNGAL_TIME; }
        answer(world, eid, caster, map, gameTime);
      });
      if (caster > 0) fungalLandTime[caster] = fungalLandX[caster] = fungalLandY[caster] = 0;
      events?.emit({ type: 'sound', cue: 'fungal-growth', x, y });
      events?.emit({ type: 'camera-shake', amount: 3 }); // Fungal — light shake
      return;
    case CommandType.CorrosiveBile:
      eachInArea(world, BILE_AREA, owner, x, y, undefined, (eid) => { hurt(eid, BILE_DAMAGE, gameTime); answer(world, eid, caster, map, gameTime); });
      if (caster > 0) bileLandTime[caster] = bileLandX[caster] = bileLandY[caster] = 0;
      events?.emit({ type: 'sound', cue: 'bile-impact', x, y });
      events?.emit({ type: 'camera-shake', amount: 5 }); // Bile impact — medium shake
      return;
    case CommandType.KD8Charge:
      eachInArea(world, KD8_AREA, owner, x, y, undefined, (eid) => { hurt(eid, KD8_DAMAGE, gameTime); answer(world, eid, caster, map, gameTime); if (map) knockBack(world, eid, x, y, caster, gameTime, map); });
      if (caster > 0) kd8LandTime[caster] = kd8LandX[caster] = kd8LandY[caster] = 0;
      events?.emit({ type: 'sound', cue: 'hit-small', x, y });
      events?.emit({ type: 'camera-shake', amount: 3 }); // KD8 Charge — light shake
      return;
    case CommandType.ParasiticBomb:
      if (target === 0) return;
      // It bites from PARASITIC_BOMB_DURATION before its end on
      parasiticBombEndTime[target] = gameTime + faster(PARASITIC_BOMB_DELAY) + PARASITIC_BOMB_DURATION;
      parasiticBombCasterFaction[target] = owner;
      answer(world, target, caster, map, gameTime);
      events?.emit({ type: 'sound', cue: 'cloud', x, y });
      return;
    case CommandType.InterferenceMatrix:
      if (target === 0) return;
      jammedUntil[target] = gameTime + INTERFERENCE.duration;
      targetEntity[target] = -1;
      return;
    case CommandType.AntiArmorMissile:
      eachInArea(world, ANTI_ARMOR_AREA, owner, x, y, undefined, (eid) => { armorShredEnd[eid] = gameTime + ANTI_ARMOR.duration; answer(world, eid, caster, map, gameTime); });
      return;
    default: return;
  }
}
const hurt = (eid: number, damage: number, gameTime: number): void => {
  hpCurrent[eid] = Math.max(0, hpCurrent[eid] - damage);
  lastCombatTime[eid] = gameTime;
};
const FUNGAL_TIME = 3;
const FUNGAL_SLOW = 0.75;
const BILE_DAMAGE = 60;

// ── Abduct and knockback ──

/** A unit thrown somewhere: it sets off after `delay` and takes `flight`, both in seconds, and is there at `draggedUntil`. */
interface Pull { readonly prey: EntityRef; readonly fromX: number; readonly fromY: number; readonly toX: number; readonly toY: number; readonly delay: number; readonly flight: number }
const pullsByWorld = new WeakMap<World, Pull[]>();

/** The tongue has its prey: orders forgotten, dug out, helpless, and off to where the Viper stands now, even if that dies on the way. */
function catchPrey(world: World, viper: number, prey: number, gameTime: number): void {
  const ref = entityRef(world, prey);
  if (!ref) return;
  breakOff(world, prey, gameTime);
  stand(world, prey);
  if (digState[prey] !== 0 || burrowed[prey] === 1) burrowed[prey] = cloaked[prey] = digState[prey] = 0;
  // Something that flies cannot end up inside the Viper
  const way = Math.hypot(posX[prey] - posX[viper], posY[prey] - posY[viper]) || 1;
  const short = isAir[prey] === 1 ? Math.min(way, TILE_SIZE * 1.5) / way : 0;
  const pulls = pullsByWorld.get(world) ?? [];
  pullsByWorld.set(world, pulls);
  // Whatever else was carrying it lets go
  for (let i = pulls.length - 1; i >= 0; i--) if (resolveEntityRef(world, pulls[i].prey) === prey) pulls.splice(i, 1);
  pulls.push({
    prey: ref, fromX: posX[prey], fromY: posY[prey], toX: posX[viper] + (posX[prey] - posX[viper]) * short, toY: posY[viper] + (posY[prey] - posY[viper]) * short,
    delay: faster(ABDUCT_PULL.delay), flight: faster(ABDUCT_PULL.flight),
  });
  draggedSince[prey] = gameTime;
  draggedUntil[prey] = gameTime + faster(ABDUCT_PULL.delay + ABDUCT_PULL.flight);
  draggedBy[prey] = viper;
}

/** Where a KD8 Charge throws to, in tiles from its middle (ReaperKD8Knockback), and how long the victim is helpless, in normal seconds. */
const KNOCKBACK_TO = 3;
const KNOCKBACK_TIME = 1.0625;
/** Ultralisks and Thors are too heavy to be thrown. */
const HEAVY: ReadonlySet<number> = new Set([UnitType.Ultralisk, UnitType.Thor]);

/** Throw a ground unit away from a blast, as far as there is ground on its own level to land on. */
function knockBack(world: World, eid: number, x: number, y: number, from: number, gameTime: number, map: MapData): void {
  if (hpCurrent[eid] <= 0 || isAir[eid] === 1 || burrowed[eid] === 1 || HEAVY.has(unitType[eid]) || morphTarget[eid] > 0 || draggedUntil[eid] > gameTime
    || hasComponents(world, eid, BUILDING) || !hasComponents(world, eid, UNIT_TYPE)) return;
  const ref = entityRef(world, eid);
  if (!ref) return;
  // Right on top of it, it goes away from whoever threw
  let dx = posX[eid] - x;
  let dy = posY[eid] - y;
  if (Math.hypot(dx, dy) < 1) { dx = x - posX[from]; dy = y - posY[from]; }
  const length = Math.hypot(dx, dy) || 1;
  const way = KNOCKBACK_TO * TILE_SIZE - Math.min(KNOCKBACK_TO * TILE_SIZE, Math.hypot(posX[eid] - x, posY[eid] - y));
  const level = (px: number, py: number): number => { const t = worldToTile(px, py); return map.elevation[t.row * map.cols + t.col]; };
  const open = (px: number, py: number): boolean => { const t = worldToTile(px, py); return t.col >= 0 && t.row >= 0 && t.col < map.cols && t.row < map.rows && map.walkable[t.row * map.cols + t.col] === 1; };
  const home = level(posX[eid], posY[eid]);
  let toX = posX[eid];
  let toY = posY[eid];
  for (let gone = TILE_SIZE / 4; gone <= way; gone += TILE_SIZE / 4) {
    const px = posX[eid] + (dx / length) * gone;
    const py = posY[eid] + (dy / length) * gone;
    if (!open(px, py) || level(px, py) !== home) break;
    toX = px;
    toY = py;
  }
  breakOff(world, eid, gameTime);
  const pulls = pullsByWorld.get(world) ?? [];
  pullsByWorld.set(world, pulls);
  pulls.push({ prey: ref, fromX: posX[eid], fromY: posY[eid], toX, toY, delay: 0, flight: faster(KNOCKBACK_TIME) });
  draggedSince[eid] = gameTime;
  draggedUntil[eid] = gameTime + faster(KNOCKBACK_TIME);
}

function processPulls(world: World, dt: number, gameTime: number, map?: MapData): void {
  const pulls = pullsByWorld.get(world);
  if (!pulls) return;
  for (let i = pulls.length - 1; i >= 0; i--) {
    const { prey, fromX, fromY, toX, toY, delay, flight } = pulls[i];
    const eid = resolveEntityRef(world, prey) ?? 0;
    if (eid === 0 || hpCurrent[eid] <= 0) { pulls.splice(i, 1); continue; }
    const done = gameTime + dt / 2 >= draggedUntil[eid];
    const u = done ? 1 : Math.max(0, (gameTime - draggedSince[eid] - delay) / flight);
    posX[eid] = fromX + (toX - fromX) * u;
    posY[eid] = fromY + (toY - fromY) * u;
    velX[eid] = velY[eid] = 0;
    if (!done) continue;
    pulls.splice(i, 1);
    draggedUntil[eid] = 0;
    draggedBy[eid] = -1;
    if (isAir[eid] === 1 || !map) continue;
    const tile = worldToTile(toX, toY);
    const open = findNearestWalkableTile(map, tile.col, tile.row);
    if (!open || (open.col === tile.col && open.row === tile.row)) continue;
    const at = tileToWorld(open.col, open.row);
    posX[eid] = at.x;
    posY[eid] = at.y;
  }
}

// ── Every step ──

/** Put a Creep Tumor down for a Queen who is done with the preparations. */
export type Plant = (queen: number, x: number, y: number) => void;

export function castSystem(world: World, dt: number, gameTime: number, events?: SimulationEventSink, map?: MapData, plant?: Plant): void {
  moveProjectiles(world, dt, gameTime, (flight, target) => land(world, flight, target, gameTime, map, events));
  processPulls(world, dt, gameTime, map);
  processClouds(world, gameTime);
  for (let eid = 1; eid < world.nextEid; eid++) {
    const ability = castAbility[eid] as CommandType;
    if (ability === 0) continue;
    if (hpCurrent[eid] <= 0) { breakOff(world, eid, gameTime); continue; }
    const over = gameTime + dt / 2 >= castStart[eid] + castLength[eid];
    if (castStage[eid] === CastStage.Finish) {
      if (!over) { if (!inTransit(eid) && stunned(eid, gameTime)) release(eid); continue; }
      if (inTransit(eid)) arrive(eid, events);
      release(eid);
      continue;
    }
    const pinned = ability === CommandType.TacticalJump && fungalEnd[eid] > gameTime;
    if (stunned(eid, gameTime) || jammed(eid, gameTime) || stowed(eid) || pinned) { breakOff(world, eid, gameTime); continue; }
    const aimed = castTarget[eid] > 0;
    const target = aimed ? heldTarget(world, eid, map) : 0;
    if (aimed && target === 0) { breakOff(world, eid, gameTime); continue; }
    if (castStage[eid] === CastStage.Channel) {
      if (!hold(world, eid, target, dt, gameTime)) breakOff(world, eid, gameTime);
      else if (over && !castTimes(ability).endless) finishChannel(world, eid, target, gameTime, map, events);
    } else if (over) {
      // An EMP during the preparation can leave it without the energy
      if (!castTimes(ability).tethered && energy[eid] < energyCost(ability)) breakOff(world, eid, gameTime);
      else if (ability === CommandType.PlantTumor) { plant?.(eid, castX[eid], castY[eid]); release(eid); }
      else goOff(world, eid, ability, target, castX[eid], castY[eid], gameTime, events);
    }
  }
}

function arrive(eid: number, events?: SimulationEventSink): void {
  posX[eid] = jumpTargetX[eid];
  posY[eid] = jumpTargetY[eid];
  loadedInto[eid] = 0;
  events?.emit({ type: 'warp', x: posX[eid], y: posY[eid], leaves: false });
}
