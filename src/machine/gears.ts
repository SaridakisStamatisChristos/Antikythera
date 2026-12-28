/**
 * The wheelwork, as data. Nothing in this folder knows any astronomy: every
 * pointer position follows from the tooth counts below.
 *
 * Counts follow the reconstruction of Freeth et al. (Nature 444, 2006, and
 * Nature 454, 2008). Teeth on surviving wheels are mostly broken or corroded,
 * so their counts are fits to X-ray data rather than direct counts.
 */

/** `survives`: metal exists. `inferred`: the wheel is lost and was deduced. */
export type Evidence = 'survives' | 'inferred';

export type ShaftId =
  | 'a' | 'b' | 'c' | 'd' | 'eIn' | 'eOut' | 'eCar' | 'k1' | 'k2' | 'moon' | 'phase'
  | 'l' | 'm' | 'n' | 'o' | 'p' | 'q' | 'f' | 'g' | 'h' | 'i';

export type GearId =
  | 'a1' | 'b0' | 'b1' | 'b2' | 'b3' | 'c1' | 'c2' | 'd1' | 'd2'
  | 'e1' | 'e2' | 'e3' | 'e4' | 'e5' | 'e6' | 'k1' | 'k2'
  | 'f1' | 'f2' | 'g1' | 'g2' | 'h1' | 'h2' | 'i1'
  | 'l1' | 'l2' | 'm1' | 'm2' | 'm3' | 'n1' | 'n2' | 'n3' | 'o1' | 'p1' | 'p2' | 'q1' | 's1';

export interface Gear {
  readonly id: GearId;
  readonly teeth: number;
  readonly shaft: ShaftId;
  /** Depth in the stack, counted from the front. Crown wheels stand on edge. */
  readonly layer: number;
  readonly evidence: Evidence;
  readonly job: string;
}

const g = (
  id: GearId, teeth: number, shaft: ShaftId, layer: number, evidence: Evidence, job: string,
): Gear => ({ id, teeth, shaft, layer, evidence, job });

export const GEARS: readonly Gear[] = [
  g('a1', 48, 'a', 0, 'survives', 'Crown wheel on the hand crank. It turns the great wheel, so everything depends on it.'),
  g('b1', 223, 'b', 0, 'survives', 'The great wheel. One turn is one year, and it carries the Sun pointer.'),
  g('b2', 64, 'b', 1, 'survives', 'Rides with the great wheel and feeds both the Moon train and the calendar train.'),
  g('l1', 38, 'l', 1, 'survives', 'First step from the year towards the back dials.'),
  g('l2', 53, 'l', 2, 'survives', 'Its 53 teeth look odd here, and are cancelled by another 53 further on.'),
  g('m1', 96, 'm', 2, 'survives', 'Slows the train on its way to the 19-year calendar.'),
  g('m2', 15, 'm', 6, 'survives', 'Hands the motion to the 19-year calendar pointer.'),
  g('m3', 27, 'm', 5, 'inferred', 'Turns the big 223-tooth turntable. Without it the Moon still runs, but speeds up and slows down at the wrong times.'),
  g('n1', 53, 'n', 6, 'inferred', 'Carries the 19-year calendar pointer: five turns of the spiral in 19 years.'),
  g('n2', 15, 'n', 7, 'inferred', 'Starts the reduction from 19 years to 76.'),
  g('n3', 57, 'n', 8, 'inferred', 'Drives the dial of the athletic games.'),
  g('o1', 60, 'o', 8, 'survives', 'Carries the games pointer: one turn in four years.'),
  g('p1', 60, 'p', 7, 'inferred', 'Middle step of the 76-year dial.'),
  g('p2', 12, 'p', 9, 'inferred', 'Middle step of the 76-year dial.'),
  g('q1', 60, 'q', 9, 'inferred', 'Carries the 76-year pointer.'),
  g('c1', 38, 'c', 1, 'survives', 'First step of the Moon train. Its 38 is twice 19, the years in the calendar cycle.'),
  g('c2', 48, 'c', 2, 'survives', 'Second step of the Moon train.'),
  g('d1', 24, 'd', 2, 'survives', 'Second step of the Moon train.'),
  g('d2', 127, 'd', 4, 'survives', 'Half of 254, the number of times the Moon circles the zodiac in 19 years.'),
  g('e2', 32, 'eIn', 4, 'survives', 'Receives the average motion of the Moon.'),
  g('e5', 50, 'eIn', 7, 'survives', 'Passes the average Moon to the pin and slot.'),
  g('k1', 50, 'k1', 7, 'survives', 'Holds the pin. It rides on the turntable, a little off centre from its twin.'),
  g('k2', 50, 'k2', 8, 'survives', 'Holds the slot. The pin pushes it faster, then slower, once every orbit.'),
  g('e6', 50, 'eOut', 8, 'survives', 'Collects the uneven Moon and sends it back to the front.'),
  g('e1', 32, 'eOut', 3, 'survives', 'Returns the uneven Moon to the centre.'),
  g('b3', 32, 'moon', 3, 'survives', 'Carries the Moon pointer.'),
  g('e3', 223, 'eCar', 5, 'survives', 'The turntable. It carries the pin and slot around once in about nine years.'),
  g('e4', 188, 'eCar', 6, 'survives', 'Fixed to the turntable. It drives the eclipse dial.'),
  g('f1', 53, 'f', 6, 'survives', 'Its 53 cancels the 53 of l2.'),
  g('f2', 30, 'f', 7, 'survives', 'Hands the motion to the eclipse pointer.'),
  g('g1', 54, 'g', 7, 'survives', 'Carries the eclipse pointer: four turns of the spiral in 223 months.'),
  g('g2', 20, 'g', 8, 'survives', 'Starts the reduction from 18 years to 54.'),
  g('h1', 60, 'h', 8, 'survives', 'Middle step of the 54-year dial.'),
  g('h2', 15, 'h', 9, 'survives', 'Middle step of the 54-year dial.'),
  g('i1', 60, 'i', 9, 'survives', 'Carries the 54-year pointer.'),
  g('b0', 20, 'b', -1, 'inferred', 'Turns with the Sun and rolls the Moon ball. Only its 1:1 ratio matters; the count is a stand-in.'),
  g('s1', 20, 'phase', -1, 'survives', 'Small crown wheel on the Moon arm, found in Fragment C. It turns the half-black, half-white Moon ball. The count is a stand-in.'),
];

export const GEAR: Readonly<Record<GearId, Gear>> = Object.freeze(
  Object.fromEntries(GEARS.map((x) => [x.id, x])) as Record<GearId, Gear>,
);

/** One wheel driving another, in the frame of `carrier` when they ride on one. */
export interface MeshLink {
  readonly kind: 'mesh';
  readonly from: GearId;
  readonly to: GearId;
  readonly carrier?: ShaftId;
  /** Tooth size: pitch diameter in mm divided by teeth. */
  readonly module: number;
  /** `crown`: the driven wheel stands at right angles, and its angle is relative to its carrier. */
  readonly style: 'spur' | 'crown';
}

/** A pin on one wheel sliding in a slot on a wheel whose centre is offset. */
export interface PinLink {
  readonly kind: 'pin';
  readonly from: 'k1';
  readonly to: 'k2';
  readonly carrier: 'eCar';
}

export type Link = MeshLink | PinLink;

const mesh = (from: GearId, to: GearId, module: number, carrier?: ShaftId, style: 'spur' | 'crown' = 'spur'): MeshLink =>
  carrier ? { kind: 'mesh', from, to, module, carrier, style } : { kind: 'mesh', from, to, module, style };

/** In driving order: each link's inputs are settled by the links before it. */
export const LINKS: readonly Link[] = [
  mesh('a1', 'b1', 0.58, undefined, 'crown'),
  mesh('b2', 'l1', 0.5),
  mesh('l2', 'm1', 0.5),
  mesh('m2', 'n1', 0.6),
  mesh('n3', 'o1', 0.5),
  mesh('n2', 'p1', 0.46),
  mesh('p2', 'q1', 0.45),
  mesh('m3', 'e3', 0.55),
  mesh('e4', 'f1', 0.45),
  mesh('f2', 'g1', 0.5),
  mesh('g2', 'h1', 0.5),
  mesh('h2', 'i1', 0.5),
  mesh('b2', 'c1', 0.5),
  mesh('c2', 'd1', 0.5),
  mesh('d2', 'e2', 0.45),
  mesh('e5', 'k1', 0.5, 'eCar'),
  { kind: 'pin', from: 'k1', to: 'k2', carrier: 'eCar' },
  mesh('k2', 'e6', 0.5, 'eCar'),
  mesh('e1', 'b3', 0.5),
  mesh('b0', 's1', 0.4, 'moon', 'crown'),
];

/** Pin and slot, measured in Fragment A (Freeth et al. 2006), in mm. */
export const PIN_RADIUS = 9.6;
export const SLOT_OFFSET = 1.1;
