import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { AiMatch } from '../../src/observer/AiMatch';
import { TROUBLE_TEXT } from '../../src/observer/Watchdog';
import { Faction } from '../../src/constants';

/** `npm run observe` plays a match between two computer players and writes down who got confused. */
const { MATCH_MAP, MATCH_SEED = '1', MATCH_MINUTES = '12', MATCH_LEVEL = '2', MATCH_HOME = 'terran', MATCH_OUT } = process.env;

it.skipIf(MATCH_MAP === undefined)('plays one match', { timeout: 600_000 }, () => {
  const level = Number(MATCH_LEVEL);
  const match = new AiMatch({ map: Number(MATCH_MAP), seed: Number(MATCH_SEED), home: MATCH_HOME === 'zerg' ? Faction.Zerg : Faction.Terran, terran: level, zerg: level });
  const lines: string[] = [];
  const began = performance.now();
  const count = (owner: number): string => `${Math.round(match.resources[owner].supplyUsed)}/${match.resources[owner].supplyProvided} supply, ${Math.round(match.resources[owner].minerals)} minerals, ${Math.round(match.resources[owner].gas)} gas`;
  for (let minute = 1; minute <= Number(MATCH_MINUTES); minute++) {
    const goesOn = match.run(60);
    lines.push(`# ${minute}:00 Terran ${count(Faction.Terran)} | Zerg ${count(Faction.Zerg)}`);
    if (!goesOn) break;
  }
  match.dispose();
  const winner = match.winner();
  lines.push(`# winner ${winner === Faction.Terran ? 'Terran' : winner === Faction.Zerg ? 'Zerg' : 'none'} after ${Math.round(match.time)} s, computed in ${Math.round((performance.now() - began) / 1000)} s`);
  for (const [kind, times] of [...match.watchdog.tally()].sort((a, b) => b[1] - a[1])) lines.push(`# ${times} x ${kind}: ${TROUBLE_TEXT[kind]}`);
  for (const { kind, eid, name, since, detail } of match.watchdog.reports) {
    lines.push(`${Math.floor(since / 60)}:${String(Math.floor(since % 60)).padStart(2, '0')} ${kind} ${name} #${eid}: ${detail}`);
  }
  if (MATCH_OUT) writeFileSync(MATCH_OUT, `${lines.join('\n')}\n`); else process.stdout.write(`${lines.join('\n')}\n`);
});
