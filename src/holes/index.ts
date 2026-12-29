import type { Course, Hole } from '../sim/types.ts';
import firstTee from './1-first-tee.json' with { type: 'json' };
import corner from './2-corner.json' with { type: 'json' };
import leap from './3-leap.json' with { type: 'json' };
import sideHill from './4-side-hill.json' with { type: 'json' };
import pinball from './5-pinball.json' with { type: 'json' };
import tightrope from './6-tightrope.json' with { type: 'json' };
import gate from './7-gate.json' with { type: 'json' };
import zigzag from './8-zigzag.json' with { type: 'json' };
import cloudNine from './9-cloud-nine.json' with { type: 'json' };

/** The nine holes in the order they are played. Everything about a hole is in its file. */
export const COURSE = [firstTee, corner, leap, sideHill, pinball, tightrope, gate, zigzag, cloudNine] as unknown as readonly Hole[];

/** Short mark of a course. It changes when any shape changes, because then older recordings no longer fit. */
export function courseVersion(course: Course): string {
  const shapes = JSON.stringify(course.map(({ name: _, ...shape }) => shape));
  let hash = 0x811c9dc5;
  for (let i = 0; i < shapes.length; i++) hash = Math.imul(hash ^ shapes.charCodeAt(i), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

export const COURSE_VERSION = courseVersion(COURSE);
