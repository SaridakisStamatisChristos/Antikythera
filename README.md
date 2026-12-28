# Antikythera

Type your birthday and a working Antikythera mechanism turns to that day's sky. Then pull out a gear and watch it go wrong.

**[Open the machine](https://saridakisstamatischristos.github.io/Antikythera/)**

![The front dial set to 20 July 1969](docs/front.jpg)

Every pointer is driven by tooth counts. There is no hidden astronomy formula behind the dials: `src/machine` cannot import `src/sky`, and a test enforces it. The real sky, computed separately, appears as pale blue marks so you can see how far off the bronze is.

## What you can do

- **Wind to a date** from 1800 to 2199. The front plate is inscribed with it in Greek numerals.
- **Drag the crank**, step by a day, or let it run.
- **Look at the front, the back, or the wheels** spread apart. Drag to orbit, pinch to zoom, and tap a wheel to pick it. Tap again to reach the one behind.
- **Pull a wheel.** Whatever it drove stops where it stands. Put it back and the machine runs again, but the lost time stays lost.
- **Share a link** that replays the date and everything you pulled. It sits after the `#`, which browsers do not send to the server.

Good wheels to pull:

| Wheel | What happens |
|---|---|
| `b1` | Everything stops. |
| `m3` | The eclipse dial stops. The Moon keeps its average speed, but speeds up and slows down at the wrong times. |
| `b3` | The Moon pointer stops, yet the Sun goes on rolling the Moon ball. |
| `n1` | The calendar, games and 76-year dials stop. The sky is untouched. |

![The wheels spread apart](docs/wheels.jpg)

## The trains

Turns per year, exactly, as computed by `meanRates()` and checked in the tests:

| Pointer | Train | Turns per year |
|---|---|---|
| Sun | `b1` | 1 |
| Moon | 64/38 × 48/24 × 127/32, then 50/50 through the pin and slot, then 32/32 | 254/19 |
| Moon ball | Moon less Sun | 235/19 |
| 19-year calendar | 64/38 × 53/96 × 15/53 | 5/19 |
| Games | calendar × 57/60 | 1/4 |
| 76-year dial | calendar × 15/60 × 12/60 | 1/76 |
| Turntable | 64/38 × 53/96 × 27/223 | 477/4237, one turn in 8.88 years |
| Eclipse dial | turntable × 188/53 × 30/54 | 940/4237, four turns in 223 months |
| 54-year dial | eclipse dial × 20/60 × 15/60 | 235/12711 |

The pin sits 9.6 mm from its centre and the slotted wheel is offset by 1.1 mm, which swings the Moon 6.6° either side of its average.

## How accurate is it?

Measured against [astronomy-engine](https://github.com/cosinekitty/astronomy), every 3.37 days from 1800 to 2200. Regenerate with `npm run audit:sky`; the tests fail if the published figures stop matching.

| Decade | Moon, typical | Moon, worst | Sun, typical | Sun, worst |
|---|---|---|---|---|
| 1800s | 9.8° | 13.0° | 2.1° | 3.5° |
| 1900s | 5.0° | 7.0° | 1.6° | 2.7° |
| 1950s | 2.7° | 4.6° | 1.4° | 2.4° |
| 2000s | 1.1° | 2.7° | 1.4° | 2.0° |
| 2050s | 2.6° | 4.4° | 1.4° | 2.3° |
| 2100s | 4.9° | 6.8° | 1.6° | 2.7° |

"Typical" is the root mean square error over the decade.

Between 1900 and 2100, 579 of the 580 total solar, annular, total lunar and partial lunar eclipses fall in a month that carries the right sign. The faint kinds do worse: 258 of 329 penumbral lunar and partial solar eclipses. Outside those two centuries the dial slips further. A sign means an eclipse is *possible* somewhere on Earth, and some signed months pass without one.

The yardstick is itself checked against NASA's list of all 135 eclipses from 2001 to 2030.

## What is ancient and what is not

**From the evidence.** Tooth counts, the order of the trains, the pin and slot, the dials and their month names follow the reconstruction of Freeth and colleagues ([2006](https://doi.org/10.1038/nature05357), [2008](https://doi.org/10.1038/nature07130)). Teeth on surviving wheels are mostly broken, so their counts are fits to X-ray scans.

**Lost and inferred.** `m3`, `n1`, `n2`, `n3`, `p1`, `p2` and `q1` do not survive. Neither does `b0`, the wheel that rolls the Moon ball. They are drawn pale. Counts for `b0` and `s1` are stand-ins, because only their 1:1 ratio matters.

**Modern choices.**

- The machine is set once, on the total solar eclipse of 29 March 2006, which crossed Kastellorizo. The average positions of the Sun, the Moon, its perigee and its node that day are the only astronomy it is given.
- One turn of the great wheel is 365¼ days.
- The front is cut away to show the wheels.
- Shaft positions are arranged so that every pair meshes and nothing collides. A test checks both. They are not a survey of the original.
- The seven 13-month years are spread evenly over the 19, since the dial's own choice is only partly legible.
- The eclipse signs come from one piece of arithmetic, 223 months against 242 node passages, and mark 38 possibilities each for Sun and Moon. The original has fewer, leaving out solar eclipses Greece could not see, and also gives hours, which this one does not.
- The planets are left out, because almost none of their gearing survives.
- One surviving wheel, with 63 teeth, has no agreed place and is not used.

## Run it

Needs Node 22 or later.

```sh
npm ci
npm run dev        # work on it
npm test           # gears, dials, layout, and the check against NASA
npm run build
npm run e2e        # browser tests; run `npx playwright install chromium` once first
```

Pushing to `main` tests and deploys. In the repository settings, **Pages → Source** must be **GitHub Actions**.

| Folder | What it holds |
|---|---|
| `src/machine` | Gear data, exact ratios, the engine, dials, layout, replayable sessions |
| `src/sky` | The real sky, for checking only |
| `src/scene` | The bronze, in three.js |
| `src/ui` | Wording, chart and styles |
| `scripts` | The accuracy audit |

## Licence

MIT. The typeface is GFS Neohellenic by the Greek Font Society, under the SIL Open Font License.
