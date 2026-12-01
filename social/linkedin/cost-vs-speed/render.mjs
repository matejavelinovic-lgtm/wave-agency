#!/usr/bin/env node
/*
 * Renders animation.html frame by frame with Playwright, then encodes:
 *   out/cost-vs-speed.gif  gifski (falls back to an ffmpeg palette), kept under the size cap
 *   out/cost-vs-speed.mp4  H.264, for when a native video upload is preferred
 *
 *   node render.mjs                     full render + encode
 *   node render.mjs --stills 0,3.2,8    PNGs at those times into out/stills/
 *   node render.mjs --max-mb 10         GIF size cap (default 10)
 *   node render.mjs --keep-frames       keep the PNG frames in out/frames/
 *
 * Every frame is a pure function of time (window.renderAt), so the output is
 * deterministic and the last frame flows into the first.
 */
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(here, 'out');
const name = 'cost-vs-speed';
const FPS = 30;

const args = process.argv.slice(2);
const arg = (flag) => {
  const i = args.indexOf(flag);
  return i === -1 ? null : args[i + 1];
};
const stills = arg('--stills');
const maxMB = parseFloat(arg('--max-mb') ?? '10');
const keepFrames = args.includes('--keep-frames');

const which = (bin) => {
  const candidates = [bin, path.join(os.homedir(), '.cargo', 'bin', bin)];
  return candidates.find((c) => spawnSync(c, ['--version'], { stdio: 'ignore' }).status === 0) ?? null;
};

fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(here, 'animation.html')).href + '?capture');
await page.evaluate(() => window.animationReady);
const { total } = await page.evaluate(() => window.loopInfo);
const stage = page.locator('#stage');

async function shot(t, file) {
  await page.evaluate((tt) => window.renderAt(tt), t);
  await stage.screenshot({ path: file, animations: 'disabled' });
}

if (stills) {
  const dir = path.join(outDir, 'stills');
  fs.mkdirSync(dir, { recursive: true });
  for (const t of stills.split(',').map(Number)) {
    const file = path.join(dir, `t${t.toFixed(2)}.png`);
    await shot(t, file);
    console.log(file);
  }
  await browser.close();
  process.exit(0);
}

const frameDir = keepFrames
  ? path.join(outDir, 'frames')
  : fs.mkdtempSync(path.join(os.tmpdir(), `${name}-frames-`));
fs.rmSync(frameDir, { recursive: true, force: true });
fs.mkdirSync(frameDir, { recursive: true });
const frames = Math.round(total * FPS);
const started = Date.now();
for (let i = 0; i < frames; i++) {
  await shot(i / FPS, path.join(frameDir, `f${String(i).padStart(4, '0')}.png`));
  if (i % 30 === 0) process.stdout.write(`\rframe ${i + 1}/${frames}`);
}
await browser.close();
console.log(`\rrendered ${frames} frames in ${((Date.now() - started) / 1000).toFixed(1)}s`);

// Frame 0 doubles as the poster/still LinkedIn may show before playback.
fs.copyFileSync(path.join(frameDir, 'f0000.png'), path.join(outDir, `${name}-first-frame.png`));

const framePaths = fs.readdirSync(frameDir).filter((f) => f.endsWith('.png')).sort()
  .map((f) => path.join(frameDir, f));
const gif = path.join(outDir, `${name}.gif`);
const mb = (f) => fs.statSync(f).size / 1024 / 1024;

const gifski = which('gifski');
if (gifski) {
  // Start at full quality (lower settings leave faint ghosts of moving text on
  // the dark background) and walk down only if the GIF is over the cap.
  for (const q of [100, 95, 90, 85, 80, 70, 60]) {
    execFileSync(gifski, ['--fps', String(FPS), '--width', '1080', '--quality', String(q),
      '--repeat', '0', '--quiet', '-o', gif, ...framePaths]);
    console.log(`gifski quality ${q}: ${mb(gif).toFixed(2)} MB`);
    if (mb(gif) <= maxMB) break;
  }
} else {
  console.log('gifski not found, using the ffmpeg palette path');
  const pattern = path.join(frameDir, 'f%04d.png');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', pattern,
    '-filter_complex',
    '[0:v]split[a][b];[a]palettegen=max_colors=256:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle',
    '-loop', '0', gif]);
  console.log(`ffmpeg gif: ${mb(gif).toFixed(2)} MB`);
}

const mp4 = path.join(outDir, `${name}.mp4`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS),
  '-i', path.join(frameDir, 'f%04d.png'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4]);
console.log(`mp4: ${mb(mp4).toFixed(2)} MB`);

if (!keepFrames) fs.rmSync(frameDir, { recursive: true, force: true });
console.log(`done: ${path.relative(process.cwd(), gif)}`);
