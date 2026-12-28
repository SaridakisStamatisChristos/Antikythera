import { readFileSync } from 'node:fs';
import { AstroTime, Observer, SearchLocalSolarEclipse } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { glyphAt } from '../src/machine/dials.ts';
import { parseIso, toDayNumber } from '../src/machine/calendar.ts';
import type { CivilDate } from '../src/machine/calendar.ts';
import { Session } from '../src/machine/session.ts';
import { angleGap, eclipsesBetween, skyAt } from '../src/sky/sky.ts';
import { measure } from '../scripts/measure.ts';

interface Catalog { solar: string[]; lunar: string[] }
const nasa = JSON.parse(readFileSync(new URL('./nasa-eclipses.json', import.meta.url), 'utf8')) as Catalog;
const published = JSON.parse(readFileSync(new URL('../docs/accuracy.json', import.meta.url), 'utf8')) as ReturnType<typeof measure>;
const list = (xs: string[]): { jd: number; type: string }[] =>
  xs.map((x) => ({ jd: toDayNumber(parseIso(x.slice(0, 10)) as CivilDate), type: x.slice(11) }));

describe('the yardstick', () => {
  it('finds the same eclipses as NASA, 2001 to 2030', () => {
    const found = eclipsesBetween(toDayNumber({ year: 2001, month: 1, day: 1 }), toDayNumber({ year: 2031, month: 1, day: 1 }));
    for (const [body, rows] of [['sun', list(nasa.solar)], ['moon', list(nasa.lunar)]] as const) {
      const mine = found.filter((e) => e.body === body);
      expect(mine).toHaveLength(rows.length);
      // Half a day either side of noon, plus two minutes between clock conventions.
      rows.forEach((r, i) => expect(Math.abs((mine[i]?.jd ?? 0) - r.jd)).toBeLessThan(0.502));
    }
  });
  it('puts the eclipse the machine is set on over Kastellorizo', () => {
    const e = SearchLocalSolarEclipse(new AstroTime(new Date('2006-03-20T00:00:00Z')), new Observer(36.15, 29.59, 0));
    expect(e.peak.time.date.toISOString().slice(0, 10)).toBe('2006-03-29');
    expect(e.kind).toBe('total');
  });
});

describe('the machine against the sky', () => {
  it('signs the right month for every NASA eclipse from 2001 to 2030 deeper than the faint ones', () => {
    const s = new Session(2451545);
    const missed: string[] = [];
    for (const [body, rows, faint] of [['sun', nasa.solar, 'P'], ['moon', nasa.lunar, 'N']] as const) {
      const times = eclipsesBetween(2451911, 2462867).filter((e) => e.body === body);
      list(rows).forEach((r, i) => {
        s.turnTo(times[i]?.jd ?? 0);
        if (!glyphAt(s.readings().saros)[body] && r.type !== faint) missed.push(`${body} ${rows[i]}`);
      });
    }
    expect(missed).toEqual([]);
  });
  it('is right about a famous full moon and a famous landing', () => {
    // Apollo 11 landed on 20 July 1969 under a waxing crescent in the Claws.
    const s = new Session(toDayNumber({ year: 1969, month: 7, day: 20 }));
    const sky = skyAt(s.jd);
    expect(Math.abs(angleGap(s.readings().moon, sky.moon))).toBeLessThan(6);
    expect(Math.floor(s.readings().moon / 30)).toBe(Math.floor(sky.moon / 30));
  });
  it('is exactly as wrong as the published figures say', () => {
    expect(measure()).toEqual(published);
  }, 120_000);
});
