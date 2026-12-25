import { UnitType } from '../constants';
import { castAbility, castLength, castStage, castStart, draggedUntil, loadedInto, neuralStunEndTime, unitType } from './components';

/** Stages of a cast; the table of times is data/castTimes.ts, the rules are systems/CastSystem.ts. */
export const enum CastStage {
  None = 0,
  /** Getting ready, or waiting for a tongue to arrive: the spell takes effect at the end of it. */
  Prepare = 1,
  /** Holding the spell. */
  Channel = 2,
  /** Done, and recovering. */
  Finish = 3,
}

/** The unit has its hands full: it neither walks nor attacks. */
export const casting = (eid: number): boolean => castAbility[eid] !== 0;

/** 0..1: how far along the preparation or the channel is; 0 without one and once the spell is out. */
export function castProgress(eid: number, gameTime: number): number {
  if (castStage[eid] !== CastStage.Prepare && castStage[eid] !== CastStage.Channel) return 0;
  return castLength[eid] <= 0 ? 1 : Math.max(0, Math.min(1, (gameTime - castStart[eid]) / castLength[eid]));
}

/** Under a Neural Parasite, or on the tongue of a Viper. */
export const stunned = (eid: number, gameTime: number): boolean => neuralStunEndTime[eid] > gameTime || draggedUntil[eid] > gameTime;

/** On a tactical jump: neither here nor there. Such a ship is carried by itself, so whatever leaves passengers alone leaves it alone too. */
export const inTransit = (eid: number): boolean => loadedInto[eid] === eid && eid > 0;

/** A Locust that has landed and is still unfolding: nothing touches it, but unlike a passenger it is there to be seen. */
export const unfolding = (eid: number): boolean => inTransit(eid) && unitType[eid] === UnitType.Locust;
