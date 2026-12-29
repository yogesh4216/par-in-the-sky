/** 1st, 2nd, 3rd, 11th … */
export function nth(n: number): string {
  const tens = n % 100;
  return n + (tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
}

/** Race ticks as seconds with one digit: "52.3". */
export const seconds = (ticks: number): string => (ticks / 120).toFixed(1);

/** "1 player", "2 players" */
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
