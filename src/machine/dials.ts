import type { Angles } from './engine.ts';
import { DAYS_PER_TURN, NODE_AT_SETTING, SETTING_JD, SUN_AT_SETTING } from './setting.ts';
import { egyptianDate, egyptianDayOfYear } from './calendar.ts';
import { crankTurnsPerYear } from './engine.ts';

const TAU = 2 * Math.PI;
export const mod = (x: number, m: number): number => ((x % m) + m) % m;

export const crankAngleFor = (jd: number): number => ((jd - SETTING_JD) / DAYS_PER_TURN) * crankTurnsPerYear * TAU;
export const dateForCrank = (angle: number): number => SETTING_JD + (angle / TAU / crankTurnsPerYear) * DAYS_PER_TURN;

/** Signs as they are spelled on the dial. Libra is still the Claws of the Scorpion. */
export const ZODIAC = [
  ['ΚΡΙΟΣ', 'Aries'], ['ΤΑΥΡΟΣ', 'Taurus'], ['ΔΙΔΥΜΟΙ', 'Gemini'], ['ΚΑΡΚΙΝΟΣ', 'Cancer'],
  ['ΛΕΩΝ', 'Leo'], ['ΠΑΡΘΕΝΟΣ', 'Virgo'], ['ΧΗΛΑΙ', 'Libra'], ['ΣΚΟΡΠΙΟΣ', 'Scorpio'],
  ['ΤΟΞΟΤΗΣ', 'Sagittarius'], ['ΑΙΓΟΚΕΡΩΣ', 'Capricorn'], ['ΥΔΡΟΧΟΟΣ', 'Aquarius'], ['ΙΧΘΥΕΣ', 'Pisces'],
] as const;

/** Month names of the 19-year dial, from a calendar of the Corinthian family. */
export const CORINTHIAN_MONTHS = [
  ['ΦΟΙΝΙΚΑΙΟΣ', 'Phoinikaios'], ['ΚΡΑΝΕΙΟΣ', 'Kraneios'], ['ΛΑΝΟΤΡΟΠΙΟΣ', 'Lanotropios'],
  ['ΜΑΧΑΝΕΥΣ', 'Machaneus'], ['ΔΩΔΕΚΑΤΕΥΣ', 'Dodekateus'], ['ΕΥΚΛΕΙΟΣ', 'Eukleios'],
  ['ΑΡΤΕΜΙΣΙΟΣ', 'Artemisios'], ['ΨΥΔΡΕΥΣ', 'Psydreus'], ['ΓΑΜΕΙΛΙΟΣ', 'Gameilios'],
  ['ΑΓΡΙΑΝΙΟΣ', 'Agrianios'], ['ΠΑΝΑΜΟΣ', 'Panamos'], ['ΑΠΕΛΛΑΙΟΣ', 'Apellaios'],
] as const;

export const GAMES = [
  ['Isthmian', 'Olympic'], ['Nemean', 'Naan'], ['Isthmian', 'Pythian'], ['Nemean', 'Halieian'],
] as const;

export interface MetonicMonth {
  /** 1 to 19. */
  readonly year: number;
  /** Index into {@link CORINTHIAN_MONTHS}. */
  readonly name: number;
  /** The second month of that name in a 13-month year. */
  readonly repeat: boolean;
}

/**
 * Which of the 235 months is which. Seven of the 19 years need a 13th month. The
 * dial's own choice of years is only partly legible, so the seven are spread as
 * evenly as whole numbers allow, and the last month is the one repeated.
 */
export const METONIC: readonly MetonicMonth[] = Array.from({ length: 19 }, (_, y) => {
  const start = Math.ceil((y * 235) / 19);
  const length = Math.ceil(((y + 1) * 235) / 19) - start;
  return Array.from({ length }, (_m, i) => ({ year: y + 1, name: Math.min(i, 11), repeat: i === 12 }));
}).flat();

export interface Glyph {
  readonly moon: boolean;
  readonly sun: boolean;
}

/** Eclipse possibilities of each kind in one 223-month cycle: 2 × 242 node passages less 2 × 223 months. */
export const POSSIBILITIES = 2 * 242 - 2 * 223;

/**
 * The eclipse signs of the 223-month spiral, from one piece of arithmetic: 223
 * months hold 242 passages of the Moon through its node. The 38 full moons and
 * 38 new moons that fall nearest a node get a sign, Σ for the Moon (Selene) and
 * Η for the Sun (Helios).
 *
 * The original carries fewer signs, because its maker also left out solar
 * eclipses that Greece could not see. This dial marks them all.
 */
export const SAROS: readonly Glyph[] = (() => {
  const distance = (months: number): number => {
    const half = mod(2 * (NODE_AT_SETTING + (months * 242) / 223), 1);
    return Math.min(half, 1 - half);
  };
  const nearest = (offset: number): Set<number> =>
    new Set(
      Array.from({ length: 223 }, (_, i) => ({ i, d: distance(i + offset) }))
        .sort((p, q) => p.d - q.d)
        .slice(0, POSSIBILITIES)
        .map((x) => x.i),
    );
  const moon = nearest(0.5);
  const sun = nearest(1);
  return Array.from({ length: 223 }, (_, i) => ({ moon: moon.has(i), sun: sun.has(i) }));
})();

/**
 * Where the start of the movable 365-day ring sits, as an angle. The Egyptian
 * year never leaps, so the ring is slipped back one day by hand every four years.
 */
export function calendarRing(jd: number): number {
  const dayAtSetting = egyptianDayOfYear(Math.round(SETTING_JD));
  const slips = Math.floor((jd - SETTING_JD) / (4 * DAYS_PER_TURN) + 0.5);
  return SUN_AT_SETTING - (TAU * (dayAtSetting + 0.5 + slips)) / 365;
}

export interface Readings {
  /** Degrees along the zodiac, 0 at the start of Aries. */
  readonly sun: number;
  readonly moon: number;
  /** 0 new, 90 first quarter, 180 full, 270 last quarter. */
  readonly phase: number;
  readonly egyptian: { readonly month: number; readonly day: number };
  /** 0 to 235, fractional: position along the 19-year spiral. */
  readonly metonic: number;
  /** 0 to 4 in turns of the games dial, one per year. */
  readonly games: number;
  /** 0 to 4, one per 19-year cycle. */
  readonly callippic: number;
  /** 0 to 223, fractional: position along the eclipse spiral. */
  readonly saros: number;
  /** 0 to 3, one per 18-year cycle. */
  readonly exeligmos: number;
}

const DEG = 180 / Math.PI;

/** Read the pointers against the scales engraved around them. */
export function read(at: Readonly<Angles>, ring: number): Readings {
  const backTurns = (a: number): number => -a / TAU;
  return {
    sun: mod(at.b * DEG, 360),
    moon: mod(at.moon * DEG, 360),
    phase: mod(at.phase * DEG, 360),
    egyptian: egyptianDate((mod(at.b - ring, TAU) / TAU) * 365),
    metonic: mod(backTurns(at.n) * 47, 235),
    games: mod((at.o / TAU) * 4, 4),
    callippic: mod(backTurns(at.q) * 4, 4),
    saros: mod((backTurns(at.g) * 223) / 4, 223),
    exeligmos: mod(backTurns(at.i) * 3, 3),
  };
}

export function glyphAt(saros: number): Glyph {
  return SAROS[Math.floor(mod(saros, 223))] ?? { moon: false, sun: false };
}

export function metonicAt(months: number): MetonicMonth & { month: number } {
  const i = Math.floor(mod(months, 235));
  return { ...(METONIC[i] as MetonicMonth), month: i + 1 };
}
