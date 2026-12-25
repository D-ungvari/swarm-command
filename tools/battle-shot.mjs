// Pictures of 60 against 60 with their spells, as a player sees them on a 1080p screen, and what each picture cost.
//   node tools/battle-shot.mjs bio out-dir 3,5,8 [endless=1] [option=value ...]
//   node tools/battle-shot.mjs mech out-dir cost=2:12     measures the drawing side alone between those seconds
// Seconds in rising order; the options are listed in src/render3d/viewer/battle.ts. width= and height= set the picture.
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [battle, out, ...rest] = process.argv.slice(2);
const moments = rest.filter((a) => !a.includes('=')).join(',').split(',').filter(Boolean);
const { width = '1920', height = '1080', cost, ...query } = Object.fromEntries(rest.filter((a) => a.includes('=')).map((a) => a.split('=')));
if (!battle || !out || (moments.length === 0 && !cost)) { console.error('usage: node tools/battle-shot.mjs bio out-dir 3,5,8 [option=value ...]'); process.exit(2); }
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  await page.goto(`${base}?${new URLSearchParams({ battle, ...query })}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 600000 });
  if (!(await page.evaluate(() => typeof window.shoot === 'function'))) throw new Error(await page.locator('#info').textContent());
  if (cost) console.log(battle, await page.evaluate(([from, to]) => window.cost(from, to), cost.split(':').map(Number)));
  for (const moment of moments) {
    const { picture, note } = await page.evaluate((s) => window.shoot(s), Number(moment));
    const file = `${out}/${battle}-${moment}.jpg`;
    writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
    console.log(`${file}  ${note}`);
  }
} finally {
  await browser.close();
}
