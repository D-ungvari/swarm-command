import { BuildingType, Faction, TILE_SIZE, type UnitType, UpgradeType } from '../src/constants';
import { hpCurrent, posX, posY, resetComponents, vanished } from '../src/ecs/components';
import { createWorld, type World } from '../src/ecs/world';
import type { GameCommand } from '../src/input/CommandQueue';
import type { MapData } from '../src/map/MapData';
import type { CommandEnvelope } from '../src/simulation/Commands';
import { Simulation } from '../src/simulation/Simulation';
import { Spawner } from '../src/simulation/Spawner';
import type { PlayerResources } from '../src/types';
import { spawnResource } from './helpers';

const STEP = 1 / 60;
export const at = (tile: number): number => (tile + 0.5) * TILE_SIZE;

/** An empty field with the true units and structures on it, played by the whole simulation. */
export class Bench {
  readonly world: World = createWorld();
  readonly map: MapData;
  readonly resources: Record<number, PlayerResources>;
  readonly simulation: Simulation;
  readonly spawner: Spawner;
  time = 0;
  fog = false;

  constructor(readonly player: Faction = Faction.Terran, size = 64) {
    const area = size * size;
    this.map = {
      tiles: new Uint8Array(area), walkable: new Uint8Array(area).fill(1), destructibleHP: new Uint16Array(area),
      creepMap: new Uint8Array(area), elevation: new Uint8Array(area), watchtowerPositions: [], cols: size, rows: size,
    };
    const purse = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 100, upgrades: new Uint8Array(UpgradeType.COUNT) });
    this.resources = { [Faction.Terran]: purse(), [Faction.Zerg]: purse() };
    this.simulation = new Simulation({ world: this.world, map: this.map, resources: this.resources });
    this.spawner = new Spawner(this.world, this.map, this.resources);
  }

  unit(type: UnitType, col: number, row: number, side: Faction = this.player): number { return this.spawner.spawnUnitAt(type, side, at(col), at(row)); }
  structure(type: BuildingType, col: number, row: number, side: Faction = this.player): number { return this.spawner.spawnCompletedBuilding(type, side, col, row); }
  mineral(col: number, row: number): number { return spawnResource(this.world, { x: at(col), y: at(row), remaining: 1500 }); }

  /** Admit a command the way the interface does: what lies under it is found out now. */
  admit(command: GameCommand): CommandEnvelope {
    const admission = this.simulation.commandGateway.admit(command, { playerFaction: this.player });
    if (admission.status !== 'accepted') throw new Error(admission.reason);
    return admission.envelope;
  }

  run(seconds: number, ...commands: GameCommand[]): void {
    const spawn = (type: number, side: number, x: number, y: number): number => this.spawner.spawnUnitAt(type, side, x, y);
    const admitted = commands.map((command) => this.admit(command));
    for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
      this.time += STEP;
      this.simulation.step({
        dt: STEP, gameTime: this.time, commands: i === 0 ? admitted : [], viewport: null as never, playerFaction: this.player, fogEnabled: this.fog,
        spawnUnit: spawn, spawnProducedUnit: spawn, clearEntity: (eid) => { vanished[eid] = 1; hpCurrent[eid] = 0; }, spawnBuilding: (type, side, col, row) => this.spawner.spawnBuilding(type, side, col, row),
      });
    }
  }

  /** Why the first command of the last step came to nothing, or undefined. */
  refusal(): string | undefined {
    const result = this.simulation.lastCommandResults[0];
    if (!result) return undefined;
    if (result.status !== 'dispatched') return result.reason;
    return result.effect?.status === 'rejected' ? result.effect.reason : undefined;
  }

  away(eid: number, col: number, row: number): number { return Math.hypot(posX[eid] - at(col), posY[eid] - at(row)) / TILE_SIZE; }

  dispose(): void {
    this.simulation.dispose();
    for (let eid = 1; eid < this.world.nextEid; eid++) resetComponents(eid);
  }
}
