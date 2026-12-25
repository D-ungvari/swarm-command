import type { EntityRef } from '../ecs/world';
import { CommandType, type GameCommand } from '../input/CommandQueue';

export type PlayerId = number;
export type CommandSource = 'human' | 'ai' | 'scenario';

/** Simulation-space action data. Actor and target identity live on the envelope. */
export interface SimulationAction {
  readonly type: CommandType;
  readonly wx?: number;
  readonly wy?: number;
  readonly data?: number;
  readonly shiftHeld?: boolean;
}

export interface CommandEnvelope {
  readonly sessionId: string;
  readonly sequence: number;
  /** Stable cancellation/order token for this admitted command. */
  readonly token: string;
  readonly executeTick: number;
  readonly issuer: PlayerId;
  readonly source: CommandSource;
  readonly actors: readonly EntityRef[];
  readonly target?: EntityRef;
  readonly action: SimulationAction;
}

export type CommandAdmission =
  | { readonly status: 'accepted'; readonly envelope: CommandEnvelope }
  | { readonly status: 'rejected'; readonly reason: CommandRejectionReason };

export type CommandRejectionReason =
  | 'malformed-command'
  | 'unsupported-command'
  | 'invalid-actor'
  | 'invalid-target'
  | 'stale-session'
  | 'wrong-tick'
  | 'duplicate-sequence'
  | 'foreign-issuer'
  | 'dead-actor'
  | 'incapable-actor';

export interface ActorCommandResult {
  readonly actor: EntityRef;
  readonly status: 'dispatched' | 'rejected';
  readonly reason?: CommandRejectionReason;
}

export interface CommandExecutionResult {
  readonly sessionId: string;
  readonly sequence: number;
  readonly token: string;
  readonly executeTick: number;
  readonly status: 'dispatched' | 'rejected';
  readonly reason?: CommandRejectionReason;
  readonly actors: readonly ActorCommandResult[];
  /** Tick-level effect outcome. Omitted while the command has only been admitted/dispatched. */
  readonly effect?: CommandEffectResult;
}

export type CommandEffectRejectionReason =
  | 'insufficient-resources'
  | 'insufficient-minerals'
  | 'insufficient-gas'
  | 'no-larva'
  | 'insufficient-supply'
  | 'insufficient-energy'
  | 'invalid-target'
  | 'queue-full'
  | 'missing-prerequisite'
  | 'invalid-location'
  | 'on-creep'
  | 'needs-creep'
  | 'near-resources'
  | 'invalid-state'
  | 'unavailable';

export type CommandEffectResult =
  | { readonly status: 'applied' }
  | { readonly status: 'rejected'; readonly reason: CommandEffectRejectionReason };

export function isCommandEnvelope(value: GameCommand | CommandEnvelope): value is CommandEnvelope {
  return typeof value === 'object' && value !== null &&
    'sessionId' in value && 'sequence' in value && 'executeTick' in value && 'actors' in value && 'action' in value;
}

/** Recreate the v1 recording/input shape for compatibility during migration. */
export function commandFromEnvelope(envelope: CommandEnvelope): GameCommand {
  return {
    ...envelope.action,
    units: envelope.actors.map((actor) => actor.id),
    ...(envelope.target ? { targetEid: envelope.target.id } : {}),
  };
}
