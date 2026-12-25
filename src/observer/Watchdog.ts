import { jumping } from '../ecs/jumping';
import { casting, stunned } from '../ecs/casting';
import { BuildingType, BuildState, CommandMode, Faction, isOverlord, isTownHall, MAX_ENTITIES, Mobility, SiegeMode, TILE_SIZE, UnitType, WorkerState } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { UNIT_DEFS } from '../data/units';
import { bodyGap } from '../ecs/bodies';
import {
  ATTACK, atkDamage, atkLastTime, bodyRadius, BUILDING, buildingType, buildProgress, buildState, burrowed, canTargetAir, canTargetGround, cloaked, commandMode, faction, hpCurrent, isAir, loadedInto,
  mobility, morphTarget, MOVEMENT, movePathIndex, moveSpeed, posX, posY, prodProgress, prodUnitType, resourceRemaining, revealed, siegeMode, slowEndTime, stoppedAt, targetEntity, UNIT_TYPE, unitType, velX, velY,
  WORKER, workerCarrying, workerState, workerTargetEid,
} from '../ecs/components';
import { spatialHash } from '../ecs/SpatialHash';
import { hasComponents, type World } from '../ecs/world';
import { worldToTile, type MapData } from '../map/MapData';
import { unitOrders } from '../simulation/Orders';
import { pendingCast } from '../systems/CastOrders';
import { rooted } from '../systems/SpecialistSystem';
import { weaponRange } from '../systems/weapons';
import { routeTo } from '../map/Routes';
import { closedByTank } from '../systems/SiegedGround';

/** What a unit can get wrong. */
export type Trouble =
  | 'stuck' | 'jitter' | 'gave-up' | 'torn' | 'cast' | 'wall' | 'passive' | 'no-attack' | 'idle-worker' | 'slow-worker' | 'forgotten' | 'construction' | 'production';

export const TROUBLE_TEXT: Record<Trouble, string> = {
  stuck: 'has an order but does not get anywhere',
  jitter: 'runs back and forth on the spot',
  'gave-up': 'stopped far from where it was sent',
  torn: 'is sent back and forth between two places',
  cast: 'cannot get close enough to use its ability',
  wall: 'stands inside something solid',
  passive: 'stands next to an enemy without fighting',
  'no-attack': 'has a target but does not attack it',
  'idle-worker': 'has nothing to do',
  'slow-worker': 'mines without bringing anything home',
  forgotten: 'has waited far from home for a long time',
  construction: 'is unfinished and nobody works on it',
  production: 'has made no progress on its unit',
};

export interface Report {
  readonly kind: Trouble;
  readonly eid: number;
  readonly owner: Faction;
  readonly name: string;
  readonly since: number;
  readonly x: number;
  readonly y: number;
  /** Facts for whoever looks for the cause. */
  readonly detail: string;
}

/** Game seconds between looks, and how long each thing may last. */
const LOOK = 0.5;
const PATIENCE: Record<Trouble, number> = {
  stuck: 5, jitter: 6, 'gave-up': 0.5, torn: 0, cast: 12, wall: 3, passive: 4, 'no-attack': 6, 'idle-worker': 8, 'slow-worker': 40, forgotten: 60, construction: 25, production: 60,
};
const KINDS = Object.keys(PATIENCE) as Trouble[];
const SOLDIER_RADIUS = 16 * TILE_SIZE;
const DANGER_RADIUS = 8 * TILE_SIZE;
const HOME_RADIUS = 25 * TILE_SIZE;
const JITTER_LOOKS = 12;
/** Two orders this close together mean the same place. */
const SAME_PLACE = 4 * TILE_SIZE;
/** This many changes of mind and back again, each within so many seconds of the last, are too many. */
const TURNS = 4;
const TURN_SECONDS = 3;

/** Looks over the units a few times a second and reports the ones that seem confused. It changes nothing in the match. */
export class Watchdog {
  readonly reports: Report[] = [];
  /** Called for every new report. */
  onReport?: (report: Report) => void;
  private nextLook = 0;
  private readonly generation = new Uint32Array(MAX_ENTITIES);
  /** Since when each trouble has lasted, one row per kind; 0 when all is well. A reported one is negative until it ends. */
  private readonly since = KINDS.map(() => new Float32Array(MAX_ENTITIES));
  private readonly anchorX = new Float32Array(MAX_ENTITIES);
  private readonly anchorY = new Float32Array(MAX_ENTITIES);
  private readonly lastX = new Float32Array(MAX_ENTITIES);
  private readonly lastY = new Float32Array(MAX_ENTITIES);
  private readonly travelled = new Float32Array(MAX_ENTITIES);
  private readonly strayed = new Float32Array(MAX_ENTITIES);
  private readonly windowX = new Float32Array(MAX_ENTITIES);
  private readonly windowY = new Float32Array(MAX_ENTITIES);
  private readonly looks = new Uint8Array(MAX_ENTITIES);
  private readonly fought = new Uint8Array(MAX_ENTITIES);
  /** Where the last order sent it; -1 when that was no place, or when it got there. */
  private readonly goalX = new Float32Array(MAX_ENTITIES).fill(-1);
  private readonly goalY = new Float32Array(MAX_ENTITIES);
  private readonly stopBefore = new Float32Array(MAX_ENTITIES);
  /** Where it is meant to go, where it was meant to go before that, and how often those two took turns. */
  private readonly ideaX = new Float32Array(MAX_ENTITIES).fill(-1);
  private readonly ideaY = new Float32Array(MAX_ENTITIES);
  private readonly formerX = new Float32Array(MAX_ENTITIES).fill(-1);
  private readonly formerY = new Float32Array(MAX_ENTITIES);
  private readonly turns = new Uint8Array(MAX_ENTITIES);
  private readonly turnedAt = new Float32Array(MAX_ENTITIES);
  /** Units with new orders since the last tick, and where the last of them leads. */
  private readonly sent: number[] = [];
  private readonly sentX = new Float32Array(MAX_ENTITIES);
  private readonly sentY = new Float32Array(MAX_ENTITIES);
  private readonly heardStop = new Float32Array(MAX_ENTITIES);
  private readonly lastJob = new Int32Array(MAX_ENTITIES);
  private readonly hiding = new Uint8Array(MAX_ENTITIES);
  private readonly hidingUntil = new Float32Array(MAX_ENTITIES);
  /** Progress of construction, production or a worker's round trip at the last change. */
  private readonly progress = new Float32Array(MAX_ENTITIES);

  constructor(private readonly world: World, private readonly map: MapData) {
    // Looking twice a second would miss an order that is carried out within half a second
    unitOrders(world).onIssue = (eid, order) => {
      if (world.generation[eid] !== this.generation[eid]) this.forget(eid);
      const place = (order.kind === 'Move' || order.kind === 'AttackMove') && !order.target;
      this.goalX[eid] = place ? order.x : -1;
      this.goalY[eid] = order.y;
      this.stopBefore[eid] = stoppedAt[eid];
      this.sent.push(eid);
      this.sentX[eid] = order.x;
      this.sentY[eid] = order.y;
    };
  }

  /** Take note of a new idea of where a unit should be. */
  private meant(eid: number, x: number, y: number, time: number): void {
    if (this.ideaX[eid] < 0 || Math.hypot(x - this.ideaX[eid], y - this.ideaY[eid]) > SAME_PLACE) {
      const back = this.formerX[eid] >= 0 && time - this.turnedAt[eid] < TURN_SECONDS && Math.hypot(x - this.formerX[eid], y - this.formerY[eid]) <= SAME_PLACE;
      this.turns[eid] = back ? Math.min(TURNS, this.turns[eid] + 1) : 0;
      this.turnedAt[eid] = time;
      this.formerX[eid] = this.ideaX[eid];
      this.formerY[eid] = this.ideaY[eid];
    }
    this.ideaX[eid] = x;
    this.ideaY[eid] = y;
  }

  /** Every tick: where units are sent, whether by order, to a halt or to work. */
  private listen(time: number): void {
    const { world } = this;
    for (const eid of this.sent) this.meant(eid, this.sentX[eid], this.sentY[eid], time);
    this.sent.length = 0;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (world.generation[eid] !== this.generation[eid]) this.forget(eid);
      if (stoppedAt[eid] !== this.heardStop[eid]) {
        this.heardStop[eid] = stoppedAt[eid];
        if (stoppedAt[eid] > 0 && !unitOrders(world).active(eid)) this.meant(eid, posX[eid], posY[eid], time);
      }
      const job = workerState[eid] === WorkerState.MovingToResource ? workerTargetEid[eid] : 0;
      if (job > 0 && job !== this.lastJob[eid]) { this.lastJob[eid] = job; this.meant(eid, posX[job], posY[job], time); }
    }
  }

  /** Count of reports by kind. */
  tally(): Map<Trouble, number> {
    const tally = new Map<Trouble, number>();
    for (const { kind } of this.reports) tally.set(kind, (tally.get(kind) ?? 0) + 1);
    return tally;
  }

  update(time: number): void {
    this.listen(time);
    if (time < this.nextLook) return;
    this.nextLook = time + LOOK;
    const { world } = this;
    for (let eid = 1; eid < world.nextEid; eid++) {
      if (world.generation[eid] !== this.generation[eid]) this.forget(eid);
      if (hpCurrent[eid] <= 0 || (faction[eid] !== Faction.Terran && faction[eid] !== Faction.Zerg)) continue;
      if (hasComponents(world, eid, BUILDING)) {
        this.lookAtStructure(eid, time);
        if (mobility[eid] === Mobility.Loose) this.lookAtUnit(eid, time);
      }
      else if (hasComponents(world, eid, UNIT_TYPE | MOVEMENT)) this.lookAtUnit(eid, time);
    }
  }

  private forget(eid: number): void {
    this.generation[eid] = this.world.generation[eid];
    for (const row of this.since) row[eid] = 0;
    this.anchorX[eid] = this.lastX[eid] = this.windowX[eid] = posX[eid];
    this.anchorY[eid] = this.lastY[eid] = this.windowY[eid] = posY[eid];
    this.travelled[eid] = this.looks[eid] = this.strayed[eid] = this.fought[eid] = 0;
    this.progress[eid] = 0;
    this.goalX[eid] = this.ideaX[eid] = this.formerX[eid] = -1;
    this.turns[eid] = this.lastJob[eid] = this.hidingUntil[eid] = 0;
    this.heardStop[eid] = stoppedAt[eid];
  }

  private note(kind: Trouble, eid: number, bad: boolean, time: number, detail: () => string): void {
    const row = this.since[KINDS.indexOf(kind)];
    if (!bad) { row[eid] = 0; return; }
    if (row[eid] < 0) return;
    if (row[eid] === 0) row[eid] = time;
    if (time - row[eid] < PATIENCE[kind]) return;
    const structure = hasComponents(this.world, eid, BUILDING);
    const report: Report = {
      kind, eid, owner: faction[eid], since: row[eid], x: posX[eid], y: posY[eid], detail: detail(),
      name: (structure ? BUILDING_DEFS[buildingType[eid]]?.name : UNIT_DEFS[unitType[eid]]?.name) ?? 'Unit',
    };
    row[eid] = -1;
    this.reports.push(report);
    this.onReport?.(report);
  }

  /** In a crowd, the ones behind have to wait for the ones who are already shooting. Enemies in the way are nobody's mistake either. */
  private heldUp(eid: number, time: number): boolean {
    for (const other of spatialHash.queryRadius(posX[eid], posY[eid], 2 * TILE_SIZE)) {
      if (other === eid || hpCurrent[other] <= 0 || isAir[other] !== isAir[eid] || (faction[other] === faction[eid] && time - atkLastTime[other] > 2.5)) continue;
      const dx = posX[other] - posX[eid];
      const dy = posY[other] - posY[eid];
      if (Math.hypot(dx, dy) < bodyRadius[eid] + bodyRadius[other] + 8 && dx * velX[eid] + dy * velY[eid] > 0) return true;
    }
    return false;
  }

  private lookAtStructure(eid: number, time: number): void {
    const underConstruction = buildState[eid] === BuildState.UnderConstruction;
    const value = underConstruction ? buildProgress[eid] : prodUnitType[eid] > 0 ? 1 + prodProgress[eid] : 0;
    const still = value === this.progress[eid];
    this.progress[eid] = value;
    // Nobody is sent to a site that the enemy holds
    const abandoned = underConstruction && still && !this.soldierNear(eid, posX[eid], posY[eid], SOLDIER_RADIUS);
    this.note('construction', eid, abandoned, time, () => `${Math.round(buildProgress[eid] * 100)}% done`);
    this.note('production', eid, !underConstruction && value > 0 && still, time, () => `${UNIT_DEFS[prodUnitType[eid]]?.name}, ${prodProgress[eid].toFixed(1)} s left`);
  }

  private lookAtUnit(eid: number, time: number): void {
    const { world, map } = this;
    const mode = commandMode[eid] as CommandMode;
    const helpless = loadedInto[eid] > 0 || morphTarget[eid] !== 0 || stunned(eid, time) || casting(eid) || slowEndTime[eid] > time || moveSpeed[eid] <= 0;
    const planted = helpless || rooted(eid) || burrowed[eid] === 1 || siegeMode[eid] !== SiegeMode.Mobile;
    const attacking = time - atkLastTime[eid] < 2.5;
    const worker = hasComponents(world, eid, WORKER);
    const working = worker && (workerState[eid] !== WorkerState.Idle || mode === CommandMode.Build);
    const facts = (): string => this.describe(eid);

    // Getting nowhere
    const moved = Math.hypot(posX[eid] - this.anchorX[eid], posY[eid] - this.anchorY[eid]);
    const still = moved < TILE_SIZE * 0.6;
    if (!still) { this.anchorX[eid] = posX[eid]; this.anchorY[eid] = posY[eid]; }
    const queueing = still && movePathIndex[eid] >= 0 && this.heldUp(eid, time);
    this.note('stuck', eid, still && !queueing && movePathIndex[eid] >= 0 && !planted && !attacking && workerState[eid] !== WorkerState.Mining && !(unitType[eid] === UnitType.Medivac && targetEntity[eid] > 0), time, facts);

    // Busy legs, no progress
    this.travelled[eid] += Math.hypot(posX[eid] - this.lastX[eid], posY[eid] - this.lastY[eid]);
    this.lastX[eid] = posX[eid];
    this.lastY[eid] = posY[eid];
    this.strayed[eid] = Math.max(this.strayed[eid], Math.hypot(posX[eid] - this.windowX[eid], posY[eid] - this.windowY[eid]));
    // Whoever shoots between its steps is in a fight, where targets change and lines give way; a miner walks to and fro
    if (attacking || working) this.fought[eid] = 1;
    if (++this.looks[eid] >= JITTER_LOOKS) {
      const net = Math.hypot(posX[eid] - this.windowX[eid], posY[eid] - this.windowY[eid]);
      // Out and back again is fine; never getting anywhere is not
      const restless = this.travelled[eid] > 5 * TILE_SIZE && net < TILE_SIZE && this.strayed[eid] < 2 * TILE_SIZE && this.fought[eid] === 0 && !planted && mode !== CommandMode.Patrol;
      this.note('jitter', eid, restless, time, facts);
      if (restless) this.note('jitter', eid, true, time + PATIENCE.jitter, facts);
      this.windowX[eid] = posX[eid];
      this.windowY[eid] = posY[eid];
      this.travelled[eid] = this.looks[eid] = this.strayed[eid] = this.fought[eid] = 0;
    }

    // An order that ended early
    const order = unitOrders(world).active(eid);
    if (order) {
      this.note('gave-up', eid, false, time, facts);
    } else if (this.goalX[eid] >= 0 && stoppedAt[eid] !== this.stopBefore[eid]) {
      this.goalX[eid] = -1; // told to stop there
    } else if (this.goalX[eid] >= 0) {
      const short = Math.hypot(posX[eid] - this.goalX[eid], posY[eid] - this.goalY[eid]);
      const abandoned = !order && mode === CommandMode.Idle && !planted && !attacking && !working && short > 6 * TILE_SIZE + moveSpeed[eid] * LOOK && this.couldGoOn(eid);
      this.note('gave-up', eid, abandoned, time, () => `${(short / TILE_SIZE).toFixed(0)} tiles short of its goal; ${facts()}`);
      if (!abandoned) this.goalX[eid] = -1;
    }

    this.note('torn', eid, this.turns[eid] >= TURNS && time - this.turnedAt[eid] < TURN_SECONDS, time,
      () => `between ${Math.floor(this.formerX[eid] / TILE_SIZE)},${Math.floor(this.formerY[eid] / TILE_SIZE)} and ${Math.floor(this.ideaX[eid] / TILE_SIZE)},${Math.floor(this.ideaY[eid] / TILE_SIZE)}; ${facts()}`);

    this.note('cast', eid, pendingCast(world, eid) !== undefined && still, time, () => `ability ${pendingCast(world, eid)}; ${facts()}`);

    const tile = worldToTile(posX[eid], posY[eid]);
    const solid = isAir[eid] === 0 && !jumping(eid) && loadedInto[eid] === 0 && map.walkable[tile.row * map.cols + tile.col] !== 1 && !closedByTank(map, tile.row * map.cols + tile.col) && !working;
    this.note('wall', eid, solid, time, facts);

    if (mobility[eid] !== Mobility.Fixed) this.note('forgotten', eid, mode === CommandMode.Idle && !order && still, time, facts);

    if (worker) {
      this.note('idle-worker', eid, !working && mode === CommandMode.Idle && !attacking && !this.waitsForHall(eid) && !this.hides(eid, time), time, facts);
      const load = workerCarrying[eid] > 0 ? 1 : 2;
      const trip = workerState[eid] === WorkerState.Idle || workerState[eid] === WorkerState.Repairing ? 0 : load;
      const same = trip !== 0 && trip === this.progress[eid];
      this.progress[eid] = trip;
      this.note('slow-worker', eid, same, time, () => `target ${workerTargetEid[eid]} with ${Math.round(resourceRemaining[Math.max(0, workerTargetEid[eid])])} left; ${facts()}`);
      return;
    }

    if (!hasComponents(world, eid, ATTACK) || atkDamage[eid] <= 0 || helpless) return;
    const target = targetEntity[eid];
    this.note('no-attack', eid, target > 0 && hpCurrent[target] > 0 && faction[target] !== faction[eid] && still && !queueing && !attacking && !planted, time,
      () => `target ${this.nameOf(target)} ${(bodyGap(eid, target) / TILE_SIZE).toFixed(1)} tiles away, range ${(weaponRange(eid, isAir[target] === 1) / TILE_SIZE).toFixed(1)}; ${facts()}`);
    const foe = attacking || target > 0 || planted ? 0 : this.enemyInReach(eid);
    this.note('passive', eid, foe > 0 && still && mode !== CommandMode.Move, time, () => `${this.nameOf(foe)} ${(bodyGap(eid, foe) / TILE_SIZE).toFixed(1)} tiles away; ${facts()}`);

    const waiting = mode === CommandMode.Idle && !order && still && !planted && !attacking && !isOverlord(unitType[eid]);
    this.note('forgotten', eid, waiting && this.farFromHome(eid) && !this.atTower(eid), time, facts);
  }

  /** Before a closed wall an order ends as near as it gets; that is no mistake of the unit. */
  private couldGoOn(eid: number): boolean {
    const last = routeTo(eid, this.goalX[eid], this.goalY[eid], this.map).at(-1);
    return last !== undefined && Math.hypot(last[0] - this.goalX[eid], last[1] - this.goalY[eid]) <= 6 * TILE_SIZE;
  }

  private atTower(eid: number): boolean {
    return this.map.watchtowerPositions.some(({ col, row }) => Math.hypot(posX[eid] / TILE_SIZE - col, posY[eid] / TILE_SIZE - row) < 3);
  }

  private enemyInReach(eid: number): number {
    // A mine above ground has nothing to step up with: what is beyond its missile is not its business
    const slack = unitType[eid] === UnitType.WidowMine ? 0 : TILE_SIZE * 0.5;
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0 || loadedInto[other] > 0 || faction[other] === faction[eid] || (faction[other] !== Faction.Terran && faction[other] !== Faction.Zerg)) continue;
      if ((cloaked[other] === 1 || burrowed[other] === 1) && revealed[other] === 0) continue;
      const air = isAir[other] === 1;
      if (!(air ? canTargetAir : canTargetGround)[eid] || buildingType[other] === BuildingType.CreepTumor) continue;
      if (Math.abs(posX[other] - posX[eid]) > 20 * TILE_SIZE || Math.abs(posY[other] - posY[eid]) > 20 * TILE_SIZE) continue;
      if (hasComponents(this.world, other, UNIT_TYPE) && bodyGap(eid, other) <= weaponRange(eid, air) + slack) return other;
    }
    return 0;
  }

  /** Enemy soldiers are about: near the worker, or at every town hall it could work for or on the way there. Staying out of sight is no mistake. */
  private hides(eid: number, time: number): boolean {
    if (this.soldierNear(eid, posX[eid], posY[eid], SOLDIER_RADIUS)) return true;
    // Ways are costly to look for
    if (time >= this.hidingUntil[eid]) { this.hiding[eid] = this.cutOff(eid) ? 1 : 0; this.hidingUntil[eid] = time + 4; }
    return this.hiding[eid] === 1;
  }

  private cutOff(eid: number): boolean {
    let overrun = false;
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0 || faction[other] !== faction[eid] || !isTownHall(buildingType[other]) || buildState[other] !== BuildState.Complete || !hasComponents(this.world, other, BUILDING)) continue;
      if (!this.soldierNear(eid, posX[other], posY[other], SOLDIER_RADIUS) && !this.wayIsWatched(eid, other)) return false;
      overrun = true;
    }
    return overrun;
  }

  private wayIsWatched(eid: number, hall: number): boolean {
    let x = posX[eid], y = posY[eid];
    for (const [nextX, nextY] of routeTo(eid, posX[hall], posY[hall], this.map)) {
      const steps = Math.ceil(Math.hypot(nextX - x, nextY - y) / (4 * TILE_SIZE));
      for (let i = 1; i <= steps; i++) if (this.soldierNear(eid, x + (nextX - x) * i / steps, y + (nextY - y) * i / steps, DANGER_RADIUS)) return true;
      x = nextX;
      y = nextY;
    }
    return false;
  }

  /** Whether an enemy of this unit that can fight is this close to a point. */
  private soldierNear(eid: number, x: number, y: number, radius: number): boolean {
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0 || faction[other] === faction[eid] || (faction[other] !== Faction.Terran && faction[other] !== Faction.Zerg)) continue;
      if (atkDamage[other] <= 0 || !hasComponents(this.world, other, UNIT_TYPE | ATTACK) || hasComponents(this.world, other, BUILDING) || hasComponents(this.world, other, WORKER)) continue;
      if (Math.hypot(posX[other] - x, posY[other] - y) < radius) return true;
    }
    return false;
  }

  /** Its owner's only town halls are in the air, so there is nowhere to bring anything. */
  private waitsForHall(eid: number): boolean {
    let waiting = false;
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0 || faction[other] !== faction[eid] || !isTownHall(buildingType[other]) || !hasComponents(this.world, other, BUILDING)) continue;
      if (mobility[other] === Mobility.Fixed) return false;
      waiting = true;
    }
    return waiting;
  }

  private farFromHome(eid: number): boolean {
    for (let other = 1; other < this.world.nextEid; other++) {
      if (hpCurrent[other] <= 0 || faction[other] !== faction[eid] || !hasComponents(this.world, other, BUILDING) || buildingType[other] === BuildingType.CreepTumor) continue;
      if (Math.hypot(posX[other] - posX[eid], posY[other] - posY[eid]) < HOME_RADIUS) return false;
    }
    return true;
  }

  private nameOf(eid: number): string {
    return (hasComponents(this.world, eid, BUILDING) ? BUILDING_DEFS[buildingType[eid]]?.name : UNIT_DEFS[unitType[eid]]?.name) ?? `entity ${eid}`;
  }

  /** State of a unit in short, for reports. */
  describe(eid: number): string {
    const order = unitOrders(this.world).active(eid);
    const tile = worldToTile(posX[eid], posY[eid]);
    return `mode ${commandMode[eid]}, path ${movePathIndex[eid]}, target ${targetEntity[eid]}, order ${order ? `${order.kind} to ${Math.floor(order.x / TILE_SIZE)},${Math.floor(order.y / TILE_SIZE)}` : 'none'}, at ${tile.col},${tile.row}${hasComponents(this.world, eid, WORKER) ? `, worker ${workerState[eid]}` : ''}`;
  }
}
