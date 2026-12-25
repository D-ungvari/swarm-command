/// <reference types="vite/client" />
import { Faction, TILE_SIZE } from '../constants';
import type { SimulationEvent } from '../simulation/SimulationEvents';
import { AudioEngine, type Bus } from './AudioEngine';
import { deathCue, EFFECTS, hasCue, shotFor, structureCue, takesOf } from './cues';
import { Speech, type LineKind, type Notice } from './Speech';

interface Place { gain: number; pan: number }

/** Shortest time between two of the same sound, in seconds, unless a weapon says otherwise. */
const GAP = 0.055;
const REFUSALS: Partial<Record<string, Notice>> = {
  'insufficient-minerals': 'minerals', 'insufficient-gas': 'gas', 'insufficient-resources': 'minerals', 'insufficient-supply': 'supply', 'insufficient-energy': 'energy',
  'queue-full': 'queue', 'no-larva': 'larva', 'missing-prerequisite': 'tech', 'invalid-location': 'placement', 'on-creep': 'placement', 'needs-creep': 'placement', 'near-resources': 'placement',
};
/** Units that call out as they fall, and how often. */
const LAST_WORDS = 0.4;

/** Everything the player hears. The match calls it; nothing here changes the match. */
export class SoundManager {
  readonly engine = new AudioEngine(typeof document === 'undefined' ? '/' : import.meta.env?.BASE_URL ?? '/');
  readonly speech = new Speech(this.engine);
  private readonly heard = new Map<string, number>();
  private readonly take = new Map<string, number>();
  private x = 0;
  private y = 0;
  private halfWidth = 1;
  private halfHeight = 1;
  private player = 0;
  private zerg = false;
  private visible: (x: number, y: number) => boolean = () => true;

  /** Browsers allow sound only after a click or key press; load what every match needs then. */
  unlock(): void { this.engine.load(EFFECTS.file); }

  startMatch(player: number, unitTypes: Iterable<number>): void {
    this.player = player;
    this.zerg = player === Faction.Zerg;
    this.unlock();
    this.speech.prepare(unitTypes, this.zerg);
    this.speech.greet();
  }

  /** The player changed sides while watching a match. */
  hearAs(player: number): void {
    this.player = player;
    this.zerg = player === Faction.Zerg;
    this.speech.prepare([], this.zerg);
  }

  setListener(x: number, y: number, halfWidth: number, halfHeight: number, visible: (x: number, y: number) => boolean): void {
    this.x = x;
    this.y = y;
    this.halfWidth = Math.max(1, halfWidth);
    this.halfHeight = Math.max(1, halfHeight);
    this.visible = visible;
    this.speech.update(this.zerg);
  }

  /** Loudness and side for a place in the world; null when it is out of earshot or in the fog. */
  private place(x: number, y: number): Place | null {
    const dx = (x - this.x) / this.halfWidth;
    const distance = Math.max(Math.abs(dx), Math.abs(y - this.y) / this.halfHeight);
    const gain = distance <= 1 ? 1 - 0.3 * distance : 0.7 * (1 - (distance - 1) / 0.7);
    if (gain <= 0.02 || !this.visible(x, y)) return null;
    return { gain, pan: Math.max(-1, Math.min(1, dx)) * 0.6 };
  }

  /** An interface sound, the same wherever the camera is. */
  ui(cue: string, gain = 1): void { this.play(cue, 'interface', { gain, pan: 0 }, 1, 5, 0.03, 0); }

  /** A sound in the world. */
  at(cue: string, x: number, y: number, gain = 1, weight = 1, gap = GAP, delay = 0): void {
    const place = this.place(x, y);
    if (place) this.play(cue, 'effects', place, gain, weight * place.gain, gap, delay);
  }

  private play(cue: string, bus: Bus, { gain, pan }: Place, scale: number, weight: number, gap: number, delay: number): void {
    if (!hasCue(cue)) return;
    const now = this.engine.now;
    const next = now + delay;
    if (Math.abs(next - (this.heard.get(cue) ?? -1)) < gap) return;
    const takes = takesOf(cue);
    let clip = cue;
    if (takes > 0) {
      // Go round the takes in a loose order, so that the same one never comes twice in a row
      const last = this.take.get(cue) ?? 0;
      const take = takes < 2 ? 0 : (last + 1 + Math.floor(Math.random() * (takes - 1))) % takes;
      this.take.set(cue, take);
      clip = `${cue}.${take}`;
    }
    const rate = bus === 'interface' ? 1 : 0.96 + Math.random() * 0.08;
    if (this.engine.play(EFFECTS, clip, { bus, gain: gain * scale, pan, rate, delay, weight })) this.heard.set(cue, next);
  }

  playSimulationEvent(event: SimulationEvent): void {
    if (event.type === 'death') {
      const zerg = event.faction === Faction.Zerg;
      if (event.faction === Faction.None) { this.at('hit-big', event.x, event.y); return; }
      this.at(deathCue(event.unitType, zerg), event.x, event.y, 1, event.unitType === 0 ? 4 : 1.5);
      const place = event.unitType > 0 && Math.random() < LAST_WORDS ? this.place(event.x, event.y) : null;
      if (place) this.speech.cry(event.unitType, 'death', place.gain * 0.6, place.pan, 1.4);
      return;
    }
    if (event.type === 'drop-pod') { this.at('drop', event.x, event.y, 1, 2, GAP, Math.max(0, event.delay - 0.75)); return; }
    if (event.type !== 'sound') return;
    const { x, y } = event;
    switch (event.cue) {
      case 'attack-at': {
        if (x === undefined || y === undefined) break;
        const shot = shotFor(event.unitType ?? 0, event.structureType ?? 0, event.form ?? false, event.versusAir ?? false);
        this.at(shot.cue, x, y, shot.gain, 1, shot.gap);
        const { toX, toY } = event;
        if (shot.hit && toX !== undefined && toY !== undefined) this.at(shot.hit, toX, toY, 0.8, 0.8, 0.08, Math.hypot(toX - x, toY - y) / TILE_SIZE / (shot.speed ?? 30));
        break;
      }
      case 'hit-at': {
        const shot = shotFor(event.unitType ?? 0, event.structureType ?? 0, event.form ?? false, event.versusAir ?? false);
        if (shot.hit && x !== undefined && y !== undefined) this.at(shot.hit, x, y, 0.8, 0.8, 0.08);
        break;
      }
      case 'select-unit': if (event.unitType) this.speech.selected(event.unitType, event.recalled); break;
      case 'select': this.ui(event.structureType ? structureCue(event.structureType, event.faction === Faction.Zerg) : 'click'); break;
      case 'production-complete':
        if (event.faction !== this.player || !event.unitType) break;
        this.ui(this.zerg ? 'hatched' : 'trained', 0.6);
        this.speech.remark(event.unitType, 'ready', 0.9);
        break;
      case 'yamato': if (x !== undefined && y !== undefined) this.at('yamato-hit', x, y, 1, 5); break;
      case 'bile-impact': if (x !== undefined && y !== undefined) this.at('bile-hit', x, y, 1, 2); break;
      case 'fungal-growth': if (x !== undefined && y !== undefined) this.at('fungal', x, y, 1, 2); break;
      // Heard by WorldEars, which also knows when they end
      case 'stim-activation': case 'siege-mode': case 'cloak-toggle': case 'gather': case 'death': break;
      default: if (x !== undefined && y !== undefined) this.at(event.cue, x, y, 1, 2);
    }
  }

  /** The player gave an order: a unit answers. */
  ordered(unitType: number, kind: LineKind): void {
    this.ui(kind === 'attack' ? 'order-attack' : 'order');
    this.speech.ordered(unitType, kind);
  }

  /** An order that did nothing, and why. */
  refused(reason: string): void {
    this.ui('refuse');
    const notice = REFUSALS[reason];
    if (notice) this.speech.announce(notice, this.zerg);
  }

  announce(notice: Notice): boolean { return this.speech.announce(notice, this.zerg); }

  alarm(): void { this.ui(this.zerg ? 'alarm-zerg' : 'alarm'); }

  get volume(): number { return this.engine.volume; }
  setVolume(value: number): void { this.engine.setVolume(value); }
}

export const soundManager = new SoundManager();
