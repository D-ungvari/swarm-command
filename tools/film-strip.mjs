// Film strip of a model or of a fight, rendered headlessly, with measurements of feet and reach.
//   node tools/film-strip.mjs unit:11 out.png [attack|first|walk|turn|death|idle|alt|...] [frames=10] [option=value ...]
//   node tools/film-strip.mjs unit:11,unit:2 out.png [frames=10] [option=value ...]      attacker,target with the real effects
// Attacks have one frame exactly at contact, marked orange. Options go to the viewer: view=back speed=2 target=0.6 zoom=2 for a
// model; which=1 form=1 kill=1 distance=2 quality=low for a fight; width= and height= set the picture.
// src/render3d/viewer.ts and src/render3d/viewer/duel.ts explain them.
// Needs the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [subject, out, ...rest] = process.argv.slice(2);
if (!subject || !out) {
  console.error('usage: node tools/film-strip.mjs <unit:ID|structure:ID> <out.png> [attack|walk|turn|death|idle] [frames=10] [option=value ...]\n'
    + '       node tools/film-strip.mjs <attacker,target> <out.png> [frames=10] [option=value ...]');
  process.exit(2);
}
const options = Object.fromEntries(rest.filter((a) => a.includes('=')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]));
const pose = rest.find((a) => !a.includes('=')) ?? 'attack';
const duel = subject.includes(',');
const { width = duel ? '2000' : '2400', height = duel || /attack|first/.test(pose) ? '1000' : '680', ...query } = options;
const search = new URLSearchParams({ frames: '10', ...(duel ? { duel: subject } : { model: subject, strip: pose }), ...query });
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 1500)); });
  await page.goto(`${base}?${search}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 170000 }).catch(() => errors.push('viewer never became ready'));
  await page.screenshot({ path: out });
  console.log(await page.locator('#info').textContent());
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
}
