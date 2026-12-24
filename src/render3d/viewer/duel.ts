import type { BufferAttribute, InstancedBufferAttribute } from 'three';
import { BuildingType, type CommandMode as Mode, CommandMode, Faction, MAX_ENTITIES, setActivePlayerFaction, SiegeMode, TILE_SIZE, UnitType, UpgradeType } from '../../constants';
import {
  atkCooldown, atkDamage, atkLastTime, atkMinRange, atkRange, bodyRadius, buildingType, burrowed, canTargetAir, canTargetGround, commandMode, hellbatMode, hpCurrent,
  hpMax, isAir, moveSpeed, posX, posY, resetComponents, revealed, targetEntity, vanished,
} from '../../ecs/components';
import { bodyGap } from '../../ecs/bodies';
import { createWorld, type World } from '../../ecs/world';
import type { CameraView } from '../../input/CameraView';
import { getElevation, generateMap, type MapData, type MapType } from '../../map/MapData';
import { DEVELOPMENT_MAX_UNIT_ORDERS } from '../../simulation/Orders';
import { Simulation } from '../../simulation/Simulation';
import { Spawner } from '../../simulation/Spawner';
import { toggleSiegeMode, vikingTransform } from '../../systems/CommandSystem';
import { weaponCooldown, weaponRange } from '../../systems/weapons';
import type { PlayerResources } from '../../types';
import { seedRng } from '../../utils/SeededRng';
import { isZergStructure, structureModel, unitModel } from '../entityModels';
import { UNIT_DEFS } from '../../data/units';
import type { QualitySetting } from '../quality';
import { WorldView } from '../WorldView';
import { factsOf, momentsOf } from './poses';

/**
 * Attackers and one target fight on a real map by the real rules, drawn by the game's own renderer with all effects. URL parameters:
 *   duel     attacker,target such as unit:11,unit:2 or structure:9,unit:11; unit:2*8 puts eight attackers in the field
 *   frames   pictures around the moment of contact (default 10)
 *   which    2 (default): an attack that follows another; 1: the one that opens the fight
 *   distance tiles between the two bodies (default: as far as the weapon reaches)
 *   after    seconds shown after contact (default: long enough for the shot to arrive)
 *   form     1 = attacker in its second form: siege mode, Hellbat, landed Viking
 *   kill     1 = the target has its true health and may die; otherwise it stands and takes it
 *   back     1 = the target fights back
 *   angle    direction of the attack in degrees, 0 = to the right, 90 = towards the camera (default 15)
 *   map      0..7 (default 6, a flat field)        quality  low | medium | high (default) | ultra
 * The camera looks from the game's angle, closer. The small copy is the size on a 1080p screen.
 */
const params = new URLSearchParams(location.search);
const number = (name: string, fallback: number): number => (params.has(name) ? Number(params.get(name)) : fallback);

const STEP = 1 / 60;
const LONGEST_WAIT = 12;
/** Nobody attacks before this, so that light and terrain have settled and one-shot attackers are seen before they strike. */
const PEACE_UNTIL = 1.8;
const GAME_PITCH = (56 * Math.PI) / 180;
const CAMERA_DISTANCE = 34;
const GAME_PIXELS_PER_TILE = 64;
/** Tiles per second of the slowest common missile. */
const SLOW_SHOT = 13;

interface Side { kind: string; id: number; count: number }
const [attacker, target] = params.get('duel')!.split(',').map((text): Side => {
  const [, kind, id, count] = /^(unit|structure):(\d+)(?:\*(\d+))?$/.exec(text) ?? [];
  if (!kind) throw new Error(`Cannot read "${text}"; use unit:11,unit:2`);
  return { kind, id: Number(id), count: Number(count ?? 1) };
});
if (!target) throw new Error('A duel needs an attacker and a target: duel=unit:11,unit:2');
const secondForm = number('form', 0) === 1;
const modelOf = (side: Side) => (side.kind === 'unit' ? unitModel(side.id) : structureModel(side.id));
const nature = (side: Side): Faction => (side.kind === 'unit' ? UNIT_DEFS[side.id]?.faction : isZergStructure(side.id) ? Faction.Zerg : Faction.Terran);
const facts = factsOf(attacker.kind, String(attacker.id), secondForm);

/** Open, level ground near the middle of the map. */
function field(map: MapData): { col: number; row: number } {
  const level = (col: number, row: number, reach: number): boolean => {
    const height = getElevation(map, col, row);
    for (let r = row - 5; r <= row + 5; r++) for (let c = col - reach; c <= col + reach; c++) {
      if (r < 0 || c < 0 || r >= map.rows || c >= map.cols || map.walkable[r * map.cols + c] !== 1 || getElevation(map, c, r) !== height) return false;
    }
    return true;
  };
  for (let reach = 10; reach >= 3; reach--) {
    let best: { col: number; row: number } | null = null;
    let nearest = Infinity;
    for (let row = 6; row < map.rows - 6; row++) for (let col = 6; col < map.cols - 6; col++) {
      const away = Math.hypot(col - map.cols / 2, row - map.rows / 2);
      if (away < nearest && level(col, row, reach)) { nearest = away; best = { col, row }; }
    }
    if (best) return best;
  }
  throw new Error('No open ground on this map');
}

class Fight {
  readonly world: World = createWorld();
  readonly map = generateMap(number('map', 6) as MapType);
  readonly attackers: number[] = [];
  readonly target: number;
  time = 1;
  private readonly simulation: Simulation;
  private readonly spawner: Spawner;
  /** Weapon damage of the attackers, kept aside until the fight begins. */
  private sheathed = 0;

  constructor() {
    for (let eid = 0; eid < MAX_ENTITIES; eid++) resetComponents(eid); // component arrays outlive a world
    const pool = (): PlayerResources => ({ minerals: 0, gas: 0, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(UpgradeType.COUNT) });
    const resources = { [Faction.Terran]: pool(), [Faction.Zerg]: pool() };
    this.simulation = new Simulation({ world: this.world, map: this.map, resources, unitOrderCapacity: DEVELOPMENT_MAX_UNIT_ORDERS });
    this.spawner = new Spawner(this.world, this.map, resources);
    seedRng(7);
    setActivePlayerFaction(Faction.None);

    const { col, row } = field(this.map);
    const own = nature(attacker);
    const other = nature(target) !== own ? nature(target) : own === Faction.Terran ? Faction.Zerg : Faction.Terran;
    for (let i = 0; i < attacker.count; i++) this.attackers.push(this.spawn(attacker, own, col, row));
    this.target = this.spawn(target, other, col, row);
    const lead = this.attackers[0];
    if (secondForm) for (const eid of this.attackers) this.changeForm(eid);
    if (attacker.id === UnitType.Lurker && attacker.kind === 'unit') for (const eid of this.attackers) { burrowed[eid] = 1; revealed[eid] = 1; }

    // Shape changes set the range, so let them finish before anybody is put in place
    commandMode[lead] = CommandMode.HoldPosition;
    const range = weaponRange(lead, isAir[this.target] === 1) / TILE_SIZE;
    const nearest = atkMinRange[lead] / TILE_SIZE;
    const gap = number('distance', Math.max(nearest + 0.3, range - 0.03));
    const angle = (number('angle', 15) * Math.PI) / 180;
    const between = gap * TILE_SIZE + bodyRadius[lead] + bodyRadius[this.target];
    const middle = { x: (col + 0.5) * TILE_SIZE, y: (row + 0.5) * TILE_SIZE };
    if (target.kind === 'unit') this.move(this.target, middle.x + (Math.cos(angle) * between) / 2, middle.y + (Math.sin(angle) * between) / 2);
    const aim = { x: posX[this.target], y: posY[this.target] };
    // A second one stands beside the first, and so on, all at the same distance
    this.attackers.forEach((eid, i) => {
      if (attacker.kind !== 'unit') return;
      const side = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2) * ((bodyRadius[eid] * 2.1) / between);
      this.move(eid, aim.x - Math.cos(angle + side) * between, aim.y - Math.sin(angle + side) * between);
    });
    hpMax[this.target] = number('kill', 0) === 1 ? hpMax[this.target] : 1e6;
    hpCurrent[this.target] = hpMax[this.target];
    if (number('back', 0) !== 1) atkDamage[this.target] = 0;
    commandMode[this.target] = CommandMode.HoldPosition;
    for (const eid of this.attackers) this.order(eid, CommandMode.AttackTarget);
    if (atkDamage[lead] === 0) throw new Error('This attacker has no weapon');
    if (isAir[this.target] === 1 ? !canTargetAir[lead] : !canTargetGround[lead]) throw new Error(`This attacker cannot hit ${isAir[this.target] === 1 ? 'flyers' : 'ground targets'}`);
    this.sheathed = atkDamage[lead];
    for (const eid of this.attackers) atkDamage[eid] = 0;
  }

  private order(eid: number, mode: Mode): void {
    targetEntity[eid] = this.target;
    if (buildingType[eid] === 0) commandMode[eid] = mode;
  }

  private spawn(side: Side, owner: Faction, col: number, row: number): number {
    if (side.kind === 'unit') return this.spawner.spawnUnitAt(side.id, owner, (col + 0.5) * TILE_SIZE, (row + 0.5) * TILE_SIZE);
    return this.spawner.spawnCompletedBuilding(side.id as BuildingType, owner, col, row);
  }

  private move(eid: number, x: number, y: number): void { posX[eid] = x; posY[eid] = y; }

  private changeForm(eid: number): void {
    if (attacker.id === UnitType.SiegeTank) {
      toggleSiegeMode(this.world, [eid], this.time - 60);
      this.step();
      while (atkMinRange[eid] === 0 && this.time < LONGEST_WAIT) this.step();
    } else if (attacker.id === UnitType.Viking) vikingTransform(this.world, [eid]);
    else if (attacker.id === UnitType.Hellion) {
      hellbatMode[eid] = 1;
      atkDamage[eid] = 18; atkRange[eid] = facts.range * TILE_SIZE; atkCooldown[eid] = facts.attackPeriod * 1000; moveSpeed[eid] = facts.speed * TILE_SIZE;
    } else throw new Error('No second form to fight in for this attacker');
  }

  step(): void {
    this.time += STEP;
    if (this.sheathed > 0 && this.time >= PEACE_UNTIL) {
      for (const eid of this.attackers) { atkDamage[eid] = this.sheathed; this.order(eid, CommandMode.AttackTarget); }
      this.sheathed = 0;
    }
    const spawnUnit = (type: number, owner: number, x: number, y: number): number => this.spawner.spawnUnitAt(type, owner, x, y);
    this.simulation.step({
      dt: STEP, gameTime: this.time, commands: [], viewport: {} as CameraView, playerFaction: Faction.Terran, fogEnabled: false,
      spawnUnit, spawnProducedUnit: spawnUnit, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; },
    });
  }

  dispose(): void { this.simulation.dispose(); }
}

/** Fight once without a picture to learn when the attack begins; the second time it goes the same way. */
function rehearse(): { start: number; gap: number; chained: boolean } {
  const fight = new Fight();
  const lead = fight.attackers[0];
  const wanted = number('which', 2);
  const starts: number[] = [];
  const gap = (): number => bodyGap(lead, fight.target) / TILE_SIZE;
  let between = gap();
  let known = atkLastTime[lead];
  while (starts.length < wanted && fight.time < LONGEST_WAIT) {
    fight.step();
    if (atkLastTime[lead] !== known && atkLastTime[lead] > 0) { known = atkLastTime[lead]; starts.push(known); between = gap(); }
  }
  const period = weaponCooldown(lead, isAir[fight.target] === 1) / 1000;
  fight.dispose();
  if (starts.length === 0) throw new Error(`No attack within ${LONGEST_WAIT} s; period ${period} s`);
  return { start: starts[starts.length - 1], gap: between, chained: starts.length > 1 };
}

const info = document.getElementById('info')!;
info.textContent = 'fighting ...';
const rehearsal = rehearse();
const fight = new Fight();
const quality = (params.get('quality') ?? 'high') as QualitySetting;
const view = await WorldView.create(fight.map, () => undefined, quality);
const lead = fight.attackers[0];
const attackerModel = modelOf(attacker);
const targetModel = modelOf(target);
if (!attackerModel || !targetModel) throw new Error('No model for one of the two');

// Pictures
const count = Math.max(3, number('frames', 10));
const travel = facts.melee ? 0.4 : 0.3 + rehearsal.gap / SLOW_SHOT;
const moments = momentsOf(rehearsal.chained ? 'attack' : 'first', count, facts, 1, number('after', travel));

// Frame both bodies from the game's angle
const cos = Math.cos(GAME_PITCH);
const sin = Math.sin(GAME_PITCH);
let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
for (const eid of [...fight.attackers, fight.target]) {
  const { meta } = eid === fight.target ? targetModel : attackerModel;
  const hover = isAir[eid] === 1 ? (meta.hover ?? 2.6) + 0.4 : 0;
  const x = posX[eid] / TILE_SIZE;
  const z = posY[eid] / TILE_SIZE;
  left = Math.min(left, x - meta.radius * 1.1);
  right = Math.max(right, x + meta.radius * 1.1);
  top = Math.min(top, (z - meta.radius) * sin - (hover + meta.height) * cos);
  bottom = Math.max(bottom, (z + meta.radius) * sin);
}
const spanX = right - left + 0.5;
const spanY = bottom - top + 0.5;

// As many columns as make the pictures largest
let columns = 1;
let scale = 0;
for (let n = 1; n <= count; n++) {
  const s = Math.min(innerWidth / n / spanX, (innerHeight - 70) / Math.ceil(count / n) / spanY);
  if (s > scale) { scale = s; columns = n; }
}
const rows = Math.ceil(count / columns);
const cellWidth = Math.floor(innerWidth / columns);
const cellHeight = Math.floor((innerHeight - 70) / rows);
view.stage.resize(cellWidth, cellHeight);
view.camera.camera.fov = (2 * Math.atan(cellHeight / scale / 2 / CAMERA_DISTANCE) * 180) / Math.PI;
view.camera.camera.updateProjectionMatrix();
view.camera.setZoom(1, true);
view.camera.snapTo(((left + right) / 2) * TILE_SIZE, ((top + bottom) / 2 / sin) * TILE_SIZE);

const sheet = document.createElement('canvas');
sheet.width = innerWidth;
sheet.height = innerHeight;
document.body.appendChild(sheet);
const pen = sheet.getContext('2d')!;
pen.fillStyle = '#20242a';
pen.fillRect(0, 0, sheet.width, sheet.height);

// Only the frames that are kept go to the graphics card. Particles upload what changed since the frame before, so then everything has to go.
let keep = false;
const drawStage = view.stage.render.bind(view.stage);
view.stage.render = (ms) => {
  if (!keep) return;
  for (const attribute of Object.values(view.particles.mesh.geometry.attributes) as Array<BufferAttribute | InstancedBufferAttribute>) {
    attribute.clearUpdateRanges();
    attribute.needsUpdate = true;
  }
  drawStage(ms);
};

let health = hpCurrent[fight.target];
let next = 0;
while (next < moments.length) {
  view.entities.capturePositions(fight.world);
  fight.step();
  const due = fight.time - rehearsal.start >= moments[next].t - STEP / 2;
  keep = due;
  view.render({ world: fight.world, playerFaction: Faction.Terran, time: fight.time, alpha: 1, dt: STEP, fogEnabled: false }, 16);
  if (!due) continue;
  const { contact } = moments[next];
  const x = (next % columns) * cellWidth;
  const y = 70 + Math.floor(next / columns) * cellHeight;
  pen.drawImage(view.stage.canvas, x, y, cellWidth, cellHeight);
  const small = GAME_PIXELS_PER_TILE / scale;
  if (small < 0.6) pen.drawImage(view.stage.canvas, x + cellWidth * (1 - small), y, cellWidth * small, cellHeight * small);
  const lost = next === 0 ? 0 : health - hpCurrent[fight.target];
  health = hpCurrent[fight.target];
  pen.strokeStyle = contact ? '#ffae3a' : '#000';
  pen.lineWidth = contact ? 4 : 1;
  pen.strokeRect(x + pen.lineWidth / 2, y + pen.lineWidth / 2, cellWidth - pen.lineWidth, cellHeight - pen.lineWidth);
  pen.font = '13px monospace';
  pen.fillStyle = contact ? '#ffae3a' : '#fff';
  pen.fillText(`${Math.round((fight.time - rehearsal.start) * 1000)} ms${contact ? ' CONTACT' : ''}${lost > 0.01 ? `  -${Math.round(lost)} hp` : ''}`, x + 6, y + 16);
  next++;
}
info.textContent = `${params.get('duel')}  ${rehearsal.chained ? 'an attack that follows another' : 'the attack that opens the fight'}, bodies ${rehearsal.gap.toFixed(2)} tiles apart\n`
  + `attack every ${(weaponCooldown(lead, isAir[fight.target] === 1) / 1000).toFixed(2)} s, contact ${facts.contactAt} s after its start; "hp" marks the frame by which the damage has been done`;
fight.dispose();
(window as unknown as { viewerReady: boolean }).viewerReady = true;
