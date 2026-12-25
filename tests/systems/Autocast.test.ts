import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BuildingType, CommandMode, Faction, TILE_SIZE, UnitType, UpgradeType } from '../../src/constants';
import { Autocast, autocastData } from '../../src/data/autocast';
import {
  abilityReadyAt, atkDamage, blowTarget, bodyRadius, burrowed, commandMode, digState, energy, hpCurrent, hpMax, lockOnTarget, moveSpeed, posX, targetEntity, workerState,
} from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import { autocasts } from '../../src/systems/Autocast';
import { at, Bench } from '../bench';
import { Hands } from '../hands';

let bench: Bench;
beforeEach(() => { bench = new Bench(); });
afterEach(() => bench.dispose());

const switchTo = (units: number[], ability: Autocast, on: boolean) => ({ type: CommandType.ToggleAutocast, units, data: autocastData(ability, on) });
/** Somebody who neither runs nor shoots. */
function dummy(type: UnitType, col: number, row: number, side: Faction): number {
  const eid = bench.unit(type, col, row, side);
  atkDamage[eid] = moveSpeed[eid] = 0;
  hpCurrent[eid] = hpMax[eid] = 1000;
  return eid;
}

describe('Heal', () => {
  it('goes to whoever is worst off, not to the nearest', () => {
    const medivac = bench.unit(UnitType.Medivac, 20, 20);
    energy[medivac] = 100;
    const [scratched, dying] = [bench.unit(UnitType.Marine, 20, 21), bench.unit(UnitType.Marine, 23, 20)];
    hpCurrent[scratched] = 40;
    hpCurrent[dying] = 10;
    bench.run(0.5);
    expect(targetEntity[medivac]).toBe(dying);
    expect(hpCurrent[dying]).toBeGreaterThan(12);
    expect(hpCurrent[scratched]).toBe(40);
  });

  it('waits for an order once it is switched off, and takes the patient that it is given', () => {
    const medivac = bench.unit(UnitType.Medivac, 20, 20);
    energy[medivac] = 100;
    const [near, far] = [bench.unit(UnitType.Marine, 20, 22), bench.unit(UnitType.Marine, 32, 20)];
    hpCurrent[near] = hpCurrent[far] = 20;
    bench.run(2, switchTo([medivac], Autocast.Heal, false));
    expect(hpCurrent[near]).toBe(20);
    bench.run(8, { type: CommandType.Heal, units: [medivac], wx: at(32), wy: at(20) });
    expect(hpCurrent[far]).toBe(hpMax[far]);
    expect(hpCurrent[near]).toBe(20);
    bench.run(3, switchTo([medivac], Autocast.Heal, true));
    expect(autocasts(medivac, Autocast.Heal)).toBe(true);
  });
});

describe('Repair', () => {
  it('is off at first; switched on, an idle SCV mends what is broken nearby and stays idle otherwise', () => {
    const scv = bench.unit(UnitType.SCV, 20, 20);
    const tank = bench.unit(UnitType.SiegeTank, 24, 20);
    hpCurrent[tank] = hpMax[tank] - 40;
    bench.run(3);
    expect(hpCurrent[tank]).toBe(hpMax[tank] - 40);
    bench.run(12, switchTo([scv], Autocast.Repair, true));
    expect(hpCurrent[tank]).toBe(hpMax[tank]);
    expect(workerState[scv]).toBe(0);
    expect(commandMode[scv]).toBe(CommandMode.Idle);
  });

  it('is no reason to leave the minerals or a way that it was sent on', () => {
    const scv = bench.unit(UnitType.SCV, 20, 20);
    const tank = bench.unit(UnitType.SiegeTank, 24, 20);
    hpCurrent[tank] = hpMax[tank] - 40;
    bench.run(3, switchTo([scv], Autocast.Repair, true), { type: CommandType.Move, units: [scv], wx: at(20), wy: at(40) });
    expect(hpCurrent[tank]).toBe(hpMax[tank] - 40);
  });
});

describe('Lock On', () => {
  it('takes whoever is dangerous before anybody nearer, and flyers before the rest', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
    moveSpeed[cyclone] = 0;
    dummy(UnitType.Drone, 20, 23, Faction.Zerg);
    const overlord = dummy(UnitType.Overlord, 25, 20, Faction.Zerg);
    bench.run(0.3);
    expect(lockOnTarget[cyclone]).toBe(overlord);
    expect(abilityReadyAt[cyclone]).toBeGreaterThan(bench.time);
  });

  it('does not take one that another Cyclone holds, nor a structure without weapons', () => {
    const cyclones = [bench.unit(UnitType.Cyclone, 20, 20), bench.unit(UnitType.Cyclone, 20, 22)];
    const roaches = [dummy(UnitType.Roach, 25, 20, Faction.Zerg), dummy(UnitType.Roach, 25, 22, Faction.Zerg)];
    bench.structure(BuildingType.SpawningPool, 16, 20, Faction.Zerg);
    bench.run(0.5);
    expect(cyclones.map((eid) => lockOnTarget[eid]).sort()).toEqual(roaches.sort());
  });

  it('steps up to somebody half a tile out of reach, but not when holding position', () => {
    for (const hold of [false, true]) {
      const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
      const overlord = dummy(UnitType.Overlord, 20, 20, Faction.Zerg);
      posX[overlord] = posX[cyclone] + bodyRadius[cyclone] + bodyRadius[overlord] + 7.3 * TILE_SIZE;
      bench.run(1.5, { type: hold ? CommandType.HoldPosition : CommandType.Stop, units: [cyclone] });
      expect(lockOnTarget[cyclone]).toBe(hold ? -1 : overlord);
      bench.dispose();
      bench = new Bench();
    }
  });

  it('can be ordered on any structure, but only crawlers are taken without an order', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
    const pool = bench.structure(BuildingType.SpawningPool, 26, 20, Faction.Zerg);
    bench.run(0.5);
    expect(lockOnTarget[cyclone]).toBe(-1);
    bench.run(0.1, { type: CommandType.LockOn, units: [cyclone], wx: at(26), wy: at(20) });
    expect(lockOnTarget[cyclone]).toBe(pool);
  });

  it('goes off on the attack-move without ending it, not on a plain move, and not when switched off', () => {
    for (const [type, on, locks] of [[CommandType.AttackMove, true, true], [CommandType.Move, true, false], [CommandType.AttackMove, false, false]] as const) {
      const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
      const roach = dummy(UnitType.Roach, 26, 20, Faction.Zerg);
      bench.run(0.5, switchTo([cyclone], Autocast.LockOn, on), { type, units: [cyclone], wx: at(20), wy: at(40) });
      expect(lockOnTarget[cyclone] === roach, `${type} ${on}`).toBe(locks);
      expect(commandMode[cyclone]).toBe(type === CommandType.Move ? CommandMode.Move : CommandMode.AttackMove);
      bench.dispose();
      bench = new Bench();
    }
  });
});

describe('a second match in the same process', () => {
  it('has everybody look around in the same step as the first', () => {
    const steps = [1, 3, 8].map((spent) => {
      bench.dispose();
      bench = new Bench();
      const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
      dummy(UnitType.Queen, 25, 20, Faction.Zerg);
      let step = 0;
      while (lockOnTarget[cyclone] < 0 && step < 60) { bench.run(1 / 60); step++; }
      // Another count of steps before each match
      bench.run(spent / 60);
      return step;
    });
    expect(steps[0]).toBeLessThan(60);
    expect(new Set(steps).size).toBe(1);
  });
});

describe('Sentinel Missiles', () => {
  function mine(): number {
    const eid = bench.unit(UnitType.WidowMine, 20, 20);
    bench.run(4, { type: CommandType.Burrow, units: [eid], data: 1 });
    expect([burrowed[eid], digState[eid]]).toEqual([1, 0]);
    return eid;
  }

  it('hold their fire when switched off, and then hit the one that is pointed out', () => {
    const eid = mine();
    bench.run(0.1, switchTo([eid], Autocast.Sentinel, false));
    dummy(UnitType.Zergling, 22, 20, Faction.Zerg);
    const queen = dummy(UnitType.Queen, 24, 20, Faction.Zerg);
    bench.run(3);
    expect(blowTarget[eid]).toBe(0);
    bench.run(0.1, { type: CommandType.MineAttack, units: [eid], wx: at(24), wy: at(20) });
    expect(blowTarget[eid]).toBe(queen);
    bench.run(3);
    expect(hpCurrent[queen]).toBeLessThan(900);
  });

  it('reach five tiles from edge to edge, as every weapon does', () => {
    const eid = mine();
    const queen = dummy(UnitType.Queen, 20, 20, Faction.Zerg);
    const edges = bodyRadius[eid] + bodyRadius[queen];
    posX[queen] = posX[eid] + edges + 5.1 * TILE_SIZE;
    bench.run(0.5);
    expect(blowTarget[eid]).toBe(0);
    posX[queen] = posX[eid] + edges + 4.9 * TILE_SIZE;
    bench.run(0.1);
    expect(blowTarget[eid]).toBe(queen);
  });

  it('are no weapon above ground: sent at an enemy, the mine walks there instead of standing still', () => {
    for (const type of [CommandType.Move, CommandType.AttackMove]) {
      const eid = bench.unit(UnitType.WidowMine, 10, 20);
      dummy(UnitType.Queen, 50, 20, Faction.Zerg);
      bench.run(3, { type, units: [eid], wx: at(50), wy: at(20) });
      expect(posX[eid]).toBeGreaterThan(at(14));
      bench.dispose();
      bench = new Bench();
    }
  });

  it('come by themselves otherwise', () => {
    const eid = mine();
    dummy(UnitType.Zergling, 22, 20, Faction.Zerg);
    bench.run(0.1);
    expect(blowTarget[eid]).toBeGreaterThan(0);
  });
});

describe('Unburrow', () => {
  function buried(type: UnitType): number {
    bench.dispose();
    bench = new Bench(Faction.Zerg);
    const eid = bench.unit(type, 20, 20);
    bench.resources[Faction.Zerg].upgrades = new Uint8Array(UpgradeType.COUNT).fill(1);
    bench.run(3, { type: CommandType.Burrow, units: [eid], data: 1 });
    expect(burrowed[eid]).toBe(1);
    return eid;
  }

  it('is off at first', () => {
    const roach = buried(UnitType.Roach);
    dummy(UnitType.Marine, 21, 20, Faction.Terran);
    bench.run(3);
    expect(burrowed[roach]).toBe(1);
  });

  it('brings a Roach up for somebody on the ground two tiles away, not for a flyer or anybody further off', () => {
    const roach = buried(UnitType.Roach);
    dummy(UnitType.Marine, 24, 20, Faction.Terran);
    dummy(UnitType.Medivac, 21, 20, Faction.Terran);
    bench.run(3, switchTo([roach], Autocast.Unburrow, true));
    expect(burrowed[roach]).toBe(1);
    dummy(UnitType.Marine, 22, 20, Faction.Terran);
    bench.run(2);
    expect(burrowed[roach]).toBe(0);
  });

  it('brings a Hydralisk up for a flyer five tiles away', () => {
    const hydralisk = buried(UnitType.Hydralisk);
    dummy(UnitType.Medivac, 25, 20, Faction.Terran);
    bench.run(2, switchTo([hydralisk], Autocast.Unburrow, true));
    expect(burrowed[hydralisk]).toBe(0);
  });
});

describe('the switch on the card', () => {
  it('says that all do it only when all do, and turns them all the same way', () => {
    const medivacs = [bench.unit(UnitType.Medivac, 20, 20), bench.unit(UnitType.Medivac, 24, 20)];
    const hands = new Hands(bench, medivacs);
    expect(hands.button('Heal')?.autocast).toMatchObject({ ability: Autocast.Heal, on: true });
    bench.run(0.1, switchTo([medivacs[0]], Autocast.Heal, false));
    expect(hands.button('Heal')?.autocast?.on).toBe(false);
    hands.rightPress('Heal');
    expect(medivacs.map((eid) => autocasts(eid, Autocast.Heal))).toEqual([true, true]);
    hands.rightPress('Heal');
    expect(medivacs.map((eid) => autocasts(eid, Autocast.Heal))).toEqual([false, false]);
  });

  it('is there for what StarCraft II lets units do by themselves, and for nothing else', () => {
    const owners: Array<[UnitType, Faction, string[]]> = [
      [UnitType.SCV, Faction.Terran, ['Repair']], [UnitType.Cyclone, Faction.Terran, ['Lock On']], [UnitType.WidowMine, Faction.Terran, ['Sentinel Missiles']],
      [UnitType.Medivac, Faction.Terran, ['Heal']], [UnitType.Marine, Faction.Terran, []],
    ];
    for (const [type, side, labels] of owners) {
      const hands = new Hands(bench, [bench.unit(type, 20, 20, side)]);
      expect(hands.processor.card('main').filter((button) => button.autocast).map((button) => button.label)).toEqual(labels);
    }
    bench.dispose();
    bench = new Bench(Faction.Zerg);
    for (const [type, labels] of [[UnitType.Roach, ['Unburrow']], [UnitType.Drone, []], [UnitType.SwarmHost, []]] as const) {
      const hands = new Hands(bench, [bench.unit(type, 20, 20)]);
      expect(hands.processor.card('main').filter((button) => button.autocast).map((button) => button.label)).toEqual(labels);
    }
  });

  it('turns while the ability itself is tired, and leaves queued casts and orders alone', () => {
    const cyclone = bench.unit(UnitType.Cyclone, 20, 20);
    abilityReadyAt[cyclone] = 100;
    const hands = new Hands(bench, [cyclone]);
    bench.run(0.5, { type: CommandType.Move, units: [cyclone], wx: at(40), wy: at(20) });
    expect(hands.button('Lock On')?.tired).toBe('on-cooldown');
    hands.rightPress('Lock On');
    expect(autocasts(cyclone, Autocast.LockOn)).toBe(false);
    expect(commandMode[cyclone]).toBe(CommandMode.Move);
    const before = posX[cyclone];
    bench.run(1);
    expect(posX[cyclone]).toBeGreaterThan(before + TILE_SIZE);
  });
});
