/**
 * The robot lab as a tool for Junie. Junie starts this file by itself, see `.junie/mcp/mcp.json`.
 * Every test reads the hole files again, so a change counts at once.
 */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readCourse } from './lab/course.ts';
import { describeCourse, describeHole, measureCourse, measureHole } from './lab/measure.ts';
import { drawHole } from './lab/picture.ts';

const HISTORY = join(import.meta.dirname, '../lab');
mkdirSync(HISTORY, { recursive: true });
/** Every test leaves a line and a picture in the lab folder, so a repair can be followed afterwards. */
const remember = (what: string, hole: number, report: unknown) => {
  const at = new Date().toISOString();
  appendFileSync(join(HISTORY, 'history.jsonl'), `${JSON.stringify({ at, what, hole, report })}\n`);
  return at.replace(/[:.]/g, '-');
};

const text = (content: string) => ({ content: [{ type: 'text' as const, text: content }] });
/** A mistake in a hole file comes back as an answer Junie can read. */
const answer = async (work: () => Promise<ReturnType<typeof text>>) => {
  try {
    return await work();
  } catch (error) {
    return { ...text(error instanceof Error ? error.message : String(error)), isError: true };
  }
};

const server = new McpServer({ name: 'robot-lab', version: '1.0.0' });
const hole = z.number().int().min(1).max(9).describe('Number of the hole, 1 to 9');

server.registerTool('test_hole', {
  title: 'Test one hole',
  description: 'Lets 1,000 beginner robots and 500 typical robots play one hole and says whether it passes rule C (at most 5% of beginners are moved on by the 20 second limit), how often balls fall, and where. Takes about 3 seconds. Run it after every change of a hole file.',
  inputSchema: { hole },
}, ({ hole }) => answer(async () => {
  const course = readCourse();
  const report = await measureHole(course, hole);
  const { stops, drops, ...numbers } = report;
  const name = remember('test_hole', hole, { ...numbers, shape: course[hole - 1] });
  writeFileSync(join(HISTORY, `hole-${hole}-${name}.png`), drawHole(course[hole - 1]!, stops, drops));
  return text(describeHole(report));
}));

server.registerTool('test_course', {
  title: 'Test the whole course',
  description: 'Lets 2,800 robots play all nine holes and checks the five course rules A to E. Takes about 30 seconds. Run it once at the end, when the hole passes.',
  inputSchema: {},
}, () => answer(async () => {
  const report = await measureCourse(readCourse());
  remember('test_course', 0, report);
  return text(describeCourse(report));
}));

server.registerTool('show_hole', {
  title: 'Show a hole from above',
  description: 'A picture of one hole. Blue dots: a beginner\'s ball stopped here. Red dots: it fell off here. White dot: tee. Dark circle: cup.',
  inputSchema: { hole },
}, ({ hole }) => answer(async () => {
  const course = readCourse();
  const report = await measureHole(course, hole, 1, 400);
  const picture = drawHole(course[hole - 1]!, report.stops, report.drops);
  return { content: [{ type: 'image' as const, data: picture.toString('base64'), mimeType: 'image/png' }, ...text(describeHole(report)).content] } as unknown as ReturnType<typeof text>;
}));

await server.connect(new StdioServerTransport());
