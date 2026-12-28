import { Session } from '../src/machine/session.ts';
import { glyphAt } from '../src/machine/dials.ts';
import { toDayNumber } from '../src/machine/calendar.ts';
import { angleGap, eclipsesBetween, skyAt } from '../src/sky/sky.ts';

export interface Decade {
  from: number;
  sunTypical: number;
  sunWorst: number;
  moonTypical: number;
  moonWorst: number;
}
export interface Report {
  step: number;
  decades: Decade[];
  /** Real eclipses, and how many fell in a month carrying the right sign. */
  eclipses: { from: number; to: number; kind: string; happened: number; signed: number }[];
}

const newYear = (year: number): number => toDayNumber({ year, month: 1, day: 1 });
const round = (x: number): number => Math.round(x * 100) / 100;

export function measure(first = 1800, last = 2200, step = 3.37): Report {
  const s = new Session(newYear(first));
  const decades: Decade[] = [];
  for (let from = first; from < last; from += 10) {
    let [n, sun2, moon2, sunMax, moonMax] = [0, 0, 0, 0, 0];
    for (let jd = newYear(from); jd < newYear(from + 10) - 1; jd += step) {
      s.turnTo(jd);
      const r = s.readings();
      const sky = skyAt(jd);
      const dSun = Math.abs(angleGap(r.sun, sky.sun));
      const dMoon = Math.abs(angleGap(r.moon, sky.moon));
      n += 1;
      sun2 += dSun ** 2;
      moon2 += dMoon ** 2;
      sunMax = Math.max(sunMax, dSun);
      moonMax = Math.max(moonMax, dMoon);
    }
    decades.push({
      from, sunTypical: round(Math.sqrt(sun2 / n)), sunWorst: round(sunMax),
      moonTypical: round(Math.sqrt(moon2 / n)), moonWorst: round(moonMax),
    });
  }
  const eclipses: Report['eclipses'] = [];
  for (const [from, to] of [[1800, 1900], [1900, 2000], [2000, 2100], [2100, 2199]] as const) {
    const tally = new Map<string, { happened: number; signed: number }>();
    for (const e of eclipsesBetween(newYear(from), newYear(to))) {
      s.turnTo(e.jd);
      const kind = `${e.kind} ${e.body === 'sun' ? 'solar' : 'lunar'}`;
      const t = tally.get(kind) ?? { happened: 0, signed: 0 };
      t.happened += 1;
      if (glyphAt(s.readings().saros)[e.body]) t.signed += 1;
      tally.set(kind, t);
    }
    for (const [kind, t] of [...tally].sort()) eclipses.push({ from, to, kind, ...t });
  }
  return { step, decades, eclipses };
}
