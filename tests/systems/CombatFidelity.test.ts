import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, SiegeMode, TILE_SIZE, UnitType } from '../../src/constants';
import * as C from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { unitOrders } from '../../src/simulation/Orders';
import { at, Bench } from '../bench';

let bench: Bench;
beforeEach(() => { bench = new Bench(); bench.resources[Faction.Terran].upgrades.fill(1); bench.resources[Faction.Zerg].upgrades.fill(1); });
afterEach(() => bench.dispose());

const col = (eid: number): number => C.posX[eid] / TILE_SIZE - 0.5;
/** Somebody who neither runs nor shoots. */
function dummy(type: UnitType, x: number, y: number, side: Faction, hp = 1000): number {
  const eid = bench.unit(type, x, y, side);
  C.atkDamage[eid] = C.moveSpeed[eid] = 0;
  C.hpCurrent[eid] = C.hpMax[eid] = hp;
  return eid;
}

describe('Siege Mode as an order', () => {
  it('takes the place of a move: the tank opens fire, and does not drive on after Tank Mode', () => {
    const tank = bench.unit(UnitType.SiegeTank, 10, 30);
    bench.run(1, { type: CommandType.Move, units: [tank], wx: at(50), wy: at(30) });
    bench.run(4, { type: CommandType.SiegeToggle, units: [tank], data: 1 });
    expect(C.commandMode[tank]).toBe(CommandMode.Idle);
    const roach = dummy(UnitType.Roach, Math.round(col(tank)) + 8, 30, Faction.Zerg);
    bench.run(5);
    expect(C.hpCurrent[roach]).toBeLessThan(1000);
    C.hpCurrent[roach] = 0;
    const stood = col(tank);
    bench.run(6, { type: CommandType.SiegeToggle, units: [tank], data: 2 });
    expect(col(tank)).toBeCloseTo(stood, 0);
    expect(unitOrders(bench.world).count(tank)).toBe(0);
  });
});

describe('Lock On', () => {
  it('holds while the Cyclone is told to move, stop or hold', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 30);
    const roach = dummy(UnitType.Roach, 25, 30, Faction.Zerg, 2000);
    bench.run(1);
    expect(C.lockOnTarget[cyclone]).toBe(roach);
    for (const type of [CommandType.Move, CommandType.Stop, CommandType.HoldPosition]) {
      const before = C.hpCurrent[roach];
      bench.run(1, { type, units: [cyclone], wx: at(18), wy: at(30) });
      expect(C.lockOnTarget[cyclone]).toBe(roach);
      expect(C.hpCurrent[roach]).toBeLessThan(before - 15);
    }
  });

  it('keeps the other gun silent meanwhile', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 30);
    const roach = dummy(UnitType.Roach, 25, 30, Faction.Zerg, 2000);
    bench.run(1);
    const near = dummy(UnitType.Roach, 22, 30, Faction.Zerg);
    bench.run(3, { type: CommandType.AttackMove, units: [cyclone], wx: C.posX[near], wy: C.posY[near], targetEid: near, forced: true });
    expect(C.lockOnTarget[cyclone]).toBe(roach);
    expect(C.hpCurrent[near]).toBe(1000);
  });

  it('still goes after whoever it is sent at', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 30);
    dummy(UnitType.Roach, 25, 30, Faction.Zerg, 2000);
    bench.run(1);
    const far = dummy(UnitType.Roach, 34, 30, Faction.Zerg);
    bench.unit(UnitType.Medivac, 32, 34);
    bench.run(1.5, { type: CommandType.AttackMove, units: [cyclone], wx: C.posX[far], wy: C.posY[far], targetEid: far, forced: true });
    expect(col(cyclone)).toBeGreaterThan(21);
    expect(C.hpCurrent[far]).toBe(1000);
  });

  it('breaks when the target goes into the ground unseen', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 30);
    const roach = dummy(UnitType.Roach, 25, 30, Faction.Zerg, 2000);
    bench.run(1);
    C.burrowed[roach] = C.cloaked[roach] = 1;
    bench.run(0.2);
    expect(C.lockOnTarget[cyclone]).toBe(-1);
  });
});

describe('Loading', () => {
  it('leaves a sieged tank where it is', () => {
    const tank = bench.unit(UnitType.SiegeTank, 5, 30);
    const medivac = bench.unit(UnitType.Medivac, 45, 30);
    C.siegeMode[tank] = SiegeMode.Sieged;
    bench.run(12, { type: CommandType.LoadTransport, units: [medivac], data: tank });
    expect(C.loadedInto[tank]).toBe(0);
  });

  it('has the transport come to meet its passenger, and takes nobody aboard from afar', () => {
    const marine = bench.unit(UnitType.Marine, 5, 30);
    const medivac = bench.unit(UnitType.Medivac, 45, 30);
    bench.run(0.5, { type: CommandType.LoadTransport, units: [medivac], data: marine });
    expect(C.loadedInto[marine]).toBe(0);
    expect(col(medivac)).toBeLessThan(44.5);
    bench.run(9);
    expect(C.loadedInto[marine]).toBe(medivac);
    const met = col(medivac);
    bench.run(8);
    expect(col(medivac)).toBeCloseTo(met, 0);
  });
});

describe('Loading with orders behind it', () => {
  it('goes on to what was queued for the transport once the passenger is aboard', () => {
    const marine = bench.unit(UnitType.Marine, 5, 30);
    const medivac = bench.unit(UnitType.Medivac, 30, 30);
    bench.run(0.5, { type: CommandType.LoadTransport, units: [medivac], data: marine }, { type: CommandType.Move, units: [medivac], wx: at(20), wy: at(50), shiftHeld: true });
    bench.run(20);
    expect(C.loadedInto[marine]).toBe(medivac);
    expect(col(medivac)).toBeCloseTo(20, 0);
    expect(C.posY[medivac] / TILE_SIZE - 0.5).toBeCloseTo(50, 0);
  });
});

describe('Stim Pack', () => {
  it('costs health every time, with a moment between two', () => {
    const marine = bench.unit(UnitType.Marine, 20, 30);
    const stim = { type: CommandType.Stim, units: [marine] };
    bench.run(0.1, stim);
    expect(C.hpCurrent[marine]).toBe(45);
    bench.run(0.1, stim);
    expect(C.hpCurrent[marine]).toBe(45);
    bench.run(1);
    bench.run(0.1, stim);
    expect(C.hpCurrent[marine]).toBe(35);
  });
});

describe('Cloak', () => {
  it('takes energy to switch on', () => {
    const banshee = bench.unit(UnitType.Banshee, 20, 30);
    const cloak = (data: number) => ({ type: CommandType.Cloak, units: [banshee], data });
    C.energy[banshee] = 20;
    bench.run(0.02, cloak(1));
    expect(C.cloaked[banshee]).toBe(0);
    C.energy[banshee] = 60;
    bench.run(0.02, cloak(1));
    bench.run(0.02, cloak(1));
    expect(C.cloaked[banshee]).toBe(1);
    expect(C.energy[banshee]).toBeCloseTo(35, 0);
  });
});

describe('Fungal Growth', () => {
  it('shows whoever it holds and keeps them out of transports', () => {
    const banshee = bench.unit(UnitType.Banshee, 20, 30);
    const marine = bench.unit(UnitType.Marine, 22, 30);
    const medivac = bench.unit(UnitType.Medivac, 23, 30);
    C.cloaked[banshee] = 1;
    C.fungalEnd[banshee] = C.fungalEnd[marine] = 3;
    bench.run(1, { type: CommandType.LoadTransport, units: [medivac], data: marine });
    expect(C.revealed[banshee]).toBe(1);
    expect(C.loadedInto[marine]).toBe(0);
    bench.run(2.5);
    expect(C.revealed[banshee]).toBe(0);
  });
});

describe('EMP', () => {
  it('uncovers the cloaked for a while, but not the burrowed', () => {
    const ghost = bench.unit(UnitType.Ghost, 20, 30);
    const banshee = dummy(UnitType.Banshee, 27, 30, Faction.Zerg);
    const roach = dummy(UnitType.Roach, 27, 31, Faction.Zerg);
    C.cloaked[banshee] = C.cloaked[roach] = C.burrowed[roach] = 1;
    C.energy[ghost] = 100;
    bench.run(4, { type: CommandType.EMP, units: [ghost], wx: at(27), wy: at(30) });
    expect(C.revealed[banshee]).toBe(1);
    expect(C.revealed[roach]).toBe(0);
    bench.run(8);
    expect(C.revealed[banshee]).toBe(0);
  });
});

describe('Transfuse', () => {
  it('heals at once and then on, and only from creep', () => {
    bench.dispose();
    bench = new Bench(Faction.Zerg);
    const queen = bench.unit(UnitType.Queen, 20, 30);
    const patient = dummy(UnitType.Ultralisk, 23, 30, Faction.Zerg, 500);
    C.hpCurrent[patient] = 100;
    C.energy[queen] = 100;
    const cast = { type: CommandType.Transfuse, units: [queen], targetEid: patient, wx: C.posX[patient], wy: C.posY[patient] };
    bench.run(1, cast);
    expect(C.energy[queen]).toBeGreaterThan(99);
    bench.map.creepMap.fill(1);
    bench.run(1, cast);
    expect(C.hpCurrent[patient]).toBeGreaterThan(175);
    bench.run(8);
    expect(C.hpCurrent[patient]).toBeGreaterThan(224);
    expect(C.hpCurrent[patient]).toBeLessThan(240);
  });
});

describe('Zerg life', () => {
  it('grows back in units and structures, and in nobody else', () => {
    const ling = dummy(UnitType.Zergling, 20, 30, Faction.Zerg, 100);
    const muta = dummy(UnitType.Mutalisk, 24, 30, Faction.Zerg, 100);
    const marine = dummy(UnitType.Marine, 20, 50, Faction.Terran, 100);
    const hatchery = bench.structure(BuildingType.Hatchery, 40, 30, Faction.Zerg);
    for (const eid of [ling, muta, marine, hatchery]) C.hpCurrent[eid] = 50;
    bench.run(10);
    expect(C.hpCurrent[ling]).toBeCloseTo(53.8, 0);
    expect(C.hpCurrent[muta]).toBeCloseTo(64, 0);
    expect(C.hpCurrent[marine]).toBe(50);
    expect(C.hpCurrent[hatchery]).toBeCloseTo(53.8, 0);
  });
});

describe('An attack that cannot be carried out', () => {
  const attack = (units: number[], victim: number) => ({ type: CommandType.Move, units, targetEid: victim, wx: C.posX[victim], wy: C.posY[victim] });

  it('sends a unit without a weapon for it after the target, and lets the queue go on', () => {
    const medivac = bench.unit(UnitType.Medivac, 10, 30);
    const marauder = bench.unit(UnitType.Marauder, 10, 32);
    const muta = dummy(UnitType.Mutalisk, 16, 30, Faction.Zerg);
    bench.run(4, attack([medivac, marauder], muta));
    expect(col(medivac)).toBeGreaterThan(13);
    expect(col(marauder)).toBeGreaterThan(13);
    C.hpCurrent[muta] = 0;
    bench.run(8, { type: CommandType.Move, units: [medivac], wx: at(5), wy: at(30), shiftHeld: true });
    expect(col(medivac)).toBeCloseTo(5, 0);
  });

  it('walks to where a target went out of sight, and does what comes next', () => {
    const marine = bench.unit(UnitType.Marine, 10, 30);
    const roach = dummy(UnitType.Roach, 18, 30, Faction.Zerg);
    bench.run(0.5, attack([marine], roach), { type: CommandType.Move, units: [marine], wx: at(10), wy: at(40), shiftHeld: true });
    C.burrowed[roach] = C.cloaked[roach] = 1;
    bench.run(1);
    expect(unitOrders(bench.world).active(marine)?.kind).toBe('Move');
    bench.run(12);
    expect(C.posY[marine] / TILE_SIZE - 0.5).toBeCloseTo(40, 0);
  });

  it('is given up by a sieged tank that cannot reach', () => {
    const tank = bench.unit(UnitType.SiegeTank, 10, 30);
    C.siegeMode[tank] = SiegeMode.Sieged;
    const far = dummy(UnitType.Roach, 18, 30, Faction.Zerg);
    bench.run(1);
    const away = dummy(UnitType.Roach, 40, 30, Faction.Zerg);
    bench.structure(BuildingType.SensorTower, 38, 32);
    bench.run(1, attack([tank], away));
    expect(unitOrders(bench.world).count(tank)).toBe(0);
    expect(C.targetEntity[tank]).toBe(far);
  });
});

describe('Shooting needs sight', () => {
  const siege = (col: number): number => {
    const tank = bench.unit(UnitType.SiegeTank, col, 30);
    bench.run(4, { type: CommandType.SiegeToggle, units: [tank], data: 1 });
    return tank;
  };

  it('keeps a sieged tank from firing past what its side sees, until something spots for it', () => {
    siege(10);
    const roach = dummy(UnitType.Roach, 23, 30, Faction.Zerg);
    bench.run(5);
    expect(C.hpCurrent[roach]).toBe(1000);
    dummy(UnitType.Marine, 17, 36, Faction.Terran);
    bench.run(5);
    expect(C.hpCurrent[roach]).toBeLessThan(1000);
  });

  it('shoots at a seen enemy although an unseen one would rank higher', () => {
    siege(10);
    // It could hurt, so it would be chosen first
    const unseen = bench.unit(UnitType.Roach, 23, 30, Faction.Zerg);
    C.moveSpeed[unseen] = 0;
    const seen = dummy(UnitType.Drone, 18, 30, Faction.Zerg);
    bench.run(5);
    expect(C.hpCurrent[seen]).toBeLessThan(1000);
  });

  it('shows whoever attacks from high ground to those below', () => {
    bench.dispose();
    bench = new Bench(Faction.Terran, 128);
    for (let row = 0; row < 128; row++) for (let c = 24; c < 128; c++) bench.map.elevation[row * 128 + c] = 1;
    const below = bench.unit(UnitType.Marine, 21, 30);
    const above = dummy(UnitType.Marine, 26, 30, Faction.Zerg);
    bench.run(2);
    expect(C.hpCurrent[above]).toBe(1000);
    C.atkDamage[above] = 6;
    C.hpCurrent[above] = 1000;
    bench.run(3);
    expect(C.hpCurrent[below]).toBeLessThan(C.hpMax[below]);
    expect(C.hpCurrent[above]).toBeLessThan(1000);
  });
});

describe('KD8 Charge', () => {
  it('throws ground units away from where it goes off, but not heavy ones', () => {
    const reaper = bench.unit(UnitType.Reaper, 20, 30);
    const roach = dummy(UnitType.Roach, 26, 30, Faction.Zerg);
    const ultra = dummy(UnitType.Ultralisk, 24, 31, Faction.Zerg);
    C.atkDamage[reaper] = 0;
    bench.run(3.5, { type: CommandType.KD8Charge, units: [reaper], wx: at(25), wy: at(30) });
    expect(col(roach)).toBeCloseTo(28, 0);
    expect(col(ultra)).toBeCloseTo(24, 0);
  });
});

describe('Flyers over high ground', () => {
  it('are seen from below', () => {
    bench.dispose();
    bench = new Bench(Faction.Terran, 128);
    for (let row = 0; row < 128; row++) for (let c = 23; c < 128; c++) bench.map.elevation[row * 128 + c] = 1;
    bench.unit(UnitType.Marine, 21, 30);
    const overlord = dummy(UnitType.Overlord, 25, 30, Faction.Zerg);
    bench.run(2);
    expect(C.hpCurrent[overlord]).toBeLessThan(1000);
  });
});
