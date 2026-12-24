import { describe, expect, it } from 'vitest';
import { blow, coil, footAhead, footLift, HOLD, recoil, stepLeg } from '../../src/render3d/kit/anim';

const attack = (sinceAttack: number, chained = 1) => ({ sinceAttack, attackPeriod: 0.5, contactAt: 0.12, chained, combat: 1 });

describe('a blow', () => {
  it('lands exactly at contact, rests a moment and is over before the next', () => {
    expect(blow(attack(0))).toBe(0);
    expect(blow(attack(0.115))).toBeLessThan(1);
    expect(blow(attack(0.12))).toBeCloseTo(1);
    expect(blow(attack(0.12 + HOLD))).toBeCloseTo(1);
    expect(blow(attack(0.5))).toBeCloseTo(0);
  });

  it('is drawn back first, and the opening blow starts from rest', () => {
    expect(coil(attack(0, 0))).toBe(0);
    expect(coil(attack(0.054))).toBeCloseTo(1);
    expect(coil(attack(0.12))).toBeCloseTo(0);
    expect(coil(attack(0.4999))).toBeCloseTo(coil(attack(0)), 1);
  });

  it('kicks when the shot leaves, not before', () => {
    expect(recoil(attack(0.1), 0.2)).toBe(0);
    expect(recoil(attack(0.12), 0.2)).toBeCloseTo(1);
  });
});

describe('a step', () => {
  it('keeps a planted foot where it stands', () => {
    const at = (stride: number): number => stride + footAhead(stride, 0.8, 0);
    for (let stride = 0; stride < 0.8 * 0.6; stride += 0.04) {
      expect(footLift(stride, 0.8, 0)).toBe(0);
      expect(at(stride)).toBeCloseTo(at(0));
    }
    expect(footLift(0.8 * 0.8, 0.8, 0)).toBeCloseTo(1);
  });

  it.each([[[-0.1, 0.12], [-0.3, 0.02]], [[-0.12, -0.1], [-0.32, 0]], [[0.08, 0.1], [-0.25, 0.2]]] as const)('puts the foot where it is told, knee %j', (knee, foot) => {
    for (const [ahead, up] of [[0, 0], [0.06, 0], [-0.06, 0], [0.03, 0.05]]) {
      const upper = { rx: 0 };
      const lower = { rx: 0 };
      stepLeg(upper, lower, knee, foot, ahead, up);
      const turn = ([y, z]: readonly number[], a: number): [number, number] => [y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
      const k = turn(knee, upper.rx);
      const shin = turn([foot[0] - knee[0], foot[1] - knee[1]], upper.rx + lower.rx);
      expect(k[0] + shin[0]).toBeCloseTo(foot[0] + up);
      expect(k[1] + shin[1]).toBeCloseTo(foot[1] + ahead);
      if (ahead === 0 && up === 0) expect(Math.abs(upper.rx) + Math.abs(lower.rx)).toBeCloseTo(0);
    }
  });
});
