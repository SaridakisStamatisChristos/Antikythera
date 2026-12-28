import accuracy from '../../docs/accuracy.json';

const W = 360;
const H = 170;
const PAD = { left: 30, right: 44, top: 12, bottom: 24 };
const YEARS = [1800, 2200] as const;
const TOP = 10;

const x = (year: number): number => PAD.left + ((year - YEARS[0]) / (YEARS[1] - YEARS[0])) * (W - PAD.left - PAD.right);
const y = (deg: number): number => H - PAD.bottom - (deg / TOP) * (H - PAD.top - PAD.bottom);

export const decadeOf = (year: number): (typeof accuracy.decades)[number] | undefined =>
  accuracy.decades.find((d) => year >= d.from && year < d.from + 10);

/** Typical error by decade, with a mark at the year on the dial. */
export function chart(year: number): string {
  const line = (key: 'sunTypical' | 'moonTypical'): string =>
    accuracy.decades.map((d, i) => `${i ? 'L' : 'M'}${x(d.from + 5).toFixed(1)} ${y(d[key]).toFixed(1)}`).join('');
  const last = accuracy.decades.at(-1);
  const here = decadeOf(year);
  const grid = [0, 5, 10]
    .map((d) => `<line x1="${PAD.left}" x2="${W - PAD.right}" y1="${y(d)}" y2="${y(d)}" stroke="rgb(169 198 192 / .22)"/><text x="${PAD.left - 6}" y="${y(d) + 4}" text-anchor="end">${d}°</text>`)
    .join('');
  const ticks = [1800, 1900, 2000, 2100, 2200].map((t) => `<text x="${x(t)}" y="${H - 6}" text-anchor="middle">${t}</text>`).join('');
  const mark = here
    ? `<line x1="${x(year)}" x2="${x(year)}" y1="${PAD.top}" y2="${y(0)}" stroke="#a9f0ff" stroke-dasharray="3 3"/><circle cx="${x(year)}" cy="${y(here.moonTypical)}" r="4.5" fill="#edf2e7" stroke="#0b272d" stroke-width="2"/>`
    : '';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Typical error of the Moon pointer: about 10 degrees in 1800, 1 degree near 2006, and 10 degrees by 2200. The Sun pointer stays near 1 to 2 degrees.">
${grid}${ticks}${mark}
<path d="${line('sunTypical')}" fill="none" stroke="#e5ab60" stroke-width="2.5"/>
<path d="${line('moonTypical')}" fill="none" stroke="#edf2e7" stroke-width="2.5"/>
<text x="${W - PAD.right + 5}" y="${y(last?.moonTypical ?? 0) + 4}" style="fill:#edf2e7">Moon</text>
<text x="${W - PAD.right + 5}" y="${y(last?.sunTypical ?? 0) + 4}" style="fill:#e5ab60">Sun</text>
</svg>
<figcaption>Typical error of each pointer by decade. The full Moon is half a degree wide.</figcaption>`;
}

/** How the eclipse dial did over two centuries, for eclipses deeper than the faint kinds. */
export function eclipseScore(): string {
  const rows = accuracy.eclipses.filter((e) => e.from >= 1900 && e.to <= 2100);
  const sum = (test: (kind: string) => boolean): { hit: number; all: number } =>
    rows.filter((r) => test(r.kind)).reduce((a, r) => ({ hit: a.hit + r.signed, all: a.all + r.happened }), { hit: 0, all: 0 });
  const deep = sum((k) => /^(total|annular)|partial lunar/.test(k));
  const faint = sum((k) => /penumbral|partial solar/.test(k));
  return `Between 1900 and 2100 the sky holds ${deep.all} total or annular eclipses and partial eclipses of the Moon. The dial has a sign in the right month for ${deep.hit} of them. For the slighter kinds it catches ${faint.hit} of ${faint.all}. A sign means an eclipse is possible somewhere on Earth, and some signed months pass without one.`;
}
