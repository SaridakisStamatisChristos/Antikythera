import { describe, expect, it } from 'vitest';
import { stoppedBy } from '../src/machine/engine.ts';
import { sayEclipses, sayExeligmos, sayPhase, sayPlace, saySaros, sayStops } from '../src/ui/words.ts';

describe('words', () => {
  it('names phases around the circle', () => {
    expect([0, 90, 180, 270, 350].map(sayPhase)).toEqual(['new Moon', 'half Moon, waxing', 'full Moon', 'half Moon, waning', 'new Moon']);
  });
  it('names places on the zodiac', () => {
    expect(sayPlace(0)).toBe('1° Aries');
    expect(sayPlace(359.9)).toBe('30° Pisces');
  });
  it('says what pulling a wheel would do', () => {
    expect(sayStops(stoppedBy('b1'))).toBe('Pull it and the whole machine stops.');
    expect(sayStops(stoppedBy('b3'))).toBe('Pull it and the Moon pointer stops.');
    expect(sayStops(stoppedBy('m3'))).toBe('Pull it and the eclipse dial and the 54-year dial stop.');
    expect(sayStops(stoppedBy('f1', new Set(['m3'])))).toBe('Its shaft has already stopped.');
  });
  it('reports eclipses plainly', () => {
    expect(sayEclipses([], String)).toBe('No eclipse happened anywhere on Earth that month.');
    expect(sayEclipses([{ body: 'sun', kind: 'annular', jd: 1 }], () => 'Tuesday')).toBe('The sky gave an annular eclipse of the Sun on Tuesday.');
    expect(saySaros(0.5).note).toBe('Month 1 of 223');
    expect(sayExeligmos(2.4)).toBe('Add 16 hours to eclipse times');
  });
});
