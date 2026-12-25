import { afterEach, describe, expect, it } from 'vitest';
import { AddonType, BuildingType, Faction, isTownHall, Mobility, TileType, UnitType } from '../../src/constants';
import { BUILDING_DEFS } from '../../src/data/buildings';
import { takesAddon } from '../../src/data/mobileStructures';
import { addonHost, addonPending, addonType, BUILDING, buildingType, faction, hpCurrent, isAir, loadedInto, mobility, posX, posY, UNIT_TYPE, unitType } from '../../src/ecs/components';
import { hasComponents } from '../../src/ecs/world';
import { worldToTile } from '../../src/map/MapData';
import { AiMatch } from '../../src/observer/AiMatch';
import { wallParts } from '../../src/systems/AiWall';

let match: AiMatch;
afterEach(() => match.dispose());

interface Box { name: string; /** Part of the wall at the ramp, which is meant to leave no lane */ wall: boolean; left: number; top: number; right: number; bottom: number }

/** Ground under every standing structure, with the place of its add-on. */
function boxes(): Box[] {
  const found: Box[] = [];
  for (let eid = 1; eid < match.world.nextEid; eid++) {
    const type = buildingType[eid];
    if (!hasComponents(match.world, eid, BUILDING) || hpCurrent[eid] <= 0 || mobility[eid] !== Mobility.Fixed) continue;
    // Tumors are walked over, rocks are not built by anybody and gas works stand where the geyser is
    if ([BuildingType.CreepTumor, BuildingType.Rock, BuildingType.Refinery, BuildingType.Extractor].includes(type)) continue;
    // An add-on belongs to the ground of its host
    if (addonHost[eid] > 0) continue;
    const { name, tileWidth, tileHeight } = BUILDING_DEFS[type]!;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    const left = col - (tileWidth >> 1);
    const top = row - (tileHeight >> 1);
    const addon = takesAddon(type) && (addonType[eid] !== AddonType.None || addonPending[eid] > 0) ? 2 : 0;
    const wall = ([0, 1] as const).some((start) => wallParts(match.map, start).some((part) => part.type === type && part.col === col && part.row === row));
    found.push({ wall, name: `${name} at ${col},${row}`, left, top, right: left + tileWidth - 1 + addon, bottom: top + tileHeight - 1 });
  }
  return found;
}

/** Ground units that cannot walk to any town hall. */
function shutIn(): string[] {
  const { map, world } = match;
  const seen = new Uint8Array(map.tiles.length);
  const queue: number[] = [];
  const visit = (tile: number): void => { if (map.walkable[tile] === 1 && seen[tile] === 0) { seen[tile] = 1; queue.push(tile); } };
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, BUILDING) || !isTownHall(buildingType[eid]) || hpCurrent[eid] <= 0) continue;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    visit((row + 3) * map.cols + col);
  }
  while (queue.length > 0) { const tile = queue.pop()!; for (const next of [1, -1, map.cols, -map.cols]) visit(tile + next); }
  const found: string[] = [];
  for (let eid = 1; eid < world.nextEid; eid++) {
    if (!hasComponents(world, eid, UNIT_TYPE) || hasComponents(world, eid, BUILDING) || hpCurrent[eid] <= 0 || isAir[eid] === 1 || loadedInto[eid] > 0) continue;
    const { col, row } = worldToTile(posX[eid], posY[eid]);
    const tile = row * map.cols + col;
    if (map.walkable[tile] === 1 && seen[tile] === 0) found.push(`${faction[eid]}:${unitType[eid] as UnitType} at ${col},${row}`);
  }
  return found;
}

describe('bases of the computer players', () => {
  it.each([[0, Faction.Terran], [4, Faction.Zerg]] as const)('leave a lane round every structure and keep off minerals and ramps, map %i', { timeout: 900_000 }, (map, home) => {
    match = new AiMatch({ map, seed: 21, home, terran: 2, zerg: 2 });
    for (let minute = 0; minute < 5; minute++) {
      if (!match.run(60)) break;
      expect(shutIn()).toEqual([]);
    }
    const all = boxes();
    expect(all.length).toBeGreaterThan(12);
    if (map === 0) expect(all.filter(({ wall }) => wall)).toHaveLength(3);
    for (const a of all) {
      for (let row = a.top - 1; row <= a.bottom + 1; row++) {
        for (let col = a.left - 1; col <= a.right + 1; col++) expect(a.wall ? [TileType.Minerals] : [TileType.Minerals, TileType.Ramp], a.name).not.toContain(match.map.tiles[row * match.map.cols + col]);
      }
      for (const b of all) {
        const gap = Math.max(b.left - a.right, a.left - b.right, b.top - a.bottom, a.top - b.bottom) - 1;
        if (a !== b && !(a.wall && b.wall)) expect(gap, `${a.name} and ${b.name}`).toBeGreaterThanOrEqual(1);
      }
    }
  });
});
