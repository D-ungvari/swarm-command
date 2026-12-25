import type { AudioEngine, Playing, Sprite } from './AudioEngine';
import { UnitType } from '../constants';
import manifest from './manifest.json';

export type LineKind = 'ready' | 'select' | 'move' | 'attack' | 'work' | 'build' | 'ability' | 'annoyed' | 'hurt' | 'death';
export type Notice =
  | 'start' | 'base-attacked' | 'workers-attacked' | 'army-attacked' | 'minerals' | 'gas' | 'supply' | 'supply-max' | 'energy' | 'placement' | 'creep' | 'tech'
  | 'queue' | 'larva' | 'research' | 'upgrade' | 'structure' | 'addon' | 'expansion' | 'minerals-out' | 'gas-out' | 'structure-lost' | 'victory' | 'defeat';

interface Cast extends Sprite { readonly words?: Readonly<Record<string, string>> }
type Casts = Readonly<Record<string, Cast>>;

const UNITS: Casts = { ...(manifest as { units?: Casts }).units, ...(manifest as { creatures?: Casts }).creatures };
/** Units that speak with the voice of another. */
if (UNITS[UnitType.Overlord]) (UNITS as Record<string, Cast>)[UnitType.OverlordTransport] = UNITS[UnitType.Overlord];
const ANNOUNCERS: Casts = (manifest as { announcers?: Casts }).announcers ?? {};

/** What the announcer says first when several things happen together, and how long before saying it again. */
const NOTICES: Record<Notice, { rank: number; again: number }> = {
  victory: { rank: 9, again: 0 }, defeat: { rank: 9, again: 0 },
  'base-attacked': { rank: 7, again: 15 }, 'workers-attacked': { rank: 7, again: 15 }, 'army-attacked': { rank: 5, again: 20 },
  'structure-lost': { rank: 6, again: 12 }, start: { rank: 4, again: 0 },
  supply: { rank: 4, again: 4 }, 'supply-max': { rank: 4, again: 30 }, minerals: { rank: 4, again: 3 }, gas: { rank: 4, again: 3 }, larva: { rank: 4, again: 3 },
  energy: { rank: 4, again: 3 }, placement: { rank: 4, again: 3 }, creep: { rank: 4, again: 3 }, tech: { rank: 4, again: 3 }, queue: { rank: 4, again: 3 },
  research: { rank: 3, again: 1 }, upgrade: { rank: 3, again: 1 }, expansion: { rank: 3, again: 1 }, structure: { rank: 2, again: 6 }, addon: { rank: 2, again: 6 },
  'minerals-out': { rank: 2, again: 30 }, 'gas-out': { rank: 2, again: 30 },
};

/** Clicks on the same unit within this time before it loses its temper. */
const PATIENCE = 6;

/** Decides who may talk: one unit at a time, answers to the player first, and the announcer over everything. */
export class Speech {
  /** Told the words of every line, for subtitles. */
  onWords?: (who: 'unit' | 'announcer', words: string, seconds: number) => void;
  private unit: { voice: Playing; rank: number } | null = null;
  private announcer: { voice: Playing; rank: number } | null = null;
  private readonly waiting: Notice[] = [];
  private readonly said = new Map<Notice, number>();
  private readonly last = new Map<string, number>();
  private greetBy = 0;
  private clicks = 0;
  private clickedType = 0;
  private clickedAt = 0;
  private quietUntil = 0;

  constructor(private readonly engine: AudioEngine) {}

  static casts(): Casts { return UNITS; }
  static announcers(): Casts { return ANNOUNCERS; }

  /** Have the files ready before the first line is due. */
  prepare(unitTypes: Iterable<number>, zerg?: boolean): void {
    for (const type of unitTypes) if (UNITS[type]) this.engine.load(UNITS[type].file);
    if (zerg !== undefined) { const cast = ANNOUNCERS[zerg ? 'zerg' : 'terran']; if (cast) this.engine.load(cast.file); }
  }

  /** Say the opening line as soon as its file has arrived. */
  greet(): void { this.greetBy = performance.now() + 8000; }

  /** The player selected a unit of this type. */
  selected(type: number, byKey = false): void {
    const now = this.engine.now;
    if (byKey) {
      if (type !== this.clickedType || now - this.clickedAt > 6) this.say(type, 'select', 2);
      this.clickedType = type;
      this.clickedAt = now;
      this.clicks = 0;
      return;
    }
    this.clicks = type === this.clickedType && now - this.clickedAt < 4 ? this.clicks + 1 : 1;
    this.clickedType = type;
    this.clickedAt = now;
    if (this.clicks >= PATIENCE && this.say(type, 'annoyed', 3)) { this.clicks = 0; return; }
    this.say(type, 'select', 2);
  }

  /** The player gave a unit of this type an order. */
  ordered(type: number, kind: LineKind): void {
    this.clicks = 0;
    this.say(type, kind, 3) || (kind !== 'move' && this.say(type, 'move', 3));
  }

  /** Something the unit says by itself: it can wait, or stay unsaid. */
  remark(type: number, kind: 'ready' | 'hurt' | 'death', gain = 1, pan = 0): boolean {
    if (this.engine.now < this.quietUntil && kind !== 'ready') return false;
    const spoken = this.say(type, kind, kind === 'ready' ? 1.5 : 1, gain, pan);
    if (spoken) this.quietUntil = this.engine.now + (kind === 'ready' ? 1 : 3.5);
    return spoken;
  }

  /** A call that isn't an answer, such as a dying Zergling: laid over everything else. */
  cry(type: number, kind: LineKind, gain: number, pan: number, weight: number): void {
    const cast = UNITS[type];
    const clip = cast && this.pick(cast, `${type}`, kind);
    if (clip) this.engine.play(cast, clip, { bus: 'voices', gain, pan, rate: 0.94 + Math.random() * 0.12, weight });
  }

  private say(type: number, kind: LineKind, rank: number, gain = 1, pan = 0): boolean {
    const cast = UNITS[type];
    const clip = cast && this.pick(cast, `${type}`, kind);
    if (!clip) return false;
    const now = this.engine.now;
    if (this.unit && this.unit.voice.ends > now) {
      // An order cuts in on the answer to the click before it; the same kind of line doesn't pile up
      if (rank <= this.unit.rank) return false;
      this.unit.voice.stop(0.06);
    }
    const voice = this.engine.play(cast, clip, { bus: 'voices', gain: this.announcing ? gain * 0.55 : gain, pan, weight: 8 });
    if (!voice) return false;
    this.unit = { voice, rank };
    this.engine.makeRoom(voice.ends - now, 0.75);
    const words = cast.words?.[clip];
    if (words) this.onWords?.('unit', words, voice.ends - now);
    return true;
  }

  private get announcing(): boolean { return this.announcer !== null && this.announcer.voice.ends > this.engine.now; }

  /** True when the line is due and will be spoken now or shortly. */
  announce(notice: Notice, zerg: boolean): boolean {
    const now = this.engine.now;
    const { rank, again } = NOTICES[notice];
    if (now - (this.said.get(notice) ?? -Infinity) < again || this.waiting.includes(notice)) return false;
    if (this.announcing) {
      if (rank > this.announcer!.rank + 1) this.announcer!.voice.stop(0.08);
      else {
        // Refusals are stale after a moment; news can wait its turn
        if (rank === 4 || this.waiting.length >= 3) return false;
        this.waiting.push(notice);
        this.said.set(notice, now);
        return true;
      }
    }
    return this.speak(notice, zerg);
  }

  update(zerg: boolean): void {
    if (this.greetBy > 0 && (performance.now() > this.greetBy || this.announce('start', zerg))) this.greetBy = 0;
    if (this.waiting.length === 0 || this.announcing) return;
    this.waiting.sort((a, b) => NOTICES[b].rank - NOTICES[a].rank);
    this.speak(this.waiting.shift()!, zerg);
  }

  private speak(notice: Notice, zerg: boolean): boolean {
    const cast = ANNOUNCERS[zerg ? 'zerg' : 'terran'];
    const clip = cast && this.pick(cast, zerg ? 'z' : 't', notice);
    if (!clip) return false;
    const voice = this.engine.play(cast, clip, { bus: 'voices', weight: 10 });
    if (!voice) return false;
    const now = this.engine.now;
    this.said.set(notice, now);
    this.announcer = { voice, rank: NOTICES[notice].rank };
    this.engine.makeRoom(voice.ends - now, 0.55);
    this.onWords?.('announcer', cast.words?.[clip] ?? '', voice.ends - now);
    return true;
  }

  /** A line of this kind that isn't the one heard last. */
  private pick(cast: Cast, who: string, kind: string): string | null {
    let count = 0;
    while (cast.clips[`${kind}.${count}`]) count++;
    if (count === 0) return null;
    const key = `${who}:${kind}`;
    const before = this.last.get(key) ?? -1;
    let take = Math.floor(Math.random() * (before >= 0 && count > 1 ? count - 1 : count));
    if (before >= 0 && count > 1 && take >= before) take++;
    this.last.set(key, take);
    return `${kind}.${take}`;
  }
}
