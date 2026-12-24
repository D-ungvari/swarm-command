import type { SimulationEvent } from '../simulation/SimulationEvents';

/**
 * Voice line lookup keyed by unit-type ID → event → random line array.
 * Uses numeric keys matching const enum UnitType values (inlined at compile time).
 */
const VOICE_LINES: Record<number, Record<string, string[]>> = {
  [2]: { // Marine
    select: ["Yes sir.", "Ready to rock.", "Need something?"],
    command: ["Move it!", "Affirmative.", "Roger that."],
  },
  [3]: { // Marauder
    select: ["That all you got?", "Locked and loaded."],
    command: ["On my way.", "Copy."],
  },
  [1]: { // SCV
    select: ["Yes? What?", "I'm going, I'm going."],
    command: ["You got it.", "Right away."],
  },
  [4]: { // SiegeTank
    select: ["Tank online.", "Ready to siege."],
    command: ["Proceeding.", "Moving out."],
  },
  [5]: { // Medivac
    select: ["Medical support standing by."],
    command: ["All hands, report."],
  },
  [6]: { // Ghost
    select: ["Orders received.", "Silent and deadly."],
    command: ["Acknowledged.", "Moving in."],
  },
};

/**
 * Procedural sound effects using Web Audio API.
 * All sounds are generated from oscillators and noise — no audio files.
 * AudioContext is created lazily on first user interaction (browser policy).
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSounds = 0;
  private lastAttackTime = 0;

  // Voice line throttle state
  private lastVoiceTime = 0;
  private voiceThrottle = 4000; // ms between utterances

  // Camera position for positional audio
  private cameraX = 0;
  private cameraY = 0;

  // Adaptive music state
  private musicDrone: OscillatorNode | null = null;
  private musicGain: GainNode | null = null;

  private static readonly MAX_SIMULTANEOUS = 3;
  private static readonly ATTACK_THROTTLE_MS = 100;
  private static readonly MASTER_VOLUME = 0.2;

  /** Apply a queued, data-only simulation or selection sound effect. */
  playSimulationEvent(event: SimulationEvent): void {
    if (event.type !== 'sound' || !('cue' in event)) return;
    switch (event.cue) {
      case 'stim-activation': this.playStimActivation(); break;
      case 'gather': this.playGather(); break;
      case 'production-complete': this.playProdComplete(); break;
      case 'death': this.playDeath(); break;
      case 'siege-mode': this.playSiegeMode(); break;
      case 'cloak-toggle': this.playCloakToggle(); break;
      case 'yamato': this.playYamato(); break;
      case 'snipe': this.playSnipe(); break;
      case 'transfuse': this.playTransfuse(); break;
      case 'bile-impact': this.playBileImpact(); break;
      case 'fungal-growth': this.playFungalGrowth(); break;
      case 'attack-at': if (event.x !== undefined && event.y !== undefined) this.playAttackAt(event.x, event.y); break;
      case 'voice-line': if (event.unitType !== undefined && event.action) this.playVoiceLine(event.unitType, event.action); break;
      case 'select-unit': if (event.unitType !== undefined) this.playSelectUnit(event.unitType); break;
      case 'select': this.playSelect(); break;
    }
  }

  private getCtx(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = SoundManager.MASTER_VOLUME * this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    // Resume if suspended (autoplay policy)
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getMaster(): GainNode | null {
    if (!this.getCtx()) return null;
    return this.masterGain!;
  }

  private canPlay(): boolean {
    return this.activeSounds < SoundManager.MAX_SIMULTANEOUS;
  }

  private trackSound(durationMs: number): void {
    this.activeSounds++;
    setTimeout(() => { this.activeSounds = Math.max(0, this.activeSounds - 1); }, durationMs);
  }

  /** Create a noise buffer for percussive sounds */
  private createNoiseBuffer(ctx: AudioContext, duration: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Short noise burst — attack/hit sound (20ms, bandpass filtered) */
  playAttack(): void {
    const now = performance.now();
    if (now - this.lastAttackTime < SoundManager.ATTACK_THROTTLE_MS) return;
    if (!this.canPlay()) return;
    this.lastAttackTime = now;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.03);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2000;
    bandpass.Q.value = 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(master);

    noise.start(t);
    noise.stop(t + 0.03);
    this.trackSound(30);
  }

  /** Low thud with decay — death sound (200ms) */
  playDeath(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(80, t);
    osc.frequency.exponentialRampToValueAtTime(40, t + 0.2);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.25, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

    osc.connect(gain);
    gain.connect(master);

    osc.start(t);
    osc.stop(t + 0.2);
    this.trackSound(200);
  }

  /** Brief high blip — selection sound (50ms) */
  playSelect(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 800;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    osc.connect(gain);
    gain.connect(master);

    osc.start(t);
    osc.stop(t + 0.05);
    this.trackSound(50);
  }

  /** Unit-specific select sound — different pitch per unit type */
  playSelectUnit(unitTypeId: number): void {
    if (!this.canPlay()) return;
    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    // Map unit types to distinct frequencies for audible identity
    const freqMap: Record<number, number> = {
      1: 600,    // SCV — low mechanical
      2: 900,    // Marine — crisp mid
      3: 700,    // Marauder — deeper
      4: 500,    // Siege Tank — low rumble
      5: 1100,   // Medivac — high whine
    };
    const freq = freqMap[unitTypeId] || 800;

    const osc = ctx.createOscillator();
    osc.type = unitTypeId >= 10 ? 'sawtooth' : 'sine'; // Zerg get harsher tone
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.2, t + 0.04);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.06);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + 0.06);
    this.trackSound(60);
  }

  private lastError = 0;

  /** Two dull low blips: an order was refused. */
  playError(): void {
    if (!this.canPlay()) return;
    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master || ctx.currentTime - this.lastError < 0.2) return;
    this.lastError = ctx.currentTime;
    for (const delay of [0, 0.09]) {
      const t = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.07);
    }
    this.trackSound(160);
  }

  /** Rising sine sweep — building placed sound (150ms) */
  playBuild(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, t);
    osc.frequency.exponentialRampToValueAtTime(600, t + 0.15);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, t);
    gain.gain.linearRampToValueAtTime(0.2, t + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

    osc.connect(gain);
    gain.connect(master);

    osc.start(t);
    osc.stop(t + 0.15);
    this.trackSound(150);
  }

  /** Two-tone ding — production complete sound (180ms) */
  playProdComplete(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    // First tone: 600Hz for 80ms
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 600;

    const gain1 = ctx.createGain();
    gain1.gain.setValueAtTime(0.15, t);
    gain1.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

    osc1.connect(gain1);
    gain1.connect(master);
    osc1.start(t);
    osc1.stop(t + 0.08);

    // Second tone: 800Hz after 100ms gap, 80ms duration
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = 800;

    const gain2 = ctx.createGain();
    gain2.gain.setValueAtTime(0, t);
    gain2.gain.setValueAtTime(0.18, t + 0.1);
    gain2.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

    osc2.connect(gain2);
    gain2.connect(master);
    osc2.start(t + 0.1);
    osc2.stop(t + 0.18);

    this.trackSound(180);
  }

  /** Alternating square wave alarm — wave alert sound (500ms) */
  playWaveAlert(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    // Alternate between 400Hz and 600Hz, 4 cycles over 500ms
    const cycleTime = 0.5 / 4; // 125ms per cycle
    for (let i = 0; i < 4; i++) {
      const ct = t + i * cycleTime;
      osc.frequency.setValueAtTime(400, ct);
      osc.frequency.setValueAtTime(600, ct + cycleTime / 2);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, t);
    gain.gain.setValueAtTime(0.1, t + 0.4);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);

    osc.connect(gain);
    gain.connect(master);

    osc.start(t);
    osc.stop(t + 0.5);
    this.trackSound(500);
  }

  /** Soft clink — gather/mine sound (30ms highpass noise) */
  playGather(): void {
    if (!this.canPlay()) return;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.04);

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 4000;
    highpass.Q.value = 1.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);

    noise.connect(highpass);
    highpass.connect(gain);
    gain.connect(master);

    noise.start(t);
    noise.stop(t + 0.04);
    this.trackSound(40);
  }

  // ── D.1: Unit Voice Lines (Web Speech API) ──

  /** Speak a random voice line for a unit type on select or command. */
  playVoiceLine(unitTypeId: number, event: 'select' | 'command'): void {
    const now = performance.now();
    if (now - this.lastVoiceTime < this.voiceThrottle) return;
    if (typeof speechSynthesis === 'undefined') return;

    const lines = VOICE_LINES[unitTypeId]?.[event];
    if (!lines || lines.length === 0) return;

    const line = lines[Math.floor(Math.random() * lines.length)];
    const utterance = new SpeechSynthesisUtterance(line);
    utterance.rate = 1.1;
    utterance.pitch = 0.9;
    utterance.volume = 0.5;
    speechSynthesis.speak(utterance);
    this.lastVoiceTime = now;
  }

  // ── D.3: Positional Audio Fade ──

  /** Update camera position for positional audio calculations. */
  setCameraPosition(x: number, y: number): void {
    this.cameraX = x;
    this.cameraY = y;
  }

  /** Play attack sound with volume scaled by distance from camera. */
  playAttackAt(worldX: number, worldY: number): void {
    const dx = worldX - this.cameraX, dy = worldY - this.cameraY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = 15 * 32; // 15 tiles
    const vol = Math.max(0, 1 - dist / maxDist);
    if (vol < 0.05) return;
    this.playAttackWithVolume(vol);
  }

  /** Internal: play attack sound with a specific volume multiplier (0-1). */
  private playAttackWithVolume(vol: number): void {
    const now = performance.now();
    if (now - this.lastAttackTime < SoundManager.ATTACK_THROTTLE_MS) return;
    if (!this.canPlay()) return;
    this.lastAttackTime = now;

    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const noise = ctx.createBufferSource();
    noise.buffer = this.createNoiseBuffer(ctx, 0.03);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 2000;
    bandpass.Q.value = 1.5;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3 * vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.02);

    noise.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(master);

    noise.start(t);
    noise.stop(t + 0.03);
    this.trackSound(30);
  }

  // ── D.4: Ability Sound Effects ──

  /** Generic oscillator tone helper for ability sounds. */
  private playTone(freq: number, type: OscillatorType, duration: number, volume: number): void {
    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + duration);
    this.trackSound(duration * 1000);
  }

  /** Sharp rising hiss — Stim activation. */
  playStimActivation(): void {
    this.playTone(1200, 'sawtooth', 0.15, 0.08);
  }

  /** Heavy clunk — Siege mode toggle. */
  playSiegeMode(): void {
    this.playTone(120, 'square', 0.3, 0.1);
    setTimeout(() => this.playTone(80, 'sine', 0.2, 0.06), 150);
  }

  /** Deep bass boom + high zap — Yamato Cannon. */
  playYamato(): void {
    this.playTone(60, 'sine', 0.6, 0.15);
    setTimeout(() => this.playTone(2000, 'sawtooth', 0.1, 0.05), 100);
  }

  /** Wet splat — Corrosive Bile impact. */
  playBileImpact(): void {
    this.playTone(200, 'sawtooth', 0.2, 0.08);
  }

  /** Rising organic tone — Fungal Growth landing. */
  playFungalGrowth(): void {
    const ctx = this.getCtx();
    const master = this.getMaster();
    if (!ctx || !master) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(master);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.4);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.5);
    this.trackSound(500);
  }

  /** Phase shimmer — Ghost cloak toggle. */
  playCloakToggle(): void {
    this.playTone(600, 'sine', 0.15, 0.04);
    setTimeout(() => this.playTone(800, 'sine', 0.1, 0.03), 50);
  }

  /** Sharp crack — Ghost Snipe. */
  playSnipe(): void {
    this.playTone(1800, 'sawtooth', 0.2, 0.06);
    setTimeout(() => this.playTone(400, 'sine', 0.1, 0.04), 60);
  }

  /** Warm pulse — Queen Transfuse heal. */
  playTransfuse(): void {
    this.playTone(300, 'sine', 0.15, 0.08);
    setTimeout(() => this.playTone(500, 'sine', 0.12, 0.06), 80);
  }

  // ── D.5: Adaptive Music (2-Layer) ──

  /** Start background music (currently disabled — the low drone was annoying). */
  startMusic(): void {
    // Intentionally disabled: the 80Hz sine drone was irritating.
    // TODO: Replace with proper ambient music tracks or remove entirely.
  }

  /** Adjust music intensity: 0 = peaceful drone, 1 = full combat. */
  setCombatIntensity(intensity: number): void {
    if (!this.musicGain) return;
    const baseVol = 0.04;
    const combatVol = 0.08;
    const target = baseVol + intensity * (combatVol - baseVol);
    const ctx = this.musicGain.context as AudioContext;
    this.musicGain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.5);
    // Shift frequency higher during combat
    if (this.musicDrone) {
      const freq = 80 + intensity * 40; // 80Hz peaceful → 120Hz combat
      this.musicDrone.frequency.linearRampToValueAtTime(freq, ctx.currentTime + 1);
    }
  }

  /** The player's volume, 0 to 1; saved between visits. */
  get volume(): number {
    const saved = Number(localStorage.getItem('swarm-volume') ?? 1);
    return saved >= 0 && saved <= 1 ? saved : 1;
  }

  setVolume(vol: number): void {
    localStorage.setItem('swarm-volume', String(Math.max(0, Math.min(1, vol))));
    if (this.masterGain) this.masterGain.gain.value = SoundManager.MASTER_VOLUME * this.volume;
  }
}

export const soundManager = new SoundManager();
