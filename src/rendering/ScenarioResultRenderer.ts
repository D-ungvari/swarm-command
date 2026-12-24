import type { ScenarioGrade } from '../scenarios/ScenarioTypes';
import { gradeFromScore } from '../scenarios/ScenarioTypes';
import { isCampaignMission, saveCampaignProgress } from '../scenarios/campaign';
import '../ui/gameover.css';
import { saveScenarioScore, getScenarioBestScore } from '../scenarios/ScenarioProgress';

export class ScenarioResultRenderer {
  private overlay: HTMLDivElement;
  private visible = false;

  constructor(container: HTMLElement) {
    this.overlay = document.createElement('div');
    this.overlay.id = 'scenario-result';
    this.overlay.className = 'layer';
    container.appendChild(this.overlay);
  }

  show(result: {
    scenarioId: string;
    scenarioTitle: string;
    won: boolean;
    score: number;
    maxScore: number;
    timeElapsed: number;
    unitsLost: number;
    tips: string[];
    objectiveType?: string;
    totalPlayerUnits?: number;
    /** Replaces the line about time and losses. */
    detail?: string;
  }): void {
    this.visible = true;

    // Save campaign progress on win
    if (result.won && isCampaignMission(result.scenarioId)) {
      saveCampaignProgress(result.scenarioId);
    }
    const grade = gradeFromScore(result.score, result.maxScore);
    const gradeColor = this.getGradeColor(grade);
    const timeStr = `${Math.floor(result.timeElapsed)}s`;

    // Save score and check for new best
    const prevBest = getScenarioBestScore(result.scenarioId);
    const isNewBest = saveScenarioScore(result.scenarioId, result.score, result.maxScore, grade);
    const best = isNewBest && result.won ? 'New best' : prevBest ? `Best so far: ${prevBest.grade}` : '';
    const showTips = grade === 'C' || grade === 'D' || grade === 'F';
    const detail = result.detail ?? this.getScoreContext(result.objectiveType, result.score, result.unitsLost, result.totalPlayerUnits ?? 0, timeStr);
    this.overlay.innerHTML = `<div class="drill-card plate">
      <div class="grade" style="color:${gradeColor}">${grade}</div>
      <h2>${result.scenarioTitle}</h2>
      <div class="outcome ${result.won ? 'coach-good' : 'coach-bad'}">${result.won ? 'Objective complete' : 'Objective failed'}${best ? `. ${best}` : ''}</div>
      <div class="detail">${detail}</div>
      ${showTips ? `<ul class="tips">${result.tips.map((tip) => `<li>${tip}</li>`).join('')}</ul>` : ''}
      <div class="over-buttons"><button class="btn main" id="scenario-retry">Try again</button><button class="btn" id="scenario-menu">Back to drills</button></div>
    </div>`;
    this.overlay.classList.add('shown');

    document.getElementById('scenario-retry')?.addEventListener('click', () => {
      // Store scenario ID so it auto-starts after reload
      sessionStorage.setItem('retry-scenario', result.scenarioId);
      window.location.reload();
    });
    document.getElementById('scenario-menu')?.addEventListener('click', () => {
      // Navigate back to scenario browser
      sessionStorage.setItem('show-scenarios', '1');
      window.location.reload();
    });
  }

  get isVisible(): boolean { return this.visible; }

  private getScoreContext(objType: string | undefined, score: number, unitsLost: number, totalUnits: number, timeStr: string): string {
    const preserved = totalUnits - unitsLost;
    switch (objType) {
      case 'survive':
        return `Time: ${timeStr} · Units preserved: ${preserved}/${totalUnits} · Score: ${score}%`;
      case 'kill_without_losing':
        return `Units preserved: ${preserved}/${totalUnits} · Time: ${timeStr} · Score: ${score}%`;
      case 'kill_all':
      case 'time_attack':
        return `Time: ${timeStr} · Units lost: ${unitsLost} · Time bonus: ${score}%`;
      default:
        return `Score: ${score}/100 · Time: ${timeStr} · Units lost: ${unitsLost}`;
    }
  }

  private getGradeColor(grade: ScenarioGrade): string {
    switch (grade) {
      case 'S': return '#ffdd00';
      case 'A': return '#44ff88';
      case 'B': return '#44aaff';
      case 'C': return '#ffaa44';
      case 'D': return '#ff6644';
      case 'F': return '#ff2222';
    }
  }
}
