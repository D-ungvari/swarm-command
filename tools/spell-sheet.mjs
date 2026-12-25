// Contact sheet of spells as a match shows them, rendered headlessly, one row for each spell.
//   node tools/spell-sheet.mjs yamato,emp out.png [option=value ...]      or "all"; options and names are in src/render3d/viewer/spell.ts
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [spell, out, ...rest] = process.argv.slice(2);
if (!spell || !out) { console.error('usage: node tools/spell-sheet.mjs <spell,spell|all> <out.png> [option=value ...]'); process.exit(2); }
const query = new URLSearchParams({ spell, ...Object.fromEntries(rest.map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)])) });
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
  await page.goto(`${base}?${query}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 900000 }).catch(() => errors.push('viewer never became ready'));
  const sheet = page.locator('canvas').last();
  if (errors.length === 0) {
    const data = await sheet.evaluate((canvas) => canvas.toDataURL('image/png'));
    (await import('node:fs')).writeFileSync(out, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
  }
  console.log(await page.locator('#info').textContent());
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
}
