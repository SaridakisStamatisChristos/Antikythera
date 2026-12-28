/**
 * The real sky, from modern astronomy. The machine never imports this; it exists
 * to check the machine and to draw the ghost pointers.
 */
import {
  AstroTime, EclipticGeoMoon, MoonPhase, NextGlobalSolarEclipse, NextLunarEclipse,
  SearchGlobalSolarEclipse, SearchLunarEclipse, SunPosition,
} from 'astronomy-engine';

export type EclipseKind = 'penumbral' | 'partial' | 'annular' | 'total';

export interface Eclipse {
  readonly body: 'sun' | 'moon';
  readonly kind: EclipseKind;
  readonly jd: number;
}

const J2000 = 2451545;
export const timeAt = (jd: number): AstroTime => new AstroTime(jd - J2000);
const jdOf = (t: AstroTime): number => t.ut + J2000;

export interface Sky {
  readonly sun: number;
  readonly moon: number;
  readonly phase: number;
}

export function skyAt(jd: number): Sky {
  const t = timeAt(jd);
  return { sun: SunPosition(t).elon, moon: EclipticGeoMoon(t).lon, phase: MoonPhase(t) };
}

export function eclipsesBetween(from: number, to: number): Eclipse[] {
  const out: Eclipse[] = [];
  for (let e = SearchGlobalSolarEclipse(timeAt(from)); jdOf(e.peak) < to; e = NextGlobalSolarEclipse(e.peak)) {
    out.push({ body: 'sun', kind: e.kind as EclipseKind, jd: jdOf(e.peak) });
  }
  for (let e = SearchLunarEclipse(timeAt(from)); jdOf(e.peak) < to; e = NextLunarEclipse(e.peak)) {
    out.push({ body: 'moon', kind: e.kind as EclipseKind, jd: jdOf(e.peak) });
  }
  return out.sort((a, b) => a.jd - b.jd);
}

/** Signed difference a − b on a circle, in degrees from −180 to 180. */
export const angleGap = (a: number, b: number): number => ((((a - b + 180) % 360) + 360) % 360) - 180;

