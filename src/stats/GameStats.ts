import { Faction } from '../constants';

export interface GameStatsSnapshot {
  duration: number;          // seconds
  unitsProduced: number;
  unitsLost: number;
  unitsKilled: number;
  structuresLost: number;
  structuresRazed: number;
  resourcesGathered: number; // total minerals + gas
  damageDealt: number;
  damageTaken: number;
  apm: number;               // average actions per minute over game
  wavesDefeated: number;
}

export class GameStats {
  private unitsProduced = 0;
  private unitsLost = 0;
  private unitsKilled = 0;
  private structuresLost = 0;
  private structuresRazed = 0;
  private resourcesGathered = 0;
  private damageDealt = 0;
  private damageTaken = 0;
  private actionTimestamps: number[] = []; // real timestamps (ms)
  private wavesDefeated = 0;

  recordAction(): void {
    this.actionTimestamps.push(performance.now());
  }

  recordUnitProduced(): void { this.unitsProduced++; }
  /** Something died: a loss for its own side, a kill for the other. Rocks belong to nobody. */
  recordDeath({ faction, unitType, noLoss }: { readonly faction: number; readonly unitType: number; readonly noLoss?: boolean }, player: Faction): void {
    if (noLoss || faction === Faction.None) return;
    if (faction === player) { if (unitType > 0) this.unitsLost++; else this.structuresLost++; }
    else if (unitType > 0) this.unitsKilled++; else this.structuresRazed++;
  }
  recordResourceGathered(amount: number): void { this.resourcesGathered += amount; }
  recordDamageDealt(amount: number): void { this.damageDealt += amount; }
  recordDamageTaken(amount: number): void { this.damageTaken += amount; }
  recordWaveDefeated(): void { this.wavesDefeated++; }

  getCurrentAPM(gameTime: number): number {
    if (gameTime <= 0) return 0;
    const minutes = gameTime / 60;
    return Math.round(this.actionTimestamps.length / Math.max(minutes, 0.1));
  }

  getSnapshot(gameTime: number): GameStatsSnapshot {
    return {
      duration: gameTime,
      unitsProduced: this.unitsProduced,
      unitsLost: this.unitsLost,
      unitsKilled: this.unitsKilled,
      structuresLost: this.structuresLost,
      structuresRazed: this.structuresRazed,
      resourcesGathered: this.resourcesGathered,
      damageDealt: this.damageDealt,
      damageTaken: this.damageTaken,
      apm: this.getCurrentAPM(gameTime),
      wavesDefeated: this.wavesDefeated,
    };
  }

  reset(): void {
    this.unitsProduced = 0;
    this.unitsLost = this.unitsKilled = this.structuresLost = this.structuresRazed = 0;
    this.resourcesGathered = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.actionTimestamps = [];
    this.wavesDefeated = 0;
  }
}
