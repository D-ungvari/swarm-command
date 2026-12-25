import { AddonType, BuildingType, UnitType, UpgradeType } from '../constants';
import { UNIT_DEFS } from './units';

/** Structure that must stand before a unit can be trained. */
export const UNIT_TECH: Partial<Record<number, BuildingType>> = {
  [UnitType.Ghost]: BuildingType.GhostAcademy,
  [UnitType.Thor]: BuildingType.Armory,
  [UnitType.Battlecruiser]: BuildingType.FusionCore,
  [UnitType.Zergling]: BuildingType.SpawningPool,
  [UnitType.Queen]: BuildingType.SpawningPool,
  [UnitType.Baneling]: BuildingType.BanelingNest,
  [UnitType.Roach]: BuildingType.RoachWarren,
  [UnitType.Ravager]: BuildingType.RoachWarren,
  [UnitType.Hydralisk]: BuildingType.HydraliskDen,
  [UnitType.Lurker]: BuildingType.LurkerDen,
  [UnitType.Mutalisk]: BuildingType.Spire,
  [UnitType.Corruptor]: BuildingType.Spire,
  [UnitType.BroodLord]: BuildingType.GreaterSpire,
  [UnitType.Infestor]: BuildingType.InfestationPit,
  [UnitType.SwarmHost]: BuildingType.InfestationPit,
  [UnitType.Viper]: BuildingType.Hive,
  [UnitType.Ultralisk]: BuildingType.UltraliskCavern,
};

export interface AddonDef { name: string; minerals: number; gas: number; time: number }

export const ADDON_DEFS: Record<AddonType.TechLab | AddonType.Reactor, AddonDef> = {
  [AddonType.TechLab]: { name: 'Tech Lab', minerals: 50, gas: 25, time: 18 },
  [AddonType.Reactor]: { name: 'Reactor', minerals: 50, gas: 50, time: 36 },
};

/** One egg holds two Zerglings, bought and counted together. */
const isPair = (type: number): boolean => type === UnitType.Zergling;

export interface ProductionOrder { minerals: number; gas: number; supply: number; units: number; time: number }

/** What one press of a unit's button buys. */
export function productionOrder(type: number): ProductionOrder {
  const def = UNIT_DEFS[type]!;
  const units = isPair(type) ? 2 : 1;
  return { minerals: def.costMinerals * units, gas: def.costGas * units, supply: def.supply * units, units, time: def.buildTime };
}

export const UPGRADE_NAMES: Record<number, string> = {
  [UpgradeType.InfantryWeapons]: 'Infantry Weapons',
  [UpgradeType.InfantryArmor]: 'Infantry Armor',
  [UpgradeType.VehicleWeapons]: 'Vehicle Weapons',
  [UpgradeType.VehicleArmor]: 'Vehicle and Ship Plating',
  [UpgradeType.ZergMelee]: 'Melee Attacks',
  [UpgradeType.ZergRanged]: 'Missile Attacks',
  [UpgradeType.ZergCarapace]: 'Ground Carapace',
  [UpgradeType.StimPack]: 'Stimpack',
  [UpgradeType.CombatShield]: 'Combat Shield',
  [UpgradeType.ConcussiveShells]: 'Concussive Shells',
  [UpgradeType.MetabolicBoost]: 'Metabolic Boost',
  [UpgradeType.AdrenalGlands]: 'Adrenal Glands',
  [UpgradeType.GroovedSpines]: 'Grooved Spines',
  [UpgradeType.MuscularAugments]: 'Muscular Augments',
  [UpgradeType.ShipWeapons]: 'Ship Weapons',
  [UpgradeType.HiSecTracking]: 'Hi-Sec Auto Tracking',
  [UpgradeType.BuildingArmor]: 'Neosteel Armor',
  [UpgradeType.InfernalPreIgniter]: 'Infernal Pre-Igniter',
  [UpgradeType.MagFieldAccelerator]: 'Mag-Field Accelerator',
  [UpgradeType.DrillingClaws]: 'Drilling Claws',
  [UpgradeType.SmartServos]: 'Smart Servos',
  [UpgradeType.BansheeCloak]: 'Cloaking Field',
  [UpgradeType.HyperflightRotors]: 'Hyperflight Rotors',
  [UpgradeType.InterferenceMatrix]: 'Interference Matrix',
  [UpgradeType.PersonalCloaking]: 'Personal Cloaking',
  [UpgradeType.WeaponRefit]: 'Weapon Refit',
  [UpgradeType.CaduceusReactor]: 'Caduceus Reactor',
  [UpgradeType.AdvancedBallistics]: 'Advanced Ballistics',
  [UpgradeType.FlyerAttacks]: 'Flyer Attacks',
  [UpgradeType.FlyerCarapace]: 'Flyer Carapace',
  [UpgradeType.CentrifugalHooks]: 'Centrifugal Hooks',
  [UpgradeType.GlialReconstitution]: 'Glial Reconstitution',
  [UpgradeType.TunnelingClaws]: 'Tunneling Claws',
  [UpgradeType.Burrow]: 'Burrow',
  [UpgradeType.PneumatizedCarapace]: 'Pneumatized Carapace',
  [UpgradeType.NeuralParasite]: 'Neural Parasite',
  [UpgradeType.AdaptiveTalons]: 'Adaptive Talons',
  [UpgradeType.SeismicSpines]: 'Seismic Spines',
  [UpgradeType.ChitinousPlating]: 'Chitinous Plating',
  [UpgradeType.AnabolicSynthesis]: 'Anabolic Synthesis',
};
