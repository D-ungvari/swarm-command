import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { AddonType, BuildingType, type Difficulty, Faction, TILE_SIZE, TileType } from '../src/constants';
import { BUILDING_DEFS } from '../src/data/buildings';
import { UPGRADE_NAMES } from '../src/data/techTree';
import { UNIT_DEFS } from '../src/data/units';
import { addonType, BUILDING, buildingType, faction, hpCurrent, mobility, posX, posY, UNIT_TYPE, unitType } from '../src/ecs/components';
import { hasComponents } from '../src/ecs/world';
import { enemyStart, type MapType, playerStart } from '../src/map/MapData';
import { AiMatch } from '../src/observer/AiMatch';
import { getAIState } from '../src/systems/AISystem';
import { TROUBLE_TEXT } from '../src/observer/Watchdog';

/**
 * Plays computer against computer without a screen; prints builds, finished research and the units that got confused.
 *
 *   npm run observe -- 0:1 2:7:zerg --minutes 12 --level 2
 *
 * Builds are drawn from the match number unless given as opening/style (data/aiPlans.ts), either of which may be empty:
 * --terran-build hellion-expand/mech --zerg-build /hydra-lurker. Each match is map:number[:side in the upper left]. Without any, every map is played once.
 * --plan draws both mains as they stand at the end: structures by their first letter, + for add-ons, m minerals, g geysers, / ramps, ~ cliffs.
 * The same three values in the game's "Watch AI vs AI" page replay the match.
 */
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { minutes: { type: 'string', default: '10' }, level: { type: 'string', default: '2' }, zerg: { type: 'string' }, 'terran-build': { type: 'string' }, 'zerg-build': { type: 'string' }, brief: { type: 'boolean', default: false }, plan: { type: 'boolean', default: false } },
});
const clock = (time: number): string => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;

const GROUND: Partial<Record<TileType, string>> = { [TileType.Ground]: '.', [TileType.Ramp]: '/', [TileType.Minerals]: 'm', [TileType.Gas]: 'g' };

/** Both mains from above, one letter for each tile. */
function drawBases({ map, world }: AiMatch): string[] {
  const grid = Array.from(map.tiles, (tile) => GROUND[tile as TileType] ?? '~');
  const fill = (left: number, top: number, width: number, height: number, letter: string): void => {
    for (let row = top; row < top + height; row++) for (let col = left; col < left + width; col++) grid[row * map.cols + col] = letter;
  };
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || hpCurrent[eid] <= 0 || mobility[eid] !== 0) continue;
    const { name, tileWidth, tileHeight } = BUILDING_DEFS[buildingType[eid]]!;
    const left = Math.round(posX[eid] / TILE_SIZE - tileWidth / 2);
    const top = Math.round(posY[eid] / TILE_SIZE - tileHeight / 2);
    fill(left, top, tileWidth, tileHeight, name[0]);
    if (addonType[eid] !== AddonType.None) fill(left + tileWidth, top + 1, 2, 2, '+');
  }
  return [playerStart(map), enemyStart(map)].flatMap(({ col, row }) => [
    `around ${col},${row}`,
    ...Array.from({ length: 42 }, (_, i) => row - 20 + i).filter((r) => r >= 0 && r < map.rows)
      .map((r) => `${String(r).padStart(3)} ${grid.slice(r * map.cols + Math.max(0, col - 22), r * map.cols + Math.min(map.cols, col + 23)).join('')}`),
  ]);
}

function play(name: string): string {
  const [map, seed = '1', home = 'terran'] = name.split(':');
  const match = new AiMatch({
    map: Number(map) as MapType, seed: Number(seed), home: home === 'zerg' ? Faction.Zerg : Faction.Terran,
    terran: Number(values.level) as Difficulty, zerg: Number(values.zerg ?? values.level) as Difficulty,
    terranPlan: values['terran-build'], zergPlan: values['zerg-build'],
  });
  const lines = [`== ${name}: ${getAIState(Faction.Terran).planName} against ${getAIState(Faction.Zerg).planName}`];
  const seen = new Map<number, number>();
  /** The most of each kind of unit that stood at one time. */
  const most: Record<number, Map<number, number>> = { [Faction.Terran]: new Map(), [Faction.Zerg]: new Map() };
  const now = new Map<number, number>();
  const built: Record<number, string[]> = { [Faction.Terran]: [], [Faction.Zerg]: [] };
  const levels: Record<number, number[]> = { [Faction.Terran]: [], [Faction.Zerg]: [] };
  const researched: Record<number, string[]> = { [Faction.Terran]: [], [Faction.Zerg]: [] };
  const count = (owner: Faction): string => {
    const { supplyUsed, supplyProvided, minerals, gas } = match.resources[owner];
    const { workers, army, bases } = match.census(owner);
    return `${Math.round(supplyUsed)}/${supplyProvided} supply, ${workers} workers, ${army} fighters, ${bases} bases, bank ${Math.round(minerals)}/${Math.round(gas)}`;
  };
  let goesOn = true;
  for (let second = 1; second <= Number(values.minutes) * 60 && goesOn; second++) {
    goesOn = match.run(1);
    for (let eid = 1; eid < match.world.nextEid; eid++) {
      if (hpCurrent[eid] <= 0 || !built[faction[eid]]) continue;
      if (hasComponents(match.world, eid, UNIT_TYPE)) now.set(unitType[eid], (now.get(unitType[eid]) ?? 0) + 1);
      if (!hasComponents(match.world, eid, BUILDING) || seen.get(eid) === buildingType[eid]) continue;
      seen.set(eid, buildingType[eid]);
      if (second > 1 && buildingType[eid] !== BuildingType.CreepTumor) built[faction[eid]].push(`${clock(match.time)} ${BUILDING_DEFS[buildingType[eid]]!.name}`);
    }
    for (const [type, number] of now) { const kinds = most[UNIT_DEFS[type]?.faction ?? 0]; if (kinds && number > (kinds.get(type) ?? 0)) kinds.set(type, number); }
    now.clear();
    for (const owner of [Faction.Terran, Faction.Zerg]) match.resources[owner].upgrades.forEach((level, type) => {
      if (level > (levels[owner][type] ?? 0)) researched[owner].push(`${clock(match.time)} ${UPGRADE_NAMES[type]}${level > 1 ? ` ${level}` : ''}`);
      levels[owner][type] = level;
    });
    if ((second % 60 === 0 && !values.brief) || !goesOn) lines.push(`${clock(match.time)} Terran ${count(Faction.Terran)} | Zerg ${count(Faction.Zerg)}`);
  }
  const plan = values.plan ? drawBases(match) : [];
  match.dispose();
  const winner = match.winner();
  lines.push(`${winner === null ? 'Nobody' : winner === Faction.Terran ? 'Terran' : 'Zerg'} won by ${clock(match.time)}${match.conceded() === null ? '' : ', the other side conceded'}`);
  if (!values.brief) for (const owner of [Faction.Terran, Faction.Zerg]) lines.push(`${owner === Faction.Terran ? 'Terran' : 'Zerg'} built ${built[owner].join(', ')}`);
  for (const owner of [Faction.Terran, Faction.Zerg]) lines.push(`${owner === Faction.Terran ? 'Terran' : 'Zerg'} researched ${researched[owner].join(', ') || 'nothing'}`);
  if (!values.brief) for (const owner of [Faction.Terran, Faction.Zerg]) lines.push(`${owner === Faction.Terran ? 'Terran' : 'Zerg'} had at most ${[...most[owner]].sort((a, b) => b[1] - a[1]).map(([type, number]) => `${number} ${UNIT_DEFS[type]!.name}`).join(', ')}`);
  for (const [kind, times] of [...match.watchdog.tally()].sort((a, b) => b[1] - a[1])) lines.push(`${times} x ${kind}: ${TROUBLE_TEXT[kind]}`);
  for (const report of match.watchdog.reports) lines.push(`  ${clock(report.since)} ${report.kind} ${report.name} #${report.eid}: ${report.detail}`);
  lines.push(...plan);
  return lines.join('\n');
}

if (positionals.length === 1) {
  console.log(play(positionals[0]));
} else {
  // One process per match: the simulation keeps its state in module-wide arrays
  const matches = positionals.length > 0 ? positionals : [0, 1, 2, 3, 4, 5].map((map) => `${map}:1`);
  const options = Object.entries(values).flatMap(([key, value]) => (value === true ? [`--${key}`] : value ? [`--${key}`, String(value)] : []));
  const next = async (): Promise<void> => {
    for (let name = matches.shift(); name !== undefined; name = matches.shift()) {
      let text = '';
      const child = spawn(process.execPath, [process.argv[1], name, ...options], { stdio: ['ignore', 'pipe', 'inherit'] });
      child.stdout.on('data', (chunk) => { text += String(chunk); });
      await new Promise((done) => { child.on('close', done); });
      console.log(text.trimEnd());
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, next));
}
