import { test } from '@playwright/test';
import { open } from './helpers.ts';
test('speed @everywhere', async ({ page, browserName }) => {
  await open(page, './');
  const r = await page.evaluate(async () => {
    const { game } = (window as any).parInTheSky; const out: Record<string, unknown> = {};
    const proto = CanvasRenderingContext2D.prototype as any; const spent: Record<string, [number, number]> = {};
    for (const name of ['fill', 'stroke', 'drawImage', 'clip', 'fillRect', 'arc', 'fillText', 'strokeText', 'getImageData', 'createRadialGradient', 'clearRect', 'beginPath', 'save', 'restore']) {
      const original = proto[name]; proto[name] = function (...a: any[]) { const t = performance.now(); const x = original.apply(this, a); const s = (spent[name] ??= [0, 0]); s[0]++; s[1] += performance.now() - t; return x; };
    }
    const take = (name: string) => { out[name] = Object.entries(spent).filter(([, s]) => s[1] > 1).map(([k, s]) => `${k} ${s[0]}x ${s[1].toFixed(0)}ms`).join(', '); for (const k of Object.keys(spent)) delete spent[k]; };
    const time = (name: string, f: () => void) => { for (const k of Object.keys(spent)) delete spent[k]; const a = performance.now(); f(); game.stage.canvas.getContext('2d').getImageData(0, 0, 1, 1); const ms = performance.now() - a; take(name); out[name] = `${ms.toFixed(0)} ms: ${out[name]}`; };
    game.start(); for (let i = 0; i < 400; i++) { game.touched(); game.advance(1 / 60); }
    let t = 1; const draw = () => game.draw(t += 1 / 60);
    time('first draw', draw); time('second draw', draw); time('third draw', draw); time('fourth draw', draw);
    for (let hole = 1; hole < 9; hole++) time(`island ${hole + 1}`, () => { game.stage.slideTo(hole); game.stage.update(1); draw(); });
    return out;
  });
  console.log(browserName, JSON.stringify(r, null, 1));
});
