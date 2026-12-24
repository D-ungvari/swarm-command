import { AddonType, BuildingType, BuildState, Faction, getMorphDef, isHatchType, TECHLAB_UNITS, UnitType, UpgradeType, ORBITAL_CALL_COST, ANTI_ARMOR, AUTO_TURRET, BLINDING_CLOUD_COST, CREEP_TUMOR_COST, EMP_ENERGY_COST, INJECT_LARVA_COST, INTERFERENCE, NEURAL_PARASITE_COST, PARASITIC_BOMB_COST, SNIPE_ENERGY_COST, TRANSFUSE_ENERGY_COST } from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { ADDON_TEXT, BUILDING_TEXT, ORDER_TEXT, UNIT_TEXT, UPGRADE_TEXT } from '../data/descriptions';
import { ADDON_DEFS, productionOrder, UNIT_TECH, UPGRADE_NAMES } from '../data/techTree';
import { UNIT_DEFS } from '../data/units';
import { addonPending, addonType, buildState, depotLowered, labResearch, larvaCount, prodUnitType, upgradingTo, energy, loadedInto, tumorReadyAt, unitType, workerCarrying } from '../ecs/components';
import { hasCompletedBuilding } from '../ecs/queries';
import type { World } from '../ecs/world';
import { canStartResearch, getUpgradeCost, isResearching, researchRequirement } from '../systems/UpgradeSystem';
import type { PlayerResources } from '../types';
import { CommandType } from './CommandQueue';
import { gridKey, type HotkeyLayout } from './hotkeyLayout';
import type { CommandTarget } from './InteractionMode';
import type { Subgroup } from './Subgroups';

export type CardPage = 'main' | 'build' | 'advanced' | 'larva' | 'targeting';

export type CardIcon =
  | { kind: 'unit'; type: number }
  | { kind: 'building'; type: number }
  | { kind: 'glyph'; name: string };

export type CardAction =
  | { kind: 'command'; command: CommandType; data?: number; actors: number[] }
  | { kind: 'target'; target: CommandTarget }
  | { kind: 'page'; page: 'build' | 'advanced' | 'larva' }
  | { kind: 'place'; building: number }
  | { kind: 'cancel' };

export interface CardButton {
  /** Position in the 5x3 grid, row by row. */
  slot: number;
  /** KeyboardEvent.code */
  key: string;
  label: string;
  icon: CardIcon;
  action: CardAction;
  minerals?: number;
  gas?: number;
  supply?: number;
  energy?: number;
  time?: number;
  /** What it does, for the tooltip. */
  text?: string;
  /** Why the button cannot work yet, such as a missing structure. */
  locked?: string;
  /** Repeats while the key is held. */
  repeat?: boolean;
}

export interface CardContext {
  world: World;
  owner: Faction;
  page: CardPage;
  /** Selection split by type, focused group first. */
  groups: readonly Subgroup[];
  resources?: PlayerResources;
  allowBuilding?: boolean;
  allowProduction?: boolean;
  gameTime?: number;
  layout?: HotkeyLayout;
}

const key = (letter: string): string => (letter.length === 1 ? `Key${letter}` : letter);
const glyph = (name: string): CardIcon => ({ kind: 'glyph', name });

const UNIT_KEYS: Record<number, string> = {
  [UnitType.SCV]: 'S', [UnitType.Marine]: 'A', [UnitType.Marauder]: 'D', [UnitType.Reaper]: 'R', [UnitType.Ghost]: 'G',
  [UnitType.Hellion]: 'E', [UnitType.WidowMine]: 'D', [UnitType.SiegeTank]: 'S', [UnitType.Cyclone]: 'N', [UnitType.Thor]: 'T',
  [UnitType.Viking]: 'V', [UnitType.Medivac]: 'D', [UnitType.Liberator]: 'N', [UnitType.Raven]: 'R', [UnitType.Banshee]: 'E', [UnitType.Battlecruiser]: 'B',
  [UnitType.Queen]: 'Q', [UnitType.Drone]: 'D', [UnitType.Overlord]: 'V', [UnitType.Zergling]: 'Z', [UnitType.Roach]: 'R', [UnitType.Hydralisk]: 'H',
  [UnitType.Infestor]: 'F', [UnitType.Mutalisk]: 'T', [UnitType.Corruptor]: 'C', [UnitType.SwarmHost]: 'A', [UnitType.Ultralisk]: 'U', [UnitType.Viper]: 'E',
};

/** [building, hotkey] in card order. */
const BUILD_PAGES: Record<'build' | 'advanced', Partial<Record<Faction, ReadonlyArray<readonly [BuildingType, string]>>>> = {
  build: {
    [Faction.Terran]: [
      [BuildingType.CommandCenter, 'C'], [BuildingType.Refinery, 'R'], [BuildingType.SupplyDepot, 'S'], [BuildingType.Barracks, 'B'],
      [BuildingType.EngineeringBay, 'E'], [BuildingType.Bunker, 'U'], [BuildingType.MissileTurret, 'T'],
    ],
    [Faction.Zerg]: [
      [BuildingType.Hatchery, 'H'], [BuildingType.Extractor, 'E'], [BuildingType.SpawningPool, 'S'], [BuildingType.EvolutionChamber, 'V'],
      [BuildingType.RoachWarren, 'R'], [BuildingType.BanelingNest, 'B'], [BuildingType.SpineCrawler, 'C'], [BuildingType.SporeCrawler, 'A'],
    ],
  },
  advanced: {
    [Faction.Terran]: [
      [BuildingType.GhostAcademy, 'G'], [BuildingType.Factory, 'F'], [BuildingType.Armory, 'A'], [BuildingType.Starport, 'S'], [BuildingType.FusionCore, 'C'],
    ],
    [Faction.Zerg]: [
      [BuildingType.HydraliskDen, 'H'], [BuildingType.LurkerDen, 'D'], [BuildingType.InfestationPit, 'I'], [BuildingType.Spire, 'S'], [BuildingType.UltraliskCavern, 'U'],
    ],
  },
};

const RESEARCH: Partial<Record<number, ReadonlyArray<readonly [UpgradeType, string]>>> = {
  [BuildingType.EngineeringBay]: [[UpgradeType.InfantryWeapons, 'E'], [UpgradeType.InfantryArmor, 'A']],
  [BuildingType.Armory]: [[UpgradeType.VehicleWeapons, 'E'], [UpgradeType.VehicleArmor, 'V']],
  [BuildingType.EvolutionChamber]: [[UpgradeType.ZergMelee, 'M'], [UpgradeType.ZergRanged, 'A'], [UpgradeType.ZergCarapace, 'C']],
  [BuildingType.SpawningPool]: [[UpgradeType.MetabolicBoost, 'M'], [UpgradeType.AdrenalGlands, 'A']],
  [BuildingType.HydraliskDen]: [[UpgradeType.GroovedSpines, 'G'], [UpgradeType.MuscularAugments, 'A']],
};
/** Only offered with a Tech Lab attached. The real keys clash with trainees here, so Combat Shield moves off C. */
const LAB_RESEARCH: Partial<Record<number, ReadonlyArray<readonly [UpgradeType, string]>>> = {
  [BuildingType.Barracks]: [[UpgradeType.StimPack, 'T'], [UpgradeType.CombatShield, 'V'], [UpgradeType.ConcussiveShells, 'E']],
  [BuildingType.Factory]: [],
  [BuildingType.Starport]: [],
};

const UPGRADE_GLYPHS: Partial<Record<number, string>> = {
  [UpgradeType.InfantryArmor]: 'shield', [UpgradeType.VehicleArmor]: 'shield', [UpgradeType.ZergCarapace]: 'shield', [UpgradeType.CombatShield]: 'shield',
  [UpgradeType.StimPack]: 'stim', [UpgradeType.ConcussiveShells]: 'shell', [UpgradeType.MetabolicBoost]: 'boost',
  [UpgradeType.MuscularAugments]: 'boost', [UpgradeType.ZergMelee]: 'claw', [UpgradeType.AdrenalGlands]: 'claw',
};

interface AbilityDef {
  key: string;
  label: string;
  glyph: string;
  slot: number;
  target?: CommandTarget;
  command?: CommandType;
  data?: number;
}

const UNIT_ABILITIES: Partial<Record<number, readonly AbilityDef[]>> = {
  [UnitType.Marine]: [{ key: 'T', label: 'Use Stimpack', glyph: 'stim', slot: 10, command: CommandType.Stim }],
  [UnitType.Marauder]: [{ key: 'T', label: 'Use Stimpack', glyph: 'stim', slot: 10, command: CommandType.Stim }],
  [UnitType.Reaper]: [{ key: 'D', label: 'KD8 Charge', glyph: 'grenade', slot: 10, target: 'kd8Charge' }],
  [UnitType.Ghost]: [
    { key: 'R', label: 'Steady Targeting', glyph: 'snipe', slot: 10, target: 'snipe' }, { key: 'E', label: 'EMP Round', glyph: 'emp', slot: 11, target: 'emp' },
    { key: 'C', label: 'Cloak', glyph: 'cloak', slot: 12, command: CommandType.Cloak, data: 1 }, { key: 'D', label: 'Decloak', glyph: 'decloak', slot: 13, command: CommandType.Cloak, data: 2 },
  ],
  [UnitType.Banshee]: [
    { key: 'C', label: 'Cloak', glyph: 'cloak', slot: 10, command: CommandType.Cloak, data: 1 }, { key: 'D', label: 'Decloak', glyph: 'decloak', slot: 11, command: CommandType.Cloak, data: 2 },
  ],
  [UnitType.Hellion]: [
    { key: 'D', label: 'Hellbat Mode', glyph: 'transform', slot: 10, command: CommandType.SiegeToggle, data: 1 }, { key: 'E', label: 'Hellion Mode', glyph: 'wheel', slot: 11, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.SiegeTank]: [
    { key: 'E', label: 'Siege Mode', glyph: 'siege', slot: 10, command: CommandType.SiegeToggle, data: 1 }, { key: 'D', label: 'Tank Mode', glyph: 'wheel', slot: 11, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.Viking]: [
    { key: 'E', label: 'Fighter Mode', glyph: 'fly', slot: 10, command: CommandType.SiegeToggle, data: 1 }, { key: 'D', label: 'Assault Mode', glyph: 'transform', slot: 11, command: CommandType.SiegeToggle, data: 2 },
  ],
  [UnitType.Thor]: [
    { key: 'E', label: 'High Impact Payload', glyph: 'shell', slot: 10, command: CommandType.SiegeToggle, data: 2 }, { key: 'D', label: 'Explosive Payload', glyph: 'grenade', slot: 11, command: CommandType.SiegeToggle, data: 1 },
  ],
  [UnitType.Cyclone]: [{ key: 'C', label: 'Lock On', glyph: 'snipe', slot: 10, target: 'lockOn' }],
  [UnitType.Medivac]: [
    { key: 'B', label: 'Ignite Afterburners', glyph: 'boost', slot: 10, command: CommandType.MedivacBoost },
    { key: 'L', label: 'Load', glyph: 'load', slot: 11, target: 'load' }, { key: 'D', label: 'Unload All', glyph: 'unload', slot: 12, command: CommandType.UnloadTransport },
  ],
  [UnitType.Battlecruiser]: [
    { key: 'Y', label: 'Yamato Cannon', glyph: 'yamato', slot: 10, target: 'yamato' }, { key: 'T', label: 'Tactical Jump', glyph: 'jump', slot: 11, target: 'tacticalJump' },
  ],
  [UnitType.Queen]: [
    { key: 'V', label: 'Spawn Larva', glyph: 'larva', slot: 10, target: 'inject' }, { key: 'T', label: 'Transfusion', glyph: 'heal', slot: 11, target: 'transfuse' },
    { key: 'C', label: 'Creep Tumor', glyph: 'tumor', slot: 12, target: 'tumor' },
  ],
  [UnitType.Baneling]: [
    { key: 'D', label: 'Burrow', glyph: 'burrow', slot: 13, command: CommandType.BanelingBurrow, data: 1 }, { key: 'R', label: 'Unburrow', glyph: 'unburrow', slot: 14, command: CommandType.BanelingBurrow, data: 2 },
  ],
  [UnitType.Roach]: [
    { key: 'D', label: 'Burrow', glyph: 'burrow', slot: 13, command: CommandType.RoachBurrow, data: 1 }, { key: 'R', label: 'Unburrow', glyph: 'unburrow', slot: 14, command: CommandType.RoachBurrow, data: 2 },
  ],
  [UnitType.WidowMine]: [
    { key: 'E', label: 'Activate Mine', glyph: 'burrow', slot: 10, command: CommandType.Burrow, data: 1 }, { key: 'D', label: 'Deactivate Mine', glyph: 'unburrow', slot: 11, command: CommandType.Burrow, data: 2 },
  ],
  [UnitType.Lurker]: [
    { key: 'D', label: 'Burrow', glyph: 'burrow', slot: 13, command: CommandType.Burrow, data: 1 }, { key: 'R', label: 'Unburrow', glyph: 'unburrow', slot: 14, command: CommandType.Burrow, data: 2 },
  ],
  [UnitType.SwarmHost]: [{ key: 'C', label: 'Spawn Locusts', glyph: 'locusts', slot: 10, target: 'locusts' }],
  [UnitType.Liberator]: [
    { key: 'E', label: 'Defender Mode', glyph: 'zone', slot: 10, target: 'zone' }, { key: 'D', label: 'Fighter Mode', glyph: 'fly', slot: 11, command: CommandType.FighterMode },
  ],
  [UnitType.Raven]: [
    { key: 'T', label: 'Auto-Turret', glyph: 'turret', slot: 10, target: 'autoTurret' }, { key: 'C', label: 'Interference Matrix', glyph: 'neural', slot: 11, target: 'matrix' },
    { key: 'R', label: 'Anti-Armor Missile', glyph: 'shell', slot: 12, target: 'antiArmor' },
  ],
  [UnitType.Ravager]: [{ key: 'C', label: 'Corrosive Bile', glyph: 'bile', slot: 10, target: 'corrosiveBile' }],
  [UnitType.Infestor]: [{ key: 'F', label: 'Fungal Growth', glyph: 'fungal', slot: 10, target: 'fungal' }, { key: 'E', label: 'Neural Parasite', glyph: 'neural', slot: 11, target: 'neuralParasite' }],
  [UnitType.Corruptor]: [{ key: 'C', label: 'Caustic Spray', glyph: 'bile', slot: 10, target: 'causticSpray' }],
  [UnitType.Viper]: [
    { key: 'D', label: 'Abduct', glyph: 'abduct', slot: 10, target: 'abduct' }, { key: 'B', label: 'Blinding Cloud', glyph: 'cloud', slot: 11, target: 'blindingCloud' },
    { key: 'R', label: 'Parasitic Bomb', glyph: 'grenade', slot: 12, target: 'parasiticBomb' }, { key: 'C', label: 'Consume', glyph: 'heal', slot: 13, target: 'consume' },
  ],
};

const ORBITAL_CALLS: ReadonlyArray<readonly [number, string, string, string, CommandTarget]> = [
  [10, 'E', 'Calldown: MULE', 'mule', 'mule'], [11, 'X', 'Calldown: Extra Supplies', 'supplies', 'extraSupplies'], [12, 'C', 'Scanner Sweep', 'scan', 'scan'],
];

const MORPH_KEYS: Partial<Record<number, string>> = {
  [UnitType.Baneling]: 'E', [UnitType.Ravager]: 'V', [UnitType.Lurker]: 'E', [UnitType.Overseer]: 'V', [UnitType.BroodLord]: 'B',
};

function requirement(ctx: CardContext, building: BuildingType | null | undefined): string | undefined {
  if (building === null || building === undefined || hasCompletedBuilding(ctx.world, ctx.owner, building)) return undefined;
  return `Requires ${BUILDING_DEFS[building]?.name ?? 'tech'}`;
}

function trainButton(ctx: CardContext, group: Subgroup, type: number, slot: number): CardButton {
  const order = productionOrder(type);
  const def = UNIT_DEFS[type]!;
  let locked = requirement(ctx, UNIT_TECH[type]);
  if (!locked && TECHLAB_UNITS.has(type) && !group.ids.some((eid) => addonType[eid] === AddonType.TechLab)) locked = 'Requires Tech Lab';
  return {
    slot, key: key(UNIT_KEYS[type]), label: order.units > 1 ? `Morph to ${def.name}s` : def.name, icon: { kind: 'unit', type }, locked, repeat: true,
    minerals: order.minerals, gas: order.gas, supply: order.supply, time: order.time,
    action: { kind: 'command', command: CommandType.Produce, data: BUILDING_DEFS[group.type]!.produces.indexOf(type), actors: group.ids },
  };
}

function researchButton(ctx: CardContext, group: Subgroup, upgrade: UpgradeType, letter: string, slot: number): CardButton | null {
  const level = ctx.resources?.upgrades[upgrade] ?? 0;
  const cost = getUpgradeCost(upgrade, level);
  // Gone from the card while under way, as in SC2
  if (!cost || isResearching(ctx.world, ctx.owner, upgrade)) return null;
  const levelled = upgrade < UpgradeType.StimPack;
  // One building researches; prefer an idle one
  const actor = group.ids.find((eid) => canStartResearch(eid, upgrade)) ?? group.ids[0];
  return {
    slot, key: key(letter), label: `${UPGRADE_NAMES[upgrade]}${levelled ? ` Level ${level + 1}` : ''}`, icon: glyph(UPGRADE_GLYPHS[upgrade] ?? 'weapon'),
    locked: requirement(ctx, researchRequirement(upgrade, level)),
    minerals: cost.minerals, gas: cost.gas, time: cost.time, action: { kind: 'command', command: CommandType.Research, data: upgrade, actors: [actor] },
  };
}

function structureCard(ctx: CardContext, group: Subgroup): CardButton[] {
  const card: CardButton[] = [];
  const cancel: CardButton = { slot: 14, key: 'Escape', label: 'Cancel', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Cancel, actors: group.ids } };
  const finished = group.ids.filter((eid) => buildState[eid] === BuildState.Complete);
  if (finished.length === 0) return [cancel];
  const def = BUILDING_DEFS[group.type]!;
  const ready: Subgroup = { ...group, ids: finished };
  const busy = finished.some((eid) => prodUnitType[eid] > 0 || labResearch[eid] > 0 || addonPending[eid] > 0 || upgradingTo[eid] > 0);

  if (def.damage) {
    card.push({ slot: 3, key: key('T'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: finished } });
    card.push({ slot: 4, key: key('A'), label: 'Attack', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } });
  }

  if (isHatchType(group.type)) {
    if (ctx.allowProduction !== false) {
      const larvae = finished.reduce((sum, eid) => sum + larvaCount[eid], 0);
      card.push({ slot: 0, key: key('S'), label: `Select Larva (${larvae})`, icon: glyph('larva'), action: { kind: 'page', page: 'larva' } });
      card.push(trainButton(ctx, ready, UnitType.Queen, 1));
    }
    const next = group.type === BuildingType.Hatchery ? BuildingType.Lair : group.type === BuildingType.Lair ? BuildingType.Hive : 0;
    const to = next ? BUILDING_DEFS[next] : undefined;
    const site = finished.find((eid) => upgradingTo[eid] === 0);
    if (next && to && site !== undefined) {
      card.push({
        slot: 10, key: key(next === BuildingType.Lair ? 'L' : 'H'), label: `Mutate into ${to.name}`, icon: { kind: 'building', type: next },
        minerals: to.costMinerals, gas: to.costGas, time: to.buildTime, locked: requirement(ctx, to.requires),
        action: { kind: 'command', command: CommandType.BuildingUpgrade, data: next, actors: [site] },
      });
    }
  } else if (ctx.allowProduction !== false) {
    def.produces.forEach((type, i) => card.push(trainButton(ctx, ready, type, i)));
  }

  if (group.type === BuildingType.CommandCenter) {
    const site = finished.find((eid) => upgradingTo[eid] === 0 && prodUnitType[eid] === 0) ?? finished.find((eid) => upgradingTo[eid] === 0);
    if (site !== undefined) {
      for (const [slot, letter, next] of [[10, 'B', BuildingType.OrbitalCommand], [11, 'P', BuildingType.PlanetaryFortress]] as const) {
        const to = BUILDING_DEFS[next]!;
        card.push({
          slot, key: key(letter), label: `Upgrade to ${to.name}`, icon: { kind: 'building', type: next }, minerals: to.costMinerals, gas: to.costGas, time: to.buildTime,
          locked: requirement(ctx, to.requires) ?? (prodUnitType[site] > 0 ? 'Finish training first' : undefined),
          action: { kind: 'command', command: CommandType.BuildingUpgrade, data: next, actors: [site] },
        });
      }
    }
  }
  if (group.type === BuildingType.OrbitalCommand) {
    const charged = finished.some((eid) => energy[eid] >= ORBITAL_CALL_COST);
    for (const [slot, letter, label, name, target] of ORBITAL_CALLS) {
      card.push({ slot, key: key(letter), label, icon: glyph(name), energy: ORBITAL_CALL_COST, locked: charged ? undefined : 'Not enough energy', action: { kind: 'target', target } });
    }
  }

  (RESEARCH[group.type] ?? []).forEach(([upgrade, letter], i) => {
    const button = researchButton(ctx, ready, upgrade, letter, i);
    if (button) card.push(button);
  });
  if (finished.some((eid) => addonType[eid] === AddonType.TechLab)) {
    (LAB_RESEARCH[group.type] ?? []).forEach(([upgrade, letter], i) => {
      const button = researchButton(ctx, ready, upgrade, letter, 5 + i + (def.produces.length > 5 ? 1 : 0));
      if (button) card.push(button);
    });
  }
  if (group.type === BuildingType.Barracks || group.type === BuildingType.Factory || group.type === BuildingType.Starport) {
    const bare = finished.find((eid) => addonType[eid] === AddonType.None && addonPending[eid] === AddonType.None && prodUnitType[eid] === 0)
      ?? finished.find((eid) => addonType[eid] === AddonType.None && addonPending[eid] === AddonType.None);
    if (bare !== undefined) {
      for (const [addon, letter, slot] of [[AddonType.TechLab, 'X', 10], [AddonType.Reactor, 'C', 11]] as const) {
        const info = ADDON_DEFS[addon];
        card.push({
          slot, key: key(letter), label: `Build ${info.name}`, icon: glyph(addon === AddonType.TechLab ? 'techlab' : 'reactor'),
          minerals: info.minerals, gas: info.gas, time: info.time, action: { kind: 'command', command: CommandType.Addon, data: addon, actors: [bare] },
        });
      }
    }
  }
  if (group.type === BuildingType.CreepTumor) {
    const spent = finished.every((eid) => tumorReadyAt[eid] === 0);
    const growing = !spent && ctx.gameTime !== undefined && finished.every((eid) => tumorReadyAt[eid] === 0 || tumorReadyAt[eid] > ctx.gameTime!);
    if (!spent) card.push({ slot: 10, key: key('C'), label: 'Creep Tumor', icon: glyph('tumor'), locked: growing ? 'Still taking root' : undefined, action: { kind: 'target', target: 'tumor' } });
  }
  if (group.type === BuildingType.Bunker) {
    const garrison: number[] = [];
    for (let eid = 1; eid < ctx.world.nextEid; eid++) if (loadedInto[eid] > 0 && finished.includes(loadedInto[eid])) garrison.push(eid);
    const stimmed = garrison.filter((eid) => unitType[eid] === UnitType.Marine || unitType[eid] === UnitType.Marauder);
    if (stimmed.length > 0) {
      card.push({ slot: 5, key: key('T'), label: 'Use Stimpack', icon: glyph('stim'), locked: ctx.resources && !ctx.resources.upgrades[UpgradeType.StimPack] ? 'Requires Stimpack research' : undefined, action: { kind: 'command', command: CommandType.Stim, actors: stimmed } });
    }
    card.push({ slot: 10, key: key('L'), label: 'Load', icon: glyph('load'), action: { kind: 'target', target: 'load' } });
    if (garrison.length > 0) card.push({ slot: 11, key: key('D'), label: 'Unload All', icon: glyph('unload'), action: { kind: 'command', command: CommandType.UnloadTransport, actors: finished } });
    card.push({ slot: 12, key: key('R'), label: 'Salvage (75% back)', icon: glyph('cancel'), action: { kind: 'command', command: CommandType.Salvage, actors: finished } });
  }
  if (group.type === BuildingType.SupplyDepot) {
    const lowered = depotLowered[finished[0]] === 1;
    card.push({ slot: 0, key: key('R'), label: lowered ? 'Raise' : 'Lower', icon: glyph(lowered ? 'unburrow' : 'burrow'), action: { kind: 'command', command: CommandType.DepotLower, actors: finished } });
  }
  if (def.produces.length > 0) card.push({ slot: 9, key: key('Y'), label: 'Set Rally Point', icon: glyph('rally'), action: { kind: 'target', target: 'rally' } });
  if (busy) card.push(cancel);
  return card;
}

function larvaCard(ctx: CardContext): CardButton[] {
  const hatcheries = ctx.groups.find((group) => group.building && isHatchType(group.type));
  if (!hatcheries) return [];
  const units = BUILDING_DEFS[hatcheries.type]!.produces.filter((type) => type !== UnitType.Queen);
  return [
    ...units.map((type, i) => trainButton(ctx, hatcheries, type, i)),
    { slot: 14, key: 'Escape', label: 'Back', icon: glyph('cancel'), action: { kind: 'cancel' } },
  ];
}

function buildCard(ctx: CardContext, page: 'build' | 'advanced'): CardButton[] {
  const card: CardButton[] = (BUILD_PAGES[page][ctx.owner] ?? []).map(([type, letter], slot) => {
    const def = BUILDING_DEFS[type]!;
    return {
      slot, key: key(letter), label: def.name, icon: { kind: 'building', type }, locked: requirement(ctx, def.requires),
      minerals: def.costMinerals, gas: def.costGas, time: def.buildTime, action: { kind: 'place', building: type },
    };
  });
  card.push({ slot: 14, key: 'Escape', label: 'Back', icon: glyph('cancel'), action: { kind: 'cancel' } });
  return card;
}

function unitCard(ctx: CardContext): CardButton[] {
  const units = ctx.groups.filter((group) => !group.building);
  const everyone = units.flatMap((group) => group.ids);
  const card: CardButton[] = [
    { slot: 0, key: key('M'), label: 'Move', icon: glyph('move'), action: { kind: 'target', target: 'move' } },
    { slot: 1, key: key('S'), label: 'Stop', icon: glyph('stop'), action: { kind: 'command', command: CommandType.Stop, actors: everyone } },
    { slot: 2, key: key('H'), label: 'Hold Position', icon: glyph('hold'), action: { kind: 'command', command: CommandType.HoldPosition, actors: everyone } },
    { slot: 3, key: key('P'), label: 'Patrol', icon: glyph('patrol'), action: { kind: 'target', target: 'patrol' } },
    { slot: 4, key: key('A'), label: 'Attack', icon: glyph('attack'), action: { kind: 'target', target: 'attackMove' } },
  ];
  // The focused type gets first claim on keys and slots; other types fill what is left
  const keys = new Set(card.map((button) => button.key));
  const slots = new Set(card.map((button) => button.slot));
  const add = (button: CardButton): void => {
    if (keys.has(button.key)) return;
    let { slot } = button;
    if (slots.has(slot)) slot = [10, 11, 12, 13, 14, 5, 6, 7, 8, 9].find((free) => !slots.has(free)) ?? -1;
    if (slot < 0) return;
    keys.add(button.key);
    slots.add(slot);
    card.push({ ...button, slot });
  };
  for (const group of units) {
    if (group.type === UnitType.SCV || group.type === UnitType.Drone || group.type === UnitType.MULE) {
      add({ slot: 5, key: key('G'), label: 'Gather', icon: glyph('gather'), action: { kind: 'target', target: 'gather' } });
      if (group.ids.some((eid) => workerCarrying[eid] > 0)) {
        add({ slot: 6, key: key('C'), label: 'Return Cargo', icon: glyph('unload'), action: { kind: 'command', command: CommandType.ReturnCargo, actors: group.ids } });
      }
      if (ctx.allowBuilding !== false && group.type !== UnitType.MULE) {
        add({ slot: 10, key: key('B'), label: 'Build Structure', icon: glyph('build'), action: { kind: 'page', page: 'build' } });
        add({ slot: 11, key: key('V'), label: 'Build Advanced Structure', icon: glyph('advanced'), action: { kind: 'page', page: 'advanced' } });
      }
    }
    // Stim and similar shared abilities go to everyone who has them
    for (const ability of UNIT_ABILITIES[group.type] ?? []) {
      const actors = units.filter((other) => UNIT_ABILITIES[other.type]?.some((a) => a.key === ability.key && a.command === ability.command && a.data === ability.data)).flatMap((other) => other.ids);
      add({
        slot: ability.slot, key: key(ability.key), label: ability.label, icon: glyph(ability.glyph), locked: abilityLock(ctx, group.type, ability), energy: ability.target && ABILITY_ENERGY[ability.target],
        action: ability.target ? { kind: 'target', target: ability.target } : { kind: 'command', command: ability.command!, data: ability.data, actors },
      });
    }
    const morph = getMorphDef(group.type as UnitType);
    if (morph) {
      add({
        slot: 12, key: key(MORPH_KEYS[morph.to] ?? 'E'), label: `Morph to ${UNIT_DEFS[morph.to]!.name}`, icon: { kind: 'unit', type: morph.to }, locked: requirement(ctx, morph.requires),
        minerals: morph.minerals, gas: morph.gas, time: morph.time, action: { kind: 'command', command: CommandType.Morph, data: morph.to, actors: group.ids },
      });
    }
  }
  return card;
}

const ABILITY_ENERGY: Partial<Record<CommandTarget, number>> = {
  snipe: SNIPE_ENERGY_COST, emp: EMP_ENERGY_COST, inject: INJECT_LARVA_COST, transfuse: TRANSFUSE_ENERGY_COST, tumor: CREEP_TUMOR_COST, autoTurret: AUTO_TURRET.energy,
  matrix: INTERFERENCE.energy, antiArmor: ANTI_ARMOR.energy, fungal: 100, neuralParasite: NEURAL_PARASITE_COST, abduct: 75, blindingCloud: BLINDING_CLOUD_COST, parasiticBomb: PARASITIC_BOMB_COST,
};

function describe({ action, icon, label }: CardButton): string | undefined {
  if (action.kind === 'command' && action.command === CommandType.Research) return UPGRADE_TEXT[action.data ?? -1];
  if (action.kind === 'command' && action.command === CommandType.Addon) return ADDON_TEXT[action.data ?? -1];
  if (icon.kind !== 'glyph') return (icon.kind === 'unit' ? UNIT_TEXT : BUILDING_TEXT)[icon.type];
  return label.startsWith('Select Larva') ? 'Choose what the larvae turn into.' : label.startsWith('Salvage') ? 'Tear the Bunker down and get most of its price back.' : ORDER_TEXT[label];
}

function abilityLock(ctx: CardContext, type: number, ability: AbilityDef): string | undefined {
  if (!ctx.resources) return undefined;
  if (ability.command === CommandType.Stim && !ctx.resources.upgrades[UpgradeType.StimPack]) return 'Requires Stimpack research';
  return undefined;
}

/** Buttons for the current selection. Hotkeys, clicks and the drawn card all come from here. */
export function commandCard(ctx: CardContext): CardButton[] {
  const card = cardButtons(ctx);
  for (const button of card) button.text = describe(button);
  return ctx.layout === 'grid' ? card.map((button) => (button.key === 'Escape' ? button : { ...button, key: gridKey(button.slot) })) : card;
}

function cardButtons(ctx: CardContext): CardButton[] {
  if (ctx.groups.length === 0) return [];
  if (ctx.page === 'targeting') return [{ slot: 14, key: 'Escape', label: 'Cancel', icon: glyph('cancel'), action: { kind: 'cancel' } }];
  if (ctx.page === 'larva') return larvaCard(ctx);
  if (ctx.page === 'build' || ctx.page === 'advanced') return buildCard(ctx, ctx.page);
  return ctx.groups[0].building ? structureCard(ctx, ctx.groups[0]) : unitCard(ctx);
}

/** Letter shown on a button. */
export const keyLabel = (code: string): string => (code === 'Escape' ? 'Esc' : code.replace(/^Key/, ''));


export interface HotkeySection { title: string; rows: Array<readonly [string, string]> }

/** Every faction hotkey, read from the same tables the command card uses. */
export function hotkeyReference(owner: Faction): HotkeySection[] {
  const sections: HotkeySection[] = [];
  const add = (title: string, rows: Array<readonly [string, string]>): void => { if (rows.length > 0) sections.push({ title, rows }); };
  for (const [page, opener] of [['build', 'B'], ['advanced', 'V']] as const) {
    add(page === 'build' ? 'Worker: build' : 'Worker: advanced', (BUILD_PAGES[page][owner] ?? []).map(([type, letter]) => [`${opener}, ${letter}`, BUILDING_DEFS[type]!.name]));
  }
  for (const def of Object.values(BUILDING_DEFS)) {
    if (!def || def.faction !== owner || def.type === BuildingType.Lair || def.type === BuildingType.Hive) continue;
    const larva = isHatchType(def.type);
    add(def.name, [
      ...def.produces.map((type) => [larva && type !== UnitType.Queen ? `S, ${UNIT_KEYS[type]}` : UNIT_KEYS[type], UNIT_DEFS[type]!.name] as const),
      ...(def.type === BuildingType.CommandCenter ? [['B', 'Upgrade to Orbital Command'], ['P', 'Upgrade to Planetary Fortress']] as Array<readonly [string, string]> : []),
      ...(def.type === BuildingType.OrbitalCommand ? ORBITAL_CALLS.map(([, letter, label]) => [letter, label] as const) : []),
      ...(def.type === BuildingType.CreepTumor ? [['C', 'Creep Tumor']] as Array<readonly [string, string]> : []),
      ...(def.type === BuildingType.Bunker ? [['T', 'Use Stimpack'], ['L', 'Load'], ['D', 'Unload All'], ['R', 'Salvage']] as Array<readonly [string, string]> : []),
      ...(LAB_RESEARCH[def.type] ? [['X', 'Tech Lab'], ['C', 'Reactor']] as Array<readonly [string, string]> : []),
      ...[...(RESEARCH[def.type] ?? []), ...(LAB_RESEARCH[def.type] ?? [])].map(([upgrade, letter]) => [letter, UPGRADE_NAMES[upgrade]] as const),
    ]);
  }
  for (const def of Object.values(UNIT_DEFS)) {
    if (!def || def.faction !== owner) continue;
    const morph = getMorphDef(def.type);
    add(def.name, [
      ...(UNIT_ABILITIES[def.type] ?? []).map((ability) => [ability.key, ability.label] as const),
      ...(morph ? [[MORPH_KEYS[morph.to] ?? 'E', `Morph to ${UNIT_DEFS[morph.to]!.name}`] as const] : []),
    ]);
  }
  return sections;
}
