// Render a model contact sheet headlessly.
//   node tools/model-shot.mjs unit:2 out.png [poses] [t] [width] [height]
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [model, out, poses = 'idle,walk,attack,death', t = '0.35', width = '1600', height = '900'] = process.argv.slice(2);
if (!model || !out) {
  console.error('usage: node tools/model-shot.mjs <unit:ID|structure:ID|prop:NAME> <out.png> [poses] [t] [width] [height]');
  process.exit(2);
}
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
  await page.goto(`${base}?model=${encodeURIComponent(model)}&poses=${poses}&t=${t}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 60000 }).catch(() => errors.push('viewer never became ready'));
  await page.screenshot({ path: out });
  console.log(await page.locator('#info').textContent());
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
}
