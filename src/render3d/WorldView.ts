import type { InstancedBufferGeometry, Material } from 'three';
import { Faction, MAP_COLS, MAP_ROWS, TILE_SIZE } from '../constants';
import type { MapData } from '../map/MapData';
import { buildLaterModels, preloadModels, preloadScenery, propModel } from './entityModels';
import { EntityRenderer, type FrameContext } from './EntityRenderer';
import { CombatEffects } from './fx/CombatEffects';
import { Decal, GroundDecals } from './fx/GroundDecals';
import { GroundLines } from './fx/GroundLines';
import { Particles } from './fx/Particles';
import type { Model } from './kit';
import { Lighting } from './Lighting';
import { ModelField } from './ModelField';
import type { QualityLevel, QualitySetting } from './quality';
import { Stage } from './Stage';
import { createSharedUniforms, createUnitDepthMaterial, createUnitMaterial, Pass, type SharedUniforms } from './UnitMaterial';
import { WorldCamera } from './WorldCamera';
import { FogOfWar } from './world/fogOfWar';
import { Scenery } from './world/Scenery';
import { Terrain } from './world/Terrain';
import { THEMES } from './world/themes';
import { Weather } from './world/Weather';

/** How lavish combat effects are by quality tier. */
const EFFECT_DENSITY: Record<QualityLevel, number> = { low: 0.55, medium: 0.8, high: 1, ultra: 1 };

/** The rendered battlefield. Owns every GPU resource of a match. */
export class WorldView {
  readonly camera = new WorldCamera();
  readonly stage: Stage;
  readonly entities: EntityRenderer;
  readonly particles: Particles;
  readonly decals: GroundDecals;
  readonly lines: GroundLines;
  readonly effects: CombatEffects;
  readonly fog = new FogOfWar();
  readonly terrain: Terrain;
  private readonly lighting: Lighting;
  private readonly models: ModelField;
  private readonly scenery: Scenery;
  private readonly weather: Weather;
  private readonly uniforms: SharedUniforms;

  constructor(map: MapData, quality?: QualitySetting) {
    this.stage = new Stage(this.camera, quality);
    const { renderer, scene, profile } = this.stage;
    const theme = THEMES[map.theme ?? 'verdant'];
    this.uniforms = createSharedUniforms(this.fog.texture, MAP_COLS);
    this.lighting = new Lighting(scene, renderer, theme.light, profile.shadowSize);
    this.stage.setBackground(theme.haze);
    this.terrain = new Terrain(renderer, map, theme, this.uniforms, profile.textureSize);
    const material = (pass: Pass): Material => createUnitMaterial(this.uniforms, { fogOfWar: true, shading: profile.shading, pass });
    const glass = { depth: material(Pass.GlassDepth), surface: material(Pass.Glass) };
    this.models = new ModelField(this.uniforms, material(Pass.Solid), createUnitDepthMaterial(this.uniforms), undefined, profile.lod, glass);
    this.particles = new Particles(this.uniforms);
    this.decals = new GroundDecals(this.terrain.field, this.uniforms);
    this.lines = new GroundLines(this.terrain.field);
    this.effects = new CombatEffects(this.particles, this.decals, this.terrain.field, EFFECT_DENSITY[this.stage.level]);
    this.entities = new EntityRenderer(this.models, this.camera);
    this.entities.attach(map, this.terrain.field, this.effects, this.decals, this.lines, this.particles);
    this.scenery = new Scenery(map, this.terrain.field, theme, profile.scenery, this.terrain.creepLevel);
    this.scenery.stones((x, z, radius) => this.terrain.rest(x, z, radius));
    this.weather = new Weather(theme);
    this.camera.setField(this.terrain.field);
    scene.add(this.terrain.group, this.models.group, this.decals.mesh, this.lines.mesh, this.particles.mesh);
  }

  /** `meanwhile` gets the view while the models are still being built; the view is ready when that is done too. */
  static async create(
    map: MapData, progress: (done: number, total: number) => void, quality?: QualitySetting, meanwhile?: (view: WorldView) => Promise<void>,
  ): Promise<WorldView> {
    await preloadScenery(map.theme ?? 'verdant');
    const view = new WorldView(map, quality);
    const warm = view.warmUp().then(() => meanwhile?.(view));
    await Promise.all([preloadModels(progress), warm]);
    void buildLaterModels();
    view.terrain.settleCreep();
    return view;
  }

  /** Show one of everything that has a program of its own, in the middle of the map. */
  private async warmUp(): Promise<void> {
    const x = MAP_COLS / 2, z = MAP_ROWS / 2;
    this.camera.snapTo(x * TILE_SIZE, z * TILE_SIZE);
    this.decals.begin(0);
    this.lines.begin(0);
    this.models.begin();
    this.drawProp(propModel('rocks')!, x, z, Faction.None, 0);
    this.decals.add(Decal.Selection, x, z, 1, 0xffffff);
    this.lines.circle(x, z, 1, 0xffffff);
    this.models.end();
    this.decals.end();
    this.lines.end();
    // A particle that has never lived covers no pixel
    (this.particles.mesh.geometry as InstancedBufferGeometry).instanceCount = 1;
    this.particles.mesh.visible = true;
    this.lighting.follow(x, z, 12);
    await this.stage.warmUp();
  }

  /**
   * Draw one frame. `overlay` runs after the entities are placed, so selection rings and
   * order lines can use this frame's interpolated positions.
   */
  render(ctx: FrameContext, frameMs: number, overlay?: () => void): void {
    this.uniforms.uTime.value = ctx.time;
    this.fog.setEnabled(ctx.fogEnabled);
    this.fog.update(frameMs / 1000);
    this.terrain.updateCreep(ctx.world, ctx.dt, ctx.fogEnabled ? ctx.playerFaction : Faction.None);
    const seen = this.camera.visibleTiles();
    this.decals.begin(ctx.time);
    this.lines.begin(ctx.time);
    this.models.begin();
    this.scenery.draw(this.models, ctx.time, seen);
    // Effects read the clock for spawn times, so it must be current before entities fire
    this.particles.begin(ctx.time);
    this.entities.render(ctx);
    this.effects.update();
    this.weather.update(this.particles, ctx.dt, seen);
    overlay?.();
    this.models.end();
    this.decals.end();
    this.lines.end();
    this.particles.end();

    const half = Math.max(seen.right - seen.left, seen.bottom - seen.top) * 0.5 + 3;
    this.lighting.follow((seen.left + seen.right) / 2, (seen.top + seen.bottom) / 2 + 0.5, Math.ceil(half));
    this.stage.render(frameMs);
  }

  /** Place a stand-alone prop for this frame; call from the overlay callback. */
  drawProp(model: Model, x: number, z: number, owner: number, time: number): void {
    this.entities.drawProp(model, x, z, owner, time);
  }

  dispose(): void {
    this.terrain.dispose();
    this.models.dispose();
    this.lighting.dispose();
    this.fog.dispose();
    this.stage.dispose();
  }
}
