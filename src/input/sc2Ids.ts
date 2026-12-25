import { BuildingType, UnitType, UpgradeType } from '../constants';

/**
 * StarCraft II's names for this game's buttons, as they appear in hotkey files, in lower case. Several names on
 * one button are older or split ids for the same thing; the first one found in a profile counts.
 */
export const TRAIN_IDS: Partial<Record<number, string>> = {
  [UnitType.SCV]: 'scv', [UnitType.Marine]: 'marine/barracks', [UnitType.Marauder]: 'marauder/barracks', [UnitType.Reaper]: 'reaper/barracks', [UnitType.Ghost]: 'ghost/barracks',
  [UnitType.Hellion]: 'hellion/factory', [UnitType.WidowMine]: 'widowmine/factory', [UnitType.SiegeTank]: 'siegetank/factory', [UnitType.Cyclone]: 'buildcyclone/factory',
  [UnitType.Thor]: 'thor/factory', [UnitType.Viking]: 'vikingfighter/starport', [UnitType.Medivac]: 'medivac/starport', [UnitType.Liberator]: 'liberator/starport',
  [UnitType.Raven]: 'raven/starport', [UnitType.Banshee]: 'banshee/starport', [UnitType.Battlecruiser]: 'battlecruiser/starport',
  [UnitType.Queen]: 'queen', [UnitType.Drone]: 'drone/larva', [UnitType.Overlord]: 'overlord/larva', [UnitType.Zergling]: 'zergling/larva', [UnitType.Roach]: 'roach/larva',
  [UnitType.Hydralisk]: 'hydralisk/larva', [UnitType.Mutalisk]: 'mutalisk/larva', [UnitType.Corruptor]: 'corruptor/larva', [UnitType.Infestor]: 'infestor/larva',
  [UnitType.SwarmHost]: 'swarmhostmp/larva', [UnitType.Viper]: 'viper/larva', [UnitType.Ultralisk]: 'ultralisk/larva',
};

export const MORPH_IDS: Partial<Record<number, string>> = {
  [UnitType.Baneling]: 'baneling/zergling', [UnitType.Ravager]: 'ravager/roach', [UnitType.Lurker]: 'lurkermp/hydralisk', [UnitType.BroodLord]: 'broodlord/corruptor',
  [UnitType.Overseer]: 'morphtooverseer/overlord', [UnitType.OverlordTransport]: 'morphtooverlordtransport/overlord',
};

export const BUILDING_IDS: Partial<Record<number, string>> = {
  [BuildingType.CommandCenter]: 'commandcenter/scv', [BuildingType.Refinery]: 'refinery/scv', [BuildingType.SupplyDepot]: 'supplydepot/scv', [BuildingType.Barracks]: 'barracks/scv',
  [BuildingType.EngineeringBay]: 'engineeringbay/scv', [BuildingType.Bunker]: 'bunker/scv', [BuildingType.MissileTurret]: 'missileturret/scv', [BuildingType.SensorTower]: 'sensortower/scv', [BuildingType.GhostAcademy]: 'ghostacademy/scv',
  [BuildingType.Factory]: 'factory/scv', [BuildingType.Armory]: 'armory/scv', [BuildingType.Starport]: 'starport/scv', [BuildingType.FusionCore]: 'fusioncore/scv',
  [BuildingType.OrbitalCommand]: 'orbitalcommand/commandcenter', [BuildingType.PlanetaryFortress]: 'upgradetoplanetaryfortress/commandcenter',
  [BuildingType.Hatchery]: 'hatchery/drone', [BuildingType.Extractor]: 'extractor/drone', [BuildingType.SpawningPool]: 'spawningpool/drone', [BuildingType.EvolutionChamber]: 'evolutionchamber/drone',
  [BuildingType.RoachWarren]: 'roachwarren/drone', [BuildingType.BanelingNest]: 'banelingnest/drone', [BuildingType.SpineCrawler]: 'spinecrawler/drone', [BuildingType.SporeCrawler]: 'sporecrawler/drone',
  [BuildingType.HydraliskDen]: 'hydraliskden/drone', [BuildingType.LurkerDen]: 'mutateintolurkerden/drone', [BuildingType.InfestationPit]: 'infestationpit/drone', [BuildingType.Spire]: 'spire/drone',
  [BuildingType.UltraliskCavern]: 'ultraliskcavern/drone', [BuildingType.Lair]: 'lair/hatchery', [BuildingType.Hive]: 'hive/lair', [BuildingType.GreaterSpire]: 'greaterspire/spire',
};

export const UPGRADE_IDS: Partial<Record<number, readonly string[]>> = {
  [UpgradeType.InfantryWeapons]: ['terraninfantryweaponslevel1/engineeringbay'], [UpgradeType.InfantryArmor]: ['terraninfantryarmorlevel1/engineeringbay'],
  [UpgradeType.VehicleWeapons]: ['terranvehicleweaponslevel1/armory', 'terranvehicleandshipweaponslevel1/armory'],
  [UpgradeType.ShipWeapons]: ['terranshipweaponslevel1/armory'],
  [UpgradeType.VehicleArmor]: ['terranvehicleandshipplatinglevel1/armory', 'terranvehicleplatinglevel1/armory'],
  [UpgradeType.HiSecTracking]: ['researchhisecautotracking/engineeringbay'], [UpgradeType.BuildingArmor]: ['upgradebuildingarmorlevel1/engineeringbay'],
  [UpgradeType.InfernalPreIgniter]: ['researchhighcapacitybarrels/factorytechlab'], [UpgradeType.MagFieldAccelerator]: ['cycloneresearchlockondamageupgrade/factorytechlab'],
  [UpgradeType.DrillingClaws]: ['researchdrillclaws/factorytechlab'], [UpgradeType.SmartServos]: ['researchsmartservos/factorytechlab'],
  [UpgradeType.BansheeCloak]: ['researchbansheecloak/starporttechlab'], [UpgradeType.HyperflightRotors]: ['bansheespeed/starporttechlab'],
  [UpgradeType.InterferenceMatrix]: ['researchraveninterferencematrix/starporttechlab'], [UpgradeType.PersonalCloaking]: ['researchpersonalcloaking/ghostacademy'],
  [UpgradeType.WeaponRefit]: ['researchbattlecruiserspecializations/fusioncore'], [UpgradeType.CaduceusReactor]: ['researchmedivacenergyupgrade/fusioncore'],
  [UpgradeType.AdvancedBallistics]: ['researchballisticrange/fusioncore'],
  [UpgradeType.FlyerAttacks]: ['zergflyerattack1/spire'], [UpgradeType.FlyerCarapace]: ['zergflyerarmor1/spire'],
  [UpgradeType.CentrifugalHooks]: ['evolvecentrificalhooks/banelingnest'], [UpgradeType.GlialReconstitution]: ['evolveglialregeneration/roachwarren'],
  [UpgradeType.TunnelingClaws]: ['evolvetunnelingclaws/roachwarren'], [UpgradeType.Burrow]: ['researchburrow/hatchery'], [UpgradeType.PneumatizedCarapace]: ['overlordspeed/hatchery'],
  [UpgradeType.NeuralParasite]: ['researchneuralparasite/infestationpit'], [UpgradeType.AdaptiveTalons]: ['evolvediggingclaws/lurkerdenmp'], [UpgradeType.SeismicSpines]: ['researchlurkerrange/lurkerdenmp'],
  [UpgradeType.ChitinousPlating]: ['evolvechitinousplating/ultraliskcavern'], [UpgradeType.AnabolicSynthesis]: ['evolveanabolicsynthesis2/ultraliskcavern'],
  [UpgradeType.ZergMelee]: ['zergmeleeweapons1/evolutionchamber'], [UpgradeType.ZergRanged]: ['zergmissileweapons1/evolutionchamber'], [UpgradeType.ZergCarapace]: ['zerggroundarmor1/evolutionchamber'],
  [UpgradeType.MetabolicBoost]: ['zerglingmovementspeed/spawningpool'], [UpgradeType.AdrenalGlands]: ['zerglingattackspeed/spawningpool'],
  [UpgradeType.GroovedSpines]: ['evolvegroovedspines/hydraliskden'], [UpgradeType.MuscularAugments]: ['evolvemuscularaugments/hydraliskden'],
  [UpgradeType.StimPack]: ['stimpack/barrackstechlab'], [UpgradeType.CombatShield]: ['researchshieldwall/barrackstechlab'], [UpgradeType.ConcussiveShells]: ['researchpunishergrenades/barrackstechlab'],
};

export const LAB_IDS: Partial<Record<number, string>> = {
  [BuildingType.Barracks]: 'techlabbarracks/barracks', [BuildingType.Factory]: 'techlabfactory/factory', [BuildingType.Starport]: 'techlabstarport/starport',
};
export const REACTOR_IDS: Partial<Record<number, string>> = {
  [BuildingType.Barracks]: 'reactor/barracks', [BuildingType.Factory]: 'reactor/factory', [BuildingType.Starport]: 'reactor/starport',
};

/** Orders and abilities, by the text on the button. */
export const ORDER_IDS: Readonly<Record<string, readonly string[]>> = {
  Move: ['move'], Stop: ['stop'], 'Hold Position': ['moveholdposition'], Patrol: ['movepatrol'], Attack: ['attack'], Gather: ['gatherprot'], Repair: ['repair'], 'Return Cargo': ['returncargo'],
  'Set Rally Point': ['rally'], 'Set Worker Rally Point': ['rallyegg'], Cancel: ['cancel'], Back: ['cancel'], 'Select Larva': ['larva'],
  'Use Stimpack': ['stim'], 'KD8 Charge': ['kd8charge/reaper'], 'Steady Targeting': ['channelsnipe/ghost', 'snipe/ghost'], 'EMP Round': ['emp/ghost'], Cloak: ['cloakonbanshee'], Decloak: ['cloakoff'],
  'Hellbat Mode': ['morphtohelliontank/hellion'], 'Hellion Mode': ['morphtohellion/hellion'], 'Siege Mode': ['siegemode'], 'Tank Mode': ['unsiege'],
  'Fighter Mode': ['fightermode'], 'Assault Mode': ['assaultmode'], 'High Impact Payload': ['armorpiercingmode'], 'Explosive Payload': ['explosivemode'], 'Lock On': ['lockon/cyclone'], Heal: ['heal/medivac'], 'Sentinel Missiles': ['widowmineattack/widowmine', 'widowmineattack/widowmineburrowed'],
  'Ignite Afterburners': ['medivacspeedboost/medivac'], Load: ['bunkerload'], 'Unload All': ['bunkerunloadall'], Salvage: ['salvage/bunker'],
  'Yamato Cannon': ['yamatogun'], 'Tactical Jump': ['hyperjump/battlecruiser'], 'Activate Mine': ['widowmineburrow/widowmine'], 'Deactivate Mine': ['widowmineunburrow/widowmine'],
  'Defender Mode': ['liberatoragmode/liberator'], 'Auto-Turret': ['autoturret/raven'], 'Interference Matrix': ['ravenscramblermissile/raven'], 'Anti-Armor Missile': ['ravenshreddermissile/raven'],
  'Calldown: MULE': ['calldownmule/orbitalcommand'], 'Calldown: Extra Supplies': ['supplydrop/orbitalcommand'], 'Scanner Sweep': ['scan/orbitalcommand'],
  'Lift Off': ['lift'], Land: ['land'],
  Lower: ['lower/supplydepot'], Raise: ['raise/supplydepotlowered'],
  'Spawn Larva': ['morphmorphalisk/queen'], Transfusion: ['transfusion/queen'], 'Creep Tumor': ['buildcreeptumor/queen', 'buildcreeptumorpropagate/creeptumorburrowed'],
  'Generate Creep': ['generatecreep/overlord', 'generatecreep'], 'Stop Generate Creep': ['stopgeneratecreep/overlord', 'stopgeneratecreep'],
  Burrow: ['burrowdown'], Unburrow: ['burrowup'], 'Spawn Locusts': ['voidswarmhostspawnlocust/swarmhostmp', 'swarmhost/swarmhostmp'], 'Corrosive Bile': ['ravagercorrosivebile/ravager'],
  Explode: ['explode/baneling', 'explode/banelingburrowed'], 'Enable Structure Attack': ['enablebuildingattack/baneling'], 'Disable Structure Attack': ['disablebuildingattack/baneling'],
  'Fungal Growth': ['fungalgrowth/infestor'], 'Neural Parasite': ['neuralparasite/infestor'], 'Caustic Spray': ['causticspray/corruptor'], Abduct: ['faceembrace/viper'],
  'Blinding Cloud': ['blindingcloud/viper'], 'Parasitic Bomb': ['parasiticbomb/viper'], Consume: ['viperconsume/viper'],
  'Build Structure': ['terranbuild/scv', 'zergbuild/drone'], 'Build Advanced Structure': ['terranbuildadvanced/scv', 'zergbuildadvanced/drone'],
};
/** Where the text alone is not enough. */
export const LIBERATOR_FIGHTER = ['liberatoraamode/liberator'];
export const SAC_LOAD = ['overlordtransportload/overlordtransport', 'overlordtransportload/overlord'];
export const SAC_UNLOAD = ['overlordtransportunload/overlordtransport', 'overlordtransportunload/overlord'];
export const LURKER_BURROW = ['burrowlurkermp'];
export const LURKER_UNBURROW = ['lurkerburrowup'];
export const UPROOT_IDS: Partial<Record<number, readonly string[]>> = {
  [BuildingType.SpineCrawler]: ['spinecrawleruproot/spinecrawler'], [BuildingType.SporeCrawler]: ['sporecrawleruproot/sporecrawler'],
};
export const ROOT_IDS: Partial<Record<number, readonly string[]>> = {
  [BuildingType.SpineCrawler]: ['spinecrawlerroot/spinecrawleruprooted'], [BuildingType.SporeCrawler]: ['sporecrawlerroot/sporecrawleruprooted'],
};
export const BUNKER_RALLY = ['setbunkerrallypoint/bunker'];
export const FORTRESS_STOP = ['stopplanetaryfortress/planetaryfortress', 'stop'];

/** The two halves of a mode switch may share one key; the half that has something to do answers. */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ['siegemode', 'unsiege'], ['cloakonbanshee', 'cloakoff'], ['morphtohelliontank/hellion', 'morphtohellion/hellion'], ['fightermode', 'assaultmode'], ['armorpiercingmode', 'explosivemode'],
  ['widowmineburrow/widowmine', 'widowmineunburrow/widowmine'], ['liberatoragmode/liberator', 'liberatoraamode/liberator'], ['burrowdown', 'burrowup'], ['burrowlurkermp', 'lurkerburrowup'],
  ['generatecreep/overlord', 'stopgeneratecreep/overlord'],
];
export const arePair = (a: readonly string[], b: readonly string[]): boolean =>
  PAIRS.some(([on, off]) => (a.includes(on) && b.includes(off)) || (a.includes(off) && b.includes(on)));

/** Every command id this game has a button for. */
export const COMMAND_IDS: ReadonlySet<string> = new Set([
  ...[TRAIN_IDS, MORPH_IDS, BUILDING_IDS, LAB_IDS, REACTOR_IDS].flatMap((table) => Object.values(table) as string[]), ...(Object.values(UPGRADE_IDS) as string[][]).flat(), ...Object.values(ORDER_IDS).flat(),
  ...(Object.values({ ...UPROOT_IDS }) as string[][]).flat(), ...(Object.values(ROOT_IDS) as string[][]).flat(), ...LIBERATOR_FIGHTER, ...SAC_LOAD, ...SAC_UNLOAD, ...LURKER_BURROW, ...LURKER_UNBURROW, ...FORTRESS_STOP, ...BUNKER_RALLY,
]);
