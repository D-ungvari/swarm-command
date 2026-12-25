import {
  activePlayerFaction, BuildingType, Faction, MAP_COLS, MAP_HEIGHT, MAP_ROWS, MAP_WIDTH, RADAR_RANGE, ResourceType, TILE_SIZE,
} from '../constants';
import { BUILDING_DEFS } from '../data/buildings';
import { BUILDING, buildingType, faction, HEALTH, hpCurrent, POSITION, posX, posY, RESOURCE, resourceType, selected } from '../ecs/components';
import { hasComponents, type World } from '../ecs/world';
import type { Point } from '../input/CameraView';
import type { MapData } from '../map/MapData';
import { paintTerrain } from '../map/terrainImage';
import { FOG_VISIBLE, fogGrid, inSight } from '../systems/FogSystem';
import { blips, heard, radars } from '../systems/Radar';
import { creepSeen, isMemory, memories } from '../systems/Memory';
import { uiScale } from '../ui/scale';

const SIZE = 232;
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
  private readonly terrain: HTMLCanvasElement;
  private readonly fog = document.createElement('canvas');
  private readonly fogImage: ImageData;
  private pings: AttackPing[] = [];
  private left = 0;
  private top = 0;
  private scale = 1;
  private nextFog = 0;
  fogEnabled = true;
  /** Spectators see both sides in their team colours. */
  neutral = false;
  viewer: number = activePlayerFaction;

  constructor(container: HTMLElement, private readonly camera: MinimapCamera, private readonly map: MapData) {
    this.element.id = 'minimap';
    this.element.style.cssText = `position:fixed;left:${PADDING}px;bottom:${PADDING}px;width:${SIZE}px;height:${SIZE}px;pointer-events:none;z-index:9;`;
    this.canvas.width = this.canvas.height = SIZE * RESOLUTION;
    this.canvas.style.cssText = 'width:100%;height:100%;display:block;';
    this.element.appendChild(this.canvas);
    container.appendChild(this.element);
    this.ctx = this.canvas.getContext('2d')!;
    this.terrain = paintTerrain(map);
    this.fog.width = MAP_COLS;
    this.fog.height = MAP_ROWS;
    this.fogImage = this.fog.getContext('2d')!.createImageData(MAP_COLS, MAP_ROWS);
    this.resize(window.innerWidth, window.innerHeight);
  }

  resize(_width: number, height: number): void {
    // CSS places the map; these are its screen pixels for hit tests
    this.scale = uiScale();
    this.left = PADDING * this.scale;
    this.top = height - (SIZE + PADDING) * this.scale;
  }

  private paintFog(): void {
    const { data } = this.fogImage;
    const known = this.fogEnabled ? creepSeen : this.map.creepMap;
    for (let i = 0; i < fogGrid.length; i++) {
      const creep = known[i] === 1;
      data[i * 4] = creep ? 92 : 0;
      data[i * 4 + 1] = creep ? 34 : 0;
      data[i * 4 + 2] = creep ? 84 : 0;
      const hidden = this.fogEnabled && fogGrid[i] !== FOG_VISIBLE;
      data[i * 4 + 3] = hidden ? 110 : creep ? 120 : 0;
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
      // Structures the player remembers come after the last entity
      const last = world.nextEid + (wantStructures && this.fogEnabled ? memories.length : 0);
      for (let n = 1; n < last; n++) {
        const eid = n < world.nextEid ? n : memories[n - world.nextEid];
        if (!hasComponents(world, eid, POSITION | HEALTH) || hpCurrent[eid] <= 0) continue;
        const structure = hasComponents(world, eid, BUILDING);
        const resource = !structure && hasComponents(world, eid, RESOURCE);
        if ((structure || resource) !== wantStructures) continue;
        const x = posX[eid] * scale;
        const y = posY[eid] * scale;
        if (resource) {
          const gas = resourceType[eid] === ResourceType.Gas;
          ctx.fillStyle = gas ? '#5de08a' : '#59c8ff';
          if (gas) ctx.fillRect(x - 3, y - 2.25, 6, 4.5);
          else ctx.fillRect(x - 2.5, y - 1.25, 5, 2.5);
          continue;
        }
        const owner = faction[eid];
        const own = owner === this.viewer;
        if (!own && owner !== Faction.None && this.fogEnabled && !isMemory(eid) && !inSight(eid)) continue;
        if (buildingType[eid] === BuildingType.Rock) {
          ctx.fillStyle = '#6b6458';
          ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
          continue;
        }
        ctx.fillStyle = selected[eid] === 1 ? '#ffffff' : this.neutral ? (owner === Faction.Terran ? '#4da6ff' : '#ff8a3d') : own ? '#35e04a' : '#ff3326';
        // Structures cover their footprint, but never shrink to the size of a unit
        const size = structure ? Math.max(6, (BUILDING_DEFS[buildingType[eid]]?.tileWidth ?? 1) * TILE_SIZE * scale) : 4.5;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }

    // Sensor Towers: everybody sees their circles, their owner also that something is there
    ctx.lineWidth = 2;
    for (let i = 0; i < heard.radars; i++) {
      const tower = radars[i];
      ctx.strokeStyle = this.neutral ? (faction[tower] === Faction.Terran ? '#4da6ff' : '#ff8a3d') : faction[tower] === this.viewer ? 'rgba(95,224,200,0.75)' : 'rgba(255,58,42,0.9)';
      ctx.beginPath();
      ctx.arc(posX[tower] * scale, posY[tower] * scale, RADAR_RANGE * TILE_SIZE * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ff5a48';
    for (let i = 0; i < heard.blips; i++) ctx.strokeRect(posX[blips[i]] * scale - 3, posY[blips[i]] * scale - 3, 6, 6);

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
    const x = (screenX - this.left) / this.scale;
    const y = (screenY - this.top) / this.scale;
    return x >= -PADDING && x <= SIZE + PADDING && y >= -PADDING && y <= SIZE + PADDING;
  }

  /** World position under a screen point on the minimap, or null when it is elsewhere. */
  handleRightClick(screenX: number, screenY: number): Point | null {
    if (!this.containsScreenPoint(screenX, screenY)) return null;
    const across = Math.min(1, Math.max(0, (screenX - this.left) / (SIZE * this.scale)));
    const down = Math.min(1, Math.max(0, (screenY - this.top) / (SIZE * this.scale)));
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
