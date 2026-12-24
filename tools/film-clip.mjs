// Video of two armies fighting by the real rules, rendered headlessly picture by picture and played back at true speed.
//   node tools/film-clip.mjs unit:2*8,unit:11*16 out.mp4 [seconds=7] [option=value ...]
// Options go to src/render3d/viewer/clip.ts: apart=9 fov=20 fps=30 quality=high map=6; width= and height= set the picture.
// Needs ffmpeg and the dev server (npm run dev -- --port 3000 --no-open); set VIEWER_URL to use another address.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const [clip, out, ...rest] = process.argv.slice(2);
if (!clip || !out) { console.error('usage: node tools/film-clip.mjs unit:2*8,unit:11*16 out.mp4 [seconds=7] [option=value ...]'); process.exit(2); }
const { seconds = '7', width = '1280', height = '720', fps = '30', ...query } = Object.fromEntries(rest.map((a) => a.split('=')));
const base = process.env.VIEWER_URL ?? 'http://localhost:3000/swarm-command/model-viewer.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
  page.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
  await page.goto(`${base}?${new URLSearchParams({ clip, fps, ...query })}`);
  await page.waitForFunction(() => window.viewerReady === true, null, { timeout: 170000 });
  if (!(await page.evaluate(() => typeof window.nextFrame === 'function'))) throw new Error(await page.locator('#info').textContent());
  const video = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', fps, '-i', '-', '-c:v', 'libx264',
    '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const frames = Math.round(Number(seconds) * Number(fps));
  for (let i = 0; i < frames; i++) {
    const picture = await page.evaluate(() => window.nextFrame());
    video.stdin.write(Buffer.from(picture.slice(picture.indexOf(',') + 1), 'base64'));
    if (i % 30 === 0) console.log(`${i}/${frames}`);
  }
  video.stdin.end();
  await once(video, 'close');
} finally {
  await browser.close();
}
