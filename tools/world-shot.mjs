// Screenshot a map without starting a match.
//   node tools/world-shot.mjs "map=0&zoom=1" out.png [width] [height]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [query = '', out = 'world.png', width = '1280', height = '720'] = process.argv.slice(2);
const base = process.env.PREVIEW_URL ?? 'http://localhost:3000/swarm-command/world-preview.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
  await page.goto(`${base}?${query}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 110000 }).catch(() => errors.push('preview never became ready'));
  await page.screenshot({ path: out });
  console.log(await page.title());
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
}
