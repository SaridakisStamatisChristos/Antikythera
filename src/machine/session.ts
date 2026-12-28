import { Machine, SHAFTS, liveShafts } from './engine.ts';
import { calendarRing, crankAngleFor, read } from './dials.ts';
import type { Readings } from './dials.ts';
import { GEAR } from './gears.ts';
import type { GearId, ShaftId } from './gears.ts';
import { handSetting } from './setting.ts';
import { parseIso, toDayNumber } from './calendar.ts';

export const FIRST_YEAR = 1800;
export const LAST_YEAR = 2199;
export const FIRST_JD = toDayNumber({ year: FIRST_YEAR, month: 1, day: 1 });
export const LAST_JD = toDayNumber({ year: LAST_YEAR, month: 12, day: 31 });

/** One wheel taken out or put back, and the date the crank stood at. */
export interface Step {
  readonly act: 'out' | 'in';
  readonly gear: GearId;
  readonly jd: number;
}

const clampJd = (jd: number): number => Math.min(LAST_JD, Math.max(FIRST_JD, jd));
const MAX_STEPS = 80;

/**
 * One visit: the machine being played with, an untouched twin that shows where
 * its pointers ought to be, and the list of what was done, so that a link can
 * replay it exactly.
 */
export class Session {
  #machine = new Machine(handSetting());
  #twin = new Machine(handSetting());
  #steps: Step[] = [];
  #jd: number;

  constructor(jd: number) {
    this.#jd = clampJd(jd);
    this.turnTo(this.#jd);
  }

  get jd(): number {
    return this.#jd;
  }
  get machine(): Machine {
    return this.#machine;
  }
  get twin(): Machine {
    return this.#twin;
  }
  get steps(): readonly Step[] {
    return this.#steps;
  }

  turnTo(jd: number): void {
    this.#jd = clampJd(jd);
    const crank = crankAngleFor(this.#jd);
    this.#machine.crankTo(crank);
    this.#twin.crankTo(crank);
  }

  pull(gear: GearId): boolean {
    if (this.#steps.length >= MAX_STEPS || !this.#machine.pull(gear)) return false;
    this.#steps.push({ act: 'out', gear, jd: this.#jd });
    return true;
  }

  replace(gear: GearId): boolean {
    if (!this.#machine.replace(gear)) return false;
    this.#steps.push({ act: 'in', gear, jd: this.#jd });
    return true;
  }

  /** Every wheel back, every pointer set right again. */
  repair(): void {
    this.#machine = new Machine(handSetting());
    this.#steps = [];
    this.turnTo(this.#jd);
  }

  readings(): Readings {
    return read(this.#machine.angles, calendarRing(this.#jd));
  }
  expected(): Readings {
    return read(this.#twin.angles, calendarRing(this.#jd));
  }

  /** The date each standing shaft came to a stop, worked out from the steps alone. */
  stoppedSince(): Map<ShaftId, number> {
    const since = new Map<ShaftId, number>();
    const out = new Set<GearId>();
    for (const step of this.#steps) {
      if (step.act === 'out') out.add(step.gear);
      else out.delete(step.gear);
      const live = liveShafts(out);
      for (const s of SHAFTS) {
        if (live.has(s)) since.delete(s);
        else if (!since.has(s)) since.set(s, step.jd);
      }
    }
    return since;
  }

  /** The link lives after the #, which browsers never send to a server. */
  toHash(): string {
    const parts = [`d=${this.#jd.toFixed(2).replace(/\.?0+$/, '')}`];
    if (this.#steps.length) {
      parts.push(`w=${this.#steps.map((s) => `${s.act === 'out' ? 'o' : 'i'}${s.gear}.${Math.round(s.jd * 100)}`).join('_')}`);
    }
    return `#${parts.join('&')}`;
  }

  /** Links come from strangers, so anything malformed is dropped rather than trusted. */
  static fromHash(hash: string): Session | null {
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const d = params.get('d');
    if (!d) return null;
    const iso = parseIso(d);
    const jd = iso ? toDayNumber(iso) : /^\d{7}(\.\d{1,2})?$/.test(d) ? Number(d) : NaN;
    if (!Number.isFinite(jd) || jd < FIRST_JD || jd > LAST_JD) return null;
    const session = new Session(jd);
    for (const token of (params.get('w') ?? '').split('_').slice(0, MAX_STEPS)) {
      const m = /^([oi])([a-z]\d)\.(\d{9})$/.exec(token);
      const id = m?.[2];
      if (!m || !id || !Object.hasOwn(GEAR, id)) continue;
      session.turnTo(Number(m[3]) / 100);
      if (m[1] === 'o') session.pull(id as GearId);
      else session.replace(id as GearId);
    }
    session.turnTo(jd);
    return session;
  }
}
