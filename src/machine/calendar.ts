/** Civil dates and day counts. A day number here is the Julian Date at 12:00 UT of that date. */
export interface CivilDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export function toDayNumber({ year, month, day }: CivilDate): number {
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

export function fromDayNumber(jdn: number): CivilDate {
  const a = Math.floor(jdn) + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  return {
    day: e - Math.floor((153 * m + 2) / 5) + 1,
    month: m + 3 - 12 * Math.floor(m / 10),
    year: 100 * b + d - 4800 + Math.floor(m / 10),
  };
}

/** Parses YYYY-MM-DD and rejects dates that do not exist, such as 30 February. */
export function parseIso(text: string): CivilDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!m) return null;
  const date = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  const back = fromDayNumber(toDayNumber(date));
  return back.year === date.year && back.month === date.month && back.day === date.day ? date : null;
}

export const toIso = ({ year, month, day }: CivilDate): string =>
  `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

export const EGYPTIAN_MONTHS = [
  ['ΘΩΘ', 'Thoth'], ['ΦΑΩΦΙ', 'Phaophi'], ['ΑΘΥΡ', 'Hathyr'], ['ΧΟΙΑΚ', 'Choiak'],
  ['ΤΥΒΙ', 'Tybi'], ['ΜΕΧΕΙΡ', 'Mecheir'], ['ΦΑΜΕΝΩΘ', 'Phamenoth'], ['ΦΑΡΜΟΥΘΙ', 'Pharmouthi'],
  ['ΠΑΧΩΝ', 'Pachon'], ['ΠΑΥΝΙ', 'Payni'], ['ΕΠΕΙΦΙ', 'Epeiph'], ['ΜΕΣΟΡΗ', 'Mesore'],
  ['ΕΠΑΓΟΜΕΝΑΙ', 'Epagomenal days'],
] as const;

/** 1 Thoth of year 1 of Nabonassar, 26 February 747 BC (Julian). */
const NABONASSAR = 1448638;

/** Day 0 to 364 of the 365-day Egyptian year, which never leaps. */
export const egyptianDayOfYear = (jdn: number): number => (((Math.floor(jdn) - NABONASSAR) % 365) + 365) % 365;

export function egyptianDate(dayOfYear: number): { month: number; day: number } {
  const d = Math.min(364, Math.max(0, Math.floor(dayOfYear)));
  return { month: Math.floor(d / 30), day: (d % 30) + 1 };
}
