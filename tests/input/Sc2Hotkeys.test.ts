import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buttonFor, commandCard, hotkeyReference, type CardButton } from '../../src/input/CommandCard';
import { Keymap } from '../../src/input/Keymap';
import { chordLabel, learnKeyboard, printedCode, type KeyPress } from '../../src/input/KeyChord';
import { parseProfile } from '../../src/input/Sc2Hotkeys';
import { BuildingType, BuildState, Faction, SiegeMode, UnitType } from '../../src/constants';
import { resetComponents, siegeMode } from '../../src/ecs/components';
import { createWorld, type World } from '../../src/ecs/world';
import { UNIT_DEFS } from '../../src/data/units';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { sc2Ids } from '../../src/input/CommandCard';
import { COMMAND_IDS } from '../../src/input/sc2Ids';
import { subgroupsOf } from '../../src/input/Subgroups';
import { spawnBuilding, spawnUnit } from '../helpers';

const press = (code: string, mods = ''): KeyPress => ({ code, shift: mods.includes('s'), ctrl: mods.includes('c'), alt: mods.includes('a') });
const profile = (commands: string, hotkeys = '', settings = ''): Keymap =>
  new Keymap('imported', parseProfile('Mine', `[Settings]\r\n${settings}\r\n[Hotkeys]\r\n${hotkeys}\r\n[Commands]\r\n${commands}\r\n`));

describe('reading a .SC2Hotkeys file', () => {
  it('reads sections, alternatives, modifiers in any order and empty bindings', () => {
    const read = parseProfile('x', '\uFEFF[Settings]\nSuffix=_NRS\nnonsense\n[Hotkeys]\nTargetChoose=LeftMouseButton,T\nCameraSave0=Shift+Control+Grave\nCameraCenter=Option\n[Commands]\nAttack=A,NumPad5\nMove=\nStop=None\nStim=Wobble\n');
    expect(read.base).toBe('lefty');
    expect(read.bindings.get('targetchoose')).toEqual(['KeyT']);
    expect(read.bindings.get('camerasave0')).toEqual(['Ctrl+Shift+Backquote']);
    expect(read.bindings.get('cameracenter')).toEqual(['AltLeft']);
    expect(read.bindings.get('attack')).toEqual(['KeyA', 'Numpad5']);
    expect(read.bindings.get('move')).toEqual([]);
    expect(read.bindings.get('stop')).toEqual([]);
    expect(read.unknownKeys).toEqual(['Wobble']);
  });

  it('refuses a file without bindings', () => {
    expect(() => parseProfile('x', 'hello\nworld')).toThrow(/hotkey file/);
    expect(() => parseProfile('x', '<html>a=b</html>')).toThrow(/hotkey file/);
  });
});

describe('keymap', () => {
  it('keeps StarCraft II defaults for camera locations', () => {
    const map = new Keymap();
    expect(map.global(press('F5'))?.id).toBe('cameraview0');
    expect(map.global(press('F5', 's'))?.id).toBe('cameraview4');
    expect(map.global(press('F6', 'c'))?.id).toBe('camerasave1');
    expect(map.global(press('F6', 'cs'))?.id).toBe('camerasave5');
    expect(map.global(press('Digit1', 'sa'))?.id).toBe('controlgroupappendandsteal1');
    expect(map.global(press('F1', 'c'))?.id).toBe('game:all-idle');
    expect(map.rowLabel('controlgroupassign', [1, 2, 0])).toBe('Ctrl + 1 2 0');
    expect(map.rowLabel('controlgroupassign', [1, 2, 3, 4, 5, 6, 7, 8, 9, 0])).toBe('Ctrl + 1 to 0');
  });

  it('moves global keys, and a taken key leaves its default command', () => {
    const map = profile('', 'ControlGroupRecall1=Space\nCameraView0=1\nIdleWorker=\nCameraSave0=Control+1');
    expect(map.global(press('Space'))).toEqual({ id: 'controlgrouprecall1', custom: true });
    expect(map.keysOf('alertrecall')).toEqual([]);
    expect(map.global(press('Digit1'))?.id).toBe('cameraview0');
    expect(map.global(press('Digit1', 'c'))?.id).toBe('camerasave0');
    expect(map.global(press('F1'))).toBeNull();
  });

  it('never leaves the player without a menu key', () => {
    const map = profile('', 'MenuGame=Escape');
    expect(map.global(press('Escape'))).toBeNull();
    expect(map.global(press('F10'))?.id).toBe('menugame');
  });

  it('fills gaps from the layout the profile was built on', () => {
    expect(profile('Move=M', '', 'Suffix=_NRS').cardKeys(['attack'], 4, 'KeyA').keys).toEqual(['KeyK']);
    expect(profile('Move=M', '', 'Suffix=_NRS').global(press('Digit3'))?.id).toBe('controlgrouprecall1');
    expect(profile('Move=M', '', 'Suffix=_GLS').cardKeys(['attack'], 4, 'KeyA').keys).toEqual(['KeyT']);
    expect(profile('Move=M', '', 'Grid=1').cardKeys(['move'], 0, 'KeyM')).toEqual({ keys: ['KeyM'], custom: true });
    expect(profile('Move=M', '', 'Suffix=_GRS').cardKeys(['attack'], 4, 'KeyA').keys).toEqual(['BracketLeft']);
    expect(profile('Move=M', '', 'Suffix=_SC1').cardKeys(['larva'], 0, 'KeyS').keys).toEqual(['KeyS']);
  });

  it('follows the printed letter on other keyboards', () => {
    learnKeyboard([['KeyQ', 'a'], ['KeyZ', 'w']]);
    const key = (code: string, text: string): string => printedCode({ code, key: text, shiftKey: true, ctrlKey: false, altKey: false });
    expect(key('KeyQ', 'A')).toBe('KeyA');
    expect(key('KeyE', 'E')).toBe('KeyE');
    learnKeyboard([]);
    expect(chordLabel('Ctrl+Shift+BracketLeft')).toBe('Ctrl+Shift+[');
  });
});

describe('command card with an imported profile', () => {
  let world: World;
  beforeEach(() => { world = createWorld(); });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });
  const card = (keymap: Keymap, ids: number[], owner = Faction.Zerg): CardButton[] => commandCard({ world, owner, page: 'main', groups: subgroupsOf(world, ids), keymap });
  const named = (buttons: CardButton[], label: string): CardButton => buttons.find((button) => button.label.startsWith(label))!;

  it('puts the player\'s keys on the Queen, including an alternative and a key with a modifier', () => {
    const queen = spawnUnit(world, { unitTypeId: UnitType.Queen, factionId: Faction.Zerg });
    const buttons = card(profile('MorphMorphalisk/Queen=Space,Control+E\nMove='), [queen]);
    expect(named(buttons, 'Spawn Larva').keys).toEqual(['Space', 'Ctrl+KeyE']);
    expect(named(buttons, 'Move').key).toBe('');
    expect(buttonFor(buttons, press('KeyE', 'c'))?.button.label).toBe('Spawn Larva');
    expect(buttonFor(buttons, press('Space', 's'))).toMatchObject({ exact: false, button: { label: 'Spawn Larva' } });
    expect(buttonFor(buttons, press('KeyM'))).toBeNull();
  });

  it('a chosen key pushes a default off it', () => {
    const queen = spawnUnit(world, { unitTypeId: UnitType.Queen, factionId: Faction.Zerg });
    const buttons = card(profile('Attack=S'), [queen]);
    expect(buttonFor(buttons, press('KeyS'))?.button.label).toBe('Attack');
    expect(named(buttons, 'Stop').keys).toEqual([]);
  });

  it('one key for both halves of a mode switch does the half that is needed', () => {
    const tank = spawnUnit(world, { unitTypeId: UnitType.SiegeTank, factionId: Faction.Terran });
    const map = profile('SiegeMode=E\nUnsiege=E');
    expect(buttonFor(card(map, [tank], Faction.Terran), press('KeyE'))?.button.label).toBe('Siege Mode');
    siegeMode[tank] = SiegeMode.Sieged;
    expect(buttonFor(card(map, [tank], Faction.Terran), press('KeyE'))?.button.label).toBe('Tank Mode');
  });

  it('works on structures', () => {
    const barracks = spawnBuilding(world, { buildingTypeId: BuildingType.Barracks, factionId: Faction.Terran, buildStateId: BuildState.Complete });
    expect(buttonFor(card(profile('Marine/Barracks=J'), [barracks], Faction.Terran), press('KeyJ'))?.button.label).toContain('Marine');
  });

  it('every button of the game goes by a StarCraft II name', () => {
    const nameless = new Set<string>();
    const look = (owner: number, id: number): void => {
      for (const page of ['main', 'build', 'advanced', 'larva'] as const) {
        for (const button of commandCard({ world, owner: owner as Faction, page, groups: subgroupsOf(world, [id]) })) {
          if (!sc2Ids(button).some((name) => COMMAND_IDS.has(name))) nameless.add(button.label);
        }
      }
    };
    for (const def of Object.values(UNIT_DEFS)) if (def && def.faction !== Faction.None) look(def.faction, spawnUnit(world, { unitTypeId: def.type, factionId: def.faction }));
    for (const def of Object.values(BUILDING_DEFS)) if (def && def.faction !== Faction.None) look(def.faction, spawnBuilding(world, { buildingTypeId: def.type, factionId: def.faction, buildStateId: BuildState.Complete }));
    expect([...nameless]).toEqual([]);
  });

  it('every command of both races keeps one distinct key per card in every base layout', () => {
    for (const suffix of ['', '_NRS', '_GLS', '_GRS', '_SC1']) {
      const map = profile('Unrelated=A', '', `Suffix=${suffix}`);
      for (const owner of [Faction.Terran, Faction.Zerg]) {
        const missing = hotkeyReference(owner, map).flatMap(({ title, rows }) => rows.filter(([key]) => key.includes('No key')).map(([, label]) => `${title}: ${label}`));
        expect(missing).toEqual([]);
      }
    }
  });
});
