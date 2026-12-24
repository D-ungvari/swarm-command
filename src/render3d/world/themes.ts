import type { TerrainTheme } from '../../map/layouts';
import type { LightRig } from '../Lighting';

export interface ThemeLook {
  light: LightRig;
  /** Ground: [dark, light] soil, [dark, light] cover (grass, sand, snow, plating), [dark, light] cliff. */
  soil: readonly [number, number];
  cover: readonly [number, number];
  rock: readonly [number, number];
  /** Pattern of the cover layer: 0 grass, 1 sand ripples, 2 ash cracks, 3 metal plating, 4 snow. */
  coverStyle: number;
  coverAmount: number;
  liquid: { shallow: number; deep: number; glow: number; kind: 'water' | 'lava' | 'void' };
  /** Distance haze and clear colour. */
  haze: number;
  doodads: ReadonlyArray<{ model: string; density: number; near: 'cliff' | 'open' | 'border'; scale: readonly [number, number] }>;
  /** Drifting particles. */
  weather: 'none' | 'dust' | 'embers' | 'snow' | 'pollen';
}

export const THEMES: Record<TerrainTheme, ThemeLook> = {
  verdant: {
    light: { sun: 0xffedcc, sunIntensity: 3.6, sky: 0xa8c0dc, ground: 0x3d4a30, ambient: 0.75, reflection: 0.55 },
    soil: [0x2c241b, 0x5c4c37], cover: [0x1d2812, 0x5a6a34], rock: [0x2b2926, 0x7a7265], coverStyle: 0, coverAmount: 0.68,
    liquid: { shallow: 0x2a6a62, deep: 0x081f28, glow: 0, kind: 'water' }, haze: 0x12202a,
    doodads: [
      { model: 'treeA', density: 0.5, near: 'border', scale: [0.9, 1.7] }, { model: 'treeB', density: 0.3, near: 'border', scale: [0.9, 1.5] },
      { model: 'boulderA', density: 0.07, near: 'cliff', scale: [0.5, 1.2] }, { model: 'fern', density: 0.12, near: 'cliff', scale: [0.6, 1.1] },
      { model: 'shrub', density: 0.02, near: 'open', scale: [0.5, 0.9] }, { model: 'grassTuft', density: 0.16, near: 'open', scale: [0.7, 1.3] },
    ],
    weather: 'pollen',
  },
  canyon: {
    light: { sun: 0xffdcae, sunIntensity: 4.0, sky: 0xa8c4e8, ground: 0x6a4128, ambient: 0.8, reflection: 0.5 },
    soil: [0x3c281d, 0x6f4d38], cover: [0x5a4231, 0x8f705a], rock: [0x33211a, 0x80543f], coverStyle: 1, coverAmount: 0.55,
    liquid: { shallow: 0x3a2016, deep: 0x080404, glow: 0, kind: 'void' }, haze: 0x2a1810,
    doodads: [
      { model: 'boulderB', density: 0.2, near: 'border', scale: [0.8, 2.2] }, { model: 'boulderA', density: 0.1, near: 'cliff', scale: [0.5, 1.3] },
      { model: 'deadTree', density: 0.035, near: 'cliff', scale: [0.8, 1.3] }, { model: 'shrub', density: 0.03, near: 'open', scale: [0.4, 0.8] },
      { model: 'ruinPillar', density: 0.012, near: 'cliff', scale: [0.8, 1.2] },
    ],
    weather: 'dust',
  },
  strait: {
    light: { sun: 0xfff0dc, sunIntensity: 3.5, sky: 0x9cc4dc, ground: 0x3a5058, ambient: 0.8, reflection: 0.65 },
    soil: [0x453c2b, 0x85755a], cover: [0x1b2a1f, 0x4a6446], rock: [0x24292c, 0x6b7376], coverStyle: 0, coverAmount: 0.5,
    liquid: { shallow: 0x1c5a60, deep: 0x05222f, glow: 0, kind: 'water' }, haze: 0x0c2230,
    doodads: [
      { model: 'treeB', density: 0.35, near: 'border', scale: [0.9, 1.7] }, { model: 'boulderA', density: 0.12, near: 'cliff', scale: [0.5, 1.4] },
      { model: 'crystalSpire', density: 0.03, near: 'border', scale: [0.8, 1.6] }, { model: 'fern', density: 0.1, near: 'cliff', scale: [0.6, 1.1] },
      { model: 'grassTuft', density: 0.12, near: 'open', scale: [0.7, 1.2] },
    ],
    weather: 'none',
  },
  ember: {
    light: { sun: 0xffd0a8, sunIntensity: 3.3, sky: 0x8a88b0, ground: 0x6a2a14, ambient: 0.85, reflection: 0.5 },
    soil: [0x1a1616, 0x3c3433], cover: [0x201c1e, 0x474145], rock: [0x161315, 0x453d41], coverStyle: 2, coverAmount: 0.6,
    liquid: { shallow: 0xff7a1e, deep: 0x7a1404, glow: 2.6, kind: 'lava' }, haze: 0x1c0e0c,
    doodads: [
      { model: 'lavaRock', density: 0.18, near: 'border', scale: [0.8, 2.0] }, { model: 'lavaRock', density: 0.05, near: 'cliff', scale: [0.4, 1.0] },
      { model: 'deadTree', density: 0.05, near: 'cliff', scale: [0.8, 1.4] }, { model: 'boulderB', density: 0.05, near: 'cliff', scale: [0.4, 1.1] },
    ],
    weather: 'embers',
  },
  bastion: {
    light: { sun: 0xe6f0ff, sunIntensity: 3.4, sky: 0x7fa8e0, ground: 0x343a48, ambient: 0.85, reflection: 0.75 },
    soil: [0x33363b, 0x5e636a], cover: [0x3b4149, 0x737c87], rock: [0x24282e, 0x5d666f], coverStyle: 3, coverAmount: 0.75,
    liquid: { shallow: 0x18222e, deep: 0x020408, glow: 0, kind: 'void' }, haze: 0x0a0e16,
    doodads: [
      { model: 'pipe', density: 0.05, near: 'border', scale: [0.8, 1.4] }, { model: 'antenna', density: 0.03, near: 'border', scale: [0.9, 1.5] },
      { model: 'crate', density: 0.035, near: 'cliff', scale: [0.7, 1.1] }, { model: 'boulderB', density: 0.05, near: 'border', scale: [0.6, 1.4] },
      { model: 'ruinPillar', density: 0.02, near: 'cliff', scale: [0.8, 1.2] },
    ],
    weather: 'none',
  },
  frost: {
    light: { sun: 0xfff2e4, sunIntensity: 2.9, sky: 0xa8c4e8, ground: 0x5a6a80, ambient: 0.8, reflection: 0.6 },
    soil: [0x30343c, 0x626974], cover: [0x67788c, 0xa9b6c6], rock: [0x262d36, 0x687580], coverStyle: 4, coverAmount: 0.74,
    liquid: { shallow: 0x3a8098, deep: 0x0a2a3c, glow: 0, kind: 'water' }, haze: 0x162434,
    doodads: [
      { model: 'treeA', density: 0.3, near: 'border', scale: [0.9, 1.7] }, { model: 'iceShard', density: 0.1, near: 'cliff', scale: [0.6, 1.4] },
      { model: 'crystalSpire', density: 0.05, near: 'border', scale: [0.8, 1.7] }, { model: 'boulderA', density: 0.07, near: 'cliff', scale: [0.5, 1.2] },
      { model: 'deadTree', density: 0.03, near: 'cliff', scale: [0.8, 1.2] },
    ],
    weather: 'snow',
  },
};
