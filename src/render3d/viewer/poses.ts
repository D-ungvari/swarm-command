import { BuildingType, DEFENDER_ZONE, SIEGE_COOLDOWN, TILE_SIZE, UnitType } from '../../constants';
import { unitRadius } from '../../data/bodies';
import { BUILDING_DEFS } from '../../data/buildings';
import { damagePointOf } from '../../data/damagePoints';
import { UNIT_DEFS } from '../../data/units';
import { SLOW_TURN } from '../entityModels';
import type { AnimState, Model } from '../kit';
import { lerp } from '../kit/anim';

export interface Subject { kind: string; id: string; model: Model; zerg: boolean }

/** What the game knows about a unit or structure and its model has to live up to. Tiles and seconds. */
export interface Facts {
  speed: number;
  attackPeriod: number;
  contactAt: number;
  range: number;
  damage: number;
  melee: boolean;
  /** Collision radius; range runs from edge to edge. */
  body: number;
  /** Radians per second while it turns on the spot. */
  turnRate: number;
  /** Tiles the renderer counts for each radian of that turn. It goes by the size of the model, which only the caller knows. */
  turnStep?: number;
}

const MELEE_RANGE = 1;
const SECOND_FORMS: Partial<Record<number, Partial<Facts>>> = {
  [UnitType.SiegeTank]: { attackPeriod: SIEGE_COOLDOWN / 1000, range: 13, speed: 0 },
  [UnitType.Hellion]: { attackPeriod: 1.43, range: 2, speed: 3.15 },
  [UnitType.Viking]: { attackPeriod: 0.71, range: 6 },
  [UnitType.Liberator]: { attackPeriod: DEFENDER_ZONE.cooldown, range: DEFENDER_ZONE.range + DEFENDER_ZONE.radius, speed: 0 },
};

export function factsOf(kind: string, id: string, form = false): Facts {
  const type = Number(id);
  const unit = kind === 'unit' ? UNIT_DEFS[type] : undefined;
  const structure = kind === 'structure' ? BUILDING_DEFS[type as BuildingType] : undefined;
  const range = unit?.range ?? structure?.range ?? 0;
  const damage = unit?.damage ?? structure?.damage ?? 0;
  const facts: Facts = {
    speed: unit?.speed ?? 0,
    attackPeriod: (unit?.attackCooldown || structure?.attackCooldown || 1000) / 1000,
    contactAt: damagePointOf(unit ? type : 0, structure ? type : 0, form),
    range, damage,
    melee: damage > 0 && range <= MELEE_RANGE,
    body: unit ? unitRadius(type) / TILE_SIZE : (structure?.tileWidth ?? 1) / 2,
    turnRate: Math.min(4, SLOW_TURN[type] ?? 4),
  };
  return form && unit ? { ...facts, ...SECOND_FORMS[type] } : facts;
}

export const restState = (time: number): AnimState => ({
  time, seed: 0.3, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, cast: 0, aim: 0, aloft: 0, lock: 0, alt: 0, work: 0, cargo: 0,
  death: 0, build: 1, busy: 0, open: 0, sinceOpen: 99, progress: 0, research: 0, sinceScan: 99, health: 1,
});

/** Seconds a fallen unit takes to lie still, as in EntityRenderer. */
const DEATH_SECONDS = 1.1;

/** Seconds until a pose repeats or ends. `strideLength` is the ground covered in one gait cycle. */
export function cycleOf(pose: string, facts: Facts, strideLength: number): number {
  switch (pose) {
    case 'walk': case 'cargo': case 'altwalk': return facts.speed > 0 ? strideLength / facts.speed : 1;
    case 'attack': case 'first': case 'altattack': return facts.attackPeriod;
    case 'turn': return Math.PI / facts.turnRate;
    case 'death': case 'altdeath': return DEATH_SECONDS;
    case 'work': return 1.2;
    case 'busy': return 3;
    case 'open': return 1.8;
    case 'scan': return 2.4;
    case 'build': case 'alt': return 1;
    default: return 4;
  }
}

/**
 * State of a pose `t` seconds into its cycle, with the unit's real speed and attack timing. Attacks may start before zero: that is
 * the end of the attack before. `moving` makes a change of form play from start to end; a still shows its end.
 */
export function stateAt(pose: string, t: number, facts: Facts, moving = false): AnimState {
  const s = restState(t);
  s.attackPeriod = facts.attackPeriod;
  s.contactAt = facts.contactAt;
  switch (pose) {
    case 'cargo': s.cargo = 1; s.move = 1; s.stride = t * facts.speed; break;
    case 'altwalk': s.alt = 1; s.move = 1; s.stride = t * facts.speed; break;
    case 'walk': s.move = 1; s.stride = t * facts.speed; break;
    case 'turn': s.turn = facts.turnRate; s.stride = t * facts.turnRate * (facts.turnStep ?? facts.body); break;
    case 'altattack': s.alt = 1; attack(s, t); break;
    case 'first': s.chained = 0; attack(s, t); if (t < 0) { s.sinceAttack = 99; s.combat = 0; } break;
    case 'attack': attack(s, t); break;
    case 'alt': s.alt = moving ? Math.max(0, Math.min(1, t)) : 1; break;
    case 'work': s.work = 1; break;
    case 'death': s.death = Math.max(0, Math.min(1, t / DEATH_SECONDS)); break;
    case 'altdeath': s.alt = 1; s.death = Math.max(0, Math.min(1, t / DEATH_SECONDS)); break;
    case 'build': s.build = Math.max(0, Math.min(1, t)); break;
    case 'busy': s.busy = 1; break;
    case 'open': s.busy = 1; s.open = t < 0.17 ? Math.max(0, t / 0.17) : t < 1.1 ? 1 : Math.max(0, 1 - (t - 1.1) / 0.55); break;
    case 'scan': s.sinceScan = t; break;
  }
  return s;
}

function attack(s: AnimState, t: number): void {
  s.combat = 1;
  s.sinceAttack = ((t % s.attackPeriod) + s.attackPeriod) % s.attackPeriod;
}

const NAMES = ['idle', 'walk', 'first', 'attack', 'altattack', 'altwalk', 'alt', 'work', 'cargo', 'death', 'build', 'busy', 'open', 'scan', 'turn', 'contact', 'altcontact', 'altdeath'];
/** Attacks that peak are more telling than the moment they begin. */
const FALLBACK = 0.35;

/** `attack` at the common time, `attack@0.2` at 0.2 s, `attack40` after 40 % of the cycle, `contact` when the blow lands. */
export function parsePose(text: string, time: number | null, facts: Facts, strideLength: number): { pose: string; t: number } {
  const [, name = 'idle', share, seconds] = /^([a-z]+)(\d+)?(?:@(-?[\d.]+))?$/.exec(text) ?? [];
  if (!NAMES.includes(name)) throw new Error(`Unknown pose "${text}"; use ${NAMES.join(', ')}`);
  if (name === 'contact') return { pose: 'attack', t: facts.contactAt };
  if (name === 'altcontact') return { pose: 'altattack', t: facts.contactAt };
  const cycle = cycleOf(name, facts, strideLength);
  if (seconds !== undefined) return { pose: name, t: Number(seconds) };
  if (share !== undefined) return { pose: name, t: (cycle * Number(share)) / 100 };
  if (name.endsWith('death')) return { pose: name, t: (time ?? FALLBACK) % 1.4 };
  return { pose: name, t: name === 'build' ? ((time ?? FALLBACK) % 4) / 4 : time ?? FALLBACK };
}

/** Lead before an attack in which the weapon is drawn back; the longest useful look after it lands. */
const BEFORE = 0.14;
const AFTER = 0.45;

export interface Moment { t: number; contact: boolean }

/** Times of a film strip: evenly over one cycle; for attacks evenly up to contact and evenly after it, with one frame exactly on it. */
export function momentsOf(pose: string, frames: number, facts: Facts, strideLength: number, after = AFTER): Moment[] {
  const count = Math.max(2, frames);
  if (!/attack|first/.test(pose)) {
    const cycle = cycleOf(pose, facts, strideLength);
    const loops = !/death|build|^alt$|turn/.test(pose);
    return Array.from({ length: count }, (_, i) => ({ t: (cycle * i) / (loops ? count : count - 1), contact: false }));
  }
  const { attackPeriod, contactAt } = facts;
  const start = -Math.min(BEFORE, attackPeriod * 0.3);
  const end = Math.max(contactAt + 0.05, Math.min(attackPeriod + start, contactAt + after));
  const at = Math.max(1, Math.min(count - 2, Math.round(((count - 1) * (contactAt - start)) / (end - start))));
  return Array.from({ length: count }, (_, i) => ({
    t: i <= at ? lerp(start, contactAt, i / at) : lerp(contactAt, end, (i - at) / (count - 1 - at)), contact: i === at,
  }));
}
