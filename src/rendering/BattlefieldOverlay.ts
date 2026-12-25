import { Faction, TILE_SIZE, UnitType, BuildingType } from '../constants';
import {
  BUILDING, buildProgress, buildState, burrowed, cargoCapacity, cargoCount, cloaked, energy, faction, hpCurrent, hpMax, isAir, prodProgress,
  prodTimeTotal, prodUnitType, RESOURCE, selected, unitType, upgradeProgress, upgradeTimeTotal, upgradingTo, veterancyLevel, buildingType,
} from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { InputState } from '../input/InputManager';
import type { WorldView } from '../render3d/WorldView';
import { DAMAGE_EVENT_LIFETIME, damageEvents } from '../systems/CombatSystem';
import { memories } from '../systems/Memory';
import { crews } from '../systems/Saturation';

const CASTERS = new Set<number>([
  UnitType.Ghost, UnitType.Medivac, UnitType.Raven, UnitType.Queen, UnitType.Infestor, UnitType.Viper, UnitType.Battlecruiser, UnitType.Banshee,
]);
const UNDER_CONSTRUCTION = 1;

export type HealthBarMode = 'always' | 'damaged' | 'selected';

/** Health bars, floating numbers and the selection box, drawn on a flat canvas above the 3D view. */
export class BattlefieldOverlay {
  readonly canvas = document.createElement('canvas');
  healthBars: HealthBarMode = 'damaged';
  /** A spectator reads the harvester counts of every side. */
  allCrews = false;
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private readonly at = { x: 0, y: 0, scale: 1 };

  constructor(container: HTMLElement) {
    this.canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
  }

  resize(width: number, height: number): void {
    const ratio = Math.min(2, devicePixelRatio || 1);
    this.width = width;
    this.height = height;
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  render(world: World, view: WorldView, input: InputState, time: number, hovered: number, playerFaction: Faction): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.width, this.height);
    const { entities, camera } = view;
    for (let n = 1; n < world.nextEid + memories.length; n++) {
      const eid = n < world.nextEid ? n : memories[n - world.nextEid];
      if (entities.drawn[eid] !== 1 || hpCurrent[eid] <= 0) continue;
      if (hasComponents(world, eid, RESOURCE) && !hasComponents(world, eid, BUILDING)) continue;
      const owner = faction[eid];
      if (owner === Faction.None && selected[eid] !== 1 && hovered !== eid) continue;
      const structure = hasComponents(world, eid, BUILDING);
      const health = hpMax[eid] > 0 ? Math.min(1, hpCurrent[eid] / hpMax[eid]) : 1;
      const damaged = health < 0.999 && !(structure && buildState[eid] === UNDER_CONSTRUCTION);
      const wanted = input.altHeld || this.healthBars === 'always' || selected[eid] === 1 || hovered === eid || (this.healthBars === 'damaged' && damaged);
      if (!wanted) continue;
      if (!camera.project(entities.x[eid], entities.y[eid] + entities.height[eid] * (isAir[eid] === 1 ? 0.5 : 1) + 0.18, entities.z[eid], this.at)) continue;
      if (this.at.x < -80 || this.at.x > this.width + 80 || this.at.y < -40 || this.at.y > this.height + 40) continue;
      this.bars(eid, structure, health, owner === playerFaction);
    }
    this.harvesters(world, view, this.allCrews ? null : playerFaction);
    this.damageNumbers(view, time);
    this.selectionBox(input);
  }

  private harvesters(world: World, view: WorldView, owner: Faction | null): void {
    const { ctx, at } = this;
    const { entities, camera } = view;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    for (const { eid, workers, ideal } of crews(world, owner)) {
      if (entities.drawn[eid] !== 1 || !camera.project(entities.x[eid], entities.y[eid] + entities.height[eid] + 0.18, entities.z[eid], at)) continue;
      // Above the health and progress bars
      const x = Math.round(at.x);
      const y = Math.round(at.y) - 12;
      const text = `${workers}/${ideal}`;
      ctx.strokeText(text, x, y);
      ctx.fillStyle = workers > ideal ? '#ff5340' : '#ffffff';
      ctx.fillText(text, x, y);
    }
  }

  private bars(eid: number, structure: boolean, health: number, own: boolean): void {
    const { ctx, at } = this;
    const max = hpMax[eid];
    const width = Math.round(structure ? Math.min(110, 46 + max / 26) : Math.max(26, Math.min(76, 20 + Math.sqrt(max) * 1.9)) * Math.max(0.8, Math.min(1.35, at.scale / 38)));
    const height = structure ? 6 : 5;
    const x = Math.round(at.x - width / 2);
    let y = Math.round(at.y) - height;
    // Segments show roughly how many hits are left, as on a real unit bar
    const segments = Math.max(3, Math.min(structure ? 12 : 10, Math.round(max / (structure ? 150 : 22))));
    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.fillRect(x - 1, y - 1, width + 2, height + 2);
    const color = health > 0.6 ? ['#8dff5a', '#2fb51e'] : health > 0.3 ? ['#ffe05a', '#c98a0c'] : ['#ff7a5a', '#c41f12'];
    ctx.fillStyle = color[1];
    ctx.fillRect(x, y, Math.max(1, Math.round(width * health)), height);
    ctx.fillStyle = color[0];
    ctx.fillRect(x, y, Math.max(1, Math.round(width * health)), 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    for (let i = 1; i < segments; i++) ctx.fillRect(x + Math.round((width * i) / segments), y, 1, height);
    const strip = (fraction: number, light: string, dark: string): void => {
      y += height + 2;
      ctx.fillStyle = 'rgba(0,0,0,0.78)';
      ctx.fillRect(x - 1, y - 1, width + 2, 5);
      ctx.fillStyle = dark;
      ctx.fillRect(x, y, Math.round(width * Math.max(0, Math.min(1, fraction))), 3);
      ctx.fillStyle = light;
      ctx.fillRect(x, y, Math.round(width * Math.max(0, Math.min(1, fraction))), 1);
    };
    if (structure && buildState[eid] === UNDER_CONSTRUCTION) strip(buildProgress[eid], '#ffe9a8', '#d69a28');
    else if (own && prodUnitType[eid] > 0 && prodTimeTotal[eid] > 0) strip(1 - prodProgress[eid] / prodTimeTotal[eid], '#cfe9ff', '#4b9be0');
    else if (own && upgradingTo[eid] > 0 && upgradeTimeTotal[eid] > 0) strip(1 - upgradeProgress[eid] / upgradeTimeTotal[eid], '#cfe9ff', '#4b9be0');
    if (structure ? own && buildingType[eid] === BuildingType.OrbitalCommand : CASTERS.has(unitType[eid])) strip(energy[eid] / 200, '#e9c2ff', '#9a45d8');
    if (cargoCapacity[eid] > 0 && cargoCount[eid] > 0) {
      const slots = cargoCapacity[eid];
      const w = width / slots;
      y += height + 1;
      for (let i = 0; i < slots; i++) {
        ctx.fillStyle = i < cargoCount[eid] ? '#ffffff' : 'rgba(0,0,0,0.6)';
        ctx.fillRect(Math.round(x + i * w), y, Math.max(2, Math.round(w) - 1), 3);
      }
    }
    if (veterancyLevel[eid] > 0) {
      ctx.fillStyle = '#ffd54a';
      for (let i = 0; i < veterancyLevel[eid]; i++) {
        const cx = x + width + 5 + i * 6;
        ctx.beginPath();
        ctx.moveTo(cx, Math.round(at.y) - height - 1);
        ctx.lineTo(cx + 3, Math.round(at.y) - 1);
        ctx.lineTo(cx - 3, Math.round(at.y) - 1);
        ctx.fill();
      }
    }
    if ((cloaked[eid] === 1 || burrowed[eid] === 1) && own) {
      ctx.fillStyle = 'rgba(150,210,255,0.9)';
      ctx.beginPath();
      ctx.arc(x - 5, Math.round(at.y) - height / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private damageNumbers(view: WorldView, time: number): void {
    const { ctx, at } = this;
    ctx.textAlign = 'center';
    ctx.font = '600 13px Barlow, "Segoe UI", sans-serif';
    for (const event of damageEvents) {
      // Only misses are worth a label: numbers over every hit bury the battle
      if (!event.isMiss) continue;
      const age = (time - event.time) / DAMAGE_EVENT_LIFETIME;
      if (age < 0 || age > 1) continue;
      const tx = event.x / TILE_SIZE;
      const tz = event.y / TILE_SIZE;
      if (!view.camera.project(tx, view.terrain.field.heightAt(tx, tz) + 1.1 + age * 0.7, tz, at)) continue;
      ctx.fillStyle = `rgba(225,232,240,${(1 - age).toFixed(2)})`;
      ctx.fillText('miss', at.x, at.y);
    }
  }

  private selectionBox(input: InputState): void {
    const m = input.mouse;
    if (!m.leftDown || !m.isDragging || m.fromTouch) return;
    const { ctx } = this;
    const x = Math.min(m.dragStartX, m.x);
    const y = Math.min(m.dragStartY, m.y);
    const w = Math.abs(m.x - m.dragStartX);
    const h = Math.abs(m.y - m.dragStartY);
    ctx.fillStyle = 'rgba(70,255,90,0.09)';
    ctx.fillRect(x, y, w, h);
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.strokeRect(x - 0.5, y - 0.5, w + 2, h + 2);
    ctx.strokeStyle = 'rgba(90,255,100,0.95)';
    ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  }

  destroy(): void { this.canvas.remove(); }
}
