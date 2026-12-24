import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { AiMatch } from '../../src/observer/AiMatch';
import { TROUBLE_TEXT } from '../../src/observer/Watchdog';
import { BuildingType, Faction } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { BUILDING, buildingType, faction, hpCurrent } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';

/** `npm run observe` plays a match between two computer players and writes down who got confused. */
const { MATCH_MAP, MATCH_SEED = '1', MATCH_MINUTES = '12', MATCH_LEVEL = '2', MATCH_HOME = 'terran', MATCH_OUT } = process.env;

it.skipIf(MATCH_MAP === undefined)('plays one match', { timeout: 600_000 }, () => {
  const level = Number(MATCH_LEVEL);
  const match = new AiMatch({ map: Number(MATCH_MAP), seed: Number(MATCH_SEED), home: MATCH_HOME === 'zerg' ? Faction.Zerg : Faction.Terran, terran: level, zerg: level });
  const lines: string[] = [];
  const began = performance.now();
  const count = (owner: Faction): string => {
    const { supplyUsed, supplyProvided, minerals, gas } = match.resources[owner];
    const { workers, army, bases } = match.census(owner);
    return `${Math.round(supplyUsed)}/${supplyProvided} supply (${workers} workers, ${army} fighters, ${bases} bases), ${Math.round(minerals)}/${Math.round(gas)}`;
  };
  const built = new Set<number>();
  const orders: Record<number, string[]> = { [Faction.Terran]: [], [Faction.Zerg]: [] };
  const clock = (time: number): string => `${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}`;
  const noteStructures = (): void => {
    for (let eid = 1; eid < match.world.nextEid; eid++) {
      if (built.has(eid) || !hasComponents(match.world, eid, BUILDING) || hpCurrent[eid] <= 0 || !orders[faction[eid]]) continue;
      built.add(eid);
      if (match.time > 1 && buildingType[eid] !== BuildingType.CreepTumor) orders[faction[eid]].push(`${clock(match.time)} ${BUILDING_DEFS[buildingType[eid]]!.name}`);
    }
  };
  for (let minute = 1; minute <= Number(MATCH_MINUTES); minute++) {
    let goesOn = true;
    for (let part = 0; part < 30 && goesOn; part++) { goesOn = match.run(2); noteStructures(); }
    lines.push(`# ${minute}:00 Terran ${count(Faction.Terran)} | Zerg ${count(Faction.Zerg)}`);
    if (!goesOn) break;
  }
  match.dispose();
  const winner = match.winner();
  lines.push(`# winner ${winner === Faction.Terran ? 'Terran' : winner === Faction.Zerg ? 'Zerg' : 'none'} after ${Math.round(match.time)} s, computed in ${Math.round((performance.now() - began) / 1000)} s`);
  for (const [kind, times] of [...match.watchdog.tally()].sort((a, b) => b[1] - a[1])) lines.push(`# ${times} x ${kind}: ${TROUBLE_TEXT[kind]}`);
  for (const owner of [Faction.Terran, Faction.Zerg]) lines.push(`# ${owner === Faction.Terran ? 'Terran' : 'Zerg'} built ${orders[owner].join(', ')}`);
  for (const { kind, eid, name, since, detail } of match.watchdog.reports) {
    lines.push(`${clock(since)} ${kind} ${name} #${eid}: ${detail}`);
  }
  if (MATCH_OUT) writeFileSync(MATCH_OUT, `${lines.join('\n')}\n`); else process.stdout.write(`${lines.join('\n')}\n`);
});
