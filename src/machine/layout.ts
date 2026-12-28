import { GEAR, GEARS, LINKS } from './gears.ts';
import type { GearId, MeshLink, ShaftId } from './gears.ts';

/**
 * Where each shaft stands, in millimetres seen from the front, x right, y up.
 *
 * Meshing wheels must sit exactly one pitch radius each apart, so most positions
 * are forced: a shaft that touches two others lies where two circles cross. The
 * handful of free choices follow the general arrangement of the fragments. This
 * is a buildable layout, not a survey of the original's arbor positions.
 */
export interface Point {
  readonly x: number;
  readonly y: number;
}

const linkBetween = (a: GearId, b: GearId): MeshLink => {
  const l = LINKS.find((k): k is MeshLink => k.kind === 'mesh' && k.from === a && k.to === b);
  if (!l) throw new Error(`${a} does not drive ${b}`);
  return l;
};

const pitchDistance = (a: GearId, b: GearId): number =>
  (linkBetween(a, b).module * (GEAR[a].teeth + GEAR[b].teeth)) / 2;

/** The point at distance r1 from p and r2 from q, on the given side of the line p to q. */
function cross(p: Point, r1: number, q: Point, r2: number, side: 1 | -1): Point {
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const d = Math.hypot(dx, dy);
  const along = (d * d + r1 * r1 - r2 * r2) / (2 * d);
  const h2 = r1 * r1 - along * along;
  if (h2 < 0) throw new Error('These wheels cannot reach each other');
  const h = Math.sqrt(h2) * side;
  return { x: p.x + (along * dx - h * dy) / d, y: p.y + (along * dy + h * dx) / d };
}

const polar = (p: Point, r: number, degrees: number): Point => ({
  x: p.x + r * Math.cos((degrees * Math.PI) / 180),
  y: p.y + r * Math.sin((degrees * Math.PI) / 180),
});

export const UPPER_DIAL: Point = { x: 0, y: 70 };
export const LOWER_DIAL: Point = { x: 0, y: -78 };

const b: Point = { x: 0, y: 0 };
const e = polar(b, pitchDistance('e1', 'b3'), -90);
const n = UPPER_DIAL;
const m = cross(e, pitchDistance('m3', 'e3'), n, pitchDistance('m2', 'n1'), 1);
const l = cross(b, pitchDistance('b2', 'l1'), m, pitchDistance('l2', 'm1'), 1);
const d = polar(e, pitchDistance('d2', 'e2'), 18);
const c = cross(b, pitchDistance('b2', 'c1'), d, pitchDistance('c2', 'd1'), 1);
const g = LOWER_DIAL;
const f = cross(e, pitchDistance('e4', 'f1'), g, pitchDistance('f2', 'g1'), 1);
const o = polar(n, pitchDistance('n3', 'o1'), 180);
const q: Point = { x: n.x + 29.25, y: n.y };
const p = cross(n, pitchDistance('n2', 'p1'), q, pitchDistance('p2', 'q1'), -1);
const i: Point = { x: g.x - 29.25, y: g.y };
const h = cross(g, pitchDistance('g2', 'h1'), i, pitchDistance('h2', 'i1'), 1);
const k = polar(e, pitchDistance('e5', 'k1'), 90);

/** Shafts on the turntable (k1, k2) are given for a turntable at angle zero. */
export const SHAFT_AT: Readonly<Record<Exclude<ShaftId, 'a' | 'phase'>, Point>> = {
  b, moon: b, c, d, eIn: e, eOut: e, eCar: e, k1: k, k2: k, l, m, n, o, p, q, f, g, h, i,
};

export const EPICYCLE_RADIUS: number = pitchDistance('e5', 'k1');

export const moduleOf = (id: GearId): number => {
  const link = LINKS.find((x): x is MeshLink => x.kind === 'mesh' && (x.from === id || x.to === id));
  if (!link) throw new Error(`${id} meshes with nothing`);
  return link.module;
};

export const pitchRadius = (id: GearId): number => (moduleOf(id) * GEAR[id].teeth) / 2;

export interface Clash {
  readonly what: string;
  readonly gap: number;
}

/**
 * Wheels that would strike each other, or an arbor that would run through a
 * wheel it does not belong to. An empty list means the train could be built.
 */
export function clashes(arborRadius = 2.2): Clash[] {
  const flat = GEARS.filter((x) => x.shaft !== 'a' && x.shaft !== 'phase' && x.layer >= 0);
  const spurs = LINKS.filter((x): x is MeshLink => x.kind === 'mesh');
  const at = (s: ShaftId): Point => SHAFT_AT[s as keyof typeof SHAFT_AT];
  const onTable = (s: ShaftId): boolean => s === 'k1' || s === 'k2';
  const found: Clash[] = [];
  /** Closest approach of two shafts, letting the turntable stand at any angle. */
  const nearest = (s: ShaftId, t: ShaftId): number => {
    if (onTable(s) === onTable(t)) return Math.hypot(at(s).x - at(t).x, at(s).y - at(t).y);
    const fixed = onTable(s) ? t : s;
    return Math.abs(Math.hypot(at(fixed).x - e.x, at(fixed).y - e.y) - EPICYCLE_RADIUS);
  };
  flat.forEach((x, ix) => {
    for (const y of flat.slice(ix + 1)) {
      if (x.layer !== y.layer || x.shaft === y.shaft) continue;
      if (spurs.some((s) => (s.from === x.id && s.to === y.id) || (s.from === y.id && s.to === x.id))) continue;
      const tip = moduleOf(x.id) + moduleOf(y.id);
      const gap = nearest(x.shaft, y.shaft) - pitchRadius(x.id) - pitchRadius(y.id) - tip;
      if (gap < 0) found.push({ what: `${x.id} strikes ${y.id}`, gap });
    }
  });
  const shafts = new Set(flat.map((x) => x.shaft));
  for (const s of shafts) {
    const layers = flat.filter((x) => x.shaft === s).map((x) => x.layer);
    const [lo, hi] = [Math.min(...layers), Math.max(...layers)];
    for (const x of flat) {
      if (x.shaft === s || x.layer < lo || x.layer > hi) continue;
      const apart = nearest(s, x.shaft);
      if (apart < 1e-9) continue; // Nested tubes on one axis.
      const gap = apart - pitchRadius(x.id) - moduleOf(x.id) - arborRadius;
      if (gap < 0) found.push({ what: `arbor ${s} runs through ${x.id}`, gap });
    }
  }
  return found;
}
