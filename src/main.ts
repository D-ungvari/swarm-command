/// <reference types="vite/client" />
import './ui/menu.css';
import type { Game } from './Game';
import { getQualitySetting, setQualitySetting, type QualitySetting } from './render3d/quality';
import { getHotkeyLayout, setHotkeyLayout, type HotkeyLayout } from './input/hotkeyLayout';
import { Difficulty, Faction } from './constants';
import type { MapType } from './map/MapData';
import { SCENARIOS } from './scenarios/scenarios';
import type { Scenario } from './scenarios/ScenarioTypes';
import { ACHIEVEMENTS, getUnlockedAchievements } from './stats/Achievements';
import { getScenarioBestScore } from './scenarios/ScenarioProgress';

const startScreen = document.getElementById('start-screen');
const watchReplayBtn = document.getElementById('watch-replay-btn') as HTMLButtonElement | null;
const container = document.getElementById('game-container');

if (!container) throw new Error('Missing #game-container element');

const savedReplay = localStorage.getItem('swarm_last_replay');
if (watchReplayBtn && savedReplay) {
  watchReplayBtn.disabled = false;
  watchReplayBtn.querySelector('span')!.textContent = 'Play back your last saved match';
}

// ── Menu pages and toggles ──
const PAGES = ['main-menu', 'skirmish-panel', 'scenario-browser', 'achievements-panel'] as const;
function showPage(page: (typeof PAGES)[number]): void {
  for (const id of PAGES) {
    const node = document.getElementById(id);
    if (node) node.hidden = id !== page;
  }
}
document.querySelectorAll('[data-back]').forEach((button) => button.addEventListener('click', () => showPage('main-menu')));
document.querySelectorAll('.choices').forEach((group) => group.addEventListener('click', (event) => {
  const picked = (event.target as HTMLElement).closest('button');
  if (picked) group.querySelectorAll('button').forEach((button) => button.setAttribute('aria-pressed', String(button === picked)));
}));
const qualitySelect = document.getElementById('quality-select') as HTMLSelectElement | null;
if (qualitySelect) {
  qualitySelect.value = getQualitySetting();
  qualitySelect.addEventListener('change', () => setQualitySetting(qualitySelect.value as QualitySetting));
}

const hotkeySelect = document.getElementById('hotkey-select') as HTMLSelectElement | null;
if (hotkeySelect) {
  hotkeySelect.value = getHotkeyLayout();
  hotkeySelect.addEventListener('change', () => setHotkeyLayout(hotkeySelect.value as HotkeyLayout));
}

// The menu shows at once; the engine arrives while the player picks a map
const engine = import('./Game');
engine.catch(() => { /* reported by launch() */ });

/** Build the models behind a progress bar, then hand over to the match. */
async function launch(configure: (game: Game) => void): Promise<void> {
  if (startScreen) startScreen.style.display = 'none';
  const screen = document.getElementById('loading-screen');
  const bar = document.getElementById('loading-bar');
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

function startGame(): void {
  void launch(configureMatch);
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

  game.setCoachEnabled((document.getElementById('coach-enabled') as HTMLSelectElement | null)?.value !== '0');
  const zerg = document.getElementById('faction-zerg')?.getAttribute('aria-pressed') === 'true';
  game.setPlayerFaction(zerg ? Faction.Zerg : Faction.Terran);
}

function watchReplay(): void {
  const json = localStorage.getItem('swarm_last_replay');
  if (!json) return;
  void launch((game) => game.prepareReplay(json));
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
  const best = getScenarioBestScore(scenario.id);
  const race = scenario.setup.playerFaction === Faction.Terran ? 'Terran' : 'Zerg';
  const level = ['Easy', 'Medium', 'Hard'][scenario.difficulty - 1] ?? 'Hard';
  card.innerHTML = `${best ? `<span class="grade">${best.grade}</span>` : ''}<strong>${scenario.title}</strong>${scenario.description}<br><em>${race}, ${level.toLowerCase()}. Skill: ${scenario.sc2Concept}.</em>`;
  card.addEventListener('click', () => startScenario(scenario));
  scenarioList?.appendChild(card);
}

function startScenario(scenario: Scenario): void {
  sessionStorage.setItem('last-played-scenario', scenario.id);
  void launch((game) => {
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
