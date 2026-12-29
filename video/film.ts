/** Makes the scenes: `node video/film.ts [scene …]`. `--look 1,2.5,4` only takes pictures of these seconds. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { ORDER } from './order.ts';

const words = process.argv.slice(2);
const lookAt = words.includes('--look') ? words.splice(words.indexOf('--look'), 2)[1]!.split(',').map(Number) : null;
const out = process.env.FILM_OUT ?? join(import.meta.dirname, 'out');
mkdirSync(out, { recursive: true });

const server = await createServer({ configFile: join(import.meta.dirname, 'vite.config.ts'), logLevel: 'error' });
const port = 4190 + Math.floor(Math.random() * 400);
await server.listen(port);
const browser = await chromium.launch({ args: ['--force-color-profile=srgb', '--disable-lcd-text'] });

async function shoot(name: string): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  await context.addInitScript({ path: join(import.meta.dirname, 'clock.js') });
  await context.exposeFunction('setNetwork', (on: boolean) => context.setOffline(!on));
  const page = await context.newPage();
  page.on('pageerror', (error) => console.log(name, 'ERROR', error.stack?.slice(0, 700)));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') console.log(name, message.type(), message.text().slice(0, 300));
  });
  await page.goto(`http://127.0.0.1:${port}/video/studio.html`);
  await page.waitForFunction(() => 'studio' in window);
  const { seconds, lines, marks } = await page.evaluate((name) => (window as any).studio.open(name), name);
  const frames = Math.round(seconds * 60);
  const session = await context.newCDPSession(page);
  const kind = ['stills', 'cover'].includes(name) ? { format: 'png' as const } : { format: 'jpeg' as const, quality: 97, optimizeForSpeed: true };
  const picture = async () => Buffer.from((await session.send('Page.captureScreenshot', kind)).data, 'base64');
  const began = Date.now();

  if (lookAt) {
    const wanted = new Set(lookAt.map((second) => Math.min(frames - 1, Math.round(second * 60))));
    for (let i = 0; i <= Math.max(...wanted); i++) {
      await page.evaluate((i) => (window as any).studio.frame(i), i);
      if (wanted.has(i)) writeFileSync(join(out, `${name}-${(i / 60).toFixed(2)}.${kind.format}`), await picture());
    }
  } else {
    const film = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', '60', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', '-g', '60', join(out, `${name}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < frames; i++) {
      await page.evaluate((i) => (window as any).studio.frame(i), i);
      if (!film.stdin.write(await picture())) await once(film.stdin, 'drain');
    }
    film.stdin.end();
    await once(film, 'close');
    const sounds: string[] = await page.evaluate(() => (window as any).studio.sounds());
    sounds.forEach((sound, i) => writeFileSync(join(out, `${name}-${i}.f32`), Buffer.from(sound, 'base64')));
    writeFileSync(join(out, `${name}.json`), JSON.stringify({ seconds: frames / 60, lines, marks, sounds: sounds.length }, null, 1));
  }
  console.log(name, `${seconds.toFixed(1)} s,`, `${((Date.now() - began) / frames).toFixed(0)} ms per picture,`, JSON.stringify(await page.evaluate(() => (window as any).studio.report())));
  await context.close();
}

// Four scenes at the same time.
const left = words.length > 0 ? words : [...ORDER];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let name = left.shift(); name; name = left.shift()) {
    try {
      await shoot(name);
    } catch (reason) {
      console.log(name, 'FAILED', reason);
      process.exitCode = 1;
    }
  }
}));
await browser.close();
await server.close();
