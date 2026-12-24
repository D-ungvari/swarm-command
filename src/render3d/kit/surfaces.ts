/** Named PBR surfaces shared by every model, so the whole army reads as one art set. */

/** Procedural micro-detail applied in the unit shader. */
export const enum Detail {
  None = 0,
  /** Brushed, scratched metal with faint panel lines. */
  Metal = 1,
  /** Soft pored skin and muscle. */
  Flesh = 2,
  /** Hard ridged shell. */
  Chitin = 3,
  /** Rough mineral or concrete. */
  Stone = 4,
}

export interface Surface {
  /** sRGB hex */
  color: number;
  metal: number;
  rough: number;
  /** Emissive strength; the glow uses `color`. Above ~1.5 it blooms. */
  glow?: number;
  /** 0..1: how much of the colour is replaced by the owner's team colour. */
  team?: number;
  detail?: Detail;
}

export function tint(surface: Surface, color: number, overrides: Partial<Surface> = {}): Surface {
  return { ...surface, color, ...overrides };
}

export const S = {
  // Terran
  /** Main painted armour plate; takes the team colour. */
  armor: { color: 0x98a4b2, metal: 0.55, rough: 0.4, team: 0.82, detail: Detail.Metal },
  /** Same plate, darker shade of team colour for secondary panels. */
  armorDark: { color: 0x565f6a, metal: 0.6, rough: 0.46, team: 0.45, detail: Detail.Metal },
  /** Unpainted light hull. */
  hull: { color: 0x8d949c, metal: 0.65, rough: 0.45, detail: Detail.Metal },
  steel: { color: 0x5f666e, metal: 0.85, rough: 0.38, detail: Detail.Metal },
  gunmetal: { color: 0x2c3036, metal: 0.85, rough: 0.42, detail: Detail.Metal },
  frame: { color: 0x1c1f24, metal: 0.55, rough: 0.6, detail: Detail.Metal },
  rubber: { color: 0x15161a, metal: 0.0, rough: 0.9 },
  brass: { color: 0xc08a3a, metal: 0.95, rough: 0.35, detail: Detail.Metal },
  hazard: { color: 0xe0a020, metal: 0.25, rough: 0.55, detail: Detail.Metal },
  concrete: { color: 0x6e6f70, metal: 0.05, rough: 0.9, detail: Detail.Stone },
  glass: { color: 0x0c2233, metal: 0.4, rough: 0.08 },
  visor: { color: 0xffb040, metal: 0.6, rough: 0.12, glow: 0.7 },
  lightBlue: { color: 0x58b8ff, metal: 0, rough: 0.4, glow: 2.6 },
  lightWarm: { color: 0xffc070, metal: 0, rough: 0.4, glow: 2.4 },
  lightRed: { color: 0xff3a2a, metal: 0, rough: 0.4, glow: 2.6 },
  lightGreen: { color: 0x56ff8a, metal: 0, rough: 0.4, glow: 2.2 },
  thruster: { color: 0x6fc4ff, metal: 0, rough: 0.5, glow: 4 },
  // Zerg
  /** Dark overlapping shell plates. */
  chitin: { color: 0x4a2f3a, metal: 0.12, rough: 0.36, detail: Detail.Chitin },
  /** Shell that carries the team colour. */
  chitinTeam: { color: 0x7a4a68, metal: 0.12, rough: 0.34, team: 0.75, detail: Detail.Chitin },
  flesh: { color: 0x8a4a3e, metal: 0, rough: 0.52, detail: Detail.Flesh },
  fleshDark: { color: 0x4c2a2a, metal: 0, rough: 0.55, detail: Detail.Flesh },
  fleshPale: { color: 0xb98a6a, metal: 0, rough: 0.5, detail: Detail.Flesh },
  membrane: { color: 0x7c3a5c, metal: 0, rough: 0.4, detail: Detail.Flesh },
  bone: { color: 0xd8c7a0, metal: 0, rough: 0.42, detail: Detail.Stone },
  claw: { color: 0x2a2024, metal: 0.25, rough: 0.28 },
  acid: { color: 0x9dff3a, metal: 0, rough: 0.2, glow: 1.6 },
  bile: { color: 0xff8a2a, metal: 0, rough: 0.25, glow: 1.8 },
  eye: { color: 0xffc23a, metal: 0, rough: 0.2, glow: 3 },
  eyeRed: { color: 0xff4a2a, metal: 0, rough: 0.2, glow: 3 },
  biolume: { color: 0xc060ff, metal: 0, rough: 0.3, glow: 1.8 },
} satisfies Record<string, Surface>;
