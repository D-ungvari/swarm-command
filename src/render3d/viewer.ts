/**
 * Development page that shows models, how they move and how they fight. `tools/model-shot.mjs` and `tools/film-strip.mjs` take
 * pictures of it. URL parameters:
 *   model   unit:<id> | structure:<id> | prop:<name>, or several at true relative size under the game
 *           camera: sheet:unit:1,2,3;structure:22;prop:egg
 *   lineup  unit:2,unit:3,...: side by side at true relative size, close up and as in the game
 *   strip   film strip of one cycle of a pose; attacks have one frame exactly at contact and a dummy where the target's body begins
 *   duel    unit:11,unit:2: two units fight by the real rules with the real effects; see viewer/duel.ts
 *   spell   yamato,emp,... or all: spells by the real rules at the size of the game, one row each; tools/spell-sheet.mjs, viewer/spell.ts
 *   clip    unit:2*8,unit:11*16: two armies attack each other; tools/film-clip.mjs makes a video of it, see viewer/clip.ts
 *   battle  bio | mech: 60 against 60 with their spells at the camera of the game, photographed by tools/battle-shot.mjs; see viewer/battle.ts
 *   match   0:21: a computer match, photographed at chosen moments by tools/match-shot.mjs; see viewer/match.ts
 *   tour    0: a map at the start of a match, photographed by tools/world-tour.mjs; see viewer/tour.ts
 *   frames  number of pictures in a strip or duel (default 10)
 *   poses   comma list of idle, walk, turn, first (attack that opens a fight), attack (one that follows another), contact, alt,
 *           altwalk, altattack, altcontact, work, cargo, death, build, busy, open, scan (default idle). Timing and speed are the unit's own.
 *           attack@0.2 is 0.2 s after its start, attack40 is 40 % of its cycle.
 *   t       seconds, frozen when given
 *   view    front (default) | back | left | right (default of strips) | top | under, or a yaw in degrees; the upper row
 *   zoom    magnifies the upper row, e.g. 3
 *   at      x,y,z in tiles that the zoomed view looks at; default the middle of the model
 *   speed   tiles per second instead of the unit's own, e.g. half speed or with an upgrade
 *   target  radius of the dummy in an attack strip (default 0.375, a Marine)
 *   lod     full (default) | medium (what most players see) | light
 *   shading 2 (default) | 1 | 0, the look of the high, medium and low quality settings
 *   theme   light of a map: verdant, canyon, strait, ember, bastion, frost
 *   measure 0 skips the measurements of feet and reach
 * The lower row is the game camera; the small copy (in its corner, or below it in a strip) is the size on a 1080p screen.
 */
async function open(): Promise<void> {
  const params = new URLSearchParams(location.search);
  if (params.has('spell')) await import('./viewer/spell');
  else if (params.has('duel')) await import('./viewer/duel');
  else if (params.has('clip')) await import('./viewer/clip');
  else if (params.has('battle')) await import('./viewer/battle');
  else if (params.has('tour')) await import('./viewer/tour');
  else if (params.has('match')) await import('./viewer/match');
  else await import('./viewer/models');
}

open().catch((error: unknown) => {
  document.getElementById('info')!.textContent = String(error);
  console.error(error);
  // Lets the picture tools stop waiting
  (window as unknown as { viewerReady: boolean }).viewerReady = true;
});

export {};
