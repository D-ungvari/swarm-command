import type { TerrainTheme } from '../../map/layouts';
import type { LightRig } from '../Lighting';

export interface Doodad {
  model: string;
  /** Chance per tile where it likes to be. */
  density: number;
  /** cliff: along the edges of rock walls. border: deep in blocked ground. open: on walkable ground, so it must be low and soft. */
  near: 'cliff' | 'open' | 'border';
  scale: readonly [number, number];
  /** How far it may be turned from its own front, in radians; everything the wind has shaped faces one way. Default all round. */
  turn?: number;
}

export interface ThemeLook {
  light: LightRig;
  /** Ground: [dark, light] soil, [dark, light] cover (grass, sand, snow, plating), [dark, light] cliff. */
  soil: readonly [number, number];
  cover: readonly [number, number];
  rock: readonly [number, number];
  /** Pattern of the cover layer: 0 grass, 1 sand ripples, 2 ash cracks, 3 metal plating, 4 snow. */
  coverStyle: number;
  /** Face of the cliffs: 0 granite blocks, 1 sandstone beds, 2 basalt columns, 3 frozen lava, 4 the hull of a station, 5 slate and ice. */
  rockStyle: number;
  /** Broken stone along the top edge of a cliff, so that it reads as a border. */
  brink: number;
  coverAmount: number;
  liquid: { shallow: number; deep: number; glow: number; kind: 'water' | 'lava' | 'void' };
  /** Distance haze and clear colour. */
  haze: number;
  doodads: readonly Doodad[];
  /** Drifting particles. */
  weather: 'none' | 'dust' | 'embers' | 'snow' | 'pollen';
}

export const THEMES: Record<TerrainTheme, ThemeLook> = {
  verdant: {
    light: { sun: 0xffedcc, sunIntensity: 3.6, sky: 0xa8c0dc, ground: 0x3d4a30, ambient: 0.75, reflection: 0.55 },
    soil: [0x2c241b, 0x5c4c37], cover: [0x1c2611, 0x505f2f], rock: [0x2b2926, 0x7a7265], coverStyle: 0, rockStyle: 0, brink: 0xa39a86, coverAmount: 0.68,
    liquid: { shallow: 0x2a6a62, deep: 0x081f28, glow: 0, kind: 'water' }, haze: 0x12202a,
    doodads: [
      { model: 'broadTree', density: 0.42, near: 'border', scale: [0.9, 1.5] },
      { model: 'slimTree', density: 0.22, near: 'border', scale: [0.8, 1.4] },
      { model: 'mossBoulder', density: 0.1, near: 'cliff', scale: [0.5, 1.2] },
      { model: 'mossLedge', density: 0.06, near: 'cliff', scale: [0.6, 1.3] },
      { model: 'fernBed', density: 0.16, near: 'cliff', scale: [0.6, 1.1] },
      { model: 'fallenLog', density: 0.03, near: 'cliff', scale: [0.8, 1.2] },
      { model: 'meadowGrass', density: 0.3, near: 'open', scale: [0.7, 1.3] },
    ],
    weather: 'pollen',
  },
  canyon: {
    light: { sun: 0xffdcae, sunIntensity: 4.0, sky: 0xa8c4e8, ground: 0x6a4128, ambient: 0.8, reflection: 0.5 },
    soil: [0x3c281d, 0x6f4d38], cover: [0x5a4231, 0x8f705a], rock: [0x33211a, 0x80543f], coverStyle: 1, rockStyle: 1, brink: 0xc79a74, coverAmount: 0.55,
    liquid: { shallow: 0x3a2016, deep: 0x080404, glow: 0, kind: 'void' }, haze: 0x2a1810,
    doodads: [
      { model: 'sandstone', density: 0.16, near: 'border', scale: [0.8, 2] },
      { model: 'hoodoo', density: 0.08, near: 'border', scale: [0.8, 1.8] },
      { model: 'sandstone', density: 0.08, near: 'cliff', scale: [0.45, 1] },
      { model: 'deadTree', density: 0.03, near: 'cliff', scale: [0.8, 1.2] },
      { model: 'thornBush', density: 0.1, near: 'cliff', scale: [0.8, 1.4] },
      { model: 'thornBush', density: 0.03, near: 'open', scale: [0.6, 0.9] },
      { model: 'strawGrass', density: 0.16, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'dust',
  },
  strait: {
    light: { sun: 0xfff0dc, sunIntensity: 3.5, sky: 0x9cc4dc, ground: 0x3a5058, ambient: 0.8, reflection: 0.65 },
    soil: [0x453c2b, 0x85755a], cover: [0x1b2a1f, 0x4a6446], rock: [0x24292c, 0x6b7376], coverStyle: 0, rockStyle: 2, brink: 0x99a09c, coverAmount: 0.5,
    liquid: { shallow: 0x1c5a60, deep: 0x05222f, glow: 0, kind: 'water' }, haze: 0x0c2230,
    doodads: [
      { model: 'palm', density: 0.22, near: 'border', scale: [0.9, 1.5] },
      { model: 'palmPair', density: 0.12, near: 'border', scale: [0.9, 1.4] },
      { model: 'basaltColumns', density: 0.12, near: 'border', scale: [0.9, 1.9] },
      { model: 'basaltColumns', density: 0.04, near: 'cliff', scale: [0.5, 0.9] },
      { model: 'shoreStones', density: 0.1, near: 'cliff', scale: [0.5, 1.1] },
      { model: 'reeds', density: 0.12, near: 'cliff', scale: [0.6, 1.1] },
      { model: 'duneGrass', density: 0.24, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'none',
  },
  ember: {
    light: { sun: 0xffe0c4, sunIntensity: 4.3, sky: 0x9fb0dc, ground: 0x5e3a2c, ambient: 1.15, reflection: 0.5 },
    soil: [0x231e1e, 0x483f3c], cover: [0x332d2e, 0x534a4a], rock: [0x292325, 0x62575b], coverStyle: 2, rockStyle: 3, brink: 0x80706a, coverAmount: 0.6,
    liquid: { shallow: 0xff7a1e, deep: 0x7a1404, glow: 2.6, kind: 'lava' }, haze: 0x1c0e0c,
    doodads: [
      { model: 'crustRock', density: 0.13, near: 'border', scale: [0.8, 1.8] },
      { model: 'ropeLava', density: 0.1, near: 'border', scale: [0.9, 1.8] },
      { model: 'obsidian', density: 0.07, near: 'border', scale: [0.8, 1.7] },
      { model: 'crustRock', density: 0.05, near: 'cliff', scale: [0.4, 0.8] },
      { model: 'obsidian', density: 0.03, near: 'cliff', scale: [0.5, 0.9] },
      { model: 'charredTree', density: 0.05, near: 'cliff', scale: [0.8, 1.3] },
      { model: 'ashStubble', density: 0.14, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'embers',
  },
  bastion: {
    light: { sun: 0xe6f0ff, sunIntensity: 3.4, sky: 0x7fa8e0, ground: 0x343a48, ambient: 0.85, reflection: 0.75 },
    soil: [0x33363b, 0x5e636a], cover: [0x3b4149, 0x737c87], rock: [0x24282e, 0x5d666f], coverStyle: 3, rockStyle: 4, brink: 0xb08a3c, coverAmount: 0.75,
    liquid: { shallow: 0x18222e, deep: 0x020408, glow: 0, kind: 'void' }, haze: 0x0a0e16,
    doodads: [
      { model: 'pipe', density: 0.05, near: 'border', scale: [0.8, 1.4] },
      { model: 'antenna', density: 0.03, near: 'border', scale: [0.9, 1.5] },
      { model: 'crate', density: 0.03, near: 'cliff', scale: [0.7, 1.1] },
      { model: 'slabHeap', density: 0.1, near: 'border', scale: [0.8, 1.7] },
      { model: 'slabHeap', density: 0.05, near: 'cliff', scale: [0.5, 0.9] },
      { model: 'tornGirder', density: 0.05, near: 'border', scale: [0.8, 1.5] },
      { model: 'tornGirder', density: 0.02, near: 'cliff', scale: [0.6, 0.9] },
      { model: 'deckScrap', density: 0.03, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'none',
  },
  frost: {
    light: { sun: 0xfff2e4, sunIntensity: 2.9, sky: 0xa8c4e8, ground: 0x5a6a80, ambient: 0.8, reflection: 0.6 },
    soil: [0x30343c, 0x626974], cover: [0x67788c, 0xa9b6c6], rock: [0x262d36, 0x687580], coverStyle: 4, rockStyle: 5, brink: 0xc4d4e2, coverAmount: 0.74,
    liquid: { shallow: 0x3a8098, deep: 0x0a2a3c, glow: 0, kind: 'water' }, haze: 0x162434,
    doodads: [
      { model: 'snowSpruce', density: 0.26, near: 'border', scale: [0.9, 1.6] },
      { model: 'youngSpruce', density: 0.14, near: 'border', scale: [0.8, 1.3] },
      { model: 'driftRock', density: 0.1, near: 'border', scale: [0.8, 1.7], turn: 0.25 },
      { model: 'driftRock', density: 0.07, near: 'cliff', scale: [0.45, 1], turn: 0.25 },
      { model: 'slateFin', density: 0.06, near: 'border', scale: [0.8, 1.7], turn: 0.25 },
      { model: 'iceBlades', density: 0.05, near: 'cliff', scale: [0.6, 1.2], turn: 0.25 },
      { model: 'youngSpruce', density: 0.03, near: 'cliff', scale: [0.6, 0.9] },
      { model: 'frostStalks', density: 0.12, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'snow',
  },
};
