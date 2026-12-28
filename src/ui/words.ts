import type { CivilDate } from '../machine/calendar.ts';
import { EGYPTIAN_MONTHS } from '../machine/calendar.ts';
import { CORINTHIAN_MONTHS, GAMES, ZODIAC, glyphAt, metonicAt } from '../machine/dials.ts';
import type { Readings } from '../machine/dials.ts';
import type { ShaftId } from '../machine/gears.ts';
import type { Eclipse } from '../sky/sky.ts';

/** All the sentences on the page, kept away from the page so they can be tested. */
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export const sayDate = (d: CivilDate): string => `${d.day} ${MONTHS[d.month - 1]} ${d.year}`;

export const signOf = (longitude: number): string => ZODIAC[Math.floor(longitude / 30) % 12]?.[1] ?? '';

export const sayPlace = (longitude: number): string => `${Math.floor(longitude % 30) + 1}° ${signOf(longitude)}`;

const PHASES = [
  'new Moon', 'waxing crescent', 'half Moon, waxing', 'waxing gibbous',
  'full Moon', 'waning gibbous', 'half Moon, waning', 'waning crescent',
] as const;
export const sayPhase = (phase: number): string => PHASES[Math.floor(((phase + 22.5) % 360) / 45)] ?? '';

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const nth = (n: number): string => ['first', 'second', 'third', 'fourth'][n] ?? String(n + 1);

export function sayHeadline(r: Readings): string {
  const phase = sayPhase(r.phase);
  return `The machine puts the Sun in ${signOf(r.sun)} and a ${phase} in ${signOf(r.moon)}.`;
}

export function sayEgyptian({ month, day }: Readings['egyptian']): string {
  return `${month === 12 ? 'Epagomenal day' : EGYPTIAN_MONTHS[month]?.[1]} ${day}`;
}

export function sayMetonic(months: number): { main: string; note: string } {
  const m = metonicAt(months);
  return {
    main: `${CORINTHIAN_MONTHS[m.name]?.[1]}${m.repeat ? ', repeated' : ''}, year ${m.year}`,
    note: `Month ${m.month} of 235`,
  };
}

export function sayGames(turn: number): { main: string; note: string } {
  const y = Math.floor(turn);
  const pair = GAMES[y] ?? GAMES[0];
  return { main: `${pair[0]} and ${pair[1]} games`, note: `${capital(nth(y))} year of four` };
}

export const sayCallippic = (turn: number): string => `${capital(nth(Math.floor(turn)))} 19-year cycle of four`;

export function sayExeligmos(turn: number): string {
  const hours = Math.floor(turn) * 8;
  return hours ? `Add ${hours} hours to eclipse times` : 'Add nothing to eclipse times';
}

export function saySaros(months: number): { main: string; note: string } {
  const g = glyphAt(months);
  const what = g.moon && g.sun ? 'Eclipses of the Moon and Sun possible' : g.moon ? 'Eclipse of the Moon possible' : g.sun ? 'Eclipse of the Sun possible' : 'No eclipse sign';
  return { main: what, note: `Month ${Math.floor(months) + 1} of 223` };
}

export function sayEclipses(found: readonly Eclipse[], dateOf: (jd: number) => string): string {
  if (!found.length) return 'No eclipse happened anywhere on Earth that month.';
  const each = found.map((e) => `${e.kind === 'annular' ? 'an annular' : `a ${e.kind}`} eclipse of the ${e.body === 'sun' ? 'Sun' : 'Moon'} on ${dateOf(e.jd)}`);
  return `The sky gave ${each.join(', and ')}.`;
}

const POINTER: Partial<Record<ShaftId, string>> = {
  b: 'the Sun pointer', moon: 'the Moon pointer', phase: 'the Moon ball', n: 'the 19-year calendar', o: 'the games dial',
  q: 'the 76-year dial', g: 'the eclipse dial', i: 'the 54-year dial',
};

export function sayList(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

/** What pulling a wheel does, in terms of things one can see. */
export function sayStops(shafts: readonly ShaftId[]): string {
  if (shafts.includes('b')) return 'Pull it and the whole machine stops.';
  const seen = (Object.keys(POINTER) as ShaftId[]).filter((s) => shafts.includes(s)).map((s) => POINTER[s] as string);
  if (!seen.length) return shafts.length ? 'Pull it and no pointer stops, but one goes subtly wrong.' : 'Its shaft has already stopped.';
  return `Pull it and ${sayList(seen)} ${seen.length > 1 ? 'stop' : 'stops'}.`;
}
