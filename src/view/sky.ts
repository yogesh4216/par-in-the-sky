const TURN = Math.PI * 2;

/** One soft cloud, painted once. */
function paintCloud(size: number, density: number): HTMLCanvasElement {
  const image = document.createElement('canvas');
  image.width = Math.ceil(size * 6 * density);
  image.height = Math.ceil(size * 2.9 * density);
  const pen = image.getContext('2d')!;
  pen.scale(density, density);
  for (const [down, colour] of [[size * 0.22, '#9fcdf0'], [0, '#ffffff']] as const) {
    pen.fillStyle = colour;
    pen.beginPath();
    for (let i = 0; i < 7; i++) {
      const x = size * 3 + (i - 3) * size * 0.72;
      const r = size * (0.55 + 0.5 * Math.sin(((i + 0.8) / 7.6) * Math.PI));
      pen.moveTo(x + r, size * 1.3 + down);
      pen.arc(x, size * 1.3 + down, r, 0, TURN);
    }
    pen.fill();
  }
  return image;
}

export interface Sky {
  draw(pen: CanvasRenderingContext2D, seconds: number): void;
}

/** [place across, place down, size, strength, speed] as shares of the screen. */
const CLOUDS = [
  [0.86, 0.17, 0.06, 0.5, 0.5], [0.3, 0.3, 0.045, 0.35, 0.35], [0.07, 0.56, 0.07, 0.5, 0.6], [0.95, 0.6, 0.06, 0.45, 0.45],
  [0.58, 0.97, 0.13, 0.8, 1], [0.12, 1, 0.12, 0.85, 0.9], [0.97, 0.99, 0.11, 0.8, 1.1],
] as const;

/** Blue sky with a sun and slowly drifting clouds. The clouds stand still while `seconds` stands still. `sun` is its place as shares of the screen. */
export function makeSky(width: number, height: number, density: number, sun: readonly [number, number] = [0.27, 0.15]): Sky {
  const back = document.createElement('canvas');
  back.width = Math.ceil(width * density);
  back.height = Math.ceil(height * density);
  const pen = back.getContext('2d')!;
  pen.scale(density, density);
  const blue = pen.createLinearGradient(0, 0, 0, height);
  blue.addColorStop(0, '#1467bd');
  blue.addColorStop(0.62, '#58b7ec');
  blue.addColorStop(1, '#d8f1f5');
  pen.fillStyle = blue;
  pen.fillRect(0, 0, width, height);
  const short = Math.min(width, height);
  const [sunX, sunY] = [width * sun[0], height * sun[1]];
  const glow = pen.createRadialGradient(sunX, sunY, 0, sunX, sunY, short * 0.7);
  glow.addColorStop(0, 'rgba(255,255,255,.62)');
  glow.addColorStop(0.25, 'rgba(255,255,255,.22)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  pen.fillStyle = glow;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = '#fff3bf';
  pen.beginPath();
  pen.arc(sunX, sunY, short * 0.075, 0, TURN);
  pen.fill();

  const clouds = CLOUDS.map(([x, y, size, strength, speed]) => ({ x, y, strength, speed, size: short * size, image: paintCloud(short * size, density) }));
  return {
    draw(target, seconds) {
      target.drawImage(back, 0, 0, width, height);
      for (const cloud of clouds) {
        const wide = cloud.size * 6;
        const track = width + wide * 1.2;
        const x = (((cloud.x * width + wide * 0.6 + seconds * cloud.speed * short * 0.006) % track) + track) % track - wide * 0.6;
        target.globalAlpha = cloud.strength;
        target.drawImage(cloud.image, x - wide / 2, cloud.y * height - cloud.size * 1.3, wide, cloud.size * 2.9);
      }
      target.globalAlpha = 1;
    },
  };
}
