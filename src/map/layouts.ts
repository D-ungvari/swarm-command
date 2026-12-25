import { MAP_COLS, MAP_ROWS, TileType } from '../constants';

/**
 * Map layouts. Everything is authored for the top-left player and mirrored through the map
 * centre (180° rotation), so both sides always get the same terrain.
 */

export type TerrainTheme = 'verdant' | 'canyon' | 'strait' | 'ember' | 'bastion' | 'frost';

export interface TilePos { col: number; row: number }

export interface Layout {
  tiles: Uint8Array;
  /** 0 = low ground, 1 = high ground, 2 = ramp */
  elevation: Uint8Array;
  theme: TerrainTheme;
  /** Town hall positions for the top-left player: main, natural, third, ... */
  bases: TilePos[];
  watchtowers: TilePos[];
}

const LAST_COL = MAP_COLS - 1;
const LAST_ROW = MAP_ROWS - 1;
const BORDER = 3;
/** Rock HP comes from the map loader; the layout only marks the tiles. */

export function mirrorTile(tile: TilePos): TilePos {
  return { col: LAST_COL - tile.col, row: LAST_ROW - tile.row };
}

/**
 * Left tiles of the 2x1 mineral fields, from a town hall whose resources sit toward the top-left. Six stand as close as StarCraft II lets a hall
 * stand to them, with three free tiles between (their middles are 6 tiles above or 6.5 beside the hall), and two stand one tile further back.
 */
const FIELDS: ReadonlyArray<readonly [number, number]> = [
  [-7, 2], [-8, 0], [-7, -2], [-7, -4], [-5, -6], [-3, -7], [-1, -6], [1, -6],
];
/** Middles of the 3x3 geysers: seven tiles out like in StarCraft II, which leaves its three free tiles before the hall. */
const GEYSERS: ReadonlyArray<readonly [number, number]> = [[-7, 5], [5, -7]];
/** Tiles around a town hall that must stay flat and open. */
const BASE_CLEARANCE = 8;

function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise in [-1, 1]; keeps cliff lines organic instead of ruler-straight. */
export function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = hash(x0, y0, seed) * (1 - sx) + hash(x0 + 1, y0, seed) * sx;
  const bottom = hash(x0, y0 + 1, seed) * (1 - sx) + hash(x0 + 1, y0 + 1, seed) * sx;
  return (top * (1 - sy) + bottom * sy) * 2 - 1;
}

class LayoutBuilder {
  readonly tiles = new Uint8Array(MAP_COLS * MAP_ROWS);
  readonly elevation = new Uint8Array(MAP_COLS * MAP_ROWS);
  readonly bases: TilePos[] = [];
  readonly watchtowers: TilePos[] = [];
  private readonly ramp = new Uint8Array(MAP_COLS * MAP_ROWS);

  constructor(private readonly theme: TerrainTheme, private readonly seed: number) {}

  private each(col1: number, row1: number, col2: number, row2: number, visit: (col: number, row: number) => void): void {
    for (let row = Math.max(0, Math.floor(row1)); row <= Math.min(LAST_ROW, Math.ceil(row2)); row++) {
      for (let col = Math.max(0, Math.floor(col1)); col <= Math.min(LAST_COL, Math.ceil(col2)); col++) visit(col, row);
    }
  }

  private both(col: number, row: number, apply: (index: number) => void): void {
    if (col < 0 || col > LAST_COL || row < 0 || row > LAST_ROW) return;
    apply(row * MAP_COLS + col);
    apply((LAST_ROW - row) * MAP_COLS + (LAST_COL - col));
  }

  /** Rounded rectangle with a noisy edge. */
  private region(c1: number, r1: number, c2: number, r2: number, roughness: number, visit: (col: number, row: number) => void): void {
    const radius = Math.min(5, (c2 - c1) / 2, (r2 - r1) / 2);
    this.each(c1 - 3, r1 - 3, c2 + 3, r2 + 3, (col, row) => {
      const dx = Math.max(c1 + radius - col, 0, col - (c2 - radius));
      const dy = Math.max(r1 + radius - row, 0, row - (r2 - radius));
      const edge = Math.hypot(dx, dy) - radius;
      if (edge <= valueNoise(col / 4, row / 4, this.seed) * roughness) visit(col, row);
    });
  }

  raise(c1: number, r1: number, c2: number, r2: number, roughness = 1.2): this {
    this.region(c1, r1, c2, r2, roughness, (col, row) => this.both(col, row, (i) => { this.elevation[i] = 1; }));
    return this;
  }

  /** Impassable rock formation. */
  rock(c1: number, r1: number, c2: number, r2: number, roughness = 0.9): this {
    this.region(c1, r1, c2, r2, roughness, (col, row) => this.both(col, row, (i) => { this.tiles[i] = TileType.Unbuildable; }));
    return this;
  }

  /** Water, lava or empty space, depending on theme. */
  chasm(c1: number, r1: number, c2: number, r2: number, roughness = 1.4): this {
    this.region(c1, r1, c2, r2, roughness, (col, row) => this.both(col, row, (i) => {
      this.tiles[i] = TileType.Water;
      this.elevation[i] = 0;
    }));
    return this;
  }

  ground(c1: number, r1: number, c2: number, r2: number): this {
    this.each(c1, r1, c2, r2, (col, row) => this.both(col, row, (i) => { this.tiles[i] = TileType.Ground; }));
    return this;
  }

  /**
   * Walkable slope joining high and low ground. `down` is the direction it descends; the sides are
   * walled so units can only enter from the ends.
   */
  slope(c1: number, r1: number, c2: number, r2: number, down: 'south' | 'east' | 'north' | 'west'): this {
    this.each(c1, r1, c2, r2, (col, row) => this.both(col, row, (i) => {
      this.tiles[i] = TileType.Ramp;
      this.elevation[i] = 2;
      this.ramp[i] = 1;
    }));
    const flank = (col: number, row: number): void => this.both(col, row, (i) => {
      if (this.elevation[i] === 0 && this.tiles[i] === TileType.Ground) this.tiles[i] = TileType.Unbuildable;
    });
    if (down === 'south' || down === 'north') {
      for (let row = r1 + (down === 'north' ? 1 : 0); row <= r2 - (down === 'south' ? 1 : 0); row++) {
        flank(c1 - 1, row);
        flank(c2 + 1, row);
      }
    } else {
      for (let col = c1 + (down === 'west' ? 1 : 0); col <= c2 - (down === 'east' ? 1 : 0); col++) {
        flank(col, r1 - 1);
        flank(col, r2 + 1);
      }
    }
    return this;
  }

  rocks(...positions: Array<[number, number]>): this {
    for (const [col, row] of positions) this.both(col, row, (i) => { this.tiles[i] = TileType.Destructible; });
    return this;
  }

  tower(col: number, row: number): this {
    this.watchtowers.push({ col, row });
    const mirrored = mirrorTile({ col, row });
    if (Math.hypot(mirrored.col - col, mirrored.row - row) > 3) this.watchtowers.push(mirrored);
    return this;
  }

  /** Town hall site with a full mineral line toward (sx, sy). Listed in the order a player takes them. */
  base(col: number, row: number, sx: -1 | 1, sy: -1 | 1): this {
    this.bases.push({ col, row });
    const level = this.elevation[row * MAP_COLS + col];
    this.each(col - BASE_CLEARANCE - 1, row - BASE_CLEARANCE - 1, col + BASE_CLEARANCE + 1, row + BASE_CLEARANCE + 1, (c, r) => {
      if (Math.hypot(c - col, r - row) > BASE_CLEARANCE + 1.5) return;
      if (c < BORDER || r < BORDER || c > LAST_COL - BORDER || r > LAST_ROW - BORDER) return;
      this.both(c, r, (i) => {
        if (this.ramp[i]) return;
        this.tiles[i] = TileType.Ground;
        this.elevation[i] = level;
      });
    });
    const place = (dc: number, dr: number, type: TileType): void =>
      this.both(col - dc * sx, row - dr * sy, (i) => { this.tiles[i] = type; this.elevation[i] = level; });
    for (const [dc, dr] of FIELDS) for (let c = 0; c <= 1; c++) place(dc + c, dr, TileType.Minerals);
    for (const [dc, dr] of GEYSERS) {
      for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) place(dc + c, dr + r, TileType.Gas);
    }
    return this;
  }

  build(): Layout {
    const { tiles, elevation } = this;
    // Outer wall
    this.each(0, 0, LAST_COL, LAST_ROW, (col, row) => {
      if (col >= BORDER && row >= BORDER && col <= LAST_COL - BORDER && row <= LAST_ROW - BORDER) return;
      const i = row * MAP_COLS + col;
      if (tiles[i] !== TileType.Water) tiles[i] = TileType.Unbuildable;
    });
    // High ground that touches low ground becomes a cliff edge
    const cliffs: number[] = [];
    for (let row = 1; row < LAST_ROW; row++) {
      for (let col = 1; col < LAST_COL; col++) {
        const i = row * MAP_COLS + col;
        if (elevation[i] !== 1 || tiles[i] === TileType.Minerals || tiles[i] === TileType.Gas) continue;
        let edge = false;
        for (let dr = -1; dr <= 1 && !edge; dr++) {
          for (let dc = -1; dc <= 1 && !edge; dc++) {
            if (elevation[i + dr * MAP_COLS + dc] === 0) edge = true;
          }
        }
        if (edge) cliffs.push(i);
      }
    }
    for (const i of cliffs) tiles[i] = TileType.Unbuildable;
    for (let i = 0; i < tiles.length; i++) if (tiles[i] === TileType.Water) elevation[i] = 0;
    return { tiles, elevation, theme: this.theme, bases: this.bases, watchtowers: this.watchtowers };
  }
}

/** Shared opening: a raised main with one ramp down to a natural with a readable choke. */
function standardStart(builder: LayoutBuilder): LayoutBuilder {
  return builder
    .raise(0, 0, 37, 33)
    .base(18, 17, -1, -1)
    .slope(29, 32, 33, 38, 'south')
    .rock(3, 36, 12, 41, 1.2)
    .rock(37, 36, 44, 46, 1.4)
    .rock(35, 57, 42, 66, 1.4)
    .base(19, 52, -1, 1);
}

/** Verdant Shelf: a textbook macro map with raised thirds and a wide open middle. */
function verdantShelf(): Layout {
  return standardStart(new LayoutBuilder('verdant', 11))
    .raise(46, 0, 72, 29)
    .base(58, 17, 1, -1)
    .slope(54, 28, 59, 34, 'south')
    .rock(37, 0, 46, 9)
    .rocks([39, 24], [40, 24], [41, 24], [42, 24], [43, 24], [44, 24], [45, 24], [39, 25], [40, 25], [41, 25], [42, 25], [43, 25], [44, 25], [45, 25])
    .raise(0, 68, 31, 96)
    .base(18, 82, -1, 1)
    .slope(30, 78, 36, 83, 'east')
    .rock(3, 64, 26, 68, 1)
    .base(18, 111, -1, 1)
    .raise(47, 48, 57, 61, 1.8)
    .slope(57, 53, 62, 57, 'east')
    .rock(38, 94, 45, 100, 1.4)
    .rock(66, 38, 72, 44, 1.4)
    .chasm(48, 78, 57, 86, 1.6)
    .tower(43, 74)
    .build();
}

/** Rust Canyon: a rock spine splits the map; three passes decide where fights happen. */
function rustCanyon(): Layout {
  return standardStart(new LayoutBuilder('canyon', 23))
    .raise(45, 0, 70, 27)
    .base(57, 16, 1, -1)
    .slope(50, 26, 55, 32, 'south')
    .rock(37, 0, 45, 10)
    .rocks([39, 25], [40, 25], [41, 25], [42, 25], [43, 25], [44, 25], [39, 24], [40, 24], [41, 24], [42, 24], [43, 24], [44, 24])
    .rock(3, 64, 20, 70, 1.6)
    .base(18, 84, -1, 1)
    .rock(30, 78, 38, 92, 2)
    .base(44, 109, -1, 1)
    .rock(56, 34, 71, 53, 2.6)
    .rock(3, 98, 22, 124, 2)
    .raise(43, 68, 52, 84, 1.8)
    .slope(45, 62, 49, 68, 'north')
    .tower(48, 58)
    .build();
}

/** Shattered Strait: water cuts the map in two, crossed by one wide and two narrow bridges. */
function shatteredStrait(): Layout {
  const builder = new LayoutBuilder('strait', 37);
  builder.chasm(-6, 61, 134, 66, 1.6);
  return standardStart(builder)
    .ground(56, 56, 71, 71)
    .ground(26, 56, 31, 71)
    .raise(45, 0, 69, 28)
    .base(57, 17, 1, -1)
    .slope(52, 27, 57, 33, 'south')
    .rock(37, 0, 45, 10)
    .rocks([39, 24], [40, 24], [41, 24], [42, 24], [43, 24], [44, 24], [39, 25], [40, 25], [41, 25], [42, 25], [43, 25], [44, 25])
    .base(86, 17, 1, -1)
    .base(108, 42, 1, 1)
    .chasm(46, 40, 54, 50, 2)
    .chasm(75, 34, 88, 44, 2.2)
    .rock(69, 28, 75, 33, 1.4)
    .rock(96, 25, 124, 29, 1.6)
    .tower(63, 46)
    .build();
}

/** Ember Crossing: short diagonal rush distance around lava lakes. */
function emberCrossing(): Layout {
  return standardStart(new LayoutBuilder('ember', 41))
    .chasm(44, 32, 56, 44, 2.2)
    .raise(46, 0, 71, 25)
    .base(58, 14, 1, -1)
    .slope(64, 24, 69, 30, 'south')
    .rock(37, 0, 46, 12)
    .rocks([39, 21], [40, 21], [41, 21], [42, 21], [43, 21], [44, 21], [45, 21], [39, 22], [40, 22], [41, 22], [42, 22], [43, 22], [44, 22], [45, 22])
    .rock(3, 65, 22, 71, 1.6)
    .base(18, 86, -1, 1)
    .chasm(31, 80, 41, 92, 2)
    .base(46, 110, -1, 1)
    .rock(3, 100, 26, 124, 2.4)
    .raise(49, 50, 59, 60, 1.6)
    .slope(59, 53, 64, 57, 'east')
    .rock(84, 28, 92, 38, 1.8)
    .chasm(80, 46, 90, 54, 2)
    .tower(48, 72)
    .build();
}

/** Iron Bastion: the natural sits on high ground too, so holding ramps matters more. */
function ironBastion(): Layout {
  return new LayoutBuilder('bastion', 53)
    .raise(0, 0, 37, 66, 0.6)
    .base(18, 17, -1, -1)
    .rock(3, 32, 25, 36, 0.4)
    .rock(33, 29, 38, 39, 0.4)
    .base(18, 52, -1, 1)
    .slope(36, 46, 43, 53, 'east')
    .raise(47, 0, 73, 26, 0.6)
    .base(59, 16, 1, -1)
    .slope(50, 25, 55, 31, 'south')
    .rock(37, 0, 47, 14, 0.4)
    .rocks([39, 21], [40, 21], [41, 21], [42, 21], [43, 21], [44, 21], [45, 21], [46, 21], [39, 22], [40, 22], [41, 22], [42, 22], [43, 22], [44, 22], [45, 22], [46, 22])
    .base(18, 85, -1, 1)
    .rock(3, 67, 24, 71, 0.4)
    .base(41, 108, -1, 1)
    .rock(3, 100, 28, 124, 0.6)
    .chasm(53, 57, 74, 70, 0.5)
    .rock(52, 38, 58, 47, 0.5)
    .rock(35, 72, 42, 88, 0.5)
    .chasm(74, 32, 86, 40, 0.5)
    .tower(63, 50)
    .build();
}

/** Frostbite Hollow: ice walls carve several winding lanes, good for harassment and flanks. */
function frostbiteHollow(): Layout {
  return standardStart(new LayoutBuilder('frost', 67))
    .raise(47, 0, 73, 28)
    .base(59, 17, 1, -1)
    .slope(48, 27, 53, 33, 'south')
    .rock(37, 0, 47, 10)
    .rocks([39, 24], [40, 24], [41, 24], [42, 24], [43, 24], [44, 24], [45, 24], [46, 24], [39, 25], [40, 25], [41, 25], [42, 25], [43, 25], [44, 25], [45, 25], [46, 25])
    .rock(3, 64, 20, 69, 1.5)
    .base(19, 84, -1, 1)
    .base(19, 111, -1, 1)
    .rock(48, 41, 54, 56, 2)
    .rock(61, 38, 78, 43, 1.8)
    .rock(32, 76, 38, 92, 1.8)
    .chasm(44, 68, 54, 78, 2)
    .rock(47, 92, 62, 97, 1.8)
    .rock(82, 18, 88, 34, 1.8)
    .raise(60, 50, 67, 77, 1.4)
    .slope(62, 46, 65, 51, 'north')
    .tower(63, 63)
    .build();
}

/** Flat field for practice scenarios; terrain stays out of the way of the drill. */
function arena(): Layout {
  return new LayoutBuilder('verdant', 71).rock(3, 3, 60, 7, 1.5).rock(3, 8, 7, 60, 1.5).build();
}

/** Practice field split by a rock wall with a 7-tile pass in the middle. */
function arenaCanyon(): Layout {
  return new LayoutBuilder('canyon', 73).rock(3, 3, 60, 7, 1.5)
    .rock(57, 3, 70, 22, 0).rock(57, 31, 70, 59, 0).ground(57, 60, 70, 67).build();
}

export const LAYOUTS: ReadonlyArray<() => Layout> = [
  verdantShelf, rustCanyon, shatteredStrait, emberCrossing, ironBastion, frostbiteHollow, arena, arenaCanyon,
];
