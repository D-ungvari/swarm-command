export interface Point { x: number; y: number }

/**
 * What input and simulation adapters need from the camera. World coordinates are simulation pixels
 * (TILE_SIZE per tile); screen coordinates are CSS pixels relative to the canvas.
 */
export interface CameraView {
  readonly screenWidth: number;
  readonly screenHeight: number;
  /** World point the camera looks at. */
  readonly center: Point;
  /** Screen pixels per world pixel at the centre of the view. */
  readonly scale: Point;
  /** Fraction of zoom applied per wheel notch. */
  zoomSpeed: number;
  /** Ground point under a screen position. */
  toWorld(screenX: number, screenY: number): Point;
  /** Screen position of a ground point. */
  toScreen(worldX: number, worldY: number): Point;
  moveCenter(worldX: number, worldY: number): void;
  /** Entity drawn under a screen position, or 0. Adapters without a renderer leave this out. */
  pickEntity?(screenX: number, screenY: number, tolerance?: number, accept?: (eid: number) => boolean): number;
  /** Screen rectangle covered by an entity's model, or null when it is not on screen. */
  entityScreenBounds?(eid: number): { x: number; y: number; halfWidth: number; halfHeight: number } | null;
}
