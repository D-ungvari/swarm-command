// The looping battle behind the main menu: public/menu.mp4 and a still from it, public/menu.webp.
//   node tools/menu-clip.mjs [seconds=11] [start=1.5] [crf=32] [option=value ...]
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
const { seconds = '11', start = '1.5', crf = '32', width = '1280', height = '720', ...query } = given;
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
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  await page.goto(`${base}?${new URLSearchParams({ battle: 'menu', map: '3', zoom: '1.3', pan: '4', quality: 'high', ...query })}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 600000 });
  // Play up to where the lines have met
  const { note } = await page.evaluate((s) => window.shoot(s), Number(start));
  console.log('start', note);
  for (let i = 0; i < loop + fade; i++) {
    const picture = await page.evaluate((turn) => window.frame(turn), (i % loop) / loop);
    writeFileSync(name(i), Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
    if (i % 60 === 0) console.log(`${i}/${loop + fade}`);
  }
  console.log('end', (await page.evaluate((s) => window.shoot(s), Number(start) + (loop + fade) / 60)).note);

  const input = ['-framerate', String(fps), '-i', join(frames, '%04d.jpg')];
  const graph = `[0:v]split[a][b];[a]trim=start_frame=${fade},setpts=PTS-STARTPTS[body];[b]trim=end_frame=${fade},setpts=PTS-STARTPTS[head];`
    + `[body][head]xfade=transition=fade:duration=${fade / fps}:offset=${(loop - fade) / fps},format=yuv420p[v]`;
  await ffmpeg(...input, '-filter_complex', graph, '-map', '[v]', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', crf,
    '-movflags', '+faststart', '-an', 'public/menu.mp4');
  await ffmpeg('-ss', '2.2', '-i', 'public/menu.mp4', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '80', 'public/menu.webp');
} finally {
  await browser.close();
  rmSync(frames, { recursive: true, force: true });
}
