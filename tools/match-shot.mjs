// Pictures of a computer match at chosen moments, to see models, effects and bases together in the real game.
//   node tools/match-shot.mjs 0:21 out-dir 180:terran 300:zerg:0.7 420:fight:1.4 [option=value ...]
// Moments are second:place[:zoom], in rising order; places and options are listed in src/render3d/viewer/match.ts. width=, height= and scale= set the picture.
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [match, out, ...rest] = process.argv.slice(2);
const moments = rest.filter((a) => !a.includes('='));
if (!match || !out || moments.length === 0) { console.error('usage: node tools/match-shot.mjs 0:21 out-dir 180:terran 420:fight:1.4 [option=value ...]'); process.exit(2); }
const { width = '1600', height = '900', scale = '1', ...query } = Object.fromEntries(rest.filter((a) => a.includes('=')).map((a) => a.split('=')));
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: Number(scale) });
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  await page.goto(`${base}?${new URLSearchParams({ match, ...query })}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 300000 });
  for (const moment of moments) {
    const [second, place, zoom = '1'] = moment.split(':');
    const picture = await page.evaluate(([s, p, z]) => window.shoot(Number(s), p, Number(z)), [second, place, zoom]);
    const file = `${out}/${match.replace(':', '-')}-${second}-${place}.jpg`;
    writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
    console.log(file);
  }
} finally {
  await browser.close();
}
