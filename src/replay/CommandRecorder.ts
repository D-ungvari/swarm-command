import type { GameCommand } from '../input/CommandQueue';

export interface ReplayFrame {
  tick: number;       // game tick number when command was issued
  gameTime: number;   // gameTime (seconds) at time of command
  command: GameCommand;
}

export interface MatchSetup { map: number; minerals: number; win: string; survival: boolean; plan: string; /** Absent in older ones: with fog. */ fog?: boolean }

/** Stamped in by the build (vite.config.ts). */
declare const __RULES__: string;

/** Whether a replay was recorded under the rules of this build, and so plays out as it did. */
export const playsAlike = (data: ReplayData): boolean => data.rules === __RULES__;

/** The same for what was stored, which may be anything. */
export function storedPlaysAlike(json: string): boolean {
  try { return playsAlike(CommandRecorder.fromJSON(json)); } catch { return false; }
}

export interface ReplayData {
  version: number;
  /** Absent in replays saved before the stamp, which may play out differently. */
  rules?: string;
  seed: number;
  difficulty: number;
  faction: number;
  /** What else was set before the match. Replays saved before version 2 lack it. */
  setup?: MatchSetup;
  frames: ReplayFrame[];
}

export class CommandRecorder {
  private frames: ReplayFrame[] = [];
  private recording = false;
  private startSeed = 0;
  private startDifficulty = 0;
  private startFaction = 0;
  private setup?: MatchSetup;

  startRecording(seed: number, difficulty: number, faction: number, setup: MatchSetup): void {
    this.frames = [];
    this.recording = true;
    this.startSeed = seed;
    this.startDifficulty = difficulty;
    this.startFaction = faction;
    this.setup = setup;
  }

  record(tick: number, gameTime: number, command: GameCommand): void {
    if (!this.recording) return;
    this.frames.push({ tick, gameTime, command });
  }

  stopRecording(): void {
    this.recording = false;
  }

  /** Serialize to JSON string for storage */
  toJSON(): string {
    return JSON.stringify({
      version: 2,
      rules: __RULES__,
      seed: this.startSeed,
      difficulty: this.startDifficulty,
      faction: this.startFaction,
      setup: this.setup,
      frames: this.frames,
    } satisfies ReplayData);
  }

  /** Deserialize from JSON string */
  static fromJSON(json: string): ReplayData {
    return JSON.parse(json) as ReplayData;
  }

  get frameCount(): number { return this.frames.length; }
  get isRecording(): boolean { return this.recording; }
}
