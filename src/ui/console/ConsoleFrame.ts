import { Faction } from '../../constants';

/** Heights of the three plates and widths of the outer two, shared with console.css. */
const LEFT = { w: 262, h: 262 };
const RIGHT = { w: 366, h: 244 };
const MID = 184;
export const FRAME_HEIGHT = 284;

/** Repeatable noise, so that a resize does not reshuffle the scratches. */
function random(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

/** The drawn body of the console: bolted steel for Terran, ribbed carapace for Zerg. Original artwork. */
export class ConsoleFrame {
  readonly canvas = document.createElement('canvas');
  private drawn = '';

  constructor(private readonly owner: Faction) { this.canvas.className = 'console-frame'; }

  draw(width: number, pixelRatio: number): void {
    const key = `${Math.round(width)}@${pixelRatio.toFixed(2)}`;
    if (key === this.drawn) return;
    this.drawn = key;
    this.canvas.width = Math.round(width * pixelRatio);
    this.canvas.height = Math.round(FRAME_HEIGHT * pixelRatio);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    if (this.owner === Faction.Zerg) this.zerg(ctx, width); else this.terran(ctx, width);
  }

  /** Top edge from left to right. Terran corners are cut, Zerg ones flow. */
  private edge(width: number, inset: number): Path2D {
    const path = new Path2D();
    const y = (h: number): number => FRAME_HEIGHT - h + inset;
    const l = LEFT.w - inset;
    const r = width - RIGHT.w + inset;
    path.moveTo(0, y(LEFT.h));
    if (this.owner === Faction.Zerg) {
      path.lineTo(l - 60, y(LEFT.h));
      path.bezierCurveTo(l - 10, y(LEFT.h), l + 2, y(LEFT.h - 24), l + 4, y(MID + 34));
      path.bezierCurveTo(l + 6, y(MID + 8), l + 18, y(MID), l + 48, y(MID));
      path.lineTo(r - 48, y(MID));
      path.bezierCurveTo(r - 18, y(MID), r - 6, y(MID + 6), r - 4, y(MID + 24));
      path.bezierCurveTo(r - 2, y(RIGHT.h - 14), r + 12, y(RIGHT.h), r + 60, y(RIGHT.h));
      path.lineTo(width, y(RIGHT.h));
    } else {
      path.lineTo(l - 26, y(LEFT.h));
      path.lineTo(l, y(LEFT.h - 26));
      path.lineTo(l, y(MID + 16));
      path.lineTo(l + 16, y(MID));
      path.lineTo(r - 16, y(MID));
      path.lineTo(r, y(MID + 16));
      path.lineTo(r, y(RIGHT.h - 26));
      path.lineTo(r + 26, y(RIGHT.h));
      path.lineTo(width, y(RIGHT.h));
    }
    return path;
  }

  private body(width: number): Path2D {
    const path = new Path2D(this.edge(width, 0));
    path.lineTo(width, FRAME_HEIGHT);
    path.lineTo(0, FRAME_HEIGHT);
    path.closePath();
    return path;
  }

  private shadow(ctx: CanvasRenderingContext2D, body: Path2D, color: string): void {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.8)';
    ctx.shadowBlur = 22 * ctx.getTransform().a;
    ctx.fillStyle = color;
    ctx.fill(body);
    ctx.restore();
  }

  private terran(ctx: CanvasRenderingContext2D, width: number): void {
    const next = random(7);
    const body = this.body(width);
    const top = FRAME_HEIGHT - LEFT.h;
    this.shadow(ctx, body, '#0c131c');
    ctx.save();
    ctx.clip(body);
    const steel = ctx.createLinearGradient(0, top, 0, FRAME_HEIGHT);
    for (const [at, color] of [[0, '#43546a'], [0.1, '#2f3d4f'], [0.45, '#1d2733'], [1, '#0f151d']] as const) steel.addColorStop(at, color);
    ctx.fillStyle = steel;
    ctx.fillRect(0, 0, width, FRAME_HEIGHT);
    // Brushed grain and a few scratches
    for (let i = 0; i < width * 1.6; i++) {
      ctx.fillStyle = next() > 0.5 ? 'rgba(190,215,245,.035)' : 'rgba(0,0,0,.09)';
      ctx.fillRect(next() * width, top + next() * LEFT.h, 12 + next() * 90, 1);
    }
    for (let i = 0; i < width / 26; i++) {
      const x = next() * width;
      const y = top + next() * LEFT.h;
      ctx.strokeStyle = 'rgba(205,225,250,.13)';
      ctx.lineWidth = 0.7;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 4 + next() * 14, y - 3 + next() * 6); ctx.stroke();
    }
    // Plate seams
    const seam = (x0: number, y0: number, x1: number, y1: number): void => {
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(170,200,235,.16)'; ctx.beginPath(); ctx.moveTo(x0 + 1.2, y0 + 1.2); ctx.lineTo(x1 + 1.2, y1 + 1.2); ctx.stroke();
    };
    const midTop = FRAME_HEIGHT - MID;
    const r = width - RIGHT.w;
    seam(LEFT.w, midTop + 16, LEFT.w, FRAME_HEIGHT);
    seam(r, midTop + 16, r, FRAME_HEIGHT);
    for (let x = LEFT.w + 150; x < r - 80; x += 190) seam(x, midTop, x - 9, midTop + 12);
    // Cooling slats where the plates step up
    for (const [x, dir] of [[LEFT.w - 13, 1], [r + 5, 1]] as const) {
      for (let i = 0; i < 7; i++) { ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(x, midTop + 24 + i * 9, 8 * dir, 4); ctx.fillStyle = 'rgba(180,210,240,.18)'; ctx.fillRect(x, midTop + 28 + i * 9, 8 * dir, 1); }
    }
    ctx.restore();
    // Bevel: a dark core, a lit upper lip, a lit trim strip inside it
    ctx.lineJoin = 'miter';
    const outer = this.edge(width, 1);
    ctx.lineWidth = 7; ctx.strokeStyle = '#0a1017'; ctx.stroke(this.edge(width, 4));
    ctx.lineWidth = 2; ctx.strokeStyle = '#90a9c6'; ctx.stroke(outer);
    ctx.save();
    ctx.shadowColor = '#3aa0ff'; ctx.shadowBlur = 9 * ctx.getTransform().a;
    ctx.lineWidth = 1.8; ctx.strokeStyle = '#6cc0ff'; ctx.setLineDash([120, 7, 34, 7]);
    ctx.stroke(this.edge(width, 5));
    ctx.restore();
    const bolt = (x: number, y: number): void => {
      const g = ctx.createRadialGradient(x - 1, y - 1, 0.4, x, y, 3.6);
      g.addColorStop(0, '#c9dbee'); g.addColorStop(0.5, '#62768e'); g.addColorStop(1, '#121a24');
      ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.beginPath(); ctx.arc(x, y + 0.7, 4.3, 0, 7); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 3.3, 0, 7); ctx.fill();
    };
    bolt(LEFT.w - 7, FRAME_HEIGHT - 9); bolt(LEFT.w + 8, FRAME_HEIGHT - 9); bolt(r - 8, FRAME_HEIGHT - 9); bolt(r + 9, FRAME_HEIGHT - 9);
    bolt(width - 9, FRAME_HEIGHT - RIGHT.h + 17); bolt(9, top + 16);
  }

  private zerg(ctx: CanvasRenderingContext2D, width: number): void {
    const next = random(23);
    const body = this.body(width);
    const top = FRAME_HEIGHT - LEFT.h;
    const midTop = FRAME_HEIGHT - MID;
    // Spines grow from behind the rim
    const spine = (x: number, y: number, size: number, lean: number): void => {
      const g = ctx.createLinearGradient(x, y, x + lean, y - size);
      g.addColorStop(0, '#5c2a2a'); g.addColorStop(0.45, '#b08262'); g.addColorStop(1, '#f2e0c0');
      ctx.fillStyle = g; ctx.strokeStyle = '#1b080c'; ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.3, y + 6);
      ctx.quadraticCurveTo(x - size * 0.12 + lean * 0.2, y - size * 0.55, x + lean, y - size);
      ctx.quadraticCurveTo(x + size * 0.24 + lean * 0.4, y - size * 0.4, x + size * 0.34, y + 6);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    };
    const r = width - RIGHT.w;
    for (let i = 0; i < 4; i++) { spine(LEFT.w + 34 + i * 26, midTop + 2, 21 - i * 4, -5); spine(r - 34 - i * 26, midTop + 2, 21 - i * 4, 5); }
    for (let i = 0; i < 5; i++) { spine(r + 74 + i * 40, FRAME_HEIGHT - RIGHT.h + 2, 24 - i * 3, 9); }
    this.shadow(ctx, body, '#150810');
    ctx.save();
    ctx.clip(body);
    const flesh = ctx.createLinearGradient(0, top, 0, FRAME_HEIGHT);
    for (const [at, color] of [[0, '#6e3238'], [0.12, '#4a1f29'], [0.5, '#2a111b'], [1, '#140810']] as const) flesh.addColorStop(at, color);
    ctx.fillStyle = flesh;
    ctx.fillRect(0, 0, width, FRAME_HEIGHT);
    // Overlapping carapace scales, lit from above
    for (let row = 0; row < 15; row++) {
      for (let x = (row % 2) * 15 - 20; x < width + 20; x += 30) {
        const cx = x + (next() - 0.5) * 6;
        const cy = top + row * 19 + (next() - 0.5) * 5;
        const size = 17 + next() * 5;
        ctx.strokeStyle = 'rgba(0,0,0,.42)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, size, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,170,130,.075)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(cx, cy - 2, size, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      }
    }
    // Veins
    for (let i = 0; i < width / 55; i++) {
      let x = next() * width;
      let y = FRAME_HEIGHT;
      ctx.strokeStyle = `rgba(214,84,56,${0.1 + next() * 0.14})`; ctx.lineWidth = 0.8 + next() * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y);
      while (y > top) { x += (next() - 0.5) * 34; y -= 14 + next() * 18; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 11; ctx.strokeStyle = '#1a080d'; ctx.stroke(this.edge(width, 5));
    ctx.lineWidth = 6; ctx.strokeStyle = '#8a4a3c'; ctx.stroke(this.edge(width, 4));
    ctx.lineWidth = 2; ctx.strokeStyle = '#e8b48c'; ctx.stroke(this.edge(width, 2));
    ctx.save();
    ctx.shadowColor = '#ff6a2a'; ctx.shadowBlur = 10 * ctx.getTransform().a;
    ctx.lineWidth = 1.6; ctx.strokeStyle = '#ff9a55'; ctx.stroke(this.edge(width, 11));
    ctx.restore();
  }
}
