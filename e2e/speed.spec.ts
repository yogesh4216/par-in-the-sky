import { test } from '@playwright/test';
import { open } from './helpers.ts';
test('speed @everywhere', async ({ page, browserName }) => {
  await open(page, './');
  const r = await page.evaluate(async () => {
    const { game } = (window as any).parInTheSky; const out: Record<string, unknown> = {};
    game.start(); for (let i = 0; i < 400; i++) { game.touched(); game.advance(1 / 60); }
    const frames = (ms: number) => new Promise<string>((done) => { let n = 0; const from = performance.now(); let work = 0; const draw = game.draw; game.draw = (t: number) => { const a = performance.now(); draw.call(game, t); work += performance.now() - a; }; const f = () => { n++; game.touched(); if (performance.now() - from < ms) requestAnimationFrame(f); else { game.draw = draw; done(`${(n / (ms / 1000)).toFixed(1)} fps, draw ${(work / n).toFixed(1)} ms`); } }; requestAnimationFrame(f); });
    out.everything = await frames(3000);
    const proto = CanvasRenderingContext2D.prototype; const image = proto.drawImage, ellipse = proto.ellipse, fill = proto.fill;
    const stage = game.stage.canvas;
    proto.drawImage = function (this: any, img: any, ...a: any[]) { const big = (a[2] ?? img.width) * (a[3] ?? img.height); if (this.canvas === stage && big > 20000) return; return (image as any).call(this, img, ...a); } as any;
    out.withoutSkyAndIsland = await frames(2000);
    proto.drawImage = function (this: any, img: any, ...a: any[]) { const big = (a[2] ?? img.width) * (a[3] ?? img.height); if (this.canvas === stage && big > 20000 && big < 600000) return; return (image as any).call(this, img, ...a); } as any;
    out.withoutClouds = await frames(2000);
    proto.drawImage = function (this: any, img: any, ...a: any[]) { const big = (a[2] ?? img.width) * (a[3] ?? img.height); if (this.canvas === stage && big <= 20000) return; return (image as any).call(this, img, ...a); } as any;
    proto.ellipse = function () {} as any;
    out.withoutBalls = await frames(2000);
    proto.drawImage = image; proto.ellipse = ellipse;
    const side = document.querySelector<HTMLElement>('.side')!; side.style.display = 'none'; await new Promise((r) => setTimeout(r, 300));
    out.withoutMap = await frames(2000);
    proto.drawImage = function () {} as any; proto.fill = function () {} as any;
    out.nothingPainted = await frames(2000);
    proto.drawImage = image; proto.fill = fill;
    stage.style.display = 'none';
    out.stageHidden = await frames(2000);
    return out;
  });
  console.log(browserName, JSON.stringify(r, null, 1));
});
