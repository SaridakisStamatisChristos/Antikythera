import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GEARS, LINKS } from '../src/machine/gears.ts';
import type { GearId, ShaftId } from '../src/machine/gears.ts';
import { Machine, SHAFTS, liveShafts, meanRates, pinToSlot, slotToPin, stoppedBy } from '../src/machine/engine.ts';
import { format } from '../src/machine/rational.ts';
import { clashes, pitchRadius, SHAFT_AT } from '../src/machine/layout.ts';
import { handSetting } from '../src/machine/setting.ts';
import { crankAngleFor } from '../src/machine/dials.ts';

const rate = (s: ShaftId, out: GearId[] = []): string => format(meanRates(new Set(out))[s]);

describe('the wheelwork, exactly', () => {
  it.each([
    ['b', '1'], ['moon', '254/19'], ['phase', '235/19'], ['n', '-5/19'], ['q', '-1/76'], ['o', '1/4'],
    ['g', '-940/4237'], ['i', '-235/12711'], ['eCar', '-477/4237'],
  ] as const)('shaft %s makes %s turns a year', (s, want) => expect(rate(s)).toBe(want));

  it('turns the eclipse pointer four times in exactly 223 of its own months', () => {
    const r = meanRates();
    // months/year ÷ turns/year = 235/19 × 4237/940 = 223/4
    expect((r.phase.n * r.g.d * 4n) / (r.phase.d * -r.g.n)).toBe(223n);
    expect((r.phase.n * r.g.d * 4n) % (r.phase.d * -r.g.n)).toBe(0n);
  });

  it('has 30 surviving wheels, one of which (63 teeth, Fragment D) has no known place', () => {
    expect(GEARS.filter((g) => g.evidence === 'survives')).toHaveLength(29);
  });

  it('can be reached from the crank in the order the links are listed', () => {
    expect(liveShafts(new Set()).size).toBe(SHAFTS.length);
  });

  it('knows no astronomy: nothing in src/machine imports the sky', () => {
    const dir = new URL('../src/machine/', import.meta.url);
    for (const f of readdirSync(dir)) {
      const imports = [...readFileSync(new URL(f, dir), 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1]);
      for (const i of imports) expect(i, f).toMatch(/^\.\/[a-z]+\.ts$/);
    }
  });
});

describe('the pin and slot', () => {
  it('swings the Moon by the angle whose sine is 1.1/9.6, and averages out', () => {
    let max = 0;
    for (let t = 0; t < 2 * Math.PI; t += 0.0005) max = Math.max(max, pinToSlot(t) - t);
    expect((max * 180) / Math.PI).toBeCloseTo(6.58, 2);
    expect(pinToSlot(2 * Math.PI * 7)).toBeCloseTo(2 * Math.PI * 7, 9);
  });
  it('has an exact inverse', () => {
    for (let t = -9; t < 9; t += 0.37) expect(slotToPin(pinToSlot(t))).toBeCloseTo(t, 12);
  });
});

describe('pulling wheels', () => {
  const build = (jd = 2446869): Machine => {
    const m = new Machine(handSetting());
    m.crankTo(crankAngleFor(jd));
    return m;
  };

  it('stops everything but the crank when the great wheel goes', () => {
    expect([...liveShafts(new Set(['b1']))]).toEqual(['a']);
  });

  it('without m3 the eclipse dials stop, but the Moon runs on at the same average', () => {
    expect(stoppedBy('m3').sort()).toEqual(['eCar', 'f', 'g', 'h', 'i']);
    expect(rate('moon', ['m3'])).toBe('254/19');
    expect(rate('g', ['m3'])).toBe('0');
  });

  it('without b3 the Moon pointer stops, yet the Sun still rolls the Moon ball', () => {
    expect(stoppedBy('b3')).toEqual(['moon']);
    expect(rate('phase', ['b3'])).toBe('-1');
  });

  it('never makes a pointer jump at the moment a wheel comes out or goes back', () => {
    for (const { id } of GEARS) {
      const m = build();
      const before = { ...m.angles };
      m.pull(id);
      m.crankTo(m.angles.a);
      for (const s of SHAFTS) expect(m.angles[s], `${id} out, ${s}`).toBeCloseTo(before[s], 8);
      m.crankTo(crankAngleFor(2449000));
      const mid = { ...m.angles };
      m.replace(id);
      m.crankTo(m.angles.a);
      // k1 alone may turn, to bring its pin back to the slot.
      for (const s of SHAFTS) if (s !== 'k1') expect(m.angles[s], `${id} in, ${s}`).toBeCloseTo(mid[s], 8);
    }
  });

  it('freezes exactly the shafts that lost their drive', () => {
    for (const { id } of GEARS) {
      const m = build();
      const stopped = new Set(stoppedBy(id));
      m.pull(id);
      const before = { ...m.angles };
      m.crankTo(m.angles.a + 5);
      for (const s of SHAFTS) expect(m.angles[s] === before[s], `${id} ${s}`).toBe(stopped.has(s));
    }
  });

  it('keeps the lost time after a wheel is put back', () => {
    const m = build();
    const twin = build();
    m.pull('n1');
    for (const x of [m, twin]) x.crankTo(crankAngleFor(2446869 + 3652.5));
    m.replace('n1');
    for (const x of [m, twin]) x.crankTo(crankAngleFor(2446869 + 7305));
    const lost = (twin.angles.n - m.angles.n) / (2 * Math.PI);
    expect(lost).toBeCloseTo((-5 / 19) * 10, 9);
  });

  it('does not depend on how the crank got there', () => {
    const a = build(2400000);
    for (let jd = 2400000; jd < 2460000; jd += 777.7) a.crankTo(crankAngleFor(jd));
    a.crankTo(crankAngleFor(2460000));
    expect(a.angles).toEqual(build(2460000).angles);
  });
});

describe('the layout could be built', () => {
  it('has no wheel striking another and no arbor through a wheel', () => expect(clashes()).toEqual([]));
  it('puts every meshing pair exactly one pitch radius each apart', () => {
    for (const l of LINKS) {
      if (l.kind !== 'mesh' || l.style === 'crown') continue;
      const at = (id: GearId) => SHAFT_AT[GEARS.find((g) => g.id === id)?.shaft as keyof typeof SHAFT_AT];
      const [p, q] = [at(l.from), at(l.to)];
      expect(Math.hypot(p.x - q.x, p.y - q.y), `${l.from}-${l.to}`).toBeCloseTo(pitchRadius(l.from) + pitchRadius(l.to), 9);
    }
  });
});
