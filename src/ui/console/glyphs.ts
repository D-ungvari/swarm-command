/**
 * Original icons, painted on a 64x64 grid and lit from the upper left.
 * Unit orders that both races use are tinted by the console's --glyph colour (currentColor);
 * Terran art is steel and blue, Zerg art is chitin, flesh and acid, research has gold in it.
 */

/** Gradient stops, light to dark. Only the paints an icon uses are written into it. */
const PAINTS: Record<string, readonly string[]> = {
  steel: ['#ffffff', '#a9bfd4', '#46596f'],
  iron: ['#8fa4bc', '#46566b', '#18212e'],
  gold: ['#fff6c2', '#ffc437', '#a8580a'],
  red: ['#ffc2ae', '#f04430', '#7d0a10'],
  green: ['#eaffd4', '#5fdc4a', '#11691f'],
  blue: ['#e2fbff', '#41bcff', '#0d4f9e'],
  violet: ['#f6ddff', '#ad5cf2', '#431783'],
  fire: ['#fff6a8', '#ff8c1c', '#b81606'],
  flesh: ['#ffc0cc', '#c65478', '#561434'],
  chitin: ['#ffc184', '#b34a2a', '#43110f'],
  plum: ['#d59be0', '#713488', '#260c37'],
  bone: ['#fffaea', '#dcc496', '#7d5c3a'],
  acid: ['#f6ffb8', '#a4e01c', '#34700a'],
  /* The race's own colour: pale, pure, deep */
  tint: ['color-mix(in srgb, currentColor 25%, #fff)', 'currentColor', 'color-mix(in srgb, currentColor 40%, #0a0f18)'],
};

const INK = '#060a11';

/** A solid shape: dark outline round it, filled with a paint (or a plain colour). */
const P = (d: string, paint: string, extra = ''): string =>
  `<path d="${d}" fill="${paint.startsWith('#') || paint === 'none' ? paint : `url(#~${paint})`}" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round" paint-order="stroke" ${extra}/>`;
/** A plain line: highlights, seams, rays. */
const L = (d: string, colour: string, width = 2, opacity = 1): string =>
  `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}"/>`;
/** A thick line with the same dark outline as the shapes. */
const T = (d: string, colour: string, width = 5): string => L(d, INK, width + 3.6) + L(d, colour, width);
/** Light caught on an upper or left edge. */
const H = (d: string, width = 2, opacity = .8): string => L(d, '#fff', width, opacity);
/** Shade on a lower or right side. */
const S = (d: string, opacity = .35): string => `<path d="${d}" fill="#02060e" opacity="${opacity}"/>`;
const C = (x: number, y: number, r: number, paint: string, extra = ''): string =>
  P(`M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`, paint, extra);
const dot = (x: number, y: number, r: number, colour = '#fff', opacity = 1): string => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}" opacity="${opacity}"/>`;
const ring = (x: number, y: number, r: number, colour: string, width = 2, opacity = 1, dash = ''): string =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${colour}" stroke-width="${width}" opacity="${opacity}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
/** A soft light behind an ability. */
const halo = (colour: string, x = 32, y = 32, r = 30): string => [1, .72, .46].map((k) => dot(x, y, +(r * k).toFixed(1), colour, .11)).join('');

/* Shapes that several icons are built from */
const SHIELD = 'M32 5L55 13V31C55 45 45 54 32 60C19 54 9 45 9 31V13Z';
const shieldBase = (rim: string, face: string): string =>
  P(SHIELD, rim) + P('M32 11L49 17V31C49 41 42 48 32 53C22 48 15 41 15 31V17Z', face) + S('M32 11L49 17V31C49 41 42 48 32 53Z', .22) + H('M13 29V16L32 9L50 15', 2);
const PLUS = 'M24 9H40V24H55V40H40V55H24V40H9V24H24Z';
const HELMET_GHOST = 'M32 6C19 6 12 15 12 28V55L19 49L25 56L32 50L39 56L45 49L52 55V28C52 15 45 6 32 6Z';
const drop = (x: number, y: number, s: number): string => `M${x} ${y}c${5 * s} ${8 * s} ${9 * s} ${12 * s} ${9 * s} ${18 * s}a${9 * s} ${9 * s} 0 0 1 ${-18 * s} 0c0 ${-6 * s} ${4 * s} ${-10 * s} ${9 * s} ${-18 * s}z`;
const arrowUp = (x: number, y: number, w: number, h: number): string => `M${x} ${y}l${w} ${h * .55}h${-w * .5}v${h * .45}h${-w}v${-h * .45}h${-w * .5}z`;
const arrowDown = (x: number, y: number, w: number, h: number): string => `M${x} ${y}l${w} ${-h * .55}h${-w * .5}v${-h * .45}h${-w}v${h * .45}h${-w * .5}z`;
const chevron = (y: number, paint: string): string => P(`M32 ${y}L52 ${y + 14}V${y + 23}L32 ${y + 10}L12 ${y + 23}V${y + 14}Z`, paint) + H(`M14 ${y + 15}L32 ${y + 2.5}L48 ${y + 13}`, 1.8, .7);
const spark = (x: number, y: number, r: number, colour = '#fff'): string =>
  `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="${colour}"/>`;
const flag = (x: number, paint: string): string =>
  T(`M${x} 56V10`, '#c5d4e4', 4) + P(`M${x + 2} 10C${x + 14} 5 ${x + 22} 17 ${x + 38} 12L${x + 32} 23L${x + 38} 33C${x + 22} 38 ${x + 14} 26 ${x + 2} 31Z`, paint)
  + H(`M${x + 5} 13C${x + 14} 10 ${x + 20} 19 ${x + 31} 17`, 2, .65) + C(x, 9, 3.5, 'gold');
/** The tray that troops go into or come out of. */
const HULL = P('M6 34H16V46H48V34H58V52L52 58H12L6 52Z', 'steel') + S('M12 58L16 52H52L58 46V52L52 58Z') + H('M8 50V36H14', 2);
const acidTank = P('M12 26H52V52L46 58H18L12 52Z', 'iron') + P('M17 35H47V50L43 53H21L17 50Z', 'acid') + P('M9 22H55V29H9Z', 'steel') + dot(26, 44, 3, '#fff', .7) + dot(37, 48, 2, '#fff', .6) + H('M20 38H44', 2, .6);
const crystal = (x: number, y: number, s: number): string =>
  P(`M${x} ${y - 17 * s}L${x + 10 * s} ${y - 5 * s}L${x + 5 * s} ${y + 17 * s}H${x - 7 * s}L${x - 10 * s} ${y - 3 * s}Z`, 'blue') + H(`M${x - 7 * s} ${y - 3 * s}L${x} ${y - 14 * s}L${x} ${y + 13 * s}`, 2, .8);

const ICONS: Record<string, () => string> = {
  /* Orders, in the race's colour */
  move: () => [0, 17].map((dx) => P(`M${9 + dx} 9H${24 + dx}L${45 + dx} 32L${24 + dx} 55H${9 + dx}L${29 + dx} 32Z`, 'tint') + H(`M${12 + dx} 11H${23 + dx}L${40 + dx} 30`, 2)).join(''),
  stop: () => P('M21 5H43L59 21V43L43 59H21L5 43V21Z', 'red') + L('M23 11H41L53 23V41L41 53H23L11 41V23Z', '#ffd9cf', 2, .55)
    + P('M20 24H44V40H20Z', 'steel') + H('M22 26H42', 2),
  hold: () => shieldBase('steel', 'tint') + P('M21 20H28V43L21 38ZM36 20H43V38L36 43Z', '#f4fbff'),
  patrol: () => P('M10 27C10 15 20 10 32 10H40V3L59 17L40 31V23H32C25 23 22 25 22 30Z', 'tint') + P('M54 37C54 49 44 54 32 54H24V61L5 47L24 33V41H32C39 41 42 39 42 34Z', 'tint')
    + H('M13 24C15 15 23 12.500 32 12.500H42V8L52 15') + H('M9 47L22 38V43.500H32', 2, .6),
  attack: () => [1, -1].map((side) => {
    const x = (v: number): number => 32 + side * (v - 32);
    return P(`M${x(7)} 5L${x(19)} 8L${x(44)} 37L${x(37)} 44L${x(9)} 17Z`, 'steel') + H(`M${x(10)} 9L${x(40)} 39`, 2, .7)
      + P(`M${x(48)} 32L${x(54)} 38L${x(38)} 54L${x(32)} 48Z`, 'gold') + T(`M${x(45)} 45L${x(53)} 53`, '#8a4a22', 5) + C(x(55), 55, 4.500, 'gold');
  }).join(''),
  gather: () => crystal(20, 34, 1.2) + crystal(44, 40, 1.05) + crystal(33, 22, .9) + P('M6 52C14 46 24 56 32 52C42 48 52 50 58 54L54 60H10Z', 'iron') + spark(48, 16, 8) + spark(10, 17, 4),
  build: () => T('M12 54L36 28', '#b9793c', 7) + L('M11 52L33 28', '#f0c58a', 2, .8) + P('M24 14L34 5C45 6 55 14 60 25L53 27L48 22L41 30L28 18Z', 'tint')
    + H('M28 13L35 7.500C43 8.500 50 13 55 20') + T('M12 54L18 48', '#3a4656', 7),
  advanced: () => P('M6 58V34L18 26V34L30 26V58Z', 'iron') + P('M25 58V20L39 12L56 20V58Z', 'tint') + S('M39 12L56 20V58H39Z', .3) + H('M28 56V22L38 16')
    + [30, 45].map((x) => [28, 39].map((y) => `<rect x="${x}" y="${y}" width="6" height="6" fill="#fff2a8" stroke="${INK}" stroke-width="1.500"/>`).join('')).join('')
    + P('M36 58V50H45V58Z', '#101a28') + P('M51 3L54 10H61L55.500 14L58 21L51 17L44 21L46.500 14L41 10H48Z', 'gold'),
  repair: () => P('M44 4C34 4 28 13 31 23L8 46C4 50 4 54 7 57C10 60 14 60 18 56L41 33C51 36 60 30 60 20L58 14L49 23L41 21L39 13L48 5Z', 'steel')
    + H('M10 49L34 25C32 16 36 9 43 7.500', 2.500) + C(12.500, 52, 3.500, 'iron') + spark(51, 48, 10, '#ffd24a') + spark(40, 57, 5, '#ffd24a') + spark(57, 36, 4),
  rally: () => flag(14, 'green') + L('M5 57C9 53 19 53 24 57', '#8dff9a', 3),
  rallyworkers: () => flag(10, 'gold') + crystal(45, 49, .65) + crystal(56, 53, .42),
  cancel: () => P('M17 6L32 21L47 6L58 17L43 32L58 47L47 58L32 43L17 58L6 47L21 32L6 17Z', 'red') + H('M10 17L17 10L32 25L47 10') + S('M58 47L47 58L32 43L17 58L14 55L32 38L47 53L55 44Z', .25),
  salvage: () => [[26, 24, 16], [42, 40, 14]].map(([x, y, r]) => C(x, y, r, 'gold') + ring(x, y, r - 5, '#8a4a06', 2.5) + H(`M${x - r + 4} ${y - 3}A${r - 4} ${r - 4} 0 0 1 ${x - 2} ${y - r + 4}`)).join('')
    + P('M46 5L60 19H52C52 26 50 28 45 29L40 21C41 21 41 20 41 19H33Z', 'green'),
  load: () => HULL + P(arrowDown(32, 42, 17, 37), 'green') + H('M27 7V23H21'),
  unload: () => HULL + P(arrowUp(32, 3, 17, 37), 'gold') + H('M19 22L32 7'),
  return: () => crystal(46, 36, 1.3) + P('M4 40L22 24V33H30V47H22V56Z', 'green') + H('M8 39L20 29V35.500H28') + spark(52, 10, 7),
  burrow: () => P(arrowDown(32, 38, 17, 34), 'tint') + H('M27 6V19H21')
    + P('M3 46L15 40L23 46H41L49 40L61 46V58H3Z', 'chitin') + H('M6 46.500L15 42L22 47.500', 2, .6) + dot(14, 53, 2.500, '#2b0c06') + dot(33, 54, 3, '#2b0c06') + dot(50, 52, 2, '#2b0c06'),
  unburrow: () => P('M3 46L15 40L23 46H41L49 40L61 46V58H3Z', 'chitin') + P(arrowUp(32, 3, 17, 40), 'tint') + H('M19 23L32 8')
    + P('M17 45L22 37L26 46ZM47 45L43 35L38 46Z', 'bone') + H('M6 46.500L15 42L20 46', 2, .6),
  explode: () => halo('#ff7a1a') + P('M32 2L39 18L55 9L47 25L62 32L47 39L55 55L39 46L32 62L25 46L9 55L17 39L2 32L17 25L9 9L25 18Z', 'fire')
    + C(32, 32, 11, 'bone') + dot(32, 32, 5) + spark(32, 32, 12),
  heal: () => halo('#7dff8e') + P(PLUS, 'green') + H('M27 26V12H37M12 37V27H24') + S('M40 24H55V40H40V55H32L36 36Z', .2),

  /* Terran */
  stim: () => `<g transform="rotate(45 32 32)">` + T('M32 58V48', '#dce8f2', 3) + P('M23 16H41V42L36 48H28L23 42Z', 'steel') + P('M26 24H38V40L35 44H29L26 40Z', 'red')
    + P('M19 12H45V18H19Z', 'iron') + T('M32 12V5', '#c5d4e4', 4) + P('M24 1H40V7H24Z', 'iron') + H('M28 22V38', 2.500) + L('M36 29H31M36 35H31', '#fff', 1.5, .7) + `</g>` + spark(50, 46, 9, '#ff8a76') + spark(55, 30, 4, '#ff8a76'),
  grenade: () => C(29, 39, 20, 'green') + L('M11 35C22 41 36 41 47 35M29 20C22 30 22 48 29 58', '#0c3d16', 2.500, .8) + P('M22 14L36 14L39 22L19 22Z', 'steel')
    + T('M24 15C12 10 7 20 9 30', '#c5d4e4', 4) + ring(44, 11, 6, '#ffd24a', 3.500) + H('M15 34C17 28 21 26 25 25', 3) + dot(38, 49, 4, '#ff5a3c'),
  payload: () => [0, 1, 2].map((i) => P(`M${8 + i * 17} 22C${8 + i * 17} 12 ${11 + i * 17} 7 ${15 + i * 17} 5C${19 + i * 17} 7 ${22 + i * 17} 12 ${22 + i * 17} 22V36H${8 + i * 17}Z`, 'red') + H(`M${11 + i * 17} 34V17`, 2)
    + P(`M${8 + i * 17} 36H${22 + i * 17}V44H${8 + i * 17}Z`, 'gold')).join('') + P('M6 48H58L52 60H12Z', 'iron') + H('M9 50H53', 2, .5),
  snipe: () => halo('#ff4a30') + ring(32, 32, 22, INK, 8) + ring(32, 32, 22, '#dbe7f2', 4.500) + T('M32 3V18M32 46V61M3 32H18M46 32H61', '#dbe7f2', 4)
    + C(32, 32, 7, 'red') + dot(29.500, 29.500, 2) + H('M14 25A19 19 0 0 1 25 14', 1.500),
  lockon: () => T('M44 6H58V20M58 44V58H44M20 58H6V44', '#ffb02e', 5) + T('M7 22V18M18 7H22', '#ffb02e', 4) + P('M32 14L50 32L32 50L14 32Z', 'iron') + C(32, 32, 9, 'red') + dot(29, 29, 2.500)
    + L('M32 6V14M32 50V58M6 32H14M50 32H58', '#ffd27a', 3),
  emp: () => halo('#49c8ff') + ring(32, 32, 26, '#7fdcff', 3, .9, '14 7') + ring(32, 32, 18, '#d8f6ff', 2, .6)
    + P('M37 3L16 34H28L22 61L49 25H35L45 3Z', 'blue') + H('M37 7L21 31.500', 2.500) + spark(52, 47, 6, '#bff0ff') + spark(11, 17, 5, '#bff0ff'),
  cloak: () => P(HELMET_GHOST, 'violet', 'fill-opacity=".38"') + L(HELMET_GHOST, '#e6c8ff', 3, 1) + L('M17 24H47M14 34H50M14 43H50', '#c9f0ff', 2, .45)
    + P('M19 24L29 27L27 32L20 30ZM45 24L35 27L37 32L44 30Z', '#e8fbff') + spark(52, 10, 8, '#dff6ff'),
  decloak: () => halo('#ffd24a') + P(HELMET_GHOST, 'steel') + S('M32 6C45 6 52 15 52 28V55L45 49L39 56L36 52C45 35 43 17 32 6Z', .25) + H('M16 46V28C16 19 20 12 28 10', 2.500)
    + P('M19 23L30 27L28 34L20 31ZM45 23L34 27L36 34L44 31Z', 'iron') + dot(24.500, 29, 2.500, '#7fe8ff') + dot(39.500, 29, 2.500, '#7fe8ff') + L('M26 42H38', '#46596f', 3),
  transform: () => ring(32, 32, 27, INK, 7) + ring(32, 32, 27, '#ffc437', 3.500, 1, '60 24.800') + P('M55 40L63 30L49 28ZM9 24L1 34L15 36Z', 'gold')
    + P('M26 12H38L40 19L49 22L51 36L43 37V30L40 31L44 52H35L32 39L29 52H20L24 31L21 30V37L13 36L15 22L24 19Z', 'steel') + H('M17 24L26 21L27 14H36', 1.800) + dot(32, 25, 3.500, '#3fc4ff'),
  wheel: () => P('M8 38L14 22H40L48 30L58 33V42H8Z', 'blue') + S('M8 36H58V42H8Z', .3) + P('M22 25H37L43 32H20Z', '#d8f6ff') + H('M11 34L16 24H38', 2)
    + [19, 46].map((x) => C(x, 45, 11, 'iron') + C(x, 45, 4.500, 'steel')).join('') + L('M2 20H11M3 28H9', '#bfe4ff', 3, .8),
  siege: () => T('M22 46L6 57M42 46L58 57M26 48L22 59M38 48L42 59', '#8fa4bc', 4) + P('M2 56H12V61H2ZM52 56H62V61H52Z', 'iron') + P('M12 38H50L54 50H8Z', 'steel')
    + P('M23 29L49 4L57 12L33 39Z', 'iron') + P('M46 3L53 1L62 10L60 17Z', 'steel') + H('M26 29L47 9', 2) + P('M17 30H35L40 40H12Z', 'blue') + H('M19 32H32') + H('M14 41H46', 1.800) + spark(58, 25, 6, '#ffb02e'),
  fly: () => P('M32 3L37 16L39 28L61 40V47L40 43L39 50L47 56V60L32 56L17 60V56L25 50L24 43L3 47V40L25 28L27 16Z', 'steel') + S('M32 3L37 16L39 28L61 40V47L40 43L39 50L47 56V60L32 56Z', .28)
    + P('M32 13C35 17 36 23 35 29H29C28 23 29 17 32 13Z', 'blue') + H('M7 41L27 29L29 16', 2) + T('M20 53L19 62M44 53L45 62', '#ff8c1c', 3),
  zone: () => `<ellipse cx="32" cy="47" rx="28" ry="13" fill="#ff9a2a" fill-opacity=".28" stroke="${INK}" stroke-width="6"/><ellipse cx="32" cy="47" rx="28" ry="13" fill="none" stroke="#ffb340" stroke-width="3" stroke-dasharray="9 5"/>`
    + ring(32, 47, 5, '#fff0b0', 2.500) + P('M26 4H38V14L56 24V30L38 26L36 34H28L26 26L8 30V24L26 14Z', 'steel') + H('M11 25L28 15V7') + P('M29 34H35L42 45L32 42L22 45Z', 'gold'),
  shell: () => P('M20 24C20 14 25 7 32 3C39 7 44 14 44 24V46H20Z', 'gold') + H('M25 43V23C25 17 27 12 31 9', 2.500) + S('M32 3C39 7 44 14 44 24V46H35V16Z', .22)
    + P('M17 46H47V53H17Z', 'iron') + P('M19 53H45V60H19Z', 'gold') + L('M20 26H44M20 31H44', '#7a3f05', 2) + T('M8 14V30M56 14V30M9 40V48M55 40V48', '#ff8a5a', 2.500),
  antiarmor: () => halo('#ff6a3c', 26, 40, 22) + P('M33 7L57 13V30C57 42 49 50 38 55C27 50 23 42 23 30V11Z', 'iron') + L('M40 11L35 25L45 31L37 43L40 51', '#ffb02e', 3)
    + `<g transform="translate(3 -2) rotate(45 22 42)">` + P('M22 23L29 33V52H15V33Z', 'steel') + P('M15 47L8 58H15ZM29 47L36 58H29Z', 'red') + P('M15 36H29V41H15Z', 'gold') + H('M19 50V33L22 28') + `</g>`,
  boost: () => chevron(2, 'gold') + chevron(18, 'fire') + P('M20 46L32 63L44 46L32 50Z', 'fire') + dot(32, 50, 3, '#fff8c0'),
  yamato: () => halo('#ff8c1c', 44, 22, 18) + P('M3 46L22 33L33 44L20 60H8Z', 'iron') + P('M16 36L30 24L42 36L30 50Z', 'steel') + H('M6 46L22 36L30 26', 2)
    + C(45, 20, 15, 'fire') + dot(42, 17, 6, '#fff8d0') + L('M45 1V9M62 20H55M57 7L52 12M34 7L38 11M57 33L53 29', '#ffd27a', 3) + dot(22, 46, 3, '#3fc4ff'),
  jump: () => halo('#49c8ff', 46, 20, 17) + ring(47, 20, 14, '#7fdcff', 3.500) + ring(47, 20, 7, '#d8f6ff', 2) + L('M9 55C8 34 20 17 42 18', INK, 9) + L('M9 55C8 34 20 17 42 18', '#4fd0ff', 5, 1)
    + P('M51 19L33 6L36 17L32 30Z', 'steel') + `<ellipse cx="11" cy="56" rx="9" ry="4" fill="none" stroke="#7fdcff" stroke-width="2.500" stroke-dasharray="5 3"/>` + spark(47, 20, 7),
  turret: () => P('M14 58L22 40H42L50 58H41L37 50H27L23 58Z', 'iron') + P('M15 22H40L45 29V42H15Z', 'steel') + P('M42 24H61V29H42ZM42 34H61V39H42Z', 'iron')
    + P('M19 14H34L38 22H16Z', 'blue') + H('M18 40V25H38', 2) + C(27, 32, 5, 'red') + dot(25.500, 30.500, 1.500) + spark(60, 31.500, 5, '#ffd24a'),
  mule: () => T('M20 40L12 48V59M44 40L52 48V59M27 42V54M38 42V54', '#8fa4bc', 4) + P('M15 20H43L49 26V42H15Z', 'gold') + P('M23 10H37V20H23Z', 'steel') + dot(30, 15, 3.500, '#3fc4ff')
    + T('M47 31L57 24', '#c5d4e4', 4) + T('M15 30L7 37', '#c5d4e4', 4) + P('M51 18L62 17L57 22L63 28L54 28Z', 'iron') + H('M18 39V23H41') + L('M23 42L35 26M32 42L44 26', '#3a2405', 3.500, .7),
  supplies: () => P('M8 28H56V58H8Z', 'gold') + P('M6 25H58V34H6Z', 'steel') + L('M21 34V58M43 34V58M8 46H56', '#6a3904', 3) + S('M46 34H56V58H46Z', .25) + H('M9 27H55', 2)
    + P(arrowDown(32, 24, 14, 23), 'green') + H('M28 3V11H22'),
  scan: () => C(32, 34, 27, 'iron') + ring(32, 34, 18, '#46d0ff', 2, .7) + ring(32, 34, 9, '#46d0ff', 2, .7) + L('M32 8V60M6 34H58', '#46d0ff', 1.500, .5)
    + `<path d="M32 34L32 9A25 25 0 0 1 56 28Z" fill="#59e0ff" opacity=".55"/>` + L('M32 34L56 28', '#e4fbff', 3) + dot(43, 23, 3.500, '#fff') + dot(21, 44, 3, '#ff5a3c') + C(32, 34, 3.500, 'steel') + ring(32, 34, 27, '#c5d8ea', 3),
  tracking: () => P('M15 60L22 40L30 60Z', 'iron') + P('M8 12C6 30 20 46 42 44Z', 'steel') + H('M10 19C11 29 18 38 28 42', 2) + T('M23 30L39 17', '#c5d4e4', 3.500) + C(40, 16, 4.500, 'red')
    + L('M47 8C55 12 57 20 54 27M53 3C63 9 64 22 60 31', '#ffc437', 3.500) + C(48, 50, 6, 'green') + ring(48, 50, 11, '#8dff9a', 2, .6),
  flame: () => halo('#ff7a1a') + P('M32 2C34 15 52 22 52 41C52 53 43 61 32 61C21 61 12 53 12 42C12 33 17 27 22 22C22 30 25 33 29 35C33 24 27 14 32 2Z', 'fire')
    + P('M33 31C38 40 44 43 43 50C42 56 37 58 32 58C26 58 21 54 22 48C23 43 27 42 28 37C30 42 33 43 35 43C36 39 34 36 33 31Z', '#ffd23a') + dot(32, 51, 5, '#fff8d0') + H('M17 42C17 36 19 32 21 29', 2.500, .7),
  magnet: () => P('M9 7H24V34C24 45 40 45 40 34V7H55V34C55 49 45 58 32 58C19 58 9 49 9 34Z', 'red') + P('M9 7H24V19H9ZM40 7H55V19H40Z', 'steel') + H('M13 22V35C13 45 19 51 26 53', 2.500, .7)
    + L('M28 9L33 15L29 18L35 26', '#ffe66a', 3) + spark(32, 33, 6, '#ffe66a'),
  drill: () => P('M17 5H47V18H17Z', 'gold') + L('M23 5L19 18M33 5L29 18M43 5L39 18', INK, 3, .7) + P('M13 18H51V25H13Z', 'iron') + P('M16 25H48L32 62Z', 'steel')
    + L('M19 32L43 27M23 41L41 37M27 50L37 47', '#384a60', 4) + H('M20 27L31 52', 2) + spark(49, 51, 7, '#ffd24a') + spark(14, 45, 5, '#ffd24a'),
  servo: () => P('M27 4H37L38 12L45 15L52 10L58 18L52 24L54 31L61 33L59 43L51 42L47 48L50 56L41 60L36 53H29L24 60L15 55L18 48L13 42L5 43L3 33L11 30L12 23L7 17L14 10L21 15L27 12Z', 'steel')
    + C(32, 32, 13, 'iron') + P('M35 18L25 34H32L29 46L40 29H33Z', 'gold') + H('M10 18L15 13L21 17L28 13V7H35', 1.800),
  rotor: () => ring(32, 32, 27, '#7fdcff', 2, .5, '22 12') + [0, 120, 240].map((a) => `<g transform="rotate(${a} 32 32)">${P('M29 29C22 20 22 9 30 4C39 8 40 20 35 29Z', '#b9cde0')}${L('M31 9C28 15 28 21 31 27', '#fff', 2)}</g>`).join('')
    + C(32, 32, 8, 'gold') + dot(30, 30, 2.500),
  jammer: () => ring(32, 20, 10, '#d89aff', 3, 1) + ring(32, 20, 17, '#b56cf5', 3, .85, '20 8') + P('M29 24H35L43 60H21Z', 'steel') + L('M27 40L39 50M37 40L25 50', '#384a60', 2.500) + C(32, 20, 5, 'violet')
    + T('M9 38L19 48M19 38L9 48', '#ff5a3c', 3.500) + T('M45 38L55 48M55 38L45 48', '#ff5a3c', 3.500),
  matrix: () => halo('#ad5cf2') + [[20, 18], [44, 18], [8, 38], [32, 38], [56, 38]].slice(0, 2).concat([[32, 39]]).map(([x, y]) => P(`M${x} ${y - 13}l11 6.500v13l-11 6.500l-11 -6.500v-13z`, 'violet') + H(`M${x - 8} ${y + 3}v-8l8 -5`, 1.800)).join('')
    + L('M4 8L60 58', INK, 8) + L('M4 8L60 58', '#ffe66a', 4) + spark(12, 47, 8, '#dff6ff') + spark(53, 42, 6, '#dff6ff'),
  caduceus: () => P('M29 14H35V60H29Z', 'gold') + P('M31 18C20 6 8 8 2 14C10 15 10 19 12 23C18 20 24 22 31 26ZM33 18C44 6 56 8 62 14C54 15 54 19 52 23C46 20 40 22 33 26Z', 'steel')
    + T('M22 34C22 42 44 40 42 50C41 55 34 56 27 55', '#3fc4ff', 4) + T('M42 34C42 42 20 40 22 50', '#7fe8ff', 4) + C(32, 11, 7, 'blue') + dot(30, 9, 2.500),
  ballistics: () => L('M5 56C10 22 30 8 48 24', INK, 8) + L('M5 56C10 22 30 8 48 24', '#ffc437', 3.500, 1) + P('M55 33L41 29L50 18Z', 'gold')
    + ring(46, 46, 12, INK, 7) + ring(46, 46, 12, '#e4eef8', 3.500) + T('M46 30V40M46 52V62M30 46H40M52 46H62', '#e4eef8', 2.500) + dot(46, 46, 3.500, '#ff5a3c') + C(8, 54, 6, 'steel'),
  barrel: () => [0, 16].map((y) => P(`M10 ${17 + y}H52V${29 + y}H10Z`, 'steel') + P(`M46 ${15 + y}H60V${31 + y}H46Z`, 'iron') + H(`M13 ${20 + y}H44`) + L(`M51 ${17 + y}V${29 + y}`, '#ffc437', 2.500)).join('')
    + P('M3 12H16V50H3Z', 'gold') + H('M6 47V15H13') + spark(58, 8, 7, '#ffd24a'),
  shipgun: () => T('M13 34V8M51 34V8', '#c5d4e4', 5) + P('M9 6H17V14H9Z', 'iron') + P('M47 6H55V14H47Z', 'gold') + P('M32 8L39 27L61 42V51L39 47L32 57L25 47L3 51V42L25 27Z', 'blue') + H('M7 43L27 29L32 14')
    + S('M32 8L39 27L61 42V51L39 47L32 57Z', .25) + C(32, 34, 5, 'gold') + spark(51, 4, 4, '#ffd24a'),
  weapon: () => P('M3 40L16 30L20 22H34L37 17H46L47 25H53V37H40L36 44H29L32 58H22L17 41L8 50L3 48Z', 'steel') + P('M53 27H62V34H53Z', 'iron') + P('M38 37H45L49 52H41Z', 'iron')
    + P('M25 26H44V31H25Z', 'iron') + H('M7 39L18 31L22 25H33', 2) + L('M30 28.500H40', '#46d0ff', 2.500) + spark(55, 16, 8, '#ffd24a'),
  shield: () => shieldBase('gold', 'blue') + P('M32 17L36 27L47 28L39 35L42 46L32 40L22 46L25 35L17 28L28 27Z', 'steel') + H('M22 29L28.500 28L32 20', 1.800),
  plating: () => shieldBase('steel', 'iron') + P('M20 34H44L48 40L44 46H20L16 40Z', 'gold') + P('M24 25H38V34H24Z', 'steel') + P('M36 27H52V31H36Z', 'steel') + [23, 32, 41].map((x) => dot(x, 40, 3, '#3a2405')).join('') + H('M20 36H42', 1.500, .7),
  neosteel: () => P('M6 58V28L18 12H46L58 28V58Z', 'steel') + S('M46 12L58 28V58H46Z', .25) + P('M22 58V38H42V58Z', 'iron') + L('M22 45H42M22 51H42', '#06101c', 2) + P('M6 26H58V33H6Z', 'gold')
    + H('M9 56V29L19 15H44', 2) + [13, 51].map((x) => dot(x, 42, 3, '#1d2938') + dot(x, 51, 3, '#1d2938')).join('') + dot(32, 21, 4, '#46d0ff'),
  techlab: () => P('M25 6H39V23L56 50C59 56 56 60 50 60H14C8 60 5 56 8 50L25 23Z', '#cfe8ff', 'fill-opacity=".3"') + P('M18 40H46L53 52C55 55 53 57 50 57H14C11 57 9 55 11 52Z', 'blue')
    + L('M25 8V23L8 50C5 56 8 60 14 60H50C56 60 59 56 56 50L39 23V8', '#e4f2ff', 3) + P('M21 3H43V10H21Z', 'steel') + dot(26, 48, 3.500, '#fff', .8) + dot(37, 45, 2.500, '#fff', .7) + dot(32, 31, 3, '#7fe8ff') + H('M14 52L23 37', 2),
  reactor: () => halo('#46d0ff') + [0, 60, 120].map((a) => `<g transform="rotate(${a} 32 32)"><ellipse cx="32" cy="32" rx="28" ry="10" fill="none" stroke="${INK}" stroke-width="7"/><ellipse cx="32" cy="32" rx="28" ry="10" fill="none" stroke="#ffc437" stroke-width="3.500"/></g>`).join('')
    + C(32, 32, 11, 'blue') + dot(28.500, 28.500, 4) + dot(60, 32, 3.500, '#fff') + dot(18, 8, 3.500, '#fff') + dot(18, 56, 3.500, '#fff'),
  liftoff: () => P('M8 25L32 6L56 25V37H8Z', 'steel') + S('M32 6L56 25V37H32Z', .22) + P('M24 25H40V37H24Z', 'blue') + H('M11 33V26L32 10', 2)
    + P('M12 37H22L17 58ZM27 37H37L32 62ZM42 37H52L47 58Z', 'fire') + P('M11 37H23V42H11ZM26 37H38V42H26ZM41 37H53V42H41Z', 'iron'),
  land: () => P(arrowDown(32, 60, 16, 28), 'green') + P('M8 19L32 3L56 19V29H8Z', 'steel') + S('M32 3L56 19V29H32Z', .22) + P('M24 18H40V29H24Z', 'blue') + H('M11 26V20L31 7', 2)
    + L('M3 60H14M50 60H61', '#8dff9a', 3.500) + T('M16 30V38M48 30V38', '#8fa4bc', 3.500),

  /* Zerg */
  uproot: () => T('M23 34C14 36 8 46 7 57M41 34C50 36 56 46 57 57M28 36C27 45 23 50 18 59M36 36C37 45 41 50 46 59', '#c4582c', 4.500)
    + P('M17 34C15 20 22 8 32 8C42 8 49 20 47 34C42 39 22 39 17 34Z', 'flesh') + H('M21 29C21 20 25 13 31 12', 2.500) + P(arrowUp(53, 2, 9, 22), 'green') + P(arrowUp(10, 30, 8, 18), 'green'),
  root: () => P('M2 40H62V46H2Z', 'chitin') + T('M24 30C22 46 14 50 6 60M32 32V61M40 30C42 46 50 50 58 60M27 44L20 61M37 44L44 61', '#dcc496', 4)
    + P('M15 32C13 17 21 5 32 5C43 5 51 17 49 32C44 38 20 38 15 32Z', 'flesh') + H('M19 27C19 17 24 10 31 9', 2.500) + dot(32, 22, 5, '#ffd24a') + dot(32, 22, 2, INK),
  larva: () => halo('#c8ff4a') + P('M8 50C4 36 14 26 24 30C30 33 34 30 36 22C38 10 48 5 55 10C62 16 59 28 50 30C47 43 38 54 24 57C17 58 10 56 8 50Z', 'bone')
    + L('M16 31C22 37 22 49 19 56M28 33C36 37 37 47 34 53M37 24C43 24 49 29 49 34', '#8a5a38', 2.500) + P('M49 9C55 8 61 14 59 21C54 21 48 16 49 9Z', 'chitin')
    + dot(52, 13, 2.500, INK) + H('M12 45C12 38 16 34 21 33M40 20C41 14 45 11 49 10', 2.500) + T('M13 55L9 61M27 56L27 62M40 50L44 56', '#dcc496', 2.500),
  tumor: () => halo('#c04ae0') + P('M2 55C10 48 14 52 20 49H44C50 52 54 48 62 55C52 62 12 62 2 55Z', 'plum') + P('M16 52C7 39 14 20 32 20C50 20 57 39 48 52C40 56 24 56 16 52Z', 'flesh')
    + T('M22 25L15 10M32 20V5M42 25L49 10', '#c65478', 3.500) + [[15, 9], [32, 5], [49, 9]].map(([x, y]) => C(x, y, 3.500, 'acid')).join('') + C(32, 37, 9, 'acid') + dot(29, 34, 3) + H('M18 44C15 34 21 27 28 25', 2.500),
  transfuse: () => halo('#ff6a8a') + P(drop(32, 3, 2.1), 'red') + P('M28 29H36V36H43V44H36V51H28V44H21V36H28Z', 'bone') + H('M16 45C15 34 22 27 29 15', 3, .7) + spark(52, 14, 8, '#ffc2ae') + spark(11, 24, 5, '#ffc2ae'),
  consume: () => halo('#ad5cf2') + P('M3 13C16 0 48 0 61 13L53 27L47 17L40 29L32 18L24 29L17 17L11 27Z', 'plum') + P('M3 51C16 64 48 64 61 51L53 39L47 47L40 36L32 46L24 36L17 47L11 39Z', 'plum')
    + P('M17 17L20 23L24 17ZM40 17L44 23L47 17Z', 'bone') + C(32, 32, 8, 'green') + spark(32, 32, 14, '#eaffd4') + H('M9 13C20 5 40 4 52 11', 2, .6),
  locusts: () => [[31, 20, 1], [18, 44, .58], [46, 46, .58]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">${P('M-4 -2C-10 -20 -26 -18 -27 -9C-18 -9 -12 -3 -4 4ZM4 -2C10 -20 26 -18 27 -9C18 -9 12 -3 4 4Z', '#d8f0c0', 'fill-opacity=".85"')}`
    + `${P('M0 -12C7 -9 8 2 0 17C-8 2 -7 -9 0 -12Z', 'chitin')}${dot(-3, -7, 2.200, '#ffe66a')}${dot(3, -7, 2.200, '#ffe66a')}</g>`).join(''),
  bile: () => halo('#c8ff4a') + P(drop(33, 2, 1.95), 'acid') + H('M22 36C22 30 26 24 30 17', 3) + dot(38, 34, 3.500, '#fff', .75) + `<ellipse cx="32" cy="54" rx="27" ry="7" fill="none" stroke="${INK}" stroke-width="7"/><ellipse cx="32" cy="54" rx="27" ry="7" fill="none" stroke="#ffb02e" stroke-width="3.500" stroke-dasharray="11 5"/>`
    + C(11, 24, 4.500, 'acid') + C(54, 33, 3.500, 'acid'),
  causticspray: () => halo('#c8ff4a', 44, 40, 20) + P('M3 6C16 4 28 10 28 20C28 26 22 30 16 28C12 20 8 14 3 6Z', 'chitin') + P('M22 20C36 22 56 30 62 44L58 58C44 60 30 40 20 28Z', 'acid')
    + H('M27 26C38 29 49 36 56 45', 2.500) + [[50, 16, 4.500], [34, 50, 4], [58, 29, 3], [22, 42, 3]].map(([x, y, r]) => C(x, y, r, 'acid')).join('') + H('M7 9C16 9 22 12 25 17', 2),
  acid: () => acidTank + P(drop(32, 2, .95), 'acid') + H('M28 17L31 10', 2) + dot(12, 14, 4, '#a4e01c') + dot(52, 12, 3, '#a4e01c'),
  noacid: () => acidTank + P(drop(32, 2, .95), 'acid') + L('M9 8L56 57', INK, 12) + L('M9 8L56 57', '#f04430', 7) + L('M10 7L55 54', '#ffc2ae', 2, .8),
  fungal: () => halo('#8cff4a') + [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 32 32)">${T('M32 24C29 18 35 13 32 6', '#8fd03a', 3.500)}${C(32, 7, 4.500, 'acid')}</g>`).join('')
    + C(32, 32, 12, 'green') + dot(28, 28, 3.500) + dot(36, 35, 3, '#eaffd4') + dot(29, 38, 2, '#0d4a18'),
  neural: () => P('M31 9C22 2 10 9 12 18C3 22 4 36 12 39C11 49 22 55 31 49Z', 'flesh') + P('M33 9C42 2 54 9 52 18C61 22 60 36 52 39C53 49 42 55 33 49Z', 'flesh')
    + L('M24 14C19 18 25 23 19 25M11 31C17 27 21 33 26 30M19 40C24 37 25 43 29 41M40 14C45 18 39 23 45 25M53 31C47 27 43 33 38 30M45 40C40 37 39 43 35 41', '#4c0f2c', 2.800)
    + T('M20 49C18 58 8 54 6 61M44 49C46 58 56 54 58 61M32 50V62', '#a4e01c', 3) + H('M16 17C19 11 24 10 28 12', 2.500),
  parasite: () => P('M15 26C13 12 24 4 34 7C46 5 55 16 50 28C49 37 41 40 32 40C23 40 16 36 15 26Z', 'flesh') + H('M20 23C20 15 25 11 31 11', 2.500)
    + T('M20 34C8 36 12 50 6 55M28 39C28 50 18 50 21 59M38 39C36 52 47 48 44 59M46 33C58 36 52 50 58 55', '#ad5cf2', 4.500) + C(33, 23, 8, 'acid') + dot(33, 23, 3, INK) + dot(30, 20, 2),
  abduct: () => ring(52, 13, 9, INK, 8) + ring(52, 13, 9, '#ffd24a', 4, 1, '10 4') + L('M6 58C6 34 22 18 47 14', INK, 12) + L('M6 58C6 34 22 18 47 14', '#c65478', 7.500) + L('M7 50C10 34 22 22 38 17', '#ffc0cc', 2)
    + P('M36 9L56 12L45 28L44 19Z', 'bone') + P('M22 46L34 34V41H56V51H34V58Z', 'plum') + H('M26 46L32 40', 2),
  cloud: () => halo('#c0682a') + P('M16 45C6 46 2 33 12 29C8 17 24 10 30 18C34 6 54 9 51 23C62 23 64 42 51 44C50 53 37 54 33 47C29 54 17 53 16 45Z', 'chitin')
    + H('M13 30C15 20 23 18 28 21M33 17C37 12 45 12 48 17', 2.500, .7)
    /* An eye shut in the thick of it */
    + P('M17 34C24 24 40 24 47 34C40 42 24 42 17 34Z', 'bone') + L('M18 34C27 39 37 39 46 34M24 38L21 44M32 39V46M40 38L43 44', INK, 3.500)
    + P(drop(17, 49, .45), 'acid') + P(drop(33, 50, .45), 'acid') + P(drop(48, 47, .45), 'acid'),
  parasitic: () => halo('#c8ff4a') + T('M20 26L8 18L5 26M19 36L6 36L4 45M22 45L12 51L13 59M44 26L56 18L59 26M45 36L58 36L60 45M42 45L52 51L51 59', '#dcc496', 3.500)
    + C(32, 37, 18, 'plum') + C(27, 33, 7.500, 'acid') + C(40, 41, 6, 'acid') + C(31, 47, 3.500, 'acid') + P('M23 18C24 8 40 8 41 18L32 22Z', 'chitin') + dot(28, 15, 2.200, '#ffe66a') + dot(36, 15, 2.200, '#ffe66a') + H('M17 34C19 27 23 23 28 22', 2.500),

  /* Zerg research: bone and chitin with a gold edge */
  carapace: () => P('M4 52C4 26 16 7 32 7C48 7 60 26 60 52C51 57 41 49 32 58C23 49 13 57 4 52Z', 'chitin') + P('M12 39C20 30 26 32 32 37C38 32 44 30 52 39L53 46C45 39 39 40 32 47C25 40 19 39 11 46Z', 'gold')
    + P('M17 23C23 18 27 20 32 23C37 20 41 18 47 23C43 12 38 10 32 10C26 10 21 12 17 23Z', 'bone') + L('M32 24V56', '#2b0906', 3) + H('M8 46C9 28 16 16 25 11', 2.500),
  wingcase: () => P('M30 8C14 10 4 24 3 52C12 45 20 46 30 56Z', 'plum') + P('M34 8C50 10 60 24 61 52C52 45 44 46 34 56Z', 'plum') + L('M25 15C16 23 11 33 9 43M28 22C22 29 18 36 17 44M39 15C48 23 53 33 55 43M36 22C42 29 46 36 47 44', '#e8b4f0', 2.500, .75)
    + P('M32 4L38 16L32 60L26 16Z', 'gold') + H('M6 40C9 24 17 14 27 11', 2.500),
  claw: () => P('M6 60C2 34 10 14 30 3C22 20 24 40 30 58Z', 'bone') + P('M27 60C23 40 30 22 46 11C41 25 42 42 45 57Z', 'bone') + P('M44 60C42 47 48 35 61 27C56 38 56 48 58 58Z', 'bone')
    + P('M3 54H61V62H3Z', 'chitin') + H('M9 50C8 33 13 20 23 10M29 50C28 38 32 27 40 18M46 52C46 45 50 39 55 34', 2.500),
  adrenal: () => halo('#ff4a30') + P('M5 57C2 34 14 13 40 4C28 19 28 40 34 55L22 50Z', 'bone') + H('M8 46C9 30 18 17 30 10', 2.500) + P(drop(45, 22, 1.45), 'red') + P('M47 37L40 48H45L43 57L52 44H47Z', 'gold') + H('M38 50C38 44 41 39 44 31', 2),
  spines: () => T('M6 58L18 46', '#b34a2a', 7) + P('M13 45L60 3L24 55Z', 'bone') + P('M7 36L40 4L17 41Z', 'bone') + P('M28 58L60 31L36 62Z', 'bone') + H('M17 43L52 12M11 34L32 13M33 56L51 41', 2) + C(16, 49, 9, 'gold') + dot(13, 46, 2.500),
  spit: () => P('M3 59C3 42 14 34 26 38C30 48 22 60 3 59Z', 'chitin') + P('M19 37C28 22 42 8 56 7C64 9 62 22 54 30C42 40 34 38 27 46Z', 'acid') + H('M27 33C35 23 44 14 54 11', 3)
    + C(46, 49, 7, 'acid') + C(31, 58, 4, 'acid') + C(58, 41, 3.500, 'acid') + dot(52, 15, 3) + H('M7 52C8 45 14 40 20 40', 2.500),
  rolling: () => C(39, 32, 22, 'chitin') + L('M22 19C33 23 46 22 56 18M18 33C32 38 48 37 60 33M22 47C33 51 45 50 55 46', '#2b0906', 3.500) + H('M22 27C24 19 30 14 37 13', 3, .7)
    + P('M37 10L43 1L46 11ZM53 17L63 14L58 25ZM57 41L64 49L53 49Z', 'bone') + T('M5 20H14M5 33H12M7 46H17', '#ffc437', 3.500),
  legs: () => [0, 1].map((i) => `<g transform="translate(${i * 24} ${i * 5})">${P('M5 6L17 3L31 24L20 36L29 54L14 56L18 49L9 35L18 25Z', 'chitin')}${H('M8 8L16 6L27 23', 2)}${C(23, 27, 5, 'gold')}</g>`).join('')
    + L('M3 45H11M2 54H9', '#ffc437', 3.500),
  tunnel: () => P('M3 34C10 14 54 14 61 34V60H3Z', 'chitin') + P('M10 60V42C14 26 50 26 54 42V60Z', '#1c0805') + P('M14 60C16 48 24 40 34 39L30 47C40 46 46 52 48 60Z', 'flesh')
    + P('M35 36L51 45L38 46ZM40 46L55 57L41 56Z', 'bone') + P(arrowDown(46, 25, 10, 21), 'gold') + H('M7 34C13 21 25 18 34 19', 2.500, .7),
  bladder: () => P('M32 4C49 4 59 13 59 25C59 37 47 45 32 45C17 45 5 37 5 25C5 13 15 4 32 4Z', 'flesh') + L('M19 9C13 20 14 33 21 42M45 9C51 20 50 33 43 42M32 5V44', '#6a1d3e', 2.500, .7)
    + H('M11 24C11 15 18 9 27 8', 3.500) + T('M18 43C15 50 18 54 13 61M32 46C30 52 35 55 31 61M46 43C49 50 46 54 51 61', '#dcc496', 3.500) + C(47, 17, 5, 'gold') + dot(45.500, 15.500, 1.800),
  talons: () => P('M8 3C3 24 9 44 28 61C28 40 31 21 25 3Z', 'bone') + P('M39 3C33 21 36 40 36 61C55 44 61 24 56 3Z', 'bone') + P('M5 3H28V13H5ZM36 3H59V13H36Z', 'gold') + H('M10 18C9 31 14 43 22 51M40 18C39 27 39 36 39 46', 2.500),
  seismic: () => P('M2 46H62V62H2Z', 'plum') + P('M5 46L13 24L20 46ZM20 46L31 14L40 46ZM40 46L53 3L59 46Z', 'bone') + H('M9 42L13 30M25 42L31 22M46 40L53 12', 2)
    + L('M14 48L19 55L15 62M34 47L30 54L37 61M50 48L55 54L52 62', '#ffc437', 2.800),
  wings: () => [1, -1].map((side) => {
    const x = (v: number): number => 32 + side * (v - 32);
    return P(`M${x(30)} 30C${x(26)} 14 ${x(14)} 8 ${x(2)} 10C${x(9)} 15 ${x(9)} 20 ${x(6)} 26C${x(13)} 24 ${x(16)} 28 ${x(14)} 37C${x(20)} 33 ${x(24)} 36 ${x(24)} 46L${x(30)} 44Z`, 'flesh')
      + L(`M${x(29)} 30C${x(24)} 18 ${x(15)} 13 ${x(7)} 12M${x(28)} 33C${x(22)} 27 ${x(17)} 26 ${x(9)} 26M${x(28)} 37C${x(23)} 35 ${x(19)} 35 ${x(16)} 36`, '#fff0c8', 2.500, .9);
  }).join('') + P('M32 20C39 28 39 44 32 60C25 44 25 28 32 20Z', 'chitin') + P(arrowUp(32, 1, 8, 20), 'gold') + dot(32, 33, 2.500, '#ffe66a'),
  chitin: () => [34, 19, 4].map((y, i) => P(`M${10 - i * 2} ${y}C${20} ${y + 6} ${44} ${y + 6} ${54 + i * 2} ${y}L${50 + i} ${y + 18}L32 ${y + 27}L${14 - i} ${y + 18}Z`, i === 2 ? 'gold' : 'chitin')
    + H(`M${14 - i * 2} ${y + 4}C22 ${y + 8} 30 ${y + 8} 36 ${y + 7}`, 2, .7)).join('') + dot(32, 19, 4, '#3a1405'),
  muscle: () => P('M6 58C4 46 10 36 20 35C22 20 32 7 45 5C55 6 59 17 50 21C45 22 41 21 38 27C52 25 61 37 54 48C46 59 26 56 6 58Z', 'flesh')
    + L('M24 36C32 34 41 38 43 47M29 52C38 54 48 49 52 41M40 10C35 15 33 22 33 28', '#6a1d3e', 3) + H('M11 49C13 43 17 40 23 40M27 23C30 16 35 11 42 9', 2.500) + P(arrowUp(10, 25, 7, 18), 'iron'),
};

let painted = 0;

export function glyphSvg(name: string): string {
  const body = (ICONS[name] ?? ICONS.weapon)();
  // Ids are new every time: the same icon is often on screen twice, and the first copy may be taken away
  const prefix = `gl${++painted}-`;
  const defs = Object.entries(PAINTS).filter(([paint]) => body.includes(`#~${paint})`)).map(([paint, stops]) =>
    `<linearGradient id="${prefix}${paint}" x1="0" y1="0" x2=".55" y2="1">${stops.map((colour, i) => `<stop offset="${[0, .45, 1][i]}" style="stop-color:${colour}"/>`).join('')}</linearGradient>`).join('');
  return `<svg viewBox="0 0 64 64" aria-hidden="true"><defs>${defs}</defs>${body.split('#~').join(`#${prefix}`)}</svg>`;
}
