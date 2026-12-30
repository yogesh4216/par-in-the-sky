/** 1st, 2nd, 3rd, 11th … */
export function nth(n: number): string {
  const tens = n % 100;
  return n + (tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
}

/** Race ticks as seconds with one digit: "52.3". */
export const seconds = (ticks: number): string => (ticks / 120).toFixed(1);

/** The time between two balls: "0.3 s". A gap that would read "0.0 s" gets words. */
export const gap = (ticks: number): string => (seconds(Math.abs(ticks)) === '0.0' ? 'less than 0.1 s' : `${seconds(Math.abs(ticks))} s`);

/** What par is right now. */
export const parText = (par: { readonly ticks: number; readonly byRobots: boolean }): string => `${seconds(par.ticks)} s, ${par.byRobots ? 'the middle time of the robots' : "today's middle time"}`;

/** "1 player", "2 players" */
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
