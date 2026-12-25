import { describe, expect, it } from 'vitest';
import { isLost, type Outlook } from '../../src/systems/AiConcede';

const alive: Outlook = { halls: 3, mostHalls: 3, canWork: true, canRebuild: true, canTrain: true, own: 3000, bank: 400, enemy: 3000 };

describe('when the computer says "gg"', () => {
  it('plays on in an even match', () => {
    expect(isLost(alive)).toBe(false);
  });

  it('plays on when it is badly behind but still has bases', () => {
    expect(isLost({ ...alive, halls: 2, own: 100, enemy: 8000 })).toBe(false);
  });

  it('plays on without a base while its army can still win', () => {
    expect(isLost({ ...alive, halls: 0, canRebuild: false, canTrain: false, own: 1500, enemy: 2000 })).toBe(false);
  });

  it('plays on without a base when it has seen no enemy army', () => {
    expect(isLost({ ...alive, halls: 0, canRebuild: false, canTrain: false, own: 200, enemy: 0 })).toBe(false);
  });

  it('plays on when it can put up another base and nobody is there to stop it', () => {
    expect(isLost({ ...alive, halls: 0, canTrain: false, own: 0, bank: 500, enemy: 600 })).toBe(false);
  });

  it('plays on with the last base and money for an army', () => {
    expect(isLost({ ...alive, halls: 1, own: 0, bank: 3000, enemy: 5000 })).toBe(false);
  });

  it('plays on after losing every soldier while its workers still mine', () => {
    expect(isLost({ ...alive, halls: 1, canRebuild: false, canTrain: false, own: 0, bank: 30, enemy: 0 })).toBe(false);
  });

  it('gives up its last base to a whole army although it has money that it cannot turn into soldiers', () => {
    const last = { ...alive, halls: 1, canRebuild: true, canTrain: false, own: 0, bank: 1400, enemy: 5000 };
    expect(isLost(last)).toBe(true);
    expect(isLost({ ...last, canTrain: true, bank: 2400 })).toBe(false);
    expect(isLost({ ...last, enemy: 2000 })).toBe(false);
  });

  it('gives up with nothing that fights and no way to get it', () => {
    expect(isLost({ ...alive, halls: 0, canRebuild: false, canTrain: false, own: 0, bank: 30, enemy: 0 })).toBe(true);
  });

  it('gives up without a base against an army several times its own', () => {
    expect(isLost({ ...alive, halls: 0, canRebuild: false, canTrain: false, own: 300, bank: 0, enemy: 3000 })).toBe(true);
  });

  it('gives up on the last base with a whole army in it', () => {
    expect(isLost({ ...alive, halls: 1, own: 100, bank: 200, enemy: 5000 })).toBe(true);
  });
});
