/// <reference types="vite/client" />
import { storedPlaysAlike } from './replay/CommandRecorder';
import '@fontsource/barlow/latin-400.css';
import '@fontsource/barlow/latin-500.css';
import '@fontsource/barlow/latin-600.css';
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import './ui/menu.css';
import { BUILD_ORDERS } from './training/buildOrders';
import './ui/ui.css';
import { getKeymap } from './input/Keymap';
import { createOptions } from './ui/OptionsPanel';
import { LEVEL_NAMES } from './observer/levels';
import { applyUiScale } from './ui/scale';
import { OPENINGS, stylesOf } from './data/aiPlans';
import type { Game } from './Game';
import { Difficulty, Faction } from './constants';
import type { TerrainTheme } from './map/layouts';
import type { MapType } from './map/MapData';
import { SCENARIOS } from './scenarios/scenarios';
import type { Scenario } from './scenarios/ScenarioTypes';
import { ACHIEVEMENTS, getUnlockedAchievements } from './stats/Achievements';
import { getScenarioBestScore } from './scenarios/ScenarioProgress';

const startScreen = document.getElementById('start-screen');
const watchReplayBtn = document.getElementById('watch-replay-btn') as HTMLButtonElement | null;
const container = document.getElementById('game-container');
const backdrop = document.querySelector<HTMLVideoElement>('#start-screen video.backdrop');
// The menu stands still until asked to move, and remembers the answer
const motion = document.getElementById('menu-motion') as HTMLInputElement | null;
const MOTION_KEY = 'swarm-menu-motion';
// A refused play leaves the still standing, which will do
const playBackdrop = (): void => void backdrop?.play().catch(() => undefined);
if (motion) {
  motion.checked = localStorage.getItem(MOTION_KEY) === '1';
  if (motion.checked) playBackdrop();
  motion.addEventListener('change', () => {
    localStorage.setItem(MOTION_KEY, motion.checked ? '1' : '0');
    // Loading again puts the sharp still back
    if (motion.checked) playBackdrop(); else backdrop?.load();
  });
}

if (!container) throw new Error('Missing #game-container element');

const savedReplay = localStorage.getItem('swarm_last_replay');
if (watchReplayBtn && savedReplay) {
  // Under other rules the same commands give another match
  const alike = storedPlaysAlike(savedReplay);
  watchReplayBtn.disabled = !alike;
  watchReplayBtn.querySelector('span')!.textContent = alike ? 'Play back your last saved match' : 'Your saved match is from an older version';
}

// ── Menu pages and toggles ──
const PAGES = ['main-menu', 'skirmish-panel', 'scenario-browser', 'achievements-panel', 'options-panel', 'observer-panel'] as const;
function showPage(page: (typeof PAGES)[number]): void {
  for (const id of PAGES) {
    const node = document.getElementById(id);
    if (node) node.hidden = id !== page;
  }
  startScreen?.classList.toggle('wide-page', page === 'skirmish-panel' || page === 'observer-panel' || page === 'scenario-browser' || page === 'options-panel');
  showWhetherMore();
}
/** The bar with the buttons tells when more of the page lies below it. */
function showWhetherMore(): void {
  const menu = document.querySelector<HTMLElement>('.menu');
  if (menu) startScreen?.classList.toggle('more-below', menu.scrollHeight - menu.clientHeight - menu.scrollTop > 6);
}
document.querySelector('.menu')?.addEventListener('scroll', showWhetherMore, { passive: true });
window.addEventListener('resize', showWhetherMore);
document.querySelectorAll('[data-back]').forEach((button) => button.addEventListener('click', () => showPage('main-menu')));
document.querySelectorAll('.choices').forEach((group) => group.addEventListener('click', (event) => {
  const picked = (event.target as HTMLElement).closest('button');
  if (picked) group.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === picked)));
}));
applyUiScale();
document.getElementById('options-slot')?.appendChild(createOptions(false));
document.getElementById('options-btn')?.addEventListener('click', () => showPage('options-panel'));

const LEVELS = ['Slow and passive, for learning the controls.', 'Expands and attacks at a steady pace.', 'Quick macro and active unit control.', 'Attacks from the start and controls every fight.'];
const describeLevel = (): void => {
  const level = Number(document.querySelector<HTMLElement>('#difficulty-cards [aria-pressed="true"]')?.dataset.value ?? 1);
  const hint = document.getElementById('difficulty-hint');
  if (hint) hint.textContent = LEVELS[level];
};
document.getElementById('difficulty-cards')?.addEventListener('click', describeLevel);
describeLevel();

// ── The computer's build ──
/** Fill a list with the armies that can follow an opening, and keep the choice if it is still among them. */
function listStyles(list: HTMLSelectElement, owner: Faction, opening: string): void {
  const before = list.value;
  list.replaceChildren(new Option('Random', ''), ...stylesOf(owner, opening).map(({ id, name }) => new Option(name, id)));
  list.value = before;
  if (list.selectedIndex < 0) list.value = '';
}
const enemyOpenings = document.getElementById('enemy-openings')!;
const enemyStyle = document.getElementById('enemy-style') as HTMLSelectElement;
const enemyOpening = (): string => enemyOpenings.querySelector<HTMLElement>('[aria-pressed="true"]')?.dataset.value ?? '';
const enemyRace = (): Faction => (document.getElementById('faction-zerg')?.getAttribute('aria-pressed') === 'true' ? Faction.Terran : Faction.Zerg);
function describeBuild(): void {
  listStyles(enemyStyle, enemyRace(), enemyOpening());
  document.getElementById('enemy-build-hint')!.textContent = OPENINGS.find(({ id }) => id === enemyOpening())?.note ?? 'A different draw every match, and you are not told which.';
}
/** Every race has its own builds, so a change of race starts again at Random. */
function listOpenings(): void {
  if (Number(enemyOpenings.dataset.race) === enemyRace()) return;
  enemyOpenings.dataset.race = String(enemyRace());
  enemyOpenings.replaceChildren(...[{ id: '', name: 'Random' }, ...OPENINGS.filter(({ owner }) => owner === enemyRace())].map(({ id, name }) => {
    const button = document.createElement('button');
    button.textContent = name;
    button.dataset.value = id;
    button.setAttribute('aria-pressed', String(id === ''));
    return button;
  }));
  document.getElementById('enemy-build-title')!.textContent = `Enemy build (${enemyRace() === Faction.Zerg ? 'Zerg' : 'Terran'})`;
  describeBuild();
}
enemyOpenings.addEventListener('click', describeBuild);
document.querySelector('.races')?.addEventListener('click', listOpenings);

// ── The build order that the coach goes through ──
const coachBuild = document.getElementById('coach-build') as HTMLSelectElement;
/** What was chosen for each race, so that looking at the other one loses nothing. */
const coachChoice: Partial<Record<Faction, string>> = {};
const playerRace = (): Faction.Terran | Faction.Zerg => (enemyRace() === Faction.Terran ? Faction.Zerg : Faction.Terran);
function listCoachBuilds(): void {
  const builds = BUILD_ORDERS.filter((order) => order.faction === playerRace());
  coachBuild.replaceChildren(...builds.map((order) => new Option(order.name, order.id)), new Option('Off', ''));
  coachBuild.value = coachChoice[playerRace()] ?? builds[0].id;
}
coachBuild.addEventListener('change', () => { coachChoice[playerRace()] = coachBuild.value; });
document.querySelector('.races')?.addEventListener('click', listCoachBuilds);
listCoachBuilds();
listOpenings();

// ── Map choice ──
const MAPS = [
  ['Verdant Shelf', 'Raised thirds, wide open middle'], ['Rust Canyon', 'Rock spine with three passes'], ['Shattered Strait', 'Two halves joined by bridges'],
  ['Ember Crossing', 'Short rush distance, lava lakes'], ['Iron Bastion', 'High-ground natural, key ramps'], ['Frostbite Hollow', 'Winding lanes for flanks'],
] as const;
const mapInput = document.getElementById('map-select') as HTMLInputElement | null;
const mapPreviews = MAPS.map(([name, note], i) => {
  const card = document.createElement('button');
  card.setAttribute('aria-pressed', String(i === 0));
  const preview = document.createElement('canvas');
  preview.width = preview.height = 256;
  const title = document.createElement('strong');
  title.textContent = name;
  const text = document.createElement('span');
  text.textContent = note;
  card.append(preview, title, text);
  card.addEventListener('click', () => { if (mapInput) mapInput.value = String(i); });
  document.getElementById('map-cards')?.appendChild(card);
  return preview;
});

/** Real terrain on the map cards, drawn once the engine is there. */
async function paintMapCards(): Promise<TerrainTheme[]> {
  await engine;
  const [{ generateMap, playerStart, enemyStart }, { paintTerrain }] = await Promise.all([import('./map/MapData'), import('./map/terrainImage')]);
  return mapPreviews.map((canvas, i) => {
    const map = generateMap(i as MapType);
    const theme = map.theme ?? 'verdant';
    const ctx = canvas.getContext('2d');
    if (!ctx) return theme;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(paintTerrain(map), 0, 0, canvas.width, canvas.height);
    const scale = canvas.width / map.cols;
    for (const [site, color] of [[playerStart(map), '#4dff6a'], [enemyStart(map), '#ff5140']] as const) {
      ctx.beginPath();
      ctx.arc((site.col + 0.5) * scale, (site.row + 0.5) * scale, 8, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fill();
    }
    return theme;
  });
}

// The menu shows at once; the engine arrives while the player picks a map
const engine = import('./Game');
engine.catch(() => { /* reported by launch() */ });
const mapsPainted = paintMapCards();
mapsPainted.catch(() => { /* the cards still work without a picture */ });
// Then the models, in the gaps, so that a match usually starts at once
void mapsPainted.then(async (themes) => {
  const { prebuildModels } = await import('./render3d/entityModels');
  // Only the chosen map's scenery is built
  const choose = (map: number): void => { void prebuildModels(themes[map] ?? 'verdant'); };
  document.getElementById('map-cards')?.addEventListener('click', () => choose(Number(mapInput?.value ?? 0)));
  document.getElementById('observe-maps')?.addEventListener('click', () => choose(picked('observe-maps')));
  choose(Number(mapInput?.value ?? 0));
}).catch(() => { /* reported by launch() */ });

/** Build the models behind a progress bar, then hand over to the match. */
async function launch(title: string, tips: readonly string[], configure: (game: Game) => void): Promise<void> {
  if (startScreen) startScreen.style.display = 'none';
  // Nobody sees it any more, and decoding would cost the match frames
  backdrop?.pause();
  const screen = document.getElementById('loading-screen');
  const bar = document.getElementById('loading-bar');
  const heading = document.getElementById('loading-title');
  if (heading) heading.textContent = title;
  const tip = document.getElementById('loading-tip');
  if (tip) tip.textContent = tips[Math.floor(Math.random() * tips.length)] ?? '';
  if (screen) screen.style.display = 'flex';
  try {
    const { Game } = await engine;
    const game = new Game();
    configure(game);
    game.onLoadProgress = (fraction) => { if (bar) bar.style.width = `${Math.round(fraction * 100)}%`; };
    await game.init(container!);
    if (import.meta.env.DEV) Object.assign(window, { game });
    screen?.classList.add('done');
    setTimeout(() => { if (screen) screen.style.display = 'none'; }, 600);
  } catch (err) {
    console.error('Failed to start the match:', err);
    const message = document.getElementById('loading-message');
    if (message) message.textContent = `Could not start: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/** Loading screen hints, with the keys of the player's own layout. */
function tips(): string[] {
  const key = (id: string): string => getKeymap().label(id);
  const pair = (a: string, b: string, text: string): string[] => (key(a) && key(b) ? [text] : []);
  return [
    ...pair('camerasave0', 'cameraview0', `${key('camerasave0')} saves the view, ${key('cameraview0')} returns to it.`),
    ...pair('controlgroupassign1', 'controlgrouprecall1', `${key('controlgroupassign1')} sets a control group. Tap ${key('controlgrouprecall1')} twice to jump there.`),
    ...pair('idleworker', 'armyselect', `${key('idleworker')} finds your next idle worker, ${key('armyselect')} selects the army.`),
    'Hold Shift to queue orders: build, then go back to mining.', 'Rally your town hall to a mineral patch and new workers start on their own.',
  ];
}

function startGame(): void {
  void launch(MAPS[Number(mapInput?.value ?? 0)]?.[0] ?? 'Swarm Command', tips(), configureMatch);
}

function configureMatch(game: Game): void {
  const activeDiffCard = document.querySelector<HTMLElement>('#difficulty-cards [aria-pressed="true"]');
  const diffValue = activeDiffCard ? parseInt(activeDiffCard.dataset.value || '1', 10) : Difficulty.Normal;
  game.setDifficulty(diffValue as Difficulty);

  const mapSelect = document.getElementById('map-select') as HTMLSelectElement | null;
  const mapValue = mapSelect ? parseInt(mapSelect.value, 10) : 0;
  game.setMapType(mapValue as MapType);

  const mineralsSelect = document.getElementById('starting-minerals') as HTMLSelectElement | null;
  if (mineralsSelect) {
    game.setStartingMinerals(parseInt(mineralsSelect.value, 10));
  }

  const fogSelect = document.getElementById('fog-enabled') as HTMLSelectElement | null;
  if (fogSelect) {
    game.setFogEnabled(fogSelect.value === '1');
  }

  const speedSelect = document.getElementById('game-speed') as HTMLSelectElement | null;
  if (speedSelect) {
    game.setGameSpeedIndex(parseInt(speedSelect.value, 10));
  }

  const survivalSelect = document.getElementById('survival-mode') as HTMLSelectElement | null;
  if (survivalSelect) {
    game.setSurvivalMode(survivalSelect.value === '1');
  }

  const turboSelect = document.getElementById('turbo-mode') as HTMLSelectElement | null;
  if (turboSelect) {
    game.setTurboMode(turboSelect.value === '1');
  }

  const winConditionSelect = document.getElementById('win-condition') as HTMLSelectElement | null;
  if (winConditionSelect) {
    game.setWinCondition(winConditionSelect.value);
  }

  game.setCoachBuild(coachBuild.value);
  const zerg = document.getElementById('faction-zerg')?.getAttribute('aria-pressed') === 'true';
  game.setEnemyPlan(`${enemyOpening()}/${enemyStyle.value}`);
  game.setPlayerFaction(zerg ? Faction.Zerg : Faction.Terran);
}

// ── AI against AI ──
const picked = (id: string): number => Number(document.querySelector<HTMLElement>(`#${id} [aria-pressed="true"]`)?.dataset.value ?? 0);
for (const id of ['observe-terran', 'observe-zerg']) {
  LEVEL_NAMES.forEach((level, value) => {
    const button = document.createElement('button');
    button.textContent = level;
    button.dataset.value = String(value);
    button.setAttribute('aria-pressed', String(value === Difficulty.Hard));
    document.getElementById(id)?.appendChild(button);
  });
}
const observedPlan = (side: string): (() => string) => {
  const owner = side === 'zerg' ? Faction.Zerg : Faction.Terran;
  const opening = document.getElementById(`observe-${side}-opening`) as HTMLSelectElement;
  const style = document.getElementById(`observe-${side}-style`) as HTMLSelectElement;
  opening.replaceChildren(new Option('Random', ''), ...OPENINGS.filter((one) => one.owner === owner).map(({ id, name }) => new Option(name, id)));
  opening.addEventListener('change', () => listStyles(style, owner, opening.value));
  listStyles(style, owner, '');
  return () => `${opening.value}/${style.value}`;
};
const observedPlans = { terran: observedPlan('terran'), zerg: observedPlan('zerg') };
document.getElementById('observe-btn')?.addEventListener('click', () => {
  const field = document.getElementById('observe-number') as HTMLInputElement;
  field.value ||= String(1 + Math.floor(Math.random() * 99999));
  // The same pictures as on the match page
  const maps = document.getElementById('observe-maps')!;
  if (maps.childElementCount === 0) {
    mapPreviews.forEach((preview, i) => {
      const card = preview.parentElement!.cloneNode(true) as HTMLElement;
      card.dataset.value = String(i);
      card.setAttribute('aria-pressed', String(i === 0));
      maps.appendChild(card);
    });
    void mapsPainted.then(() => maps.querySelectorAll('canvas').forEach((copy, i) => copy.getContext('2d')?.drawImage(mapPreviews[i], 0, 0)));
  }
  showPage('observer-panel');
});
document.getElementById('observe-start-btn')?.addEventListener('click', () => {
  const map = picked('observe-maps');
  const number = Math.max(1, Math.min(999999999, Math.floor(Number((document.getElementById('observe-number') as HTMLInputElement).value)) || 1));
  const mapName = MAPS[map]?.[0] ?? 'Custom map';
  void launch(`${mapName}: Terran vs Zerg`, tips(), (game) => {
    game.setMapType(map as MapType);
    game.setObserver({ terran: picked('observe-terran'), zerg: picked('observe-zerg'), home: picked('observe-home') === Faction.Zerg ? Faction.Zerg : Faction.Terran, number, mapName, terranPlan: observedPlans.terran(), zergPlan: observedPlans.zerg() });
  });
});

function watchReplay(): void {
  const json = localStorage.getItem('swarm_last_replay');
  if (!json) return;
  void launch('Replay', tips(), (game) => game.prepareReplay(json));
}

document.getElementById('play-btn')?.addEventListener('click', startGame);
watchReplayBtn?.addEventListener('click', watchReplay);
document.getElementById('skirmish-btn')?.addEventListener('click', () => showPage('skirmish-panel'));
document.getElementById('practice-btn')?.addEventListener('click', () => showPage('scenario-browser'));

// ── Scenario browser ──
const lastPlayedId = sessionStorage.getItem('last-played-scenario');
const scenarioList = document.getElementById('scenario-list');
for (const scenario of SCENARIOS) {
  const card = document.createElement('button');
  card.className = scenario.id === lastPlayedId ? 'scenario last' : 'scenario';
  if (scenario.setup.playerFaction === Faction.Zerg) card.classList.add('zerg');
  const best = getScenarioBestScore(scenario.id);
  const race = scenario.setup.playerFaction === Faction.Terran ? 'Terran' : 'Zerg';
  const level = ['Easy', 'Medium', 'Hard'][scenario.difficulty - 1] ?? 'Hard';
  card.innerHTML = `${best ? `<span class="grade">${best.grade}</span>` : ''}<strong>${scenario.title}</strong><span>${scenario.description}</span><em>${race}, ${level.toLowerCase()}. ${scenario.sc2Concept}.</em>`;
  card.addEventListener('click', () => startScenario(scenario));
  scenarioList?.appendChild(card);
}

function startScenario(scenario: Scenario): void {
  sessionStorage.setItem('last-played-scenario', scenario.id);
  void launch(scenario.title, scenario.tips, (game) => {
    game.setPlayerFaction(scenario.setup.playerFaction === Faction.Terran ? Faction.Terran : Faction.Zerg);
    game.setMapType(scenario.setup.mapType);
    game.setScenario(scenario);
  });
}

// ── Auto-start from sessionStorage (retry / back-to-scenarios) ──
const retryId = sessionStorage.getItem('retry-scenario');
if (retryId) {
  sessionStorage.removeItem('retry-scenario');
  const scenario = SCENARIOS.find(s => s.id === retryId);
  if (scenario) {
    startScenario(scenario);
  }
} else if (sessionStorage.getItem('show-scenarios')) {
  sessionStorage.removeItem('show-scenarios');
  showPage('scenario-browser');
}

// ── Achievements ──
const unlocked = getUnlockedAchievements();
const counter = document.getElementById('achievements-counter');
if (counter) {
  counter.textContent = `Achievements ${unlocked.length} of ${ACHIEVEMENTS.length}`;
  counter.addEventListener('click', () => showPage('achievements-panel'));
}
for (const achievement of ACHIEVEMENTS) {
  const card = document.createElement('div');
  card.className = unlocked.includes(achievement.id) ? 'scenario last' : 'scenario locked';
  card.innerHTML = `<strong>${achievement.title}</strong>${achievement.description}`;
  document.getElementById('achievements-list')?.appendChild(card);
}
