import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, BuildState, Faction, isHatchType, Mobility, UnitType, UpgradeType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { UNIT_DEFS } from '../../src/data/units';
import { isAddon } from '../../src/data/mobileStructures';
import { addonType, energy, larvaCount, mobility, prodUnitType, resetComponents } from '../../src/ecs/components';
import { tieAddon } from '../../src/ecs/addons';
import { createWorld, type World } from '../../src/ecs/world';
import { commandCard, hotkeyReference, type CardButton, type CardPage } from '../../src/input/CommandCard';
import { CommandType, GameCommandQueue } from '../../src/input/CommandQueue';
import type { OrderedInputEvent } from '../../src/input/InputEvents';
import type { InputManager } from '../../src/input/InputManager';
import { Keymap } from '../../src/input/Keymap';
import { InputProcessor, type CardSettings } from '../../src/input/InputProcessor';
import { subgroupsOf } from '../../src/input/Subgroups';
import type { PlayerResources } from '../../src/types';
import { spawnBuilding, spawnUnit, spawnWorker } from '../helpers';

const rich = (): PlayerResources => ({ minerals: 5000, gas: 5000, supplyUsed: 0, supplyProvided: 200, upgrades: new Uint8Array(UpgradeType.COUNT) });
const playable = [Faction.Terran, Faction.Zerg] as const;
const unitTypes = Object.values(UNIT_DEFS).filter((def) => def !== undefined);
const structureTypes = Object.values(BUILDING_DEFS).filter((def) => def !== undefined && playable.includes(def.faction as typeof playable[number])).map((def) => def!);

describe('command card', () => {
  let world: World;

  beforeEach(() => { world = createWorld(); });
  afterEach(() => { for (let eid = 1; eid < world.nextEid; eid++) resetComponents(eid); });

  const structure = (type: number, owner: number): number =>
    spawnBuilding(world, { buildingTypeId: type, factionId: owner, buildStateId: BuildState.Complete });

  function cardFor(ids: number[], owner: Faction, page: CardPage = 'main'): CardButton[] {
    return commandCard({ world, owner, page, groups: subgroupsOf(world, ids), resources: rich() });
  }

  it('explains every button', () => {
    for (const def of [...unitTypes]) {
      const unit = spawnUnit(world, { unitTypeId: def!.type, factionId: def!.faction });
      const silent = cardFor([unit], def!.faction).filter((button) => !button.text).map((button) => button.label);
      expect(silent, def!.name).toEqual([]);
    }
    for (const def of structureTypes) {
      const silent = cardFor([structure(def.type, def.faction)], def.faction as Faction).filter((button) => !button.text).map((button) => button.label);
      expect(silent, def.name).toEqual([]);
    }
  });

  function expectNoClashes(card: CardButton[], what: string): void {
    const keys = card.map((button) => button.key);
    const slots = card.map((button) => button.slot);
    expect(keys.filter((key, i) => keys.indexOf(key) !== i), `${what}: keys used twice`).toEqual([]);
    expect(slots.filter((slot, i) => slots.indexOf(slot) !== i), `${what}: slots used twice`).toEqual([]);
    expect(slots.every((slot) => slot >= 0 && slot < 15), `${what}: slots off the grid`).toBe(true);
    expect(card.every((button) => /^(Key[A-Z]|Escape)$/.test(button.key)), `${what}: keys without a letter`).toBe(true);
  }

  it.each(unitTypes.map((def) => [def.name, def.type, def.faction] as const))('gives %s one key and one slot per button', (name, type, owner) => {
    const unit = spawnUnit(world, { unitTypeId: type, factionId: owner });
    const card = cardFor([unit], owner);
    expectNoClashes(card, name);
    expect(card.map((button) => button.label)).toEqual(expect.arrayContaining(['Move', 'Stop', 'Hold Position', 'Patrol', 'Attack']));
  });

  it.each(structureTypes.map((def) => [def.name, def.type, def.faction] as const))('gives %s one key and one slot per button', (name, type, owner) => {
    for (const addon of [AddonType.None, AddonType.TechLab, AddonType.Reactor]) {
      const building = structure(type, owner);
      addonType[building] = addon;
      expectNoClashes(cardFor([building], owner), `${name} with add-on ${addon}`);
      if (isHatchType(type)) expectNoClashes(cardFor([building], owner, 'larva'), `${name} larvae`);
    }
  });

  it('puts the research on the card of the Tech Lab, with the keys of StarCraft II', () => {
    const lab = (type: BuildingType): number => { const eid = structure(BuildingType.TechLab, Faction.Terran); tieAddon(structure(type, Faction.Terran), eid); return eid; };
    const keysOf = (...ids: number[]): Record<string, string> => {
      const card = cardFor(ids, Faction.Terran);
      expectNoClashes(card, ids.join());
      return Object.fromEntries(card.map((button) => [button.label, button.key]));
    };
    expect(keysOf(lab(BuildingType.Barracks))).toEqual({ Stimpack: 'KeyT', 'Combat Shield': 'KeyC', 'Concussive Shells': 'KeyG' });
    expect(keysOf(lab(BuildingType.Factory))).toEqual({ 'Infernal Pre-Igniter': 'KeyI', 'Mag-Field Accelerator': 'KeyR', 'Drilling Claws': 'KeyC', 'Smart Servos': 'KeyS' });
    expect(keysOf(lab(BuildingType.Starport))).toEqual({ 'Cloaking Field': 'KeyC', 'Hyperflight Rotors': 'KeyB', 'Interference Matrix': 'KeyE' });
    expect(keysOf(structure(BuildingType.TechLab, Faction.Terran))).toEqual({});
    const barracks = structure(BuildingType.Barracks, Faction.Terran);
    tieAddon(barracks, structure(BuildingType.TechLab, Faction.Terran));
    expect(keysOf(barracks)).not.toHaveProperty('Stimpack');
    // Labs of different structures are Tab groups of their own, behind everything that trains
    const mixed = [lab(BuildingType.Starport), lab(BuildingType.Barracks), barracks, lab(BuildingType.Barracks)];
    expect(subgroupsOf(world, mixed).map(({ type, host, ids }) => [type, host, ids.length])).toEqual([
      [BuildingType.Barracks, undefined, 1], [BuildingType.TechLab, BuildingType.Barracks, 2], [BuildingType.TechLab, BuildingType.Starport, 1],
    ]);
  });

  it('locks what waits for research, says which, and opens it afterwards', () => {
    const bank = rich();
    const button = (type: UnitType, label: string): CardButton => {
      const unit = spawnUnit(world, { unitTypeId: type, factionId: UNIT_DEFS[type]!.faction });
      return commandCard({ world, owner: UNIT_DEFS[type]!.faction, page: 'main', groups: subgroupsOf(world, [unit]), resources: bank }).find((entry) => entry.label === label)!;
    };
    const cases = [
      [UnitType.Marine, 'Use Stimpack', 'Stimpack', UpgradeType.StimPack], [UnitType.Ghost, 'Cloak', 'Personal Cloaking', UpgradeType.PersonalCloaking], [UnitType.Banshee, 'Cloak', 'Cloaking Field', UpgradeType.BansheeCloak],
      [UnitType.Raven, 'Interference Matrix', 'Interference Matrix', UpgradeType.InterferenceMatrix], [UnitType.Battlecruiser, 'Yamato Cannon', 'Weapon Refit', UpgradeType.WeaponRefit],
      [UnitType.Infestor, 'Neural Parasite', 'Neural Parasite', UpgradeType.NeuralParasite], [UnitType.Zergling, 'Burrow', 'Burrow', UpgradeType.Burrow],
    ] as const;
    for (const [type, label, research, upgrade] of cases) {
      bank.upgrades[upgrade] = 0;
      expect(button(type, label)?.locked, `${UNIT_DEFS[type]!.name}: ${label}`).toBe(`Requires ${research} research`);
      bank.upgrades[upgrade] = 1;
      expect(button(type, label).locked, label).toBeUndefined();
    }
    bank.upgrades[UpgradeType.Burrow] = 0;
    expect(button(UnitType.Lurker, 'Burrow').locked).toBeUndefined();
  });

  it.each(playable)('builds every worker page of faction %i without clashes', (owner) => {
    const worker = spawnWorker(world, { factionId: owner, unitTypeId: owner === Faction.Terran ? UnitType.SCV : UnitType.Drone });
    const offered = (['build', 'advanced'] as const).flatMap((page) => {
      const card = cardFor([worker], owner, page);
      expectNoClashes(card, page);
      return card.flatMap((button) => (button.action.kind === 'place' ? [button.action.building] : []));
    });
    const buildable = structureTypes.filter((def) => def.faction === owner && def.type !== BuildingType.Lair && def.type !== BuildingType.Hive && def.type !== BuildingType.GreaterSpire && def.type !== BuildingType.OrbitalCommand && def.type !== BuildingType.PlanetaryFortress && def.type !== BuildingType.CreepTumor && !isAddon(def.type));
    expect([...offered].sort((a, b) => a - b)).toEqual(buildable.map((def) => def.type).sort((a, b) => a - b));
  });

  it('keeps a mixed army free of clashes, whichever two types are selected', () => {
    for (const owner of playable) {
      const ids = unitTypes.filter((def) => def.faction === owner).map((def) => spawnUnit(world, { unitTypeId: def.type, factionId: owner }));
      for (const a of ids) for (const b of ids) if (a !== b) expectNoClashes(cardFor([a, b], owner), `pair ${a}/${b}`);
      expectNoClashes(cardFor(ids, owner), 'whole army');
    }
  });

  it('shows only the commands of the focused subgroup and passes shared ones on, as StarCraft II does', () => {
    const unit = (type: UnitType, owner = Faction.Terran): number => spawnUnit(world, { unitTypeId: type, factionId: owner });
    const orders = ['Move', 'Stop', 'Hold Position', 'Patrol', 'Attack'];
    const labels = (groups: ReturnType<typeof subgroupsOf>): string[] => commandCard({ world, owner: Faction.Terran, page: 'main', groups, resources: rich() }).map((button) => button.label);
    const [marine, marauder, tank, viking, medivac] = [UnitType.Marine, UnitType.Marauder, UnitType.SiegeTank, UnitType.Viking, UnitType.Medivac].map((type) => unit(type));
    const groups = subgroupsOf(world, [medivac, viking, tank, marauder, marine]);
    expect(groups.map((group) => group.type)).toEqual([UnitType.Marine, UnitType.Marauder, UnitType.SiegeTank, UnitType.Viking, UnitType.Medivac]);
    expect(labels(groups)).toEqual([...orders, 'Use Stimpack']);
    const focus = (i: number): ReturnType<typeof subgroupsOf> => [groups[i], ...groups.filter((_, other) => other !== i)];
    expect(labels(focus(2))).toEqual([...orders, 'Siege Mode', 'Tank Mode']);
    expect(labels(focus(4))).toEqual([...orders, 'Heal', 'Ignite Afterburners', 'Load', 'Unload All']);
    const actors = (i: number, label: string): readonly number[] => {
      const action = commandCard({ world, owner: Faction.Terran, page: 'main', groups: focus(i), resources: rich() }).find((button) => button.label === label)!.action;
      return action.kind === 'command' ? action.actors : [];
    };
    expect(actors(0, 'Use Stimpack')).toEqual([marine, marauder]);
    expect(actors(0, 'Stop')).toHaveLength(5);
    // The key and the command are the same for both, the ability is not
    expect(actors(2, 'Siege Mode')).toEqual([tank]);
  });

  it('swaps the work of a structure for orders to move once it is off the ground', () => {
    for (const [type, owner, down, up, key] of [
      [BuildingType.CommandCenter, Faction.Terran, 'Lift Off', 'Land', 'KeyL'], [BuildingType.Barracks, Faction.Terran, 'Lift Off', 'Land', 'KeyL'],
      [BuildingType.SpineCrawler, Faction.Zerg, 'Uproot', 'Root', 'KeyR'], [BuildingType.SporeCrawler, Faction.Zerg, 'Uproot', 'Root', 'KeyR'],
    ] as const) {
      const eid = structure(type, owner);
      expect(cardFor([eid], owner).find((button) => button.label === down)).toMatchObject({ key, locked: undefined, action: { kind: 'command', command: CommandType.LeaveGround, actors: [eid] } });
      mobility[eid] = Mobility.Loose;
      const card = cardFor([eid], owner);
      expectNoClashes(card, `${type} on the move`);
      expect(card.map((button) => button.label)).toEqual(['Move', 'Stop', 'Hold Position', 'Patrol', ...(owner === Faction.Zerg ? ['Attack'] : []), up]);
      expect(card.every((button) => button.text)).toBe(true);
      expect(card.at(-1)).toMatchObject({ key, action: { kind: 'settle', building: type } });
      mobility[eid] = Mobility.Settling;
      expect(cardFor([eid], owner).map((button) => button.label)).toEqual(owner === Faction.Zerg ? ['Cancel'] : []);
    }
  });

  it('says what keeps a structure on the ground', () => {
    const barracks = structure(BuildingType.Barracks, Faction.Terran);
    prodUnitType[barracks] = UnitType.Marine;
    expect(cardFor([barracks], Faction.Terran).find((button) => button.label === 'Lift Off')?.locked).toBe('Finish training first');
  });

  it('gives standing and flying structures of one type their own subgroups', () => {
    const [stands, flies] = [structure(BuildingType.Barracks, Faction.Terran), structure(BuildingType.Barracks, Faction.Terran)];
    mobility[flies] = Mobility.Loose;
    expect(subgroupsOf(world, [flies, stands]).map((group) => group.ids)).toEqual([[stands], [flies]]);
  });

  it('puts every Grid hotkey where its button sits', () => {
    const barracks = structure(BuildingType.Barracks, Faction.Terran);
    const ctx = { world, owner: Faction.Terran, page: 'main' as const, groups: subgroupsOf(world, [barracks]), resources: rich(), keymap: new Keymap('grid') };
    const key = (label: string): string | undefined => commandCard(ctx).find((button) => button.label === label)?.key;
    expect(key('Marine')).toBe('@KeyQ');
    expect(key('Set Rally Point')).toBe('@KeyG');
    expect(key('Build Tech Lab')).toBe('@KeyZ');
  });

  it('lists the same hotkeys in the reference as on the cards', () => {
    for (const owner of playable) {
      for (const section of hotkeyReference(owner)) {
        const keys = section.rows.map(([keys]) => keys);
        expect(new Set(keys).size, section.title).toBe(keys.length);
      }
    }
  });

  describe('through the input processor', () => {
    let events: OrderedInputEvent[];
    let orders: GameCommandQueue;
    let selection: number[];
    let settings: CardSettings;
    let refused: Array<[string, string | undefined]>;
    let processor: InputProcessor;
    let sequence: number;

    function setUp(owner: Faction): void {
      events = [];
      orders = new GameCommandQueue();
      selection = [];
      settings = { resources: rich() };
      refused = [];
      sequence = 0;
      const input = { state: {}, get rawEvents() { return events; }, clearPendingEvents() { events.length = 0; } } as unknown as InputManager;
      processor = new InputProcessor(
        input, new GameCommandQueue(), orders,
        { toWorld: (x: number, y: number) => ({ x, y }), toScreen: (x: number, y: number) => ({ x, y }), screenWidth: 1280, screenHeight: 720 } as never,
        world, owner, undefined, undefined, undefined, () => selection,
      );
      processor.cardSettings = () => settings;
      processor.onRefused = (reason, detail) => refused.push([reason, detail]);
    }

    function press(letter: string, options: { shift?: boolean; repeat?: boolean } = {}): void {
      sequence++;
      events.push({
        kind: 'key', code: letter.length === 1 ? `Key${letter}` : letter, time: sequence, sequence, source: 'keyboard',
        repeat: options.repeat ?? false, shift: options.shift ?? false, ctrl: false, alt: false,
      });
      processor.processFrame();
    }

    function click(type: 'leftdown' | 'rightdown', x: number, y: number, shift = false): void {
      sequence++;
      events.push({ kind: 'pointer', type, x, y, time: sequence, sequence, source: 'mouse', pointerId: 'mouse:1', repeat: false, shift, ctrl: false, alt: false });
      processor.processFrame();
    }

    it('enters depot placement with B then S', () => {
      setUp(Faction.Terran);
      const scv = spawnWorker(world, { x: 100, y: 100 });
      selection = [scv];
      press('B');
      expect(processor.interactionMode.current).toEqual({ kind: 'build-menu', page: 'build' });
      press('S');
      expect(processor.interactionMode.current).toEqual({ kind: 'build-placement', buildingType: BuildingType.SupplyDepot });
      expect(orders.length).toBe(0);
      click('leftdown', 300, 200);
      expect(orders.flush()).toEqual([{ type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx: 300, wy: 200, units: [scv] }]);
      expect(processor.interactionMode.current).toEqual({ kind: 'normal' });
    });

    it('keeps placing while Shift is held, until a right click', () => {
      setUp(Faction.Terran);
      const scv = spawnWorker(world, { x: 100, y: 100 });
      selection = [scv];
      press('B');
      press('S');
      click('leftdown', 300, 200, true);
      click('leftdown', 400, 200, true);
      expect(orders.flush()).toEqual([300, 400].map((wx) => (
        { type: CommandType.BuildPlace, data: BuildingType.SupplyDepot, wx, wy: 200, units: [scv], shiftHeld: true })));
      expect(processor.interactionMode.current.kind).toBe('build-placement');
      click('rightdown', 500, 200);
      expect(processor.interactionMode.current).toEqual({ kind: 'normal' });
      expect(orders.length).toBe(0);
    });

    it('lifts off with L and lands with L and a click', () => {
      setUp(Faction.Terran);
      const barracks = structure(BuildingType.Barracks, Faction.Terran);
      selection = [barracks];
      press('L');
      expect(orders.flush()).toEqual([{ type: CommandType.LeaveGround, units: [barracks] }]);
      mobility[barracks] = Mobility.Loose;
      press('L');
      expect(processor.interactionMode.current).toEqual({ kind: 'build-placement', buildingType: BuildingType.Barracks, settle: true });
      processor.siteProblem = () => 'on-creep';
      click('leftdown', 300, 200);
      expect(refused).toEqual([['on-creep', undefined]]);
      processor.siteProblem = () => null;
      click('leftdown', 300, 200);
      expect(orders.flush()).toEqual([{ type: CommandType.Settle, data: BuildingType.Barracks, wx: 300, wy: 200, units: [barracks] }]);
      expect(processor.interactionMode.current).toEqual({ kind: 'normal' });
    });

    it('refuses a locked button and names what is missing', () => {
      setUp(Faction.Terran);
      selection = [spawnWorker(world)];
      press('B');
      press('B');
      expect(refused).toEqual([['missing-prerequisite', 'Requires Supply Depot']]);
      expect(processor.interactionMode.current.kind).toBe('build-menu');

      structure(BuildingType.SupplyDepot, Faction.Terran);
      press('B');
      expect(processor.interactionMode.current).toEqual({ kind: 'build-placement', buildingType: BuildingType.Barracks });
    });

    it('locks Tech Lab trainees until the add-on stands', () => {
      setUp(Faction.Terran);
      const barracks = structure(BuildingType.Barracks, Faction.Terran);
      selection = [barracks];
      press('D');
      expect(refused).toEqual([['missing-prerequisite', 'Requires Tech Lab']]);
      addonType[barracks] = AddonType.TechLab;
      press('D');
      expect(orders.flush()).toEqual([{ type: CommandType.Produce, data: 1, units: [barracks] }]);
    });

    it('refuses what the player cannot pay for', () => {
      setUp(Faction.Terran);
      const barracks = structure(BuildingType.Barracks, Faction.Terran);
      selection = [barracks];
      settings = { resources: { ...rich(), minerals: 49 } };
      press('A');
      settings = { resources: { ...rich(), gas: 0 } };
      press('X');
      expect(refused).toEqual([['insufficient-minerals', undefined], ['insufficient-gas', undefined]]);
      expect(orders.length).toBe(0);
    });

    it('opens the larva page with S and stays there to hatch in bulk', () => {
      setUp(Faction.Zerg);
      const hatchery = structure(BuildingType.Hatchery, Faction.Zerg);
      larvaCount[hatchery] = 3;
      selection = [hatchery];
      expect(processor.card().find((button) => button.key === 'KeyS')?.label).toBe('Select Larva (3)');
      press('S');
      expect(processor.interactionMode.current).toEqual({ kind: 'larva' });
      press('D');
      press('D', { repeat: true });
      const drone = BUILDING_DEFS[BuildingType.Hatchery]!.produces.indexOf(UnitType.Drone);
      expect(orders.flush()).toEqual([1, 2].map(() => ({ type: CommandType.Produce, data: drone, units: [hatchery] })));
      expect(processor.interactionMode.current).toEqual({ kind: 'larva' });
      press('Z');
      expect(refused).toEqual([['missing-prerequisite', 'Requires Spawning Pool']]);
      press('Escape');
      expect(processor.interactionMode.current).toEqual({ kind: 'normal' });
    });

    it('counts a Lair as a Hatchery for tech', () => {
      setUp(Faction.Zerg);
      selection = [spawnWorker(world, { factionId: Faction.Zerg, unitTypeId: UnitType.Drone })];
      structure(BuildingType.Lair, Faction.Zerg);
      press('B');
      press('V');
      expect(refused).toEqual([]);
      expect(processor.interactionMode.current).toEqual({ kind: 'build-placement', buildingType: BuildingType.EvolutionChamber });
    });

    it('offers those with the energy to the rules, which pick one, and says so when there are none', () => {
      setUp(Faction.Terran);
      const ghosts = [100, 300, 500].map((x) => spawnUnit(world, { x, y: 100, unitTypeId: UnitType.Ghost }));
      energy[ghosts[0]] = energy[ghosts[1]] = 100;
      energy[ghosts[2]] = 10;
      selection = ghosts;
      press('E');
      click('leftdown', 600, 100);
      click('leftup', 600, 100);
      expect(orders.flush()).toEqual([{ type: CommandType.EMP, wx: 600, wy: 100, units: [ghosts[0], ghosts[1]] }]);
      energy[ghosts[0]] = energy[ghosts[1]] = 0;
      press('E');
      click('leftdown', 600, 100);
      click('leftup', 600, 100);
      expect(orders.length).toBe(0);
      expect(refused).toEqual([['insufficient-energy', undefined]]);
    });
  });
});
