import { GEAR, LINKS, PIN_RADIUS, SLOT_OFFSET } from './gears.ts';
import type { GearId, Link, ShaftId } from './gears.ts';
import { ONE, ZERO, add, mul, rational, sub, toNumber } from './rational.ts';
import type { Rational } from './rational.ts';

/**
 * Angles are in radians, clockwise as seen from the front, and are never
 * wrapped, so a pointer remembers how many turns it has made.
 */
export type Angles = Record<ShaftId, number>;

export const SHAFTS: readonly ShaftId[] = [
  'a', 'b', 'c', 'd', 'eIn', 'eOut', 'eCar', 'k1', 'k2', 'moon', 'phase',
  'l', 'm', 'n', 'o', 'p', 'q', 'f', 'g', 'h', 'i',
];

const TAU = 2 * Math.PI;
const ECC = SLOT_OFFSET / PIN_RADIUS;

/** Where the slotted wheel points when the pin wheel points at `t`. Keeps whole turns. */
export const pinToSlot = (t: number): number => t + Math.atan2(ECC * Math.sin(t), 1 - ECC * Math.cos(t));
/** The exact inverse of {@link pinToSlot}. */
export const slotToPin = (s: number): number => s - Math.asin(ECC * Math.sin(s));

const inputs = (l: Link): ShaftId[] => {
  const from = GEAR[l.from].shaft;
  return l.carrier ? [from, l.carrier] : [from];
};
const output = (l: Link): ShaftId => GEAR[l.to].shaft;

/** What the driven shaft does for given inputs, before its assembly offset. */
function drive(l: Link, at: Angles): number {
  const from = at[GEAR[l.from].shaft];
  if (l.kind === 'pin') return at[l.carrier] + pinToSlot(from - at[l.carrier]);
  const ratio = GEAR[l.from].teeth / GEAR[l.to].teeth;
  // The crank's crown wheel is cut so that b1 turns the way the hand does.
  if (l.from === 'a1') return ratio * from;
  if (!l.carrier) return -ratio * from;
  const rel = -ratio * (from - at[l.carrier]);
  return l.style === 'crown' ? rel : at[l.carrier] + rel;
}

/** Which shafts still have an unbroken line of wheels back to the crank. */
export function liveShafts(pulled: ReadonlySet<GearId>): Set<ShaftId> {
  const live = new Set<ShaftId>(['a']);
  for (const l of LINKS) {
    if (!pulled.has(l.from) && !pulled.has(l.to) && live.has(GEAR[l.from].shaft)) live.add(output(l));
  }
  return live;
}

/** Shafts that would stop if this wheel alone were pulled, given what is already out. */
export function stoppedBy(id: GearId, pulled: ReadonlySet<GearId> = new Set()): ShaftId[] {
  const before = liveShafts(pulled);
  const after = liveShafts(new Set([...pulled, id]));
  return [...before].filter((s) => !after.has(s));
}

/** Average turns of each shaft per turn of the great wheel, exactly. Clockwise from the front is positive. */
export function meanRates(pulled: ReadonlySet<GearId> = new Set()): Record<ShaftId, Rational> {
  const rate = Object.fromEntries(SHAFTS.map((s) => [s, ZERO])) as Record<ShaftId, Rational>;
  rate.a = rational(GEAR.b1.teeth, GEAR.a1.teeth);
  const live = liveShafts(pulled);
  for (const l of LINKS) {
    if (!live.has(output(l)) || pulled.has(l.from) || pulled.has(l.to)) continue;
    const from = rate[GEAR[l.from].shaft];
    if (l.kind === 'pin') {
      rate.k2 = rate.k1;
      continue;
    }
    const ratio = rational(GEAR[l.from].teeth, GEAR[l.to].teeth);
    if (l.from === 'a1') rate.b = mul(ratio, from);
    else {
      const c = l.carrier ? rate[l.carrier] : ZERO;
      const rel = mul(mul(rational(-1), ratio), sub(from, c));
      rate[output(l)] = l.style === 'crown' ? rel : add(c, rel);
    }
  }
  return rate;
}

export const crankTurnsPerYear: number = toNumber(mul(ONE, rational(GEAR.b1.teeth, GEAR.a1.teeth)));

/**
 * The machine in one's hands: a crank, a set of wheels, and nothing else.
 *
 * Pulling a wheel leaves every shaft it drove standing where it was. Putting it
 * back starts them again from there, so the lost motion stays lost, as it would
 * in bronze.
 */
export class Machine {
  #pulled = new Set<GearId>();
  #live: Set<ShaftId>;
  #offset = new Map<Link, number>();
  #rest: Angles;
  #at: Angles;

  constructor(setting: Angles) {
    this.#rest = { ...setting };
    this.#at = { ...setting };
    this.#live = liveShafts(this.#pulled);
    this.#assemble();
  }

  get angles(): Readonly<Angles> {
    return this.#at;
  }

  get pulled(): ReadonlySet<GearId> {
    return this.#pulled;
  }

  isLive(s: ShaftId): boolean {
    return this.#live.has(s);
  }

  /** Turn the crank to an absolute angle. */
  crankTo(angle: number): void {
    const next: Angles = { ...this.#rest, a: angle };
    for (const l of LINKS) {
      const off = this.#offset.get(l);
      if (off !== undefined) next[output(l)] = drive(l, next) + off;
    }
    this.#at = next;
  }

  pull(id: GearId): boolean {
    if (this.#pulled.has(id)) return false;
    this.#pulled.add(id);
    this.#assemble();
    return true;
  }

  replace(id: GearId): boolean {
    if (!this.#pulled.delete(id)) return false;
    this.#assemble();
    return true;
  }

  /** Mesh every present wheel with its neighbours where they now stand. */
  #assemble(): void {
    const at: Angles = { ...this.#at };
    this.#live = liveShafts(this.#pulled);
    this.#offset.clear();
    const present = (l: Link): boolean => !this.#pulled.has(l.from) && !this.#pulled.has(l.to);
    // The pin has to find the slot again, so k1 is turned until it does.
    const pin = LINKS.find((l) => l.kind === 'pin');
    if (pin && present(pin)) at.k1 = at.eCar + slotToPin(at.k2 - at.eCar);
    for (const l of LINKS) {
      if (!present(l) || !inputs(l).slice(0, 1).every((s) => this.#live.has(s))) continue;
      this.#offset.set(l, l.kind === 'pin' ? 0 : at[output(l)] - drive(l, at));
    }
    this.#rest = at;
    this.#at = { ...at };
  }
}

export const turns = (radians: number): number => radians / TAU;
