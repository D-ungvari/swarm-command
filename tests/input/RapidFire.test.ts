import { afterEach, describe, expect, it } from 'vitest';
import { BuildingType, Faction, TILE_SIZE, UnitType } from '../../src/constants';
import { energy } from '../../src/ecs/components';
import { CommandType } from '../../src/input/CommandQueue';
import type { InputManager } from '../../src/input/InputManager';
import type { OrderedInputEvent } from '../../src/input/InputEvents';
import { GameCommandQueue } from '../../src/input/CommandQueue';
import { InputProcessor } from '../../src/input/InputProcessor';
import type { CameraView } from '../../src/input/CameraView';
import { Bench } from '../bench';

let bench: Bench;
afterEach(() => bench.dispose());

describe('a targeted key held down', () => {
  it('queues one order at each new spot under the cursor, and none while the mouse rests', () => {
    bench = new Bench(Faction.Zerg);
    bench.structure(BuildingType.SpawningPool, 50, 50);
    const queen = bench.unit(UnitType.Queen, 20, 20);
    energy[queen] = 200;
    const events: OrderedInputEvent[] = [];
    const mouse = { x: 0, y: 0 };
    const input = { state: { mouse }, get rawEvents() { return events; }, clearPendingEvents() { events.length = 0; } } as unknown as InputManager;
    const view = { toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }), screenWidth: 4000, screenHeight: 4000 } as unknown as CameraView;
    const orders = new GameCommandQueue();
    const processor = new InputProcessor(input, new GameCommandQueue(), orders, view, bench.world, Faction.Zerg, undefined, undefined, undefined, () => [queen]);
    const sent: CommandType[] = [];
    processor.onSimulationAdmission = (_admission, command) => sent.push(command.type);
    let sequence = 0;
    const key = (repeat: boolean, col: number): void => {
      mouse.x = col * TILE_SIZE; mouse.y = 20 * TILE_SIZE;
      sequence++;
      events.push({ kind: 'key', code: 'KeyC', time: sequence, sequence, source: 'keyboard', repeat, shift: true, ctrl: false, alt: false });
      processor.processFrame();
    };
    // A tap only arms
    key(false, 22);
    expect(sent).toHaveLength(0);
    key(true, 22);
    key(true, 22);
    key(true, 22);
    expect(sent).toEqual([CommandType.PlantTumor]);
    key(true, 24);
    key(true, 26);
    expect(sent).toHaveLength(3);
  });
});
