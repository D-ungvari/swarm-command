import { BuildingType } from '../constants';
import { buildingType } from '../ecs/components';
import { type World, hasComponents } from '../ecs/world';
import {
  POSITION, HEALTH, BUILDING,
  faction, hpCurrent,
} from '../ecs/components';
import { Faction, activePlayerFaction } from '../constants';
import type { GameStatsSnapshot } from '../stats/GameStats';
import '../ui/gameover.css';

/**
 * HTML overlay for victory/defeat screen.
 */
export class GameOverRenderer {
  private overlay: HTMLDivElement;
  private titleEl: HTMLDivElement;
  private subtitleEl: HTMLDivElement;
  private statsEl: HTMLDivElement;
  private playAgainBtn: HTMLButtonElement;
  private saveReplayBtn: HTMLButtonElement;
  private shown = false;
  won = false;

  constructor(container: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.id = 'game-over';
    this.overlay.className = 'layer';
    const box = document.createElement('div');
    box.className = 'over-box';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 'over-title';
    this.subtitleEl = document.createElement('div');
    this.subtitleEl.className = 'over-subtitle';
    this.statsEl = document.createElement('div');
    this.statsEl.className = 'over-stats plate';
    this.playAgainBtn = document.createElement('button');
    this.playAgainBtn.id = 'play-again-btn';
    this.playAgainBtn.className = 'btn main';
    this.playAgainBtn.textContent = 'Back to menu';
    this.playAgainBtn.addEventListener('click', () => { window.location.reload(); });
    this.saveReplayBtn = document.createElement('button');
    this.saveReplayBtn.id = 'save-replay-btn';
    this.saveReplayBtn.className = 'btn';
    this.saveReplayBtn.style.display = 'none';
    const buttons = document.createElement('div');
    buttons.className = 'over-buttons';
    buttons.append(this.playAgainBtn, this.saveReplayBtn);

    box.append(this.titleEl, this.subtitleEl, this.statsEl, buttons);
    this.overlay.appendChild(box);
    container.appendChild(this.overlay);
  }

  get isShown(): boolean {
    return this.shown;
  }

  update(world: World, gameTime: number, winCondition: string = 'destroy', totalResourcesGathered: number = 0, enemyConceded = false): void {
    if (this.shown) return;
    if (gameTime < 2) return; // bases are still being set up
    if (enemyConceded) { this.show(true, 'Your opponent left the match: \u201cgg\u201d'); return; }

    const enemyFaction = activePlayerFaction === Faction.Zerg ? Faction.Terran : Faction.Zerg;
    let playerHasBuildings = false;
    let enemyBuildingCount = 0;

    for (let eid = 1; eid < world.nextEid; eid++) {
      if (hpCurrent[eid] <= 0 || buildingType[eid] === BuildingType.CreepTumor) continue;

      // As in SC2, a player is out once every structure is gone
      if (hasComponents(world, eid, BUILDING) && faction[eid] === activePlayerFaction) playerHasBuildings = true;

      // Count enemy buildings with hp > 0
      if (hasComponents(world, eid, POSITION | HEALTH | BUILDING) &&
          faction[eid] === enemyFaction) {
        enemyBuildingCount++;
      }
    }

    if (!playerHasBuildings) {
      this.show(false, 'All your structures were destroyed.');
      return;
    }

    // Check win condition
    if (winCondition === 'timed') {
      if (gameTime >= 600) {
        this.show(true, 'You held out for 10 minutes.');
      }
    } else if (winCondition === 'economy') {
      if (totalResourcesGathered >= 5000) {
        this.show(true, 'You gathered 5000 resources.');
      }
    } else {
      if (enemyBuildingCount === 0) {
        this.show(true, 'Every enemy structure is down.');
      }
    }
  }

  /** End of a match between two computer players. */
  announce(title: string, reason: string, html: string): void {
    this.show(true, reason);
    this.titleEl.textContent = title;
    this.statsEl.innerHTML = html;
  }

  setStats(stats: GameStatsSnapshot, macroHtml = '', enemyBuild = '', answer = ''): void {
    const totalSec = Math.floor(stats.duration);
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    const duration = `${min}:${sec < 10 ? '0' : ''}${sec}`;

    const rows: Array<[string, string | number]> = [
      ['Match length', duration],
      ['Units produced', stats.unitsProduced],
      ['Units killed / lost', `${stats.unitsKilled} / ${stats.unitsLost}`],
      ['Structures destroyed / lost', `${stats.structuresRazed} / ${stats.structuresLost}`],
      ['Resources gathered', Math.floor(stats.resourcesGathered)],
      ['Damage dealt / taken', `${Math.floor(stats.damageDealt)} / ${Math.floor(stats.damageTaken)}`],
      ['Actions per minute', stats.apm],
    ];
    if (enemyBuild) rows.push(['Enemy build', enemyBuild]);
    const summary = rows.map(([label, value]) => `<div class="over-row"><span>${label}</span><b>${value}</b></div>`).join('');
    const advice = answer ? `<p class="over-answer"><b>Next time</b> ${answer}</p>` : '';
    this.statsEl.innerHTML = `<div><h3>Match</h3>${summary}${advice}</div>${macroHtml ? `<div><h3>Macro and control</h3>${macroHtml}</div>` : ''}`;
  }

  /** Called by Game when a game ends — stores replay JSON and wires Save button. */
  setReplay(replayJson: string, frameCount: number): void {
    this.saveReplayBtn.style.display = '';
    this.saveReplayBtn.textContent = 'Save replay';
    this.saveReplayBtn.onclick = () => {
      try {
        localStorage.setItem('swarm_last_replay', replayJson);
        this.saveReplayBtn.textContent = `Replay saved (${frameCount} commands)`;
      } catch {
        this.saveReplayBtn.textContent = 'Could not save the replay';
      }
    };
  }

  private show(won: boolean, reason: string): void {
    this.shown = true;
    this.won = won;
    this.titleEl.textContent = won ? 'Victory' : 'Defeat';
    this.subtitleEl.textContent = reason;
    this.overlay.className = won ? 'layer shown won' : 'layer shown lost';
  }
}
