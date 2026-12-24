/**
 * StarCraft II's own key for a command in the "Standard for Lefties" and "Classic" layouts, where it differs from
 * Standard. Ids are in lower case. A sparse profile built on one of those layouts needs them for every key it leaves out.
 */
export const OTHER_BASES: Readonly<Record<string, readonly [lefty: string, classic: string]>> = {
  'stop': ['O', ''], 'attack': ['K', ''], 'rally': ['', 'R'], 'larva': ['L', ''], 'terranbuildadvanced/scv': ['N', ''],
  'zergbuildadvanced/drone': ['N', ''], 'refinery/scv': ['I', ''], 'supplydepot/scv': ['P', ''], 'engineeringbay/scv': ['N', ''],
  'missileturret/scv': ['M', ''], 'factory/scv': ['O', ''], 'armory/scv': ['M', ''], 'starport/scv': ['P', ''], 'fusioncore/scv': ['U', ''],
  'extractor/drone': ['K', ''], 'spawningpool/drone': ['P', ''], 'roachwarren/drone': ['N', ''], 'spinecrawler/drone': ['I', ''],
  'sporecrawler/drone': ['O', 'O'], 'hydraliskden/drone': ['', 'D'], 'mutateintolurkerden/drone': ['', 'L'], 'spire/drone': ['P', ''],
  'techlabbarracks/barracks': ['L', 'Z'], 'techlabfactory/factory': ['L', 'Z'], 'techlabstarport/starport': ['L', 'Z'],
  'reactor/barracks': ['SemiColon', 'X'], 'reactor/factory': ['SemiColon', 'X'], 'reactor/starport': ['SemiColon', 'X'],
  'orbitalcommand/commandcenter': ['O', 'C'], 'lair/hatchery': ['H', ''], 'scv': ['J', ''], 'marine/barracks': ['M', 'M'],
  'reaper/barracks': ['P', 'E'], 'marauder/barracks': ['U', 'F'], 'hellion/factory': ['H', 'V'], 'widowmine/factory': ['U', ''],
  'siegetank/factory': ['I', 'T'], 'thor/factory': ['O', 'G'], 'vikingfighter/starport': ['K', 'W'], 'medivac/starport': ['M', ''],
  'liberator/starport': ['I', ''], 'raven/starport': ['V', 'V'], 'banshee/starport': ['N', ''], 'queen': ['U', 'E'], 'drone/larva': ['N', ''],
  'overlord/larva': ['O', 'O'], 'zergling/larva': ['J', ''], 'roach/larva': ['K', ''], 'mutalisk/larva': ['M', 'M'], 'corruptor/larva': ['P', ''],
  'infestor/larva': ['I', ''], 'swarmhostmp/larva': ['G', ''], 'viper/larva': ['B', ''], 'ultralisk/larva': ['T', ''],
  'baneling/zergling': ['B', 'B'], 'broodlord/corruptor': ['', 'G'], 'terraninfantryweaponslevel1/engineeringbay': ['I', 'W'],
  'terranvehicleandshipweaponslevel1/armory': ['A', 'W'], 'terranvehicleandshipplatinglevel1/armory': ['', 'P'], 'stim': ['I', ''],
  'siegemode': ['I', 'O'], 'unsiege': ['U', 'O'], 'cloakonbanshee': ['L', ''], 'cloakoff': ['SemiColon', 'C'], 'emp/ghost': ['U', ''],
  'hyperjump/battlecruiser': ['B', 'B'], 'bunkerload': ['A', ''], 'bunkerunloadall': ['', 'U'], 'morphtohelliontank/hellion': ['U', ''],
  'morphtohellion/hellion': ['B', ''], 'assaultmode': ['U', ''], 'fightermode': ['I', ''], 'armorpiercingmode': ['B', 'B'],
  'explosivemode': ['U', 'U'], 'widowmineburrow/widowmine': ['B', ''], 'widowmineunburrow/widowmine': ['U', ''], 'autoturret/raven': ['U', ''],
  'calldownmule/orbitalcommand': ['U', ''], 'scan/orbitalcommand': ['N', ''], 'supplydrop/orbitalcommand': ['L', ''], 'lower/supplydepot': ['O', ''],
  'raise/supplydepotlowered': ['O', ''], 'morphmorphalisk/queen': ['L', ''], 'buildcreeptumor/queen': ['I', ''],
  'buildcreeptumorpropagate/creeptumorburrowed': ['I', ''], 'burrowup': ['U', 'U'], 'lurkerburrowup': ['U', 'U'], 'fungalgrowth/infestor': ['L', ''],
  'lift': ['F', ''], 'land': ['F', ''], 'spinecrawleruproot/spinecrawler': ['U', 'U'], 'spinecrawlerroot/spinecrawleruprooted': ['U', 'U'],
  'sporecrawleruproot/sporecrawler': ['U', 'U'], 'sporecrawlerroot/sporecrawleruprooted': ['U', 'U'],
  'neuralparasite/infestor': ['N', ''], 'faceembrace/viper': ['U', ''], 'viperconsume/viper': ['I', ''],
};
