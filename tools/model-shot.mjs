// Render models headlessly.
//   node tools/model-shot.mjs unit:2 out.png [poses] [t] [width] [height] [option=value ...]
//   node tools/model-shot.mjs "sheet:unit:1,2,3;structure:22" out.png        all at one scale, game camera
//   node tools/model-shot.mjs "lineup:unit:2,unit:11" out.png                 side by side, close up and from the game camera
// Options go anywhere after the file name and are passed to the viewer: view=back zoom=3 at=0,0.8,0.1 lod=medium
// shading=0 theme=ember. src/render3d/viewer.ts explains them.
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [model, out, ...rest] = process.argv.slice(2);
const options = rest.filter((a) => a.includes('='));
const [poses, t = '0.35', width = '1600', height = '900'] = rest.filter((a) => !a.includes('='));
if (!model || !out) {
  console.error('usage: node tools/model-shot.mjs <unit:ID|structure:ID|prop:NAME|sheet:...> <out.png> [poses] [t] [width] [height] [option=value ...]');
  process.exit(2);
}
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const several = /^(sheet|lineup):/.test(model);
const query = new URLSearchParams({ [model.startsWith('lineup:') ? 'lineup' : 'model']: model.replace(/^lineup:/, ''), poses: poses ?? (several ? 'idle' : 'idle,walk,attack,death'), t });
for (const option of options) query.set(option.slice(0, option.indexOf('=')), option.slice(option.indexOf('=') + 1));
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
  await page.goto(`${base}?${query}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 60000 }).catch(() => errors.push('viewer never became ready'));
  await page.screenshot({ path: out });
  console.log(await page.locator('#info').textContent());
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
}
