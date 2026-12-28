import { SHAFTS, pinToSlot } from './engine.ts';
import type { Angles } from './engine.ts';

/**
 * How the machine was set, once, by hand.
 *
 * After 2,000 years the original would have drifted badly, so this one is set on
 * the total solar eclipse of 29 March 2006, whose path crossed Kastellorizo. The
 * numbers below are where the average Sun and Moon stood that day. They are the
 * only astronomy the machine is ever given. From there it runs on teeth alone.
 */
const DEG = Math.PI / 180;

/** The mean new moon of 29 March 2006, as a Julian Date (UT). */
export const SETTING_JD = 2453823.9523;
/** Mean longitude of the Sun, and so of the mean new Moon. */
export const SUN_AT_SETTING = 6.7105 * DEG;
/** Mean longitude of the Moon's perigee. */
export const PERIGEE_AT_SETTING = 337.2364 * DEG;
/** How far the mean Moon was past the point where its path crosses the Sun's, in turns. */
export const NODE_AT_SETTING = 0.0065;

/** One turn of the great wheel: the 365¼-day year behind the 76-year dial. */
export const DAYS_PER_TURN = 365.25;

/** Months begin at the first visible crescent, about this long after conjunction. */
export const CRESCENT_DELAY_DAYS = 1.5;
/** The same delay as a share of a month, using the machine's own month. */
export const CRESCENT_DELAY_MONTHS = CRESCENT_DELAY_DAYS / ((19 / 235) * DAYS_PER_TURN);

/**
 * Months completed on the 235-month spiral when the crescent after the setting
 * appears. Six more reach the new moon of 22 September 2006, which opens year 1.
 */
export const METONIC_MONTHS_AT_SETTING = 229;
/** That autumn opened a third games year, counting on from the first Olympiad in 776 BC. */
const GAMES_TURN_AT_YEAR_1 = 0.5;

const TAU = 2 * Math.PI;

export function handSetting(): Angles {
  const at = Object.fromEntries(SHAFTS.map((s) => [s, 0])) as Angles;
  const anomaly = SUN_AT_SETTING - PERIGEE_AT_SETTING;
  at.b = SUN_AT_SETTING;
  at.eCar = -PERIGEE_AT_SETTING;
  at.eIn = at.eCar - anomaly;
  at.k1 = at.eCar + anomaly;
  at.k2 = at.eCar + pinToSlot(anomaly);
  at.eOut = at.eCar - pinToSlot(anomaly);
  at.moon = -at.eOut;
  at.phase = at.moon - at.b;

  const month = METONIC_MONTHS_AT_SETTING - CRESCENT_DELAY_MONTHS;
  const yearsToYear1 = ((235 - month) * 19) / 235;
  // Back pointers that turn clockwise for someone facing the back are negative here.
  at.n = -TAU * 5 * (month / 235);
  at.q = (TAU * yearsToYear1) / 76;
  at.o = TAU * (GAMES_TURN_AT_YEAR_1 - yearsToYear1 / 4);
  at.g = TAU * 4 * (CRESCENT_DELAY_MONTHS / 223);
  at.i = at.g / 12;
  return at;
}
