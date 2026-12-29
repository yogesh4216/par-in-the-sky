import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Course, Hole } from '../../src/sim/types.ts';

export const HOLE_FOLDER = join(import.meta.dirname, '../../src/holes');

/** The hole files in playing order. Read from disk every time, so a change counts at once, even in a running server. */
export function holeFiles(folder = HOLE_FOLDER): string[] {
  return readdirSync(folder).filter((name) => /^\d-.*\.json$/.test(name)).sort();
}

export function readCourse(folder = HOLE_FOLDER): Course {
  return holeFiles(folder).map((name) => {
    const hole = JSON.parse(readFileSync(join(folder, name), 'utf8')) as Hole;
    const wrong = checkHole(hole);
    if (wrong) throw new Error(`src/holes/${name}: ${wrong}`);
    return hole;
  });
}

const numbers = (list: unknown, lengths: readonly number[]): boolean =>
  Array.isArray(list) && lengths.includes(list.length) && list.every((n) => typeof n === 'number' && Number.isFinite(n));

/** Says what is wrong with a hole file, or nothing. */
export function checkHole(hole: Hole): string | null {
  if (typeof hole.name !== 'string' || hole.name === '') return 'name is missing';
  if (!numbers(hole.tee, [2]) || !numbers(hole.cup, [2])) return 'tee and cup must be [x, y]';
  if (!Array.isArray(hole.land) || hole.land.length === 0 || !hole.land.every((part) => numbers(part, [3, 5]))) return 'land must hold [x, y, r] or [x0, y0, x1, y1, r]';
  if (!(hole.walls ?? []).every((wall) => numbers(wall, [4]))) return 'walls must hold [x0, y0, x1, y1]';
  if (!(hole.bumpers ?? []).every((bumper) => numbers(bumper, [3]))) return 'bumpers must hold [x, y, r]';
  if (hole.tilt && !numbers(hole.tilt, [2])) return 'tilt must be [x, y]';
  if (hole.ramp && !numbers([hole.ramp.x, hole.ramp.top, hole.ramp.bottom], [3])) return 'ramp needs x, top and bottom';
  if (hole.gate && !numbers([hole.gate.x, hole.gate.y, hole.gate.swing, hole.gate.seconds], [4])) return 'gate needs x, y, swing and seconds';
  if (hole.bowl && !numbers([hole.bowl.radius, hole.bowl.pull], [2])) return 'bowl needs radius and pull';
  return null;
}
