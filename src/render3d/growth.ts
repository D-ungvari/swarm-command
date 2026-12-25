/**
 * How a Zerg structure comes into the world: a finished young one, a little over half its size, already sits in the open egg after a fifth of
 * the time, so that a scout can tell what it will be, and grows out of the shell. `build` is the share of the building time.
 */

const smooth = (t: number): number => { const x = t < 0 ? 0 : t > 1 ? 1 : t; return x * x * (3 - 2 * x); };

/** From here on the young structure has all its organs; what is left is growing. */
const FORMED = 0.2;
const YOUNG = 0.6;
/** Tiles that the young one lies above the ground for every tile the egg is wide. */
const BEDDED = 0.13;

/** The `build` its model is posed with: its organs come early. */
export const formOf = (build: number): number => (build >= 1 ? 1 : build < FORMED ? 0.93 * smooth(build / FORMED) : 0.93 + 0.069 * smooth((build - FORMED) / 0.5));

/** Its size as a share of the full one. */
export const sizeOf = (build: number): number => (build >= 1 ? 1 : build < FORMED ? 0.12 + (YOUNG - 0.12) * smooth(build / FORMED) : YOUNG + (1 - YOUNG) * smooth((build - FORMED) / (0.97 - FORMED)));

/** How high it lies in an egg `width` tiles across. */
export const beddedAt = (build: number, width: number): number => (build >= 1 ? 0 : width * BEDDED * (1 - smooth((build - 0.3) / 0.4)));

/** 0..1: the lobes of the egg part and show what is in it. */
export const eggOpen = (build: number): number => smooth((build - 0.09) / 0.12);

/** 0..1: the shell sinks and withers round what grows out of it. */
export const eggWithered = (build: number): number => smooth((build - 0.33) / 0.62);

/** 0..1: the body draws a caul out of the shell and over itself; before that the open egg shows it bare. */
export const caulDrawn = (build: number): number => smooth((build - 0.36) / 0.2);

/** 0..1: the caul over it tears. Until then nobody takes the structure for finished. */
export const caulTorn = (build: number): number => smooth((build - 0.965) / 0.03);
