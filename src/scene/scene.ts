import {
  ACESFilmicToneMapping, AmbientLight, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PMREMGenerator, PerspectiveCamera, Raycaster,
  RepeatWrapping, Scene, SRGBColorSpace, SphereGeometry, TorusGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { BufferGeometry, Material, Object3D } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GEAR, GEARS, LINKS, PIN_RADIUS, SLOT_OFFSET } from '../machine/gears.ts';
import type { Gear, GearId, ShaftId } from '../machine/gears.ts';
import type { Angles } from '../machine/engine.ts';
import { calendarRing as ringAngle, mod } from '../machine/dials.ts';
import { LOWER_DIAL, SHAFT_AT, UPPER_DIAL, moduleOf, pitchRadius } from '../machine/layout.ts';
import type { Point } from '../machine/layout.ts';
import type { Session } from '../machine/session.ts';
import type { Sky } from '../sky/sky.ts';
import { FRONT, PLATE_SIZE, SMALL, SPIRAL, backPlate, calendarRing, frontPlate, spiralRadius, zodiacRing } from './engraving.ts';
import { needle, planarUv, plate, ring, wheel } from './shapes.ts';

export type View = 'front' | 'gears' | 'back';

type PointerName = 'sun' | 'moon' | 'metonic' | 'games' | 'callippic' | 'saros' | 'exeligmos';
type Pointers = Record<PointerName, Group>;
interface Sliders {
  readonly metonic: Mesh;
  readonly saros: Mesh;
  readonly metonicGhost: Mesh;
  readonly sarosGhost: Mesh;
}

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const THICK = 1.9;
const STEP = 4.4;
const PLATE_Z = 7;
const BRONZE = new Color('#b97a35');
const TIN = new Color('#c8cdbd');
const GHOST = new Color('#a9f0ff');

interface WheelPart {
  readonly gear: Gear;
  readonly mesh: Mesh<BufferGeometry, MeshStandardMaterial>;
  /** 0 in place, 1 taken out. */
  out: number;
  /** Turn of the wheel on its own arbor that brings its teeth into mesh. */
  key: number;
}

interface Shaft {
  readonly group: Group;
  readonly rod: Mesh | null;
  readonly layers: readonly [number, number];
  readonly reach: 'front' | 'back' | null;
}

interface ViewFrame {
  readonly direction: Vector3;
  readonly target: Vector3;
  readonly width: number;
  readonly height: number;
  readonly spread: number;
  readonly plates: number;
}

const FRAMES: Record<View, ViewFrame> = {
  front: { direction: new Vector3(0.12, 0.1, 1), target: new Vector3(0, 26, 4), width: 190, height: 250, spread: 1, plates: 1 },
  gears: { direction: new Vector3(0.74, 0.3, 1), target: new Vector3(8, 6, -40), width: 178, height: 206, spread: 3.1, plates: 0 },
  back: { direction: new Vector3(-0.1, 0.06, -1), target: new Vector3(0, -4, -46), width: 190, height: 330, spread: 1, plates: 1 },
};

function patina(): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#e9e2d4';
  c.fillRect(0, 0, size, size);
  let s = 7;
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 170; i++) {
    const [x, y, q] = [r() * size, r() * size, 5 + r() * 44];
    const tone = r() < 0.28 ? '96,150,126' : r() < 0.55 ? '120,84,54' : '255,246,226';
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = c.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q);
        g.addColorStop(0, `rgba(${tone},.17)`);
        g.addColorStop(1, `rgba(${tone},0)`);
        c.fillStyle = g;
        c.fillRect(x + ox - q, y + oy - q, 2 * q, 2 * q);
      }
    }
  }
  const t = new CanvasTexture(canvas);
  t.wrapS = t.wrapT = RepeatWrapping;
  t.repeat.set(1 / 70, 1 / 70);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const ease = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export class MachineView {
  readonly #renderer: WebGLRenderer;
  readonly #scene = new Scene();
  readonly #camera = new PerspectiveCamera(26, 1, 20, 4000);
  readonly #controls: OrbitControls;
  readonly #wheels = new Map<GearId, WheelPart>();
  readonly #shafts = new Map<ShaftId, Shaft>();
  readonly #plates: Object3D[] = [];
  readonly #plateMaterials: Material[] = [];
  readonly #backGroup = new Group();
  readonly #frontGroup = new Group();
  readonly #pointers: Pointers;
  readonly #ghosts: Pointers;
  readonly #sliders: Sliders;
  readonly #ball = new Group();
  readonly #calendar: Mesh;
  readonly #crank = new Group();
  readonly #inscribe: (lines: readonly string[]) => void;
  readonly #still: boolean;
  readonly #abort = new AbortController();
  #view: View = 'front';
  #spread = 1;
  #plateOpacity = 1;
  #tween: { start: number; ms: number; from: Vector3; to: Vector3; targetFrom: Vector3; targetTo: Vector3; spread: [number, number]; plates: [number, number] } | null = null;
  #selected: GearId | null = null;
  #ghostsOn = true;
  #frame = 0;
  #last: Session | null = null;
  #touched = false;

  constructor(canvas: HTMLCanvasElement, onPick: (id: GearId | null) => void, still: boolean) {
    this.#still = still;
    this.#renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.#renderer.toneMapping = ACESFilmicToneMapping;
    this.#renderer.toneMappingExposure = 1.05;
    this.#renderer.shadowMap.enabled = true;
    this.#renderer.shadowMap.type = PCFShadowMap;
    this.#renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const pmrem = new PMREMGenerator(this.#renderer);
    this.#scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
    this.#scene.environmentIntensity = 0.62;
    pmrem.dispose();
    this.#scene.add(new AmbientLight('#cfe8ea', 0.25));
    for (const z of [1, -1]) {
      const key = new DirectionalLight('#fff0d6', 2.5);
      key.position.set(-150 * z, 230, 330 * z);
      key.castShadow = true;
      key.shadow.mapSize.set(1536, 1536);
      Object.assign(key.shadow.camera, { left: -190, right: 190, top: 190, bottom: -190, near: 50, far: 800 });
      key.shadow.bias = -0.0008;
      key.shadow.normalBias = 0.35;
      key.userData.side = z;
      this.#scene.add(key);
    }

    const skin = patina();
    const bronze = (color: Color): MeshStandardMaterial =>
      new MeshStandardMaterial({ color, map: skin, metalness: 0.86, roughness: 0.4 });
    this.#buildShafts(bronze);

    const px = Math.min(2048, this.#renderer.capabilities.maxTextureSize);
    this.#calendar = new Mesh(ring(FRONT.zodiacOut, FRONT.calendarOut, 2));
    const front = frontPlate(px);
    this.#inscribe = (lines) => front.inscribe(lines);
    this.#pointers = this.#buildPointers(bronze);
    this.#ghosts = this.#buildGhosts();
    this.#sliders = this.#buildSliders(bronze(new Color('#f2d08a')));
    this.#buildPlates(front.texture, px);
    this.#buildCrank(bronze);
    this.#scene.add(this.#frontGroup, this.#backGroup);
    this.#backGroup.rotation.y = Math.PI;

    this.#controls = new OrbitControls(this.#camera, canvas);
    this.#controls.enableDamping = !still;
    this.#controls.dampingFactor = 0.12;
    this.#controls.enablePan = false;
    this.#controls.rotateSpeed = 0.7;
    this.#controls.minDistance = 160;
    this.#controls.maxDistance = 1800;
    this.#controls.addEventListener('change', () => this.draw());
    this.#controls.addEventListener('start', () => {
      this.#touched = true;
      this.#tween = null;
    });
    this.#listen(canvas, onPick);
    this.#place(FRAMES.front);
    this.resize();
  }

  // ---- building ---------------------------------------------------------

  #buildShafts(bronze: (c: Color) => MeshStandardMaterial): void {
    const steel = new MeshStandardMaterial({ color: '#8f6a3c', metalness: 0.9, roughness: 0.35 });
    const ids = [...new Set(GEARS.map((g) => g.shaft))].filter((s) => s !== 'a' && s !== 'phase');
    // The turntable goes first, because the pin and slot ride on it.
    ids.sort((a, b) => Number(b === 'eCar') - Number(a === 'eCar'));
    const reach: Partial<Record<ShaftId, 'front' | 'back'>> = { b: 'front', moon: 'front', n: 'back', o: 'back', q: 'back', g: 'back', i: 'back' };
    const radius: Partial<Record<ShaftId, number>> = { b: 3.1, moon: 1.7, eCar: 4.1, eIn: 3, eOut: 1.9 };
    for (const id of ids) {
      const wheels = GEARS.filter((g) => g.shaft === id && g.layer >= 0);
      if (!wheels.length) continue;
      const group = new Group();
      const at = SHAFT_AT[id as keyof typeof SHAFT_AT];
      if (id === 'k1' || id === 'k2') {
        const hub = SHAFT_AT.eCar;
        group.position.set(at.x - hub.x + (id === 'k2' ? SLOT_OFFSET : 0), at.y - hub.y, 0);
        this.#shafts.get('eCar')?.group.add(group);
      } else {
        group.position.set(at.x, at.y, 0);
        this.#scene.add(group);
      }
      const r = radius[id] ?? 1.9;
      const rod = new Mesh(new CylinderGeometry(r, r, 1, 20).rotateX(Math.PI / 2), steel);
      rod.castShadow = true;
      group.add(rod);
      const layers = wheels.map((g) => g.layer);
      this.#shafts.set(id, { group, rod, layers: [Math.min(...layers), Math.max(...layers)], reach: reach[id] ?? null });
      for (const gear of wheels) {
        const mesh = new Mesh(wheel(gear.teeth, moduleOf(gear.id), THICK, r * 0.98), bronze(gear.evidence === 'survives' ? BRONZE : TIN));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData.gear = gear.id;
        group.add(mesh);
        this.#wheels.set(gear.id, { gear, mesh, out: 0, key: 0 });
      }
    }
    this.#pinAndSlot();
  }

  #pinAndSlot(): void {
    const k1 = this.#wheels.get('k1')?.mesh;
    const k2 = this.#wheels.get('k2')?.mesh;
    if (!k1 || !k2) return;
    // Both are children of their wheel but must ignore the wheel's tooth key; see #settle.
    const pin = new Mesh(new CylinderGeometry(0.8, 0.8, 1, 14).rotateX(Math.PI / 2), new MeshStandardMaterial({ color: '#ffe2a0', metalness: 0.8, roughness: 0.25 }));
    pin.name = 'pin';
    const slot = new Mesh(new BoxGeometry(5.6, 2.3, THICK + 0.25), new MeshStandardMaterial({ color: '#2b1a0d', metalness: 0.3, roughness: 0.8 }));
    slot.name = 'slot';
    k1.add(pin);
    k2.add(slot);
  }

  #buildPointers(bronze: (c: Color) => MeshStandardMaterial): Pointers {
    const make = (length: number, base: number, tip: number, color: string, tail: number): Group => {
      const g = new Group();
      const m = new Mesh(needle(length, base, tip, 1.1, tail), bronze(new Color(color)));
      m.castShadow = true;
      const cap = new Mesh(new CylinderGeometry(base * 0.85, base * 0.85, 2, 24).rotateX(Math.PI / 2), m.material);
      cap.castShadow = true;
      g.add(m, cap);
      return g;
    };
    const sun = make(72, 4.6, 1.7, '#f3c45e', 9);
    const orb = new Mesh(new SphereGeometry(3.7, 32, 20), new MeshStandardMaterial({ color: '#ffd76a', metalness: 0.9, roughness: 0.18, emissive: '#7a4a00', emissiveIntensity: 0.35 }));
    orb.position.y = 52;
    orb.castShadow = true;
    sun.add(orb);
    sun.position.z = 20;
    const moon = make(69, 4, 1.6, '#e7e2cf', 7);
    moon.position.z = 13;
    const half = (color: string, start: number): Mesh => {
      const m = new Mesh(new SphereGeometry(4.8, 32, 20, start, Math.PI), new MeshStandardMaterial({ color, metalness: 0.15, roughness: 0.55 }));
      m.castShadow = true;
      return m;
    };
    // At new Moon the dark half faces the viewer; three.js sweeps a sphere from −x through +z.
    this.#ball.add(half('#16191c', 0), half('#f7f3e6', Math.PI));
    this.#ball.position.y = 34;
    moon.add(this.#ball);
    const crown = new Mesh(wheel(20, 0.4, 0.9, 0.6).rotateX(Math.PI / 2), bronze(BRONZE));
    crown.position.y = 27.4;
    crown.userData.gear = 's1';
    this.#wheels.set('s1', { gear: GEAR.s1, mesh: crown as WheelPart['mesh'], out: 0, key: 0 });
    moon.add(crown);
    const roller = new Mesh(wheel(20, 0.4, 1.2, 0), bronze(TIN));
    roller.position.z = -4;
    roller.scale.setScalar(1.6);
    roller.userData.gear = 'b0';
    this.#wheels.set('b0', { gear: GEAR.b0, mesh: roller as WheelPart['mesh'], out: 0, key: 0 });
    sun.add(roller);
    this.#frontGroup.add(sun, moon);

    const back = (p: Point, length: number, base: number): Group => {
      const g = make(length, base, base * 0.42, '#f0d59a', base * 1.6);
      g.position.set(-p.x, p.y, 3.4);
      this.#backGroup.add(g);
      return g;
    };
    const small = SMALL.r - 1.4;
    return {
      sun, moon,
      metonic: back(UPPER_DIAL, SPIRAL.outer - 1, 4),
      saros: back(LOWER_DIAL, SPIRAL.outer - 1, 4),
      games: back({ x: -SMALL.offset, y: UPPER_DIAL.y }, small, 2),
      callippic: back({ x: SMALL.offset, y: UPPER_DIAL.y }, small, 2),
      exeligmos: back({ x: -SMALL.offset, y: LOWER_DIAL.y }, small, 2),
    };
  }

  #buildGhosts(): Pointers {
    const mat = new MeshBasicMaterial({ color: GHOST, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
    const line = (from: number, to: number, w: number, bead: number): Group => {
      const g = new Group();
      const m = new Mesh(new BoxGeometry(w, to - from, 0.3).translate(0, (from + to) / 2, 0), mat);
      g.add(m);
      if (bead) {
        const t = new Mesh(new TorusGeometry(bead, 0.45, 10, 40), mat);
        t.position.y = from - bead;
        g.add(t);
      }
      return g;
    };
    const sun = line(60, 82, 0.8, 5.4);
    sun.position.z = 21.5;
    const moon = line(44, 82, 0.8, 6.6);
    moon.position.z = 14.5;
    this.#frontGroup.add(sun, moon);
    const back = (p: Point, from: number, to: number): Group => {
      const g = line(from, to, 0.6, 0);
      g.position.set(-p.x, p.y, 3);
      this.#backGroup.add(g);
      return g;
    };
    return {
      sun, moon,
      metonic: back(UPPER_DIAL, 6, SPIRAL.outer),
      saros: back(LOWER_DIAL, 6, SPIRAL.outer),
      games: back({ x: -SMALL.offset, y: UPPER_DIAL.y }, 2, SMALL.r),
      callippic: back({ x: SMALL.offset, y: UPPER_DIAL.y }, 2, SMALL.r),
      exeligmos: back({ x: -SMALL.offset, y: LOWER_DIAL.y }, 2, SMALL.r),
    };
  }

  #buildSliders(material: MeshStandardMaterial): Sliders {
    const ghost = new MeshBasicMaterial({ color: GHOST, toneMapped: false });
    const bead = (parent: Group, m: Material, r: number): Mesh => {
      const b = new Mesh(new SphereGeometry(r, 20, 14), m);
      b.position.z = -0.6;
      parent.add(b);
      return b;
    };
    return {
      metonic: bead(this.#pointers.metonic, material, 1.9),
      saros: bead(this.#pointers.saros, material, 1.9),
      metonicGhost: bead(this.#ghosts.metonic, ghost, 1.3),
      sarosGhost: bead(this.#ghosts.saros, ghost, 1.3),
    };
  }

  #buildPlates(frontTexture: CanvasTexture, px: number): void {
    const { w, h, cy } = PLATE_SIZE;
    const face = (map: CanvasTexture): MeshStandardMaterial =>
      new MeshStandardMaterial({ map, metalness: 0.42, roughness: 0.5 });
    const add = (m: Mesh, parent: Group, fades: boolean): void => {
      m.receiveShadow = true;
      m.castShadow = true;
      parent.add(m);
      if (fades) {
        this.#plates.push(m);
        this.#plateMaterials.push(m.material as Material);
      }
    };
    const front = new Mesh(plate(w, h, cy, 2, [{ x: 0, y: 0, r: FRONT.calendarOut + 0.15 }]), face(frontTexture));
    front.position.z = PLATE_Z;
    add(front, this.#frontGroup, true);
    const R1 = FRONT.zodiacOut;
    const zodiac = new Mesh(ring(FRONT.hole, R1 - 0.1, 2.2), face(zodiacRing(px)));
    planarUv(zodiac.geometry, -R1, -R1, 2 * R1, 2 * R1);
    zodiac.position.z = PLATE_Z;
    add(zodiac, this.#frontGroup, false);
    const R2 = FRONT.calendarOut;
    planarUv(this.#calendar.geometry, -R2, -R2, 2 * R2, 2 * R2);
    this.#calendar.material = face(calendarRing(px));
    this.#calendar.position.z = PLATE_Z;
    add(this.#calendar, this.#frontGroup, false);
    const back = new Mesh(plate(w, h, cy, 2, []), face(backPlate(Math.min(px * 1.5, this.#renderer.capabilities.maxTextureSize))));
    add(back, this.#backGroup, true);
    this.#plates.push(this.#pointers.metonic, this.#pointers.saros, this.#pointers.games, this.#pointers.callippic, this.#pointers.exeligmos);

    const wood = new MeshStandardMaterial({ color: '#4c3020', roughness: 0.82, metalness: 0 });
    const depth = 9 * STEP + 26;
    const side = (sw: number, sh: number, x: number, y: number): void => {
      const m = new Mesh(new BoxGeometry(sw, sh, depth), wood);
      m.position.set(x, y, PLATE_Z + 3 - depth / 2);
      add(m, this.#frontGroup, true);
    };
    side(7, h + 14, w / 2 + 3.5, cy);
    side(7, h + 14, -w / 2 - 3.5, cy);
    side(w, 7, 0, cy + h / 2 + 3.5);
    side(w, 7, 0, cy - h / 2 - 3.5);
  }

  #buildCrank(bronze: (c: Color) => MeshStandardMaterial): void {
    const crown = new Mesh(wheel(48, 0.58, THICK, 1.4).rotateY(Math.PI / 2), bronze(BRONZE));
    crown.castShadow = true;
    crown.userData.gear = 'a1';
    this.#wheels.set('a1', { gear: GEAR.a1, mesh: crown as WheelPart['mesh'], out: 0, key: 0 });
    const m = bronze(new Color('#a8713a'));
    const rod = new Mesh(new CylinderGeometry(1.5, 1.5, 46, 16).rotateZ(Math.PI / 2).translate(23, 0, 0), m);
    const arm = new Mesh(new BoxGeometry(2.6, 26, 5).translate(45, 11, 0), m);
    const grip = new Mesh(new CylinderGeometry(2.7, 2.2, 19, 20).rotateZ(Math.PI / 2).translate(55, 21, 0), new MeshStandardMaterial({ color: '#5b3a24', roughness: 0.7 }));
    for (const x of [rod, arm, grip]) x.castShadow = true;
    this.#crank.add(crown, rod, arm, grip);
    this.#crank.position.set(pitchRadius('b1'), 0, -pitchRadius('a1'));
    this.#scene.add(this.#crank);
  }

  // ---- state in ----------------------------------------------------------

  inscribe(lines: readonly string[]): void {
    this.#inscribe(lines);
    this.draw();
  }

  update(session: Session, sky: Sky): void {
    this.#last = session;
    const at = session.machine.angles;
    for (const [id, s] of this.#shafts) {
      const car = id === 'k1' || id === 'k2' ? at.eCar : 0;
      s.group.rotation.z = -(at[id] - car);
    }
    this.#pointers.sun.rotation.z = -at.b;
    this.#pointers.moon.rotation.z = -at.moon;
    this.#ball.rotation.y = at.phase;
    this.#calendar.rotation.z = -ringAngle(session.jd);
    this.#crank.rotation.x = mod(at.a, TAU);
    this.#ghosts.sun.rotation.z = -sky.sun * DEG;
    this.#ghosts.moon.rotation.z = -sky.moon * DEG;
    const crown = this.#wheels.get('s1');
    if (crown) crown.mesh.rotation.y = at.phase;
    this.#backPointers(this.#pointers, at, this.#sliders.metonic, this.#sliders.saros);
    this.#backPointers(this.#ghosts, session.twin.angles, this.#sliders.metonicGhost, this.#sliders.sarosGhost);
    this.#showGhosts();
    this.#colour();
    this.draw();
  }

  #backPointers(set: Pointers, at: Readonly<Angles>, metonic: Mesh, saros: Mesh): void {
    set.metonic.rotation.z = at.n;
    set.games.rotation.z = at.o;
    set.callippic.rotation.z = at.q;
    set.saros.rotation.z = at.g;
    set.exeligmos.rotation.z = at.i;
    metonic.position.y = spiralRadius(mod(-at.n / TAU, SPIRAL.metonicTurns), SPIRAL.metonicTurns);
    saros.position.y = spiralRadius(mod(-at.g / TAU, SPIRAL.sarosTurns), SPIRAL.sarosTurns);
  }

  #showGhosts(): void {
    const s = this.#last;
    if (!s) return;
    this.#ghosts.sun.visible = this.#ghosts.moon.visible = this.#ghostsOn;
    const pairs: [PointerName, ShaftId][] = [['metonic', 'n'], ['games', 'o'], ['callippic', 'q'], ['saros', 'g'], ['exeligmos', 'i']];
    for (const [name, shaft] of pairs) {
      const gap = Math.abs(s.machine.angles[shaft] - s.twin.angles[shaft]);
      this.#ghosts[name].visible = this.#ghostsOn && this.#plateOpacity > 0.5 && gap > 0.02;
    }
  }

  set ghosts(on: boolean) {
    this.#ghostsOn = on;
    this.#showGhosts();
    this.draw();
  }

  /** Teeth are keyed whenever wheels are put together, so neighbours always interlock. */
  mesh(session: Session): void {
    const at = session.machine.angles;
    for (const l of LINKS) {
      if (l.kind !== 'mesh' || l.style === 'crown') continue;
      const a = this.#wheels.get(l.from);
      const b = this.#wheels.get(l.to);
      if (!a || !b) continue;
      const car = l.carrier ? at[l.carrier] : 0;
      const pa = SHAFT_AT[a.gear.shaft as keyof typeof SHAFT_AT];
      const pb = SHAFT_AT[b.gear.shaft as keyof typeof SHAFT_AT];
      const toward = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      const ra = -(at[a.gear.shaft] - car) + a.key;
      const rb = -(at[b.gear.shaft] - car);
      const ua = mod(((toward - ra) * a.gear.teeth) / TAU, 1);
      b.key = toward + Math.PI - rb - (TAU / b.gear.teeth) * (0.5 - ua);
    }
    this.#settle();
  }

  select(id: GearId | null): void {
    this.#selected = id;
    this.#colour();
    this.draw();
  }

  #colour(): void {
    const s = this.#last;
    for (const { gear, mesh } of this.#wheels.values()) {
      const dead = s ? !s.machine.isLive(gear.shaft) : false;
      const base = gear.evidence === 'survives' ? BRONZE : TIN;
      mesh.material.color.copy(base).multiplyScalar(dead ? 0.36 : 1);
      const on = gear.id === this.#selected;
      mesh.material.emissive.set(on ? '#ff9a3c' : '#000000');
      mesh.material.emissiveIntensity = on ? 0.55 : 0;
    }
  }

  setView(view: View): void {
    this.#view = view;
    this.#touched = false;
    const f = FRAMES[view];
    const goal = this.#pose(f);
    if (this.#still) {
      this.#place(f);
      return;
    }
    this.#tween = {
      start: performance.now(), ms: 1100,
      from: this.#camera.position.clone(), to: goal,
      targetFrom: this.#controls.target.clone(), targetTo: f.target.clone(),
      spread: [this.#spread, f.spread], plates: [this.#plateOpacity, f.plates],
    };
    this.draw();
  }

  #pose(f: ViewFrame): Vector3 {
    const tan = Math.tan((this.#camera.fov * DEG) / 2);
    const d = Math.max(f.height / 2 / tan, f.width / 2 / (tan * this.#camera.aspect));
    return f.target.clone().add(f.direction.clone().normalize().multiplyScalar(d + 14));
  }

  #place(f: ViewFrame): void {
    this.#camera.position.copy(this.#pose(f));
    this.#spread = f.spread;
    this.#plateOpacity = f.plates;
    if (this.#controls) {
      this.#controls.target.copy(f.target);
      this.#controls.update();
    }
    this.#settle();
    this.draw();
  }

  // ---- drawing -----------------------------------------------------------

  /** Put every part at the depth, key and opacity the current state calls for. */
  #settle(): void {
    const z = (layer: number): number => -layer * STEP * this.#spread;
    const backZ = z(9) - 7;
    for (const s of this.#shafts.values()) {
      if (!s.rod) continue;
      const top = s.reach === 'front' ? (s.layers[0] === 0 ? 21 : 14) : z(s.layers[0]) + 1.6;
      const bottom = s.reach === 'back' ? backZ - 3 : z(s.layers[1]) - 1.6;
      s.rod.scale.z = top - bottom;
      s.rod.position.z = (top + bottom) / 2;
    }
    this.#backGroup.position.z = backZ;
    for (const p of this.#wheels.values()) {
      const o = ease(p.out);
      p.mesh.visible = p.out < 1;
      if (p.gear.layer >= 0 && p.gear.shaft !== 'a') {
        // Lift out sideways in the world, whatever way the wheel happens to face.
        const spin = p.mesh.parent?.rotation.z ?? 0;
        const car = p.gear.shaft === 'k1' || p.gear.shaft === 'k2' ? (this.#shafts.get('eCar')?.group.rotation.z ?? 0) : 0;
        const a = -spin - car;
        p.mesh.position.set(Math.cos(a) * o * 150, Math.sin(a) * o * 150, z(p.gear.layer) + o * 40);
        p.mesh.rotation.z = p.key;
        p.mesh.scale.setScalar(1 - o * 0.75);
      } else if (p.gear.shaft === 'a') {
        p.mesh.position.x = o * 60;
        p.mesh.scale.setScalar(1 - o * 0.9);
      } else p.mesh.scale.setScalar((p.gear.id === 'b0' ? 1.6 : 1) * (1 - o));
    }
    const k1 = this.#wheels.get('k1');
    const pin = k1?.mesh.getObjectByName('pin');
    const slot = this.#wheels.get('k2')?.mesh.getObjectByName('slot');
    const k2 = this.#wheels.get('k2');
    if (k1 && k2 && pin && slot) {
      const gap = STEP * this.#spread;
      pin.position.set(PIN_RADIUS * Math.cos(-k1.key), PIN_RADIUS * Math.sin(-k1.key), -gap / 2 - 0.6);
      pin.scale.z = gap + 2.6;
      slot.position.set(PIN_RADIUS * Math.cos(-k2.key), PIN_RADIUS * Math.sin(-k2.key), 0);
      slot.rotation.z = -k2.key;
    }
    const show = this.#plateOpacity > 0.01;
    for (const p of this.#plates) p.visible = show;
    for (const m of this.#plateMaterials) {
      const solid = this.#plateOpacity > 0.99;
      if (m.transparent === solid) {
        m.transparent = !solid;
        m.needsUpdate = true;
      }
      m.opacity = this.#plateOpacity;
    }
    this.#showGhosts();
  }

  draw(): void {
    if (!this.#frame) this.#frame = requestAnimationFrame((t) => this.#tick(t));
  }

  #tick(now: number): void {
    this.#frame = 0;
    let more = false;
    const t = this.#tween;
    if (t) {
      const k = Math.min(1, Math.max(0, (now - t.start) / t.ms));
      const e = ease(k);
      // Swing round the machine on an arc rather than through it.
      const target = t.targetFrom.clone().lerp(t.targetTo, e);
      const a = t.from.clone().sub(t.targetFrom);
      const b = t.to.clone().sub(t.targetTo);
      const [ra, rb] = [a.length(), b.length()];
      let [ta, tb] = [Math.atan2(a.x, a.z), Math.atan2(b.x, b.z)];
      if (tb - ta > Math.PI) tb -= TAU;
      if (ta - tb > Math.PI) tb += TAU;
      ta += (tb - ta) * e;
      const up = Math.asin(a.y / ra) * (1 - e) + Math.asin(b.y / rb) * e;
      const r = ra * (1 - e) + rb * e;
      this.#camera.position.set(target.x + r * Math.cos(up) * Math.sin(ta), target.y + r * Math.sin(up), target.z + r * Math.cos(up) * Math.cos(ta));
      this.#controls.target.copy(target);
      this.#spread = t.spread[0] + (t.spread[1] - t.spread[0]) * e;
      this.#plateOpacity = t.plates[0] + (t.plates[1] - t.plates[0]) * e;
      if (k < 1) more = true;
      else this.#tween = null;
    }
    const pulled = this.#last?.machine.pulled;
    for (const p of this.#wheels.values()) {
      const goal = pulled?.has(p.gear.id) ? 1 : 0;
      if (p.out === goal) continue;
      const step = this.#still ? 1 : 0.045;
      p.out = goal > p.out ? Math.min(1, p.out + step) : Math.max(0, p.out - step);
      if (p.out !== goal) more = true;
    }
    this.#settle();
    const moved = this.#controls.update();
    // One lamp follows the side being looked at, so only one shadow map is ever drawn.
    const side = this.#camera.position.z > this.#controls.target.z ? 1 : -1;
    for (const o of this.#scene.children) if (o instanceof DirectionalLight) o.visible = o.userData.side === side;
    this.#renderer.render(this.#scene, this.#camera);
    if (more || moved) this.draw();
  }

  resize(): void {
    const el = this.#renderer.domElement;
    const [w, h] = [el.clientWidth, el.clientHeight];
    if (!w || !h) return;
    this.#renderer.setSize(w, h, false);
    this.#camera.aspect = w / h;
    this.#camera.updateProjectionMatrix();
    if (!this.#touched && !this.#tween) this.#place(FRAMES[this.#view]);
    this.draw();
  }

  #listen(canvas: HTMLCanvasElement, onPick: (id: GearId | null) => void): void {
    const { signal } = this.#abort;
    const ray = new Raycaster();
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => (down = e.isPrimary ? { x: e.clientX, y: e.clientY } : null), { signal });
    canvas.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) return;
      const box = canvas.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - box.x) / box.width) * 2 - 1, 1 - ((e.clientY - box.y) / box.height) * 2), this.#camera);
      const solid = this.#plateOpacity > 0.5 ? this.#plates : [];
      const hits = ray.intersectObjects([...this.#wheels.values()].filter((w) => w.mesh.visible).map((w) => w.mesh).concat(solid.filter((o) => o instanceof Mesh) as WheelPart['mesh'][]), false);
      const wall = hits.findIndex((x) => !x.object.userData.gear);
      const ids = [...new Set((wall < 0 ? hits : hits.slice(0, wall)).map((x) => x.object.userData.gear as GearId))];
      // Tapping the same spot again reaches the wheel behind.
      const i = this.#selected ? ids.indexOf(this.#selected) : -1;
      onPick(ids[i + 1] ?? ids[0] ?? null);
    }, { signal });
    new ResizeObserver(() => this.resize()).observe(canvas);
  }
}
