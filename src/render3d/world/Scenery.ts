import { MAP_COLS, MAP_ROWS, TileType } from '../../constants';
import type { MapData } from '../../map/MapData';
import { propModel } from '../entityModels';
import type { AnimState, Model } from '../kit';
import type { ModelField } from '../ModelField';
import { CLIFF_HEIGHT, TERRAIN_MARGIN, WATER_LEVEL, type TerrainField } from './TerrainField';
import type { ThemeLook } from './themes';

interface Item { model: Model; x: number; y: number; z: number; yaw: number; scale: number; seed: number }

/** Draw scenery this far outside the map; the camera can see a little past the edge. */
const REACH = 14;
const CELL = 8;
const CELLS = Math.ceil((MAP_COLS + REACH * 2) / CELL);

/** Repeatable per-tile random value 0..1. */
function hash(x: number, y: number, salt: number): number {
  let h = (x * 374761393 + y * 668265263 + salt * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Trees, rocks and clutter. Decorative only, so it never covers a spot where units fight or build. */
export class Scenery {
  private readonly cells: Item[][] = Array.from({ length: CELLS * CELLS }, () => []);
  private readonly state: AnimState = {
    time: 0, seed: 0, move: 0, stride: 0, turn: 0, sinceAttack: 99, attackPeriod: 1, contactAt: 0.119, chained: 1, combat: 0, aim: 0, aloft: 0, lock: 0, alt: 0, work: 0, cargo: 0,
    death: 0, build: 1, busy: 0, open: 0, sinceOpen: 99, progress: 0, research: 0, sinceScan: 99, health: 1,
  };
  private readonly look = { team: [0.4, 0.4, 0.4] as const };

  constructor(map: MapData, field: TerrainField, theme: ThemeLook, density: number) {
    const reach = Math.min(REACH, TERRAIN_MARGIN - 2);
    theme.doodads.forEach((doodad, salt) => {
      const model = propModel(doodad.model);
      if (!model) return;
      for (let r = -reach; r < MAP_ROWS + reach; r++) {
        for (let c = -reach; c < MAP_COLS + reach; c++) {
          const inside = c >= 0 && r >= 0 && c < MAP_COLS && r < MAP_ROWS;
          const tile = inside ? map.tiles[r * MAP_COLS + c] : TileType.Unbuildable;
          if (tile !== TileType.Ground && tile !== TileType.Unbuildable) continue;
          // Clumps look planted by nature, an even spread does not
          const clump = hash((c / 5) | 0, (r / 5) | 0, salt + 90) * 1.6 + 0.2;
          if (hash(c, r, salt * 3) > doodad.density * density * clump) continue;
          const x = c + 0.15 + hash(c, r, salt * 3 + 1) * 0.7;
          const z = r + 0.15 + hash(c, r, salt * 3 + 2) * 0.7;
          const scale = doodad.scale[0] + (doodad.scale[1] - doodad.scale[0]) * hash(c, r, salt + 40);
          const footprint = model.meta.radius * scale;
          const toGround = field.distanceToGround(x, z);
          const toBlocked = field.distanceToBlocked(x, z);
          const y = field.heightAt(x, z);
          if (y < WATER_LEVEL + 0.1) continue;
          if (doodad.near === 'open') {
            if (tile !== TileType.Ground || toBlocked < 1 || model.meta.height * scale > 0.7) continue;
          } else if (doodad.near === 'cliff') {
            if (toGround < Math.min(1.2, footprint * 0.7) || toGround > 3) continue;
          } else if (toGround < 0.8 + footprint * 0.8) continue;
          if (steepness(field, x, z) > 1.1) continue;
          // Tall things south of a playable tile would hide it from the camera
          const height = y + model.meta.height * scale;
          if (hides(field, x, z, height)) continue;
          this.insert({ model, x, y: y - 0.04, z, yaw: hash(c, r, salt + 60) * Math.PI * 2, scale, seed: hash(c, r, salt + 70) });
        }
      }
    });
  }

  private insert(item: Item): void {
    const ci = Math.max(0, Math.min(CELLS - 1, ((item.x + REACH) / CELL) | 0));
    const cj = Math.max(0, Math.min(CELLS - 1, ((item.z + REACH) / CELL) | 0));
    this.cells[cj * CELLS + ci].push(item);
  }

  get count(): number { return this.cells.reduce((n, cell) => n + cell.length, 0); }

  draw(models: ModelField, time: number, seen: { left: number; right: number; top: number; bottom: number }): void {
    const { state } = this;
    const i0 = Math.max(0, ((seen.left - 3 + REACH) / CELL) | 0);
    const i1 = Math.min(CELLS - 1, ((seen.right + 3 + REACH) / CELL) | 0);
    const j0 = Math.max(0, ((seen.top - 3 + REACH) / CELL) | 0);
    const j1 = Math.min(CELLS - 1, ((seen.bottom + 5 + REACH) / CELL) | 0);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        for (const item of this.cells[j * CELLS + i]) {
          state.seed = item.seed;
          state.time = time + item.seed * 9;
          models.add(item.model, state, item.x, item.y, item.z, item.yaw, this.look, item.scale);
        }
      }
    }
  }
}

function steepness(field: TerrainField, x: number, z: number): number {
  return Math.hypot(field.heightAt(x + 0.3, z) - field.heightAt(x - 0.3, z), field.heightAt(x, z + 0.3) - field.heightAt(x, z - 0.3)) / 0.6;
}

/** True when something this tall blocks the camera's view of walkable ground behind it. */
function hides(field: TerrainField, x: number, z: number, top: number): boolean {
  for (let d = 0.5; d < 6; d += 0.5) {
    const lineOfSight = top - d * 1.48;
    if (lineOfSight < -0.2) return false;
    if (field.distanceToGround(x, z - d) === 0 && field.heightAt(x, z - d) < lineOfSight - 0.35 && field.heightAt(x, z - d) <= CLIFF_HEIGHT + 0.1) return true;
  }
  return false;
}
