import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { BuildingType, type Difficulty, Faction } from '../src/constants';
import { BUILDING_DEFS } from '../src/data/buildings';
import { BUILDING, buildingType, faction, hpCurrent } from '../src/ecs/components';
import { hasComponents } from '../src/ecs/world';
import type { MapType } from '../src/map/MapData';
import { AiMatch } from '../src/observer/AiMatch';
import { getAIState } from '../src/systems/AISystem';
import { TROUBLE_TEXT } from '../src/observer/Watchdog';

/**
 * Plays computer against computer without a screen and lists the units that got confused.
 *
 *   npm run observe -- 0:1 2:7:zerg --minutes 12 --level 2
 *
 * Builds are drawn from the match number unless given as opening/style (data/aiPlans.ts), either of which may be empty:
 * --terran-build hellion-expand/mech --zerg-build /hydra-lurker. Each match is map:number[:side in the upper left]. Without any, every map is played once.
 * The same three values in the game's "Watch AI vs AI" page replay the match.
 */
const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { minutes: { type: 'string', default: '10' }, level: { type: 'string', default: '2' }, zerg: { type: 'string' }, 'terran-build': { type: 'string' }, 'zerg-build': { type: 'string' }, brief: { type: 'boolean', default: false } },
});
const clock = (time: number): string => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;

function play(name: string): string {
  const [map, seed = '1', home = 'terran'] = name.split(':');
  const match = new AiMatch({
    map: Number(map) as MapType, seed: Number(seed), home: home === 'zerg' ? Faction.Zerg : Faction.Terran,
    terran: Number(values.level) as Difficulty, zerg: Number(values.zerg ?? values.level) as Difficulty,
    terranPlan: values['terran-build'], zergPlan: values['zerg-build'],
  });
  const lines = [`== ${name}: ${getAIState(Faction.Terran).planName} against ${getAIState(Faction.Zerg).planName}`];
  const seen = new Set<number>();
  const built: Record<number, string[]> = { [Faction.Terran]: [], [Faction.Zerg]: [] };
  const count = (owner: Faction): string => {
    const { supplyUsed, supplyProvided, minerals, gas } = match.resources[owner];
    const { workers, army, bases } = match.census(owner);
    return `${Math.round(supplyUsed)}/${supplyProvided} supply, ${workers} workers, ${army} fighters, ${bases} bases, bank ${Math.round(minerals)}/${Math.round(gas)}`;
  };
  let goesOn = true;
  for (let second = 1; second <= Number(values.minutes) * 60 && goesOn; second++) {
    goesOn = match.run(1);
    for (let eid = 1; eid < match.world.nextEid; eid++) {
      if (seen.has(eid) || !hasComponents(match.world, eid, BUILDING) || hpCurrent[eid] <= 0 || !built[faction[eid]]) continue;
      seen.add(eid);
      if (second > 1 && buildingType[eid] !== BuildingType.CreepTumor) built[faction[eid]].push(`${clock(match.time)} ${BUILDING_DEFS[buildingType[eid]]!.name}`);
    }
    if ((second % 60 === 0 && !values.brief) || !goesOn) lines.push(`${clock(match.time)} Terran ${count(Faction.Terran)} | Zerg ${count(Faction.Zerg)}`);
  }
  match.dispose();
  const winner = match.winner();
  lines.push(`${winner === null ? 'Nobody' : winner === Faction.Terran ? 'Terran' : 'Zerg'} won by ${clock(match.time)}`);
  if (!values.brief) for (const owner of [Faction.Terran, Faction.Zerg]) lines.push(`${owner === Faction.Terran ? 'Terran' : 'Zerg'} built ${built[owner].join(', ')}`);
  for (const [kind, times] of [...match.watchdog.tally()].sort((a, b) => b[1] - a[1])) lines.push(`${times} x ${kind}: ${TROUBLE_TEXT[kind]}`);
  for (const report of match.watchdog.reports) lines.push(`  ${clock(report.since)} ${report.kind} ${report.name} #${report.eid}: ${report.detail}`);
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
