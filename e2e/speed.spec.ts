import { test } from '@playwright/test';
import { open } from './helpers.ts';
test('speed @everywhere', async ({ page, browserName }) => {
  await open(page, './');
  const r = await page.evaluate(async () => {
    const { game } = (window as any).parInTheSky; const out: Record<string, unknown> = {};
    out.agent = navigator.userAgent; out.density = devicePixelRatio;
    game.start(); for (let i = 0; i < 400; i++) { game.touched(); game.advance(1 / 60); }
    const frames = (ms: number) => new Promise<string>((done) => { let n = 0; const from = performance.now(); let last = from; const gaps: number[] = []; let work = 0; const draw = game.draw; game.draw = (t: number) => { const a = performance.now(); draw.call(game, t); work += performance.now() - a; }; const f = () => { n++; const now = performance.now(); gaps.push(now - last); last = now; game.touched(); if (now - from < ms) requestAnimationFrame(f); else { game.draw = draw; gaps.sort((a, b) => a - b); done(`${(n / (ms / 1000)).toFixed(1)} fps, draw ${(work / n).toFixed(1)} ms, longest gaps ${gaps.slice(-3).map((g) => g.toFixed(0)).join(' ')} ms`); } }; requestAnimationFrame(f); });
    out.first = await frames(3000);
    for (let i = 2; i < 7; i++) { out['part ' + i] = await frames(2000); out['pixels ' + i] = game.stage.canvas.width; }
    let t = 1; const draw = () => game.draw(t += 1 / 60);
    const time = (name: string, f: () => void) => { const a = performance.now(); f(); game.stage.canvas.getContext('2d').getImageData(0, 0, 1, 1); out[name] = `${(performance.now() - a).toFixed(0)} ms`; };
    time('one draw', draw); time('one draw again', draw);
    for (let hole = 1; hole < 9; hole++) time(`island ${hole + 1}`, () => { game.stage.slideTo(hole); game.stage.update(1); draw(); });
    return out;
  });
  console.log(browserName, JSON.stringify(r, null, 1));
});
