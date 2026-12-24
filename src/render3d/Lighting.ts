import {
  BackSide, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, SphereGeometry,
  type Texture, type WebGLRenderer, PCFShadowMap, ACESFilmicToneMapping, SRGBColorSpace,
} from 'three';

export interface LightRig {
  sun: number;
  sunIntensity: number;
  sky: number;
  ground: number;
  ambient: number;
  /** Reflection environment strength. */
  reflection: number;
}

export const NEUTRAL_RIG: LightRig = {
  sun: 0xfff0dc, sunIntensity: 3.4, sky: 0x9fc4ff, ground: 0x4a4038, ambient: 0.85, reflection: 0.55,
};

/** Sun direction: high from the lower left, so cliff faces and units are lit on the side the camera sees. */
export const SUN_OFFSET = { x: -15, y: 24, z: 8 } as const;

export class Lighting {
  readonly sun: DirectionalLight;
  readonly hemisphere: HemisphereLight;
  private environment: Texture | null = null;

  /** `borrowed`: reflections of another scene, which spares baking some. */
  constructor(private readonly scene: Scene, private readonly renderer: WebGLRenderer, rig: LightRig, shadowSize: number, borrowed: Texture | null = null) {
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = shadowSize > 0;
    renderer.shadowMap.type = PCFShadowMap;
    this.sun = new DirectionalLight(rig.sun, rig.sunIntensity);
    this.sun.castShadow = shadowSize > 0;
    if (shadowSize > 0) this.sun.shadow.mapSize.set(shadowSize, shadowSize);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 2.5;
    this.hemisphere = new HemisphereLight(rig.sky, rig.ground, rig.ambient);
    scene.add(this.sun, this.sun.target, this.hemisphere);
    if (borrowed) scene.environment = borrowed; else this.bakeEnvironment(rig);
    scene.environmentIntensity = rig.reflection;
  }

  /** Paint a small studio sky and prefilter it, so metal has something to reflect. */
  private bakeEnvironment(rig: LightRig): void {
    const sky = new Scene();
    const add = (color: number, intensity: number, radius: number, x: number, y: number, z: number): void => {
      const mesh = new Mesh(new SphereGeometry(radius, 16, 12), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity) }));
      mesh.position.set(x, y, z);
      sky.add(mesh);
    };
    const dome = new SphereGeometry(50, 32, 24);
    const colors = new Float32Array(dome.attributes.position.count * 3);
    const top = new Color(rig.sky).multiplyScalar(0.9);
    const horizon = new Color(rig.sun).lerp(new Color(rig.sky), 0.5).multiplyScalar(0.55);
    const bottom = new Color(rig.ground).multiplyScalar(0.5);
    const c = new Color();
    for (let i = 0; i < dome.attributes.position.count; i++) {
      const h = dome.attributes.position.getY(i) / 50;
      if (h >= 0) c.copy(horizon).lerp(top, Math.pow(h, 0.6)); else c.copy(horizon).lerp(bottom, Math.min(1, -h * 3));
      c.toArray(colors, i * 3);
    }
    dome.setAttribute('color', new (dome.attributes.position.constructor as typeof import('three').BufferAttribute)(colors, 3));
    sky.add(new Mesh(dome, new MeshBasicMaterial({ vertexColors: true, side: BackSide })));
    add(rig.sun, 14, 5, SUN_OFFSET.x * 1.3, SUN_OFFSET.y * 1.3, SUN_OFFSET.z * 1.3);
    add(rig.sky, 3, 9, 30, 18, -20);
    add(0xffffff, 2.2, 6, -28, 10, 24);
    const generator = new PMREMGenerator(this.renderer);
    this.environment = generator.fromScene(sky, 0.03).texture;
    generator.dispose();
    this.scene.environment = this.environment;
  }

  /** Fit the shadow frustum around the visible ground and snap it to texels to stop shimmering. */
  follow(x: number, z: number, halfExtent: number): void {
    const camera = this.sun.shadow.camera;
    const texel = (halfExtent * 2) / Math.max(1, this.sun.shadow.mapSize.x);
    const sx = Math.round(x / texel) * texel;
    const sz = Math.round(z / texel) * texel;
    this.sun.target.position.set(sx, 0, sz);
    this.sun.position.set(sx + SUN_OFFSET.x * 1.6, SUN_OFFSET.y * 1.6, sz + SUN_OFFSET.z * 1.6);
    this.sun.target.updateMatrixWorld();
    if (camera.right !== halfExtent) {
      camera.left = camera.bottom = -halfExtent;
      camera.right = camera.top = halfExtent;
      camera.near = 5;
      camera.far = 110;
      camera.updateProjectionMatrix();
    }
  }

  dispose(): void {
    this.environment?.dispose();
    this.sun.dispose();
  }
}
