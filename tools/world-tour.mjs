// Pictures of a map at the start of a match, several places in one go, with what the world costs.
//   node tools/world-tour.mjs 0 out-dir 18,17 40,30:2.2 [quality=low] [creep=40,30,8] [width=] [height=]
// Places are col,row[:zoom]. Needs the dev server; set VIEWER_URL as for match-shot.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [maps, out, ...rest] = process.argv.slice(2);
const places = rest.filter((a) => !a.includes('='));
if (!maps || !out || places.length === 0) { console.error('usage: node tools/world-tour.mjs 0,1 out-dir 18,17 40,30:2.2 [option=value ...]'); process.exit(2); }
const { width = '1600', height = '900', name = '', ...query } = Object.fromEntries(rest.filter((a) => a.includes('=')).map((a) => { const at = a.indexOf('='); return [a.slice(0, at), a.slice(at + 1)]; }));
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const map of maps.split(',')) {
    const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
    page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
    page.on('console', (m) => { if (m.type() === 'error') { console.error(m.text().slice(0, 1500)); process.exitCode = 1; } });
    await page.goto(`${base}?${new URLSearchParams({ tour: map, ...query })}`);
    await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 300000 });
    for (const place of places) {
      const [at, zoom = '1'] = place.split(':');
      const [x, y] = at.split(',').map(Number);
      const picture = await page.evaluate(([a, b, z]) => window.look(a, b, z), [x, y, Number(zoom)]);
      const file = `${out}/${map}-${at.replace(',', '-')}-${zoom}${name}.jpg`;
      writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
      console.log(file, await page.evaluate(() => window.costs()));
    }
    await page.close();
  }
} finally {
  await browser.close();
}
