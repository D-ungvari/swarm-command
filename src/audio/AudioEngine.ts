/** Web Audio plumbing: files with many clips, mixing groups with saved levels, and a limit on how much plays at once. */

export type Bus = 'effects' | 'voices' | 'interface';
/** File name and [start, length] in seconds of every clip in it. */
export interface Sprite { readonly file: string; readonly clips: Readonly<Record<string, readonly number[]>> }

export interface PlayOptions {
  bus: Bus;
  gain?: number;
  /** -1 left to 1 right. */
  pan?: number;
  /** Speed and pitch together. */
  rate?: number;
  /** Seconds from now. */
  delay?: number;
  /** More important sounds push out less important ones when too many play. */
  weight?: number;
}

export interface Playing { readonly weight: number; readonly ends: number; stop(fade?: number): void }

const LEVELS: Record<Bus, number> = { effects: 0.75, voices: 0.95, interface: 0.7 };
const MAX_PLAYING = 40;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
function saved(key: string): number {
  const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  const value = raw === null ? 1 : Number(raw);
  return value >= 0 && value <= 1 ? value : 1;
}
const busKey = (bus: Bus): string => `swarm-volume-${bus}`;

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses!: Record<Bus, GainNode>;
  /** Everything but voices steps back a little while somebody speaks. */
  private duck!: GainNode;
  private readonly buffers = new Map<string, AudioBuffer | null>();
  private playing: Playing[] = [];

  constructor(private readonly base: string) {}

  /** The context, once the browser allows sound. Null in tests and before the first click. */
  get context(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.knee.value = 10;
      limiter.ratio.value = 6;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.18;
      this.master = ctx.createGain();
      this.master.gain.value = this.volume ** 1.6;
      limiter.connect(this.master).connect(ctx.destination);
      this.duck = ctx.createGain();
      this.duck.connect(limiter);
      const group = (bus: Bus, to: AudioNode): GainNode => {
        const node = ctx.createGain();
        node.gain.value = LEVELS[bus] * this.level(bus) ** 1.6;
        node.connect(to);
        return node;
      };
      this.buses = { effects: group('effects', this.duck), voices: group('voices', limiter), interface: group('interface', limiter) };
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => { /* not allowed yet */ });
    return this.ctx;
  }

  get now(): number { return this.ctx?.currentTime ?? 0; }

  /** Fetch and decode a file; safe to call again. */
  load(file: string): void {
    const ctx = this.context;
    if (!ctx || this.buffers.has(file)) return;
    this.buffers.set(file, null);
    fetch(`${this.base}audio/${file}`)
      .then((response) => { if (!response.ok) throw new Error(`${response.status}`); return response.arrayBuffer(); })
      .then((bytes) => ctx.decodeAudioData(bytes))
      .then((buffer) => { this.buffers.set(file, buffer); })
      .catch((error: unknown) => { console.warn(`Sound file ${file} is not available`, error); });
  }

  ready(file: string): boolean { return !!this.buffers.get(file); }

  play(sprite: Sprite, clip: string, options: PlayOptions): Playing | null {
    const ctx = this.context;
    const place = sprite.clips[clip];
    if (!ctx || !place || ctx.state !== 'running') return null;
    const buffer = this.buffers.get(sprite.file);
    if (!buffer) { this.load(sprite.file); return null; }
    const { bus, gain = 1, pan = 0, rate = 1, delay = 0, weight = 1 } = options;
    if (gain < 0.01) return null;
    const now = ctx.currentTime;
    this.playing = this.playing.filter(({ ends }) => ends > now);
    if (this.playing.length >= MAX_PLAYING) {
      let least = this.playing[0];
      for (const one of this.playing) if (one.weight < least.weight) least = one;
      if (least.weight >= weight) return null;
      least.stop(0.02);
      this.playing.splice(this.playing.indexOf(least), 1);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const volume = ctx.createGain();
    volume.gain.value = gain;
    let tail: AudioNode = source.connect(volume);
    if (pan !== 0) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      tail = tail.connect(panner);
    }
    tail.connect(this.buses[bus]);
    const starts = now + delay;
    const [offset, length] = place;
    source.start(starts, offset, length);
    source.onended = () => tail.disconnect();
    const one: Playing = {
      weight, ends: starts + length / rate,
      stop: (fade = 0.05) => {
        volume.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
        source.stop(ctx.currentTime + fade);
      },
    };
    this.playing.push(one);
    return one;
  }

  /** Lower the battle for as long as a line lasts. */
  makeRoom(seconds: number, depth = 0.6): void {
    if (!this.ctx) return;
    const { gain } = this.duck;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(depth, now, 0.05);
    gain.setTargetAtTime(1, now + seconds, 0.25);
  }

  /** The player's overall volume, 0 to 1; saved between visits. */
  get volume(): number { return saved('swarm-volume'); }
  setVolume(value: number): void {
    localStorage.setItem('swarm-volume', String(clamp01(value)));
    if (this.ctx) this.master.gain.value = this.volume ** 1.6;
  }

  level(bus: Bus): number { return saved(busKey(bus)); }
  setLevel(bus: Bus, value: number): void {
    localStorage.setItem(busKey(bus), String(clamp01(value)));
    if (this.ctx) this.buses[bus].gain.value = LEVELS[bus] * this.level(bus) ** 1.6;
  }
}
