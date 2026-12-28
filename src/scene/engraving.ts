import { CanvasTexture, SRGBColorSpace } from 'three';
import { EGYPTIAN_MONTHS } from '../machine/calendar.ts';
import { CORINTHIAN_MONTHS, GAMES, METONIC, SAROS, ZODIAC } from '../machine/dials.ts';
import { greekNumeral } from '../machine/greek.ts';

/** Everything cut into the plates is drawn here, once, on canvases in millimetres. */
const TAU = Math.PI * 2;
const FACE = '"GFS Neohellenic", "Gill Sans", sans-serif';
/** Cut letters are filled with chalk, so they read against the metal. */
const CUT = '#fff3d6';
const PLATE = '#8a5525';

interface Sheet {
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: CanvasTexture;
}

/** Same plate, same scratches, every visit. */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A canvas whose drawing units are millimetres, origin at the plate's own origin, y up the plate. */
function sheet(px: number, x0: number, y0: number, w: number, h: number, seed: number): Sheet {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(px * Math.min(1, w / h));
  canvas.height = Math.round(px * Math.min(1, h / w));
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  const k = canvas.width / w;
  ctx.fillStyle = PLATE;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  wear(ctx, canvas.width, canvas.height, seed);
  // y is flipped for the pen, so text is drawn with y pointing down the plate.
  ctx.setTransform(k, 0, 0, k, -x0 * k, (y0 + h) * k);
  ctx.strokeStyle = CUT;
  ctx.fillStyle = CUT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx, texture };
}

function wear(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const r = rng(seed);
  for (let i = 0; i < 90; i++) {
    const [x, y, s] = [r() * w, r() * h, (0.04 + r() * 0.16) * w];
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    const tone = r() < 0.3 ? '70,128,108' : r() < 0.5 ? '58,32,14' : '196,134,70';
    g.addColorStop(0, `rgba(${tone},${0.1 + r() * 0.16})`);
    g.addColorStop(1, `rgba(${tone},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, 2 * s, 2 * s);
  }
  ctx.lineWidth = Math.max(0.6, w / 1800);
  for (let i = 0; i < 260; i++) {
    const [x, y, a, l] = [r() * w, r() * h, r() * TAU, (0.01 + r() * 0.05) * w];
    ctx.strokeStyle = r() < 0.5 ? 'rgba(255,232,190,.10)' : 'rgba(60,32,12,.10)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
}

const font = (mm: number, bold = false): string => `${bold ? 700 : 400} ${mm}px ${FACE}`;

const circle = (c: CanvasRenderingContext2D, x: number, y: number, r: number): void => {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.stroke();
};

/** Angles on dials run clockwise from the top. */
const spot = (x: number, y: number, r: number, turn: number): [number, number] => [
  x + r * Math.sin(turn * TAU), y - r * Math.cos(turn * TAU),
];

const tick = (c: CanvasRenderingContext2D, x: number, y: number, r1: number, r2: number, turn: number): void => {
  c.beginPath();
  c.moveTo(...spot(x, y, r1, turn));
  c.lineTo(...spot(x, y, r2, turn));
  c.stroke();
};

function textOnArc(c: CanvasRenderingContext2D, text: string, x: number, y: number, r: number, turn: number, maxTurn = 1): void {
  const widths = [...text].map((ch) => c.measureText(ch).width * 1.12);
  const total = widths.reduce((a, b) => a + b, 0);
  const squeeze = Math.min(1, (maxTurn * TAU * r) / total);
  let at = turn * TAU - (total * squeeze) / 2 / r;
  [...text].forEach((ch, i) => {
    const half = ((widths[i] as number) * squeeze) / 2 / r;
    at += half;
    c.save();
    c.translate(x + r * Math.sin(at), y - r * Math.cos(at));
    c.rotate(at);
    c.scale(squeeze, 1);
    c.fillText(ch, 0, 0);
    c.restore();
    at += half;
  });
}

export const FRONT = { hole: 65.9, zodiacIn: 66, zodiacOut: 74.6, calendarOut: 83 } as const;
export const SPIRAL = { inner: 45, outer: 72.5, metonicTurns: 5, sarosTurns: 4 } as const;
/** Small dials sit beside the centre of each spiral, given in back-view coordinates. */
export const SMALL = { offset: 29.25, r: 12.6 } as const;

export function zodiacRing(px: number): CanvasTexture {
  const R = FRONT.zodiacOut;
  const { ctx: c, texture } = sheet(px, -R, -R, 2 * R, 2 * R, 11);
  c.lineWidth = 0.22;
  circle(c, 0, 0, FRONT.zodiacIn + 0.3);
  circle(c, 0, 0, R - 0.3);
  circle(c, 0, 0, FRONT.zodiacIn + 2.3);
  for (let d = 0; d < 360; d++) {
    c.lineWidth = d % 30 === 0 ? 0.42 : 0.15;
    tick(c, 0, 0, FRONT.zodiacIn, d % 30 === 0 ? R : FRONT.zodiacIn + (d % 5 === 0 ? 2.3 : 1.5), d / 360);
  }
  c.font = font(4.3, true);
  ZODIAC.forEach(([name], i) => textOnArc(c, name, 0, 0, R - 3.1, (i + 0.5) / 12, 0.074));
  return texture;
}

export function calendarRing(px: number): CanvasTexture {
  const R = FRONT.calendarOut;
  const { ctx: c, texture } = sheet(px, -R, -R, 2 * R, 2 * R, 23);
  c.lineWidth = 0.22;
  circle(c, 0, 0, FRONT.zodiacOut + 0.35);
  circle(c, 0, 0, R - 0.3);
  for (let d = 0; d < 365; d++) {
    c.lineWidth = d % 30 === 0 ? 0.42 : 0.14;
    tick(c, 0, 0, FRONT.zodiacOut, d % 30 === 0 ? R : FRONT.zodiacOut + (d % 5 === 0 ? 2.1 : 1.4), d / 365);
  }
  c.font = font(3.9, true);
  EGYPTIAN_MONTHS.slice(0, 12).forEach(([name], i) => textOnArc(c, name, 0, 0, R - 3.1, (i * 30 + 15) / 365, 0.07));
  return texture;
}

export const PLATE_SIZE = { w: 176, h: 316, cy: -4 } as const;

export function frontPlate(px: number): { texture: CanvasTexture; inscribe(lines: readonly string[]): void } {
  const { w, h, cy } = PLATE_SIZE;
  const s = sheet(px, -w / 2, cy - h / 2, w, h, 37);
  const c = s.ctx;
  const blank = document.createElement('canvas');
  const paint = (): void => {
    c.lineWidth = 0.35;
    c.strokeStyle = CUT;
    c.strokeRect(-w / 2 + 3, -(cy + h / 2) + 3, w - 6, h - 6);
    c.font = font(8.5, true);
    c.fillText('ΑΝΤΙΚΥΘΗΡΑ', 0, 110);
    c.font = font(5.4);
    c.fillText('ΕΚΛΕΙΨΙΣ ΗΛΙΟΥ ΟΛΙΚΗ', 0, 124);
    c.fillText('ΚΑΣΤΕΛΛΟΡΙΖΟΝ', 0, 132.5);
    c.fillText(`ΚΘ ΜΑΡΤΙΟΥ ${greekNumeral(2006)}`, 0, 141);
  };
  paint();
  blank.width = c.canvas.width;
  blank.height = c.canvas.height;
  (blank.getContext('2d') as CanvasRenderingContext2D).drawImage(c.canvas, 0, 0);
  return {
    texture: s.texture,
    inscribe(lines) {
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.drawImage(blank, 0, 0);
      c.restore();
      lines.forEach((t, i) => {
        c.font = font(i === 0 ? 7 : 11, true);
        c.fillText(t, 0, -135 + i * 14 + (i ? 1 : 0));
      });
      s.texture.needsUpdate = true;
    },
  };
}

/** Radius of a spiral slot's centreline after a number of turns, growing outwards. */
export const spiralRadius = (turn: number, count: number): number =>
  SPIRAL.inner + ((SPIRAL.outer - SPIRAL.inner) * (turn + 0.5)) / (count + 1);

function spiral(c: CanvasRenderingContext2D, y: number, turns: number, cells: number, label: (i: number) => void): void {
  const gap = (SPIRAL.outer - SPIRAL.inner) / (turns + 1);
  const wall = (shift: number): void => {
    c.beginPath();
    for (let i = 0; i <= turns * 180; i++) {
      const t = i / 180;
      c[i ? 'lineTo' : 'moveTo'](...spot(0, y, spiralRadius(t, turns) + shift * gap, t));
    }
    c.stroke();
  };
  c.lineWidth = 0.55;
  wall(-0.5);
  wall(0.5);
  for (let i = 0; i <= cells; i++) {
    const t = (i / cells) * turns;
    const r = spiralRadius(t, turns);
    c.lineWidth = 0.16;
    tick(c, 0, y, r - gap / 2, r + gap / 2, t);
  }
  for (let i = 0; i < cells; i++) {
    const t = ((i + 0.5) / cells) * turns;
    const [x, yy] = spot(0, y, spiralRadius(t, turns), t);
    c.save();
    c.translate(x, yy);
    c.rotate(t * TAU);
    label(i);
    c.restore();
  }
}

function smallDial(c: CanvasRenderingContext2D, x: number, y: number, labels: readonly string[][]): void {
  c.lineWidth = 0.4;
  circle(c, x, y, SMALL.r);
  c.lineWidth = 0.2;
  circle(c, x, y, SMALL.r - 5.2);
  labels.forEach((lines, i) => {
    tick(c, x, y, 0, SMALL.r, i / labels.length);
    lines.forEach((t, j) => {
      c.font = font(j === 0 && lines.length === 1 ? 4 : 2.1, true);
      textOnArc(c, t, x, y, SMALL.r - (lines.length === 1 ? 2.6 : 1.5 + j * 2.2), (i + 0.5) / labels.length, 0.9 / labels.length);
    });
  });
}

const GAMES_GREEK: Record<string, string> = {
  Isthmian: 'ΙΣΘΜΙΑ', Olympic: 'ΟΛΥΜΠΙΑ', Nemean: 'ΝΕΜΕΑ', Naan: 'ΝΑΑ', Pythian: 'ΠΥΘΙΑ', Halieian: 'ΑΛΙΕΙΑ',
};

/** The back plate, drawn as someone facing the back sees it. */
export function backPlate(px: number): CanvasTexture {
  const { w, h, cy } = PLATE_SIZE;
  const { ctx: c, texture } = sheet(px, -w / 2, cy - h / 2, w, h, 53);
  c.lineWidth = 0.35;
  c.strokeRect(-w / 2 + 3, -(cy + h / 2) + 3, w - 6, h - 6);
  const upper = -70;
  const lower = 78;
  spiral(c, upper, SPIRAL.metonicTurns, 235, (i) => {
    const m = METONIC[i];
    if (!m) return;
    const name = CORINTHIAN_MONTHS[m.name]?.[0] ?? '';
    c.font = font(1.75, true);
    c.fillText(name.slice(0, 3), 0, -0.7);
    if (m.name === 0) {
      c.font = font(1.9, true);
      c.fillText(greekNumeral(m.year), 0, 1.25);
    } else if (m.repeat) c.fillText('Β', 0, 1.2);
  });
  spiral(c, lower, SPIRAL.sarosTurns, 223, (i) => {
    const g = SAROS[i];
    if (!g || (!g.moon && !g.sun)) return;
    c.fillStyle = 'rgba(30,16,6,.5)';
    c.fillRect(-0.85, -2.6, 1.7, 5.2);
    c.fillStyle = CUT;
    c.font = font(2.5, true);
    if (g.moon) c.fillText('Σ', 0, g.sun ? -1.1 : 0);
    if (g.sun) c.fillText('Η', 0, g.moon ? 1.2 : 0);
  });
  smallDial(c, SMALL.offset, upper, GAMES.map((pair) => pair.map((g) => GAMES_GREEK[g] ?? '')).map((_, i, all) => all[(4 - 1 - i)] as string[]));
  smallDial(c, -SMALL.offset, upper, [['Α'], ['Β'], ['Γ'], ['Δ']]);
  smallDial(c, SMALL.offset, lower, [[''], ['Η'], ['ΙϚ']]);
  return texture;
}
