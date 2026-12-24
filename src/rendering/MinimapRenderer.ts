import {
  activePlayerFaction, BuildingType, Faction, MAP_COLS, MAP_HEIGHT, MAP_ROWS, MAP_WIDTH, ResourceType, TileType,
} from '../constants';
import { BUILDING, buildingType, burrowed, cloaked, faction, HEALTH, hpCurrent, POSITION, posX, posY, RESOURCE, resourceType, revealed, selected } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { Point } from '../input/CameraView';
import type { MapData } from '../map/MapData';
import { THEMES } from '../render3d/world/themes';
import { FOG_VISIBLE, fogGrid, isTileVisible } from '../systems/FogSystem';
import { getFactionPalette } from '../ui/theme';

const SIZE = 224;
const PADDING = 14;
const RESOLUTION = 2;
const PING_SECONDS = 5;

export interface MinimapCamera {
  groundCorners(): readonly [Point, Point, Point, Point];
  moveCenter(worldX: number, worldY: number): void;
}

interface AttackPing { x: number; y: number; time: number; color: string }

/** Bottom-left minimap. Input arrives through the shared pointer stream, so the element itself ignores the mouse. */
export class MinimapRenderer {
  readonly element = document.createElement('div');
  private readonly canvas = document.createElement('canvas');
  private readonly ctx: CanvasRenderingContext2D;
  private readonly terrain = document.createElement('canvas');
  private readonly fog = document.createElement('canvas');
  private readonly fogImage: ImageData;
  private pings: AttackPing[] = [];
  private left = 0;
  private top = 0;
  private nextFog = 0;
  fogEnabled = true;

  constructor(container: HTMLElement, private readonly camera: MinimapCamera, private readonly map: MapData) {
    this.element.id = 'minimap';
    this.element.style.cssText = `position:fixed;width:${SIZE}px;height:${SIZE}px;pointer-events:none;z-index:9;`;
    this.canvas.width = this.canvas.height = SIZE * RESOLUTION;
    this.canvas.style.cssText = 'width:100%;height:100%;display:block;';
    this.element.appendChild(this.canvas);
    container.appendChild(this.element);
    this.ctx = this.canvas.getContext('2d')!;
    this.terrain.width = this.fog.width = MAP_COLS;
    this.terrain.height = this.fog.height = MAP_ROWS;
    this.fogImage = this.fog.getContext('2d')!.createImageData(MAP_COLS, MAP_ROWS);
    this.paintTerrain();
    this.resize(window.innerWidth, window.innerHeight);
    this.setFaction(activePlayerFaction);
  }

  setFaction(owner: Faction): void {
    const palette = getFactionPalette(owner);
    this.element.style.boxShadow = `0 0 0 1px #000, 0 0 0 3px ${palette.border}, 0 0 0 4px #000, 0 6px 22px rgba(0,0,0,.7)`;
  }

  resize(_width: number, height: number): void {
    this.left = PADDING;
    this.top = height - SIZE - PADDING;
    this.element.style.left = `${this.left}px`;
    this.element.style.top = `${this.top}px`;
  }

  private paintTerrain(): void {
    const ctx = this.terrain.getContext('2d')!;
    const image = ctx.createImageData(MAP_COLS, MAP_ROWS);
    const look = THEMES[this.map.theme ?? 'verdant'];
    const rgb = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
    const cover = rgb(look.cover[1]);
    const cliff = rgb(look.rock[0]);
    const liquid = rgb(look.liquid.kind === 'lava' ? look.liquid.shallow : look.liquid.deep);
    const at = (c: number, r: number): number => this.map.elevation[Math.max(0, Math.min(MAP_ROWS - 1, r)) * MAP_COLS + Math.max(0, Math.min(MAP_COLS - 1, c))];
    for (let r = 0; r < MAP_ROWS; r++) {
      for (let c = 0; c < MAP_COLS; c++) {
        const i = r * MAP_COLS + c;
        const tile = this.map.tiles[i];
        let color = cover;
        let light = this.map.elevation[i] === 1 ? 1.05 : this.map.elevation[i] === 2 ? 0.9 : 0.68;
        if (tile === TileType.Unbuildable) { color = cliff; light = 0.75; }
        else if (tile === TileType.Water) { color = liquid; light = 1; }
        // Shade cliff edges so plateaus stand out
        light += (at(c + 1, r + 1) === 0 && at(c, r) === 1 ? -0.25 : 0) + (at(c - 1, r - 1) === 0 && at(c, r) === 1 ? 0.2 : 0);
        const noise = ((c * 7 + r * 13) % 5) * 0.012;
        for (let k = 0; k < 3; k++) image.data[i * 4 + k] = Math.min(255, color[k] * (light + noise));
        image.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }

  private paintFog(): void {
    const { data } = this.fogImage;
    for (let i = 0; i < fogGrid.length; i++) {
      const creep = this.map.creepMap[i] === 1;
      data[i * 4] = creep ? 92 : 0;
      data[i * 4 + 1] = creep ? 34 : 0;
      data[i * 4 + 2] = creep ? 84 : 0;
      const hidden = this.fogEnabled && fogGrid[i] !== FOG_VISIBLE;
      data[i * 4 + 3] = hidden ? 135 : creep ? 120 : 0;
      if (hidden && creep) { data[i * 4] = 30; data[i * 4 + 1] = 10; data[i * 4 + 2] = 28; data[i * 4 + 3] = 170; }
    }
    this.fog.getContext('2d')!.putImageData(this.fogImage, 0, 0);
  }

  showAttackPing(worldX: number, worldY: number, time: number, color = '#ff3a2a'): void {
    const near = this.pings.find((p) => Math.hypot(p.x - worldX, p.y - worldY) < 4 * 32);
    if (near) { near.x = worldX; near.y = worldY; if (time - near.time > 2) near.time = time; } else this.pings.push({ x: worldX, y: worldY, time, color });
  }

  render(world: World, time = 0): void {
    const { ctx } = this;
    const scale = (SIZE * RESOLUTION) / MAP_WIDTH;
    const now = performance.now();
    if (now >= this.nextFog) { this.nextFog = now + 120; this.paintFog(); }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.terrain, 0, 0, SIZE * RESOLUTION, SIZE * RESOLUTION);
    ctx.drawImage(this.fog, 0, 0, SIZE * RESOLUTION, SIZE * RESOLUTION);

    // Two passes keep units visible on top of structures
    for (const wantStructures of [true, false]) {
      for (let eid = 1; eid < world.nextEid; eid++) {
        if (!hasComponents(world, eid, POSITION | HEALTH) || hpCurrent[eid] <= 0) continue;
        const structure = hasComponents(world, eid, BUILDING);
        const resource = !structure && hasComponents(world, eid, RESOURCE);
        if ((structure || resource) !== wantStructures) continue;
        const x = posX[eid] * scale;
        const y = posY[eid] * scale;
        if (resource) {
          ctx.fillStyle = resourceType[eid] === ResourceType.Gas ? '#5de08a' : '#59c8ff';
          ctx.fillRect(x - 2, y - 1.5, 4, 3);
          continue;
        }
        const owner = faction[eid];
        const own = owner === activePlayerFaction;
        if (!own && owner !== Faction.None && this.fogEnabled) {
          if (!isTileVisible(posX[eid], posY[eid])) continue;
          if ((cloaked[eid] === 1 || burrowed[eid] === 1) && revealed[eid] !== 1) continue;
        }
        if (buildingType[eid] === BuildingType.Rock) {
          ctx.fillStyle = '#6b6458';
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
          continue;
        }
        ctx.fillStyle = selected[eid] === 1 ? '#ffffff' : own ? '#35e04a' : '#ff3326';
        const size = structure ? 9 : 4.5;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }

    this.pings = this.pings.filter((p) => time - p.time < PING_SECONDS);
    for (const p of this.pings) {
      const age = time - p.time;
      const wave = (age * 1.4) % 1;
      ctx.strokeStyle = p.color;
      ctx.globalAlpha = Math.min(1, PING_SECONDS - age) * (1 - wave * 0.7);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x * scale, p.y * scale, 6 + (1 - wave) * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    const corners = this.camera.groundCorners();
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    corners.forEach((c, i) => { if (i === 0) ctx.moveTo(c.x * scale, c.y * scale); else ctx.lineTo(c.x * scale, c.y * scale); });
    ctx.closePath();
    ctx.stroke();
  }

  containsScreenPoint(screenX: number, screenY: number): boolean {
    // The frame belongs to the map, so a near miss never lands on the battlefield behind it
    const x = screenX - this.left;
    const y = screenY - this.top;
    return x >= -PADDING && x <= SIZE + PADDING && y >= -PADDING && y <= SIZE + PADDING;
  }

  /** World position under a screen point on the minimap, or null when it is elsewhere. */
  handleRightClick(screenX: number, screenY: number): Point | null {
    if (!this.containsScreenPoint(screenX, screenY)) return null;
    const across = Math.min(1, Math.max(0, (screenX - this.left) / SIZE));
    const down = Math.min(1, Math.max(0, (screenY - this.top) / SIZE));
    return { x: across * MAP_WIDTH, y: down * MAP_HEIGHT };
  }

  handleClick(screenX: number, screenY: number): boolean {
    const at = this.handleRightClick(screenX, screenY);
    if (at) this.camera.moveCenter(at.x, at.y);
    return at !== null;
  }

  handleDrag(screenX: number, screenY: number, leftDown: boolean): void {
    if (leftDown) this.handleClick(screenX, screenY);
  }

  destroy(): void { this.element.remove(); }
}
