import '@fontsource/gfs-neohellenic/latin-400.css';
import '@fontsource/gfs-neohellenic/latin-700.css';
import '@fontsource/gfs-neohellenic/greek-400.css';
import '@fontsource/gfs-neohellenic/greek-700.css';
import './ui/style.css';
import { fromDayNumber, toDayNumber } from './machine/calendar.ts';
import type { CivilDate } from './machine/calendar.ts';
import { SAROS, mod } from './machine/dials.ts';
import { stoppedBy } from './machine/engine.ts';
import { GEAR } from './machine/gears.ts';
import type { GearId, ShaftId } from './machine/gears.ts';
import { GREEK_MONTHS, greekNumeral } from './machine/greek.ts';
import { FIRST_JD, FIRST_YEAR, LAST_JD, LAST_YEAR, Session } from './machine/session.ts';
import { DAYS_PER_TURN } from './machine/setting.ts';
import type { MachineView, View } from './scene/scene.ts';
import { angleGap, eclipsesBetween, skyAt } from './sky/sky.ts';
import { chart, decadeOf, eclipseScore } from './ui/chart.ts';
import {
  MONTHS, sayCallippic, sayDate, sayEclipses, sayEgyptian, sayExeligmos, sayGames, sayHeadline, sayList, sayMetonic,
  sayPhase, sayPlace, saySaros, sayStops,
} from './ui/words.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const MONTH_DAYS = (DAYS_PER_TURN * 19) / 235;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const now = new Date();
const today = toDayNumber({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });

const linked = Session.fromHash(location.hash);
let session = linked ?? new Session(today);
/** The day someone asked for; Home on the crank returns to it. */
let home = linked ? linked.jd : null;
let scene: MachineView | null = null;
let selected: GearId | null = null;
let running = false;
let motion = 0;
let settleTimer = 0;
let stoppedOn: ReadonlyMap<ShaftId, number> = session.stoppedSince();

const dateAt = (jd: number): CivilDate => fromDayNumber(Math.floor(jd + 0.5));

// ---- readings -------------------------------------------------------------

interface Row {
  readonly name: string;
  readonly shaft: ShaftId;
  say(): { main: string; note?: string; real?: string };
}

const off = (deg: number): string => (Math.abs(deg) < 0.1 ? 'spot on' : `${Math.abs(deg).toFixed(1)}° off`);

const ROWS: readonly Row[] = [
  { name: 'Sun', shaft: 'b', say: () => compare('sun') },
  { name: 'Moon', shaft: 'moon', say: () => compare('moon') },
  {
    name: 'Moon ball', shaft: 'phase', say: () => {
      const phase = sayPhase(session.readings().phase);
      const real = sayPhase(skyAt(session.jd).phase);
      return { main: phase.charAt(0).toUpperCase() + phase.slice(1), real: phase === real ? 'Matches the real sky' : `Real sky: ${real}` };
    },
  },
  { name: 'Egyptian year', shaft: 'b', say: () => ({ main: sayEgyptian(session.readings().egyptian), note: 'A 365-day calendar that never leaps' }) },
  { name: '19 years', shaft: 'n', say: () => sayMetonic(session.readings().metonic) },
  { name: 'Games', shaft: 'o', say: () => sayGames(session.readings().games) },
  { name: '76 years', shaft: 'q', say: () => ({ main: sayCallippic(session.readings().callippic) }) },
  { name: 'Eclipses', shaft: 'g', say: () => saySaros(session.readings().saros) },
  { name: '54 years', shaft: 'i', say: () => ({ main: sayExeligmos(session.readings().exeligmos) }) },
];

function compare(body: 'sun' | 'moon'): { main: string; real: string } {
  const mine = session.readings()[body];
  const real = skyAt(session.jd)[body];
  return { main: sayPlace(mine), real: `Real sky: ${sayPlace(real)}, ${off(angleGap(mine, real))}` };
}

const rowParts = ROWS.map((row) => {
  const div = document.createElement('div');
  div.className = 'reading';
  const dt = document.createElement('dt');
  dt.textContent = row.name;
  const [value, note, real] = ['value', 'note', 'real'].map((c) => {
    const dd = document.createElement('dd');
    dd.className = c;
    return dd;
  }) as [HTMLElement, HTMLElement, HTMLElement];
  div.append(dt, value, note, real);
  $('readings').append(div);
  return { row, div, value, note, real };
});

/** Everything that must follow the crank on every frame. */
function show(): void {
  const sky = skyAt(session.jd);
  scene?.update(session, sky);
  const date = sayDate(dateAt(session.jd));
  $('date').textContent = date;
  const strip = $('strip');
  strip.style.setProperty('--shift', `${((session.jd - 2450000) * PX_PER_DAY) % 12}px`);
  strip.setAttribute('aria-valuemin', String(FIRST_JD));
  strip.setAttribute('aria-valuemax', String(LAST_JD));
  strip.setAttribute('aria-valuenow', String(Math.round(session.jd)));
  strip.setAttribute('aria-valuetext', date);
  for (const p of rowParts) {
    const said = p.row.say();
    const live = session.machine.isLive(p.row.shaft);
    p.div.classList.toggle('halted', !live);
    p.value.textContent = said.main;
    const since = stoppedOn.get(p.row.shaft);
    p.note.textContent = live ? (said.note ?? '') : `Stopped${since ? ` on ${sayDate(dateAt(since))}` : ''}`;
    p.real.textContent = said.real ?? '';
  }
}

/** The slower parts, once the crank has come to rest. */
function settle(): void {
  $('headline').textContent = sayHeadline(session.readings());
  const lost = ROWS.filter((r, i) => ROWS.findIndex((q) => q.shaft === r.shaft) === i && Math.abs(session.machine.angles[r.shaft] - session.twin.angles[r.shaft]) > 0.02);
  const out = [...session.machine.pulled];
  const broken = $('broken');
  broken.hidden = !out.length && !lost.length;
  const wrong = sayList(lost.map((r) => r.name.replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/^(sun|moon)/, (c) => c[0]?.toUpperCase() + c.slice(1))));
  broken.textContent = [
    out.length ? `Taken out: ${sayList(out)}.` : 'Every wheel is back in place.',
    lost.length ? `Now showing the wrong thing: ${wrong}.` : 'Nothing has gone wrong yet. Turn the crank.',
  ].join(' ');
  $('repair').hidden = !session.steps.length;

  const eclipse = $('eclipse');
  const month = session.expected().saros;
  const start = session.jd - (month % 1) * MONTH_DAYS;
  eclipse.textContent = sayEclipses(eclipsesBetween(start, start + MONTH_DAYS), (jd) => sayDate(dateAt(jd)));
  $<HTMLButtonElement>('next').disabled = !session.machine.isLive('g') || session.jd > LAST_JD - 200;

  const { year } = dateAt(session.jd);
  const d = decadeOf(year);
  $('wrong-now').textContent = d ? `In the ${d.from}s the Moon pointer is typically ${d.moonTypical.toFixed(1)}° from the real Moon, and ${d.moonWorst.toFixed(1)}° at worst. The Sun pointer is typically ${d.sunTypical.toFixed(1)}° out, because it moves evenly and the real Sun does not.` : '';
  $('chart').innerHTML = chart(year);
  if (home !== null) history.replaceState(null, '', session.toHash());
}

const settleSoon = (): void => {
  clearTimeout(settleTimer);
  settleTimer = window.setTimeout(settle, 140);
};

function turnTo(jd: number): void {
  session.turnTo(jd);
  show();
  settleSoon();
}

// ---- turning the crank ------------------------------------------------------

const PX_PER_DAY = 3;

function stop(): void {
  cancelAnimationFrame(motion);
  motion = 0;
  running = false;
  $('run').setAttribute('aria-pressed', 'false');
  $('run').textContent = 'Let it run';
}

/** Wind to a date, quickly at first and gently at the end. */
function windTo(target: number): Promise<void> {
  stop();
  const from = session.jd;
  const years = Math.abs(target - from) / 365;
  const ms = still ? 0 : Math.min(5200, 700 + 900 * Math.log2(1 + years));
  return new Promise((done) => {
    const start = performance.now();
    const step = (t: number): void => {
      const k = ms ? Math.min(1, Math.max(0, (t - start) / ms)) : 1;
      const e = k < 0.2 ? 0 + 3.2 * k * k : 1 - (1 - k) ** 3 * 1.703125;
      turnTo(k === 1 ? target : from + (target - from) * Math.min(1, e));
      if (k < 1) motion = requestAnimationFrame(step);
      else {
        motion = 0;
        done();
      }
    };
    motion = requestAnimationFrame(step);
  });
}

function run(): void {
  stop();
  running = true;
  $('run').setAttribute('aria-pressed', 'true');
  $('run').textContent = 'Stop';
  let last = performance.now();
  const step = (t: number): void => {
    if (!running) return;
    turnTo(session.jd + (Math.min(100, Math.max(0, t - last)) / 1000) * 10);
    last = t;
    if (session.jd >= LAST_JD) stop();
    else motion = requestAnimationFrame(step);
  };
  motion = requestAnimationFrame(step);
}

function bindCrank(): void {
  const strip = $('strip');
  let held: { x: number; t: number } | null = null;
  strip.addEventListener('pointerdown', (e) => {
    stop();
    strip.setPointerCapture(e.pointerId);
    held = { x: e.clientX, t: e.timeStamp };
  });
  strip.addEventListener('pointermove', (e) => {
    if (!held) return;
    const dx = e.clientX - held.x;
    const speed = Math.abs(dx) / Math.max(4, e.timeStamp - held.t);
    // Slow drags move days; a flick moves months.
    turnTo(session.jd + (dx / PX_PER_DAY) * (1 + Math.max(0, speed - 0.4) * 9));
    held = { x: e.clientX, t: e.timeStamp };
  });
  for (const end of ['pointerup', 'pointercancel']) {
    strip.addEventListener(end, () => {
      if (held) turnTo(Math.round(session.jd));
      held = null;
    });
  }
  strip.addEventListener('keydown', (e) => {
    const by: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 30, PageDown: -30 };
    const d = by[e.key];
    if (d === undefined && !(e.key === 'Home' && home !== null)) return;
    e.preventDefault();
    stop();
    if (d === undefined) void windTo(home as number);
    else turnTo(Math.round(session.jd) + d);
  });
  $('back').addEventListener('click', () => (stop(), turnTo(Math.round(session.jd) - 1)));
  $('forward').addEventListener('click', () => (stop(), turnTo(Math.round(session.jd) + 1)));
  $('run').addEventListener('click', () => {
    if (!running) run();
    else {
      stop();
      turnTo(Math.round(session.jd));
    }
  });
  $('next').addEventListener('click', () => {
    const at = session.readings().saros;
    for (let i = Math.floor(at); i < at + 24; i++) {
      const g = SAROS[mod(i, 223)];
      for (const [has, place] of [[g?.moon, 0.5], [g?.sun, 1]] as const) {
        // The dial month opens at the crescent, a day and a half after new Moon.
        const when = session.jd + (i + place - 1.5 / MONTH_DAYS - at) * MONTH_DAYS;
        if (has && when > session.jd + 2) {
          void windTo(Math.round(when));
          return;
        }
      }
    }
  });
}

// ---- the birthday -----------------------------------------------------------

function inscribe(jd: number): void {
  const { year, month, day } = dateAt(jd);
  scene?.inscribe(['ΓΕΝΕΘΛΙΟΝ', `${greekNumeral(day)} ${GREEK_MONTHS[month - 1]} ${greekNumeral(year)}`]);
}

function open(isOpen: boolean): void {
  $('ask').hidden = !isOpen;
  $('dock').hidden = isOpen;
  if (isOpen) pick(null);
}

function readBirthday(): number | string {
  const text = (id: string): string => $<HTMLInputElement>(id).value.trim();
  const [day, month, year] = [Number(text('day')), Number(text('month')), Number(text('year'))];
  if (!text('day') || !text('month') || !text('year')) return 'Fill in the day, the month and the year.';
  if (![day, year].every(Number.isInteger)) return 'Use numbers for the day and the year.';
  if (year < FIRST_YEAR || year > LAST_YEAR) return `The machine can be trusted from ${FIRST_YEAR} to ${LAST_YEAR}. Choose a year in that range.`;
  const jd = toDayNumber({ year, month, day });
  const back = fromDayNumber(jd);
  if (back.day !== day || back.month !== month) return `${MONTHS[month - 1]} ${year} has no day ${day}.`;
  return jd;
}

function bindBirthday(): void {
  const months = $<HTMLSelectElement>('month');
  const blank = new Option('Choose', '', true, true);
  blank.disabled = true;
  months.append(blank, ...MONTHS.map((m, i) => new Option(m, String(i + 1))));
  $('ask').addEventListener('submit', (e) => {
    e.preventDefault();
    const jd = readBirthday();
    if (typeof jd === 'string') {
      $('error').textContent = jd;
      return;
    }
    $('error').textContent = '';
    (document.activeElement as HTMLElement | null)?.blur();
    home = jd;
    open(false);
    inscribe(jd);
    setView('front');
    void windTo(jd).then(() => $('date').focus({ preventScroll: true }));
  });
  $('date').addEventListener('click', () => {
    stop();
    const { day, month, year } = dateAt(session.jd);
    $<HTMLInputElement>('day').value = String(day);
    months.value = String(month);
    $<HTMLInputElement>('year').value = String(year);
    open(true);
    $('day').focus();
  });
}

// ---- wheels -------------------------------------------------------------------

const TRAINS: readonly [string, readonly GearId[]][] = [
  ['Drive and Sun', ['a1', 'b1', 'b2']],
  ['Moon', ['c1', 'c2', 'd1', 'd2', 'e2', 'e5', 'k1', 'k2', 'e6', 'e1', 'b3', 'b0', 's1']],
  ['19 years, 76 years and games', ['l1', 'l2', 'm1', 'm2', 'n1', 'n2', 'p1', 'p2', 'q1', 'n3', 'o1']],
  ['Eclipses', ['m3', 'e3', 'e4', 'f1', 'f2', 'g1', 'g2', 'h1', 'h2', 'i1']],
];

function buildTrains(): void {
  for (const [name, ids] of TRAINS) {
    const div = document.createElement('div');
    div.className = 'train';
    const h = document.createElement('h3');
    h.textContent = name;
    const row = document.createElement('div');
    row.className = 'row';
    for (const id of ids) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.gear = id;
      b.innerHTML = `${id}<small>${GEAR[id].teeth} teeth</small>`;
      b.addEventListener('click', () => {
        if (!$('ask').hidden) open(false);
        if (view === 'front') setView('gears');
        pick(selected === id ? null : id);
        if (selected) $('stage').scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
      });
      row.append(b);
    }
    div.append(h, row);
    $('trains').append(div);
  }
}

function pick(id: GearId | null): void {
  selected = id;
  scene?.select(id);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-gear]')) {
    const gear = GEAR[b.dataset.gear as GearId];
    const out = session.machine.pulled.has(gear.id);
    b.className = `gear${gear.evidence === 'inferred' ? ' lost' : ''}${out ? ' out' : ''}`;
    b.setAttribute('aria-pressed', String(gear.id === id));
    b.setAttribute('aria-label', `Wheel ${gear.id}, ${gear.teeth} teeth${out ? ', taken out' : ''}`);
  }
  const card = $('card');
  card.hidden = !id;
  if (!id) return;
  const gear = GEAR[id];
  const out = session.machine.pulled.has(id);
  card.classList.toggle('lost', gear.evidence === 'inferred');
  const line = (tag: string, text: string): HTMLElement => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const button = (text: string, act: () => void, cls: string): HTMLButtonElement => {
    const b = line('button', text) as HTMLButtonElement;
    b.type = 'button';
    b.className = cls;
    b.addEventListener('click', act);
    return b;
  };
  const close = button('×', () => pick(null), 'close');
  close.setAttribute('aria-label', 'Close');
  card.replaceChildren(
    line('h3', `Wheel ${id}, ${gear.teeth} teeth`),
    line('p', `${gear.job} ${gear.evidence === 'survives' ? 'The original survives.' : 'The original is lost.'}`),
    line('p', out ? 'Out of the machine. Turn the crank to see what goes wrong.' : sayStops(stoppedBy(id, session.machine.pulled))),
    button(out ? 'Put it back' : 'Pull it out', () => (out ? replace(id) : pull(id)), 'main'),
    close,
  );
}

function afterChange(): void {
  stoppedOn = session.stoppedSince();
  scene?.mesh(session);
  show();
  settle();
  pick(selected);
}

function pull(id: GearId): void {
  const go = running;
  stop();
  if (!session.pull(id)) $('status').textContent = 'That is enough damage for one visit. Repair the machine first.';
  if (home === null) home = session.jd;
  afterChange();
  if (go) run();
}

function replace(id: GearId): void {
  session.replace(id);
  afterChange();
}

// ---- the rest -----------------------------------------------------------------

let view: View = 'front';
function setView(next: View): void {
  view = next;
  scene?.setView(next);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === next));
}

function bindRest(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-view]')) b.addEventListener('click', () => setView(b.dataset.view as View));
  $('ghosts').addEventListener('click', () => {
    const on = $('ghosts').getAttribute('aria-pressed') !== 'true';
    $('ghosts').setAttribute('aria-pressed', String(on));
    if (scene) scene.ghosts = on;
  });
  $('repair').addEventListener('click', () => {
    session.repair();
    afterChange();
    $('status').textContent = '';
  });
  $('share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}${session.toHash()}`;
    try {
      await navigator.clipboard.writeText(url);
      $('status').textContent = 'Link copied. It carries the date and any wheels you pulled.';
    } catch {
      $('status').textContent = url;
    }
  });
  addEventListener('hashchange', () => {
    const next = Session.fromHash(location.hash);
    if (!next) return;
    stop();
    session = next;
    home = next.jd;
    open(false);
    inscribe(next.jd);
    afterChange();
  });
}

async function start(): Promise<void> {
  buildTrains();
  bindBirthday();
  bindCrank();
  bindRest();
  $('eclipse-score').textContent = eclipseScore();
  open(!linked);
  pick(null);
  show();
  settle();
  try {
    await Promise.all(['400', '700'].flatMap((w) => [document.fonts.load(`${w} 20px "GFS Neohellenic"`, 'ΑΩ'), document.fonts.load(`${w} 20px "GFS Neohellenic"`, 'Aa')]));
    const { MachineView: View3D } = await import('./scene/scene.ts');
    scene = new View3D($<HTMLCanvasElement>('machine'), pick, still);
    scene.mesh(session);
    if (home !== null) inscribe(home);
    show();
    document.body.classList.add('ready');
  } catch (error) {
    console.error(error);
    document.body.classList.add('flat');
    $('loading').textContent = 'This browser cannot draw the machine, but it still turns. Read the dials below.';
  }
}

void start();
