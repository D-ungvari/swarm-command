import { MAP_COLS, MAP_ROWS, TileType } from '../constants';
import { THEMES } from '../render3d/world/themes';
import type { MapData } from './MapData';

/** Top view of a map, one pixel per tile, for the minimap and the map choice in the menu. */
export function paintTerrain(map: MapData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = MAP_COLS;
  canvas.height = MAP_ROWS;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(MAP_COLS, MAP_ROWS);
  const look = THEMES[map.theme ?? 'verdant'];
  const rgb = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const cover = rgb(look.cover[1]);
  const cliff = rgb(look.rock[0]);
  const liquid = rgb(look.liquid.kind === 'lava' ? look.liquid.shallow : look.liquid.deep);
  const at = (c: number, r: number): number => map.elevation[Math.max(0, Math.min(MAP_ROWS - 1, r)) * MAP_COLS + Math.max(0, Math.min(MAP_COLS - 1, c))];
  for (let r = 0; r < MAP_ROWS; r++) {
    for (let c = 0; c < MAP_COLS; c++) {
      const i = r * MAP_COLS + c;
      const tile = map.tiles[i];
      let color = cover;
      let light = map.elevation[i] === 1 ? 1.05 : map.elevation[i] === 2 ? 0.9 : 0.68;
      if (tile === TileType.Unbuildable) { color = cliff; light = 0.75; }
      else if (tile === TileType.Water) { color = liquid; light = 1; }
      // Shade cliff edges so plateaus stand out
      light += (at(c + 1, r + 1) === 0 && at(c, r) === 1 ? -0.25 : 0) + (at(c - 1, r - 1) === 0 && at(c, r) === 1 ? 0.2 : 0);
      const noise = ((c * 7 + r * 13) % 5) * 0.012;
      for (let k = 0; k < 3; k++) image.data[i * 4 + k] = Math.min(255, color[k] * (light + noise) * 1.25);
      image.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}
