import { describe, expect, it } from 'vitest';
import { egyptianDate, egyptianDayOfYear, fromDayNumber, parseIso, toDayNumber, toIso } from '../src/machine/calendar.ts';
import { METONIC, POSSIBILITIES, SAROS, metonicAt } from '../src/machine/dials.ts';
import { greekNumeral } from '../src/machine/greek.ts';
import { FIRST_JD, LAST_JD, Session } from '../src/machine/session.ts';

const day = (iso: string): number => toDayNumber(parseIso(iso) as NonNullable<ReturnType<typeof parseIso>>);

describe('calendars', () => {
  it('round-trips every day from 1800 to 2199', () => {
    for (let j = FIRST_JD; j <= LAST_JD; j++) expect(toDayNumber(fromDayNumber(j))).toBe(j);
    expect(toIso(fromDayNumber(2451545))).toBe('2000-01-01');
  });
  it('refuses dates that never were', () => {
    for (const bad of ['1987-02-30', '1900-02-29', '1987-13-01', '87-1-1', '', 'x']) expect(parseIso(bad)).toBeNull();
    expect(parseIso('2000-02-29')).toEqual({ year: 2000, month: 2, day: 29 });
  });
  it('keeps the movable Egyptian ring within a day of the Egyptian calendar', () => {
    const s = new Session(FIRST_JD);
    for (let j = FIRST_JD; j < LAST_JD; j += 13) {
      s.turnTo(j);
      const { month, day: d } = s.readings().egyptian;
      const gap = Math.abs(month * 30 + d - 1 - egyptianDayOfYear(j));
      expect(Math.min(gap, 365 - gap)).toBeLessThanOrEqual(1);
    }
    expect(egyptianDate(364)).toEqual({ month: 12, day: 5 });
  });
});

describe('the back dials', () => {
  it('spreads 235 months over 19 years, seven of them with a thirteenth', () => {
    expect(METONIC).toHaveLength(235);
    expect(METONIC.filter((m) => m.repeat)).toHaveLength(7);
  });
  it('opens year 1 at the crescent after the new moon of 22 September 2006', () => {
    const s = new Session(day('2006-09-26'));
    expect(metonicAt(s.readings().metonic)).toMatchObject({ month: 1, year: 1, name: 0 });
    s.turnTo(day('2006-09-20'));
    expect(metonicAt(s.readings().metonic).month).toBe(235);
  });
  it('counts games years from 776 BC: the ancient Olympics would next fall in summer 2025', () => {
    const s = new Session(day('2025-07-20'));
    expect(Math.floor(s.readings().games)).toBe(0);
    s.turnTo(day('2024-07-20'));
    expect(Math.floor(s.readings().games)).toBe(3);
  });
  it('marks 38 months for each kind of eclipse, always five or six months apart', () => {
    for (const body of ['moon', 'sun'] as const) {
      const at = SAROS.flatMap((g, i) => (g[body] ? [i] : []));
      expect(at).toHaveLength(POSSIBILITIES);
      at.forEach((x, i) => expect([5, 6]).toContain(((at[i + 1] ?? (at[0] as number) + 223) - x)));
    }
  });
});

describe('Greek numerals', () => {
  it.each([[1, 'Α'], [6, 'Ϛ'], [19, 'ΙΘ'], [223, 'ΣΚΓ'], [1987, '͵ΑϠΠΖ'], [1990, '͵ΑϠϞ'], [2006, '͵ΒϚ']] as const)('%i is %s', (n, t) =>
    expect(greekNumeral(n)).toBe(t));
  it('refuses what it cannot write', () => {
    for (const n of [0, 1.5, 10000, NaN]) expect(() => greekNumeral(n)).toThrow(RangeError);
  });
});

describe('links', () => {
  it('replays a visit exactly', () => {
    const s = new Session(day('1987-03-14'));
    s.pull('m3');
    s.turnTo(day('1995-06-01'));
    s.pull('c2');
    s.replace('m3');
    s.turnTo(day('2010-10-10'));
    const again = Session.fromHash(s.toHash());
    expect(again?.steps).toEqual(s.steps);
    for (const [k, v] of Object.entries(s.machine.angles)) {
      expect(again?.machine.angles[k as 'b'], k).toBeCloseTo(v, 9);
    }
  });
  it('accepts a plain date and shrugs off nonsense', () => {
    expect(Session.fromHash('#d=1987-03-14')?.jd).toBe(day('1987-03-14'));
    for (const bad of ['', '#', '#d=', '#d=1e9', '#d=0001-01-01', '#d=NaN', '#d=9999999']) expect(Session.fromHash(bad)).toBeNull();
    const s = Session.fromHash('#d=1987-03-14&w=oz9.244686900_o__proto__.1_oconstructor_im3.244686900_om3.244686900');
    expect(s?.steps.map((x) => x.gear)).toEqual(['m3']);
  });
  it('repairs everything', () => {
    const s = new Session(day('1987-03-14'));
    s.pull('b1');
    s.turnTo(day('1999-01-01'));
    s.repair();
    expect(s.readings()).toEqual(s.expected());
  });
});
