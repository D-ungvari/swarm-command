/** Named PBR surfaces shared by every model, so the whole army reads as one art set. */

/**
 * What a surface is made of. The unit shader gives each kind its own wear, relief and highlights.
 * The first five numbers are fixed: scenery refers to them directly.
 */
export const enum Detail {
  /** Smooth and plain; for tiny parts. */
  None = 0,
  /** Bare metal: brushed, scratched, oily in recesses, polished on edges. */
  Metal = 1,
  /** Skin and muscle: soft light scattering, veins, a wet film. */
  Flesh = 2,
  /** Hard glossy shell with growth lines. */
  Chitin = 3,
  /** Rough mineral, bark or concrete. */
  Stone = 4,
  /** Painted armour: chips to primer and metal along exposed edges, grime in recesses, streaks, dust at the feet. */
  Paint = 5,
  /** Matte rubber, cable sheathing, seals. */
  Rubber = 6,
  /** Canopies, visors, lenses: dark depth, bright rim. */
  Glass = 7,
  /** Lamp or nozzle: white-hot centre falling off to the colour at the border. */
  Light = 8,
  /** Glowing liquid: slow swirls, bright cells. */
  Fluid = 9,
  /** Thin skin: light shines through, veins show. */
  Membrane = 10,
  /** Horn, teeth, claws: stained root, fine growth rings, polished tip. */
  Bone = 11,
}

/** Drawn on every flat face of a shape, lined up with its borders. Costs no triangles. */
export const enum Pattern {
  /** Some plates get a seam, some a split, some nothing. */
  Auto = 0,
  Plain = 1,
  /** Panel line running parallel to the border. */
  Inset = 2,
  /** Inset panel line with a bolt in each corner. */
  Bolted = 3,
  /** Panel lines across the short side. */
  Split = 4,
  /** Diagonal warning stripes over the base colour. */
  Hazard = 5,
  /** Light band down the middle of the long axis. */
  Band = 6,
  /** Dark slats across the long axis: a vent without geometry. */
  Grille = 7,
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
  pattern?: Pattern;
  /** 0 = factory new, 1 = wrecked. Default 0.5. */
  wear?: number;
}

export function tint(surface: Surface, color: number, overrides: Partial<Surface> = {}): Surface {
  return { ...surface, color, ...overrides };
}

export const S = {
  // Terran
  /** Main painted armour plate; takes the team colour. */
  armor: { color: 0x98a4b2, metal: 0.22, rough: 0.42, team: 0.86, detail: Detail.Paint },
  /** Same plate, deep shade of the team colour for secondary panels. */
  armorDark: { color: 0x3c444e, metal: 0.25, rough: 0.48, team: 0.72, detail: Detail.Paint },
  /** Unpainted light hull. */
  hull: { color: 0x8d949c, metal: 0.35, rough: 0.48, detail: Detail.Paint },
  steel: { color: 0x5f666e, metal: 0.9, rough: 0.4, detail: Detail.Metal },
  gunmetal: { color: 0x2c3036, metal: 0.85, rough: 0.44, detail: Detail.Metal },
  frame: { color: 0x1c1f24, metal: 0.55, rough: 0.6, detail: Detail.Metal },
  rubber: { color: 0x15161a, metal: 0.0, rough: 0.85, detail: Detail.Rubber },
  brass: { color: 0xc08a3a, metal: 0.95, rough: 0.35, detail: Detail.Metal },
  hazard: { color: 0xd9971c, metal: 0.12, rough: 0.52, detail: Detail.Paint },
  concrete: { color: 0x6e6f70, metal: 0.05, rough: 0.9, detail: Detail.Stone },
  glass: { color: 0x0c2233, metal: 0.3, rough: 0.08, detail: Detail.Glass },
  visor: { color: 0xffb040, metal: 0.3, rough: 0.12, glow: 0.7, detail: Detail.Glass },
  lightBlue: { color: 0x58b8ff, metal: 0, rough: 0.4, glow: 2.6, detail: Detail.Light },
  lightWarm: { color: 0xffc070, metal: 0, rough: 0.4, glow: 2.4, detail: Detail.Light },
  lightRed: { color: 0xff3a2a, metal: 0, rough: 0.4, glow: 2.6, detail: Detail.Light },
  lightGreen: { color: 0x56ff8a, metal: 0, rough: 0.4, glow: 2.2, detail: Detail.Light },
  thruster: { color: 0x6fc4ff, metal: 0, rough: 0.5, glow: 4, detail: Detail.Light },
  // Zerg
  /** Dark overlapping shell plates. */
  chitin: { color: 0x4a2f3a, metal: 0.06, rough: 0.34, detail: Detail.Chitin },
  /** Shell that carries the team colour. */
  chitinTeam: { color: 0x7a4a68, metal: 0.06, rough: 0.32, team: 0.75, detail: Detail.Chitin },
  flesh: { color: 0x8a4a3e, metal: 0, rough: 0.5, detail: Detail.Flesh },
  fleshDark: { color: 0x4c2a2a, metal: 0, rough: 0.52, detail: Detail.Flesh },
  fleshPale: { color: 0xb98a6a, metal: 0, rough: 0.5, detail: Detail.Flesh },
  membrane: { color: 0x7c3a5c, metal: 0, rough: 0.42, detail: Detail.Membrane },
  bone: { color: 0xd8c7a0, metal: 0, rough: 0.42, detail: Detail.Bone },
  claw: { color: 0x2a2024, metal: 0.1, rough: 0.3, detail: Detail.Bone },
  acid: { color: 0x9dff3a, metal: 0, rough: 0.2, glow: 1.6, detail: Detail.Fluid },
  bile: { color: 0xff8a2a, metal: 0, rough: 0.25, glow: 1.8, detail: Detail.Fluid },
  eye: { color: 0xffc23a, metal: 0, rough: 0.2, glow: 3, detail: Detail.Light },
  eyeRed: { color: 0xff4a2a, metal: 0, rough: 0.2, glow: 3, detail: Detail.Light },
  biolume: { color: 0xc060ff, metal: 0, rough: 0.3, glow: 1.8, detail: Detail.Fluid },
} satisfies Record<string, Surface>;
