// The battle behind the main menu: the looping public/menu.mp4, and public/menu.webp, its first picture at twice the size.
//   node tools/menu-clip.mjs [seconds=18] [start=1.5] [crf=32] [option=value ...]
// Options go to src/render3d/viewer/battle.ts (zoom=, pan=, map=, seed=); width= and height= set the picture.
// Needs ffmpeg and the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const given = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const { seconds = '18', start = '1.5', crf = '32', width = '1280', height = '720', ...query } = given;
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const fps = 30;
const loop = Math.round(Number(seconds) * fps);
// The end is faded into the beginning over this many pictures
const fade = fps;
const frames = mkdtempSync(join(tmpdir(), 'menu-clip-'));
const name = (i) => join(frames, `${String(i).padStart(4, '0')}.jpg`);

async function ffmpeg(...args) {
  const run = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });
  const [code] = await once(run, 'close');
  if (code !== 0) throw new Error(`ffmpeg ended with ${code}`);
}

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const save = (file, picture) => writeFileSync(file, Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
/** The battle played up to where the sides have met, on a screen of `scale` pixels a point. */
async function battle(scale) {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: scale });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  await page.goto(`${base}?${new URLSearchParams({ battle: 'menu', map: '3', zoom: '1.3', pan: '4', quality: 'ultra', ...query })}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 600000 });
  console.log('start', (await page.evaluate((s) => window.shoot(s), Number(start))).note);
  return page;
}
try {
  // The still is the picture the film starts on: the one after those that are faded into its end
  const sharp = await battle(2);
  let first;
  for (let i = 0; i <= fade; i++) first = await sharp.evaluate((turn) => window.frame(turn), i / loop);
  save(join(frames, 'still.jpg'), first);
  await ffmpeg('-i', join(frames, 'still.jpg'), '-c:v', 'libwebp', '-quality', '82', 'public/menu.webp');
  await sharp.close();
  console.log('still done');

  const page = await battle(1);
  for (let i = 0; i < loop + fade; i++) {
    const picture = await page.evaluate((turn) => window.frame(turn), (i % loop) / loop);
    save(name(i), picture);
    if (i % 60 === 0) console.log(`${i}/${loop + fade}`);
  }
  console.log('end', (await page.evaluate((s) => window.shoot(s), Number(start) + (loop + fade) / 120)).note);

  const input = ['-framerate', String(fps), '-i', join(frames, '%04d.jpg')];
  const graph = `[0:v]split[a][b];[a]trim=start_frame=${fade},setpts=PTS-STARTPTS[body];[b]trim=end_frame=${fade},setpts=PTS-STARTPTS[head];`
    + `[body][head]xfade=transition=fade:duration=${fade / fps}:offset=${(loop - fade) / fps},format=yuv420p[v]`;
  await ffmpeg(...input, '-filter_complex', graph, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', crf,
    '-movflags', '+faststart', '-an', 'public/menu.mp4');
} finally {
  await browser.close();
  rmSync(frames, { recursive: true, force: true });
}
