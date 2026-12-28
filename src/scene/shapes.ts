import { BufferGeometry, ExtrudeGeometry, Path, Shape } from 'three';

const TAU = Math.PI * 2;

const hole = (cx: number, cy: number, r: number): Path => {
  const p = new Path();
  p.absarc(cx, cy, r, 0, TAU, true);
  return p;
};

/** One window between spokes: an annular sector with straight-sided spokes. */
function windowBetween(inner: number, outer: number, from: number, to: number, spoke: number): Path {
  const p = new Path();
  const trimIn = Math.asin(Math.min(0.9, spoke / 2 / inner));
  const trimOut = Math.asin(spoke / 2 / outer);
  p.absarc(0, 0, outer, from + trimOut, to - trimOut, false);
  p.absarc(0, 0, inner, to - trimIn, from + trimIn, true);
  p.closePath();
  return p;
}

/**
 * A wheel with the plain triangular teeth of the original. A tooth tip lies on
 * the +x axis, which is what lets the scene bring neighbours into mesh.
 */
export function wheel(teeth: number, module: number, thickness: number, bore: number): BufferGeometry {
  const pitch = (teeth * module) / 2;
  const tip = pitch + module * 0.92;
  const root = pitch - module * 1.02;
  const shape = new Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    const half = Math.PI / teeth;
    const flat = half * 0.09;
    if (i === 0) shape.moveTo(tip * Math.cos(a - flat), tip * Math.sin(a - flat));
    else shape.lineTo(tip * Math.cos(a - flat), tip * Math.sin(a - flat));
    shape.lineTo(tip * Math.cos(a + flat), tip * Math.sin(a + flat));
    shape.lineTo(root * Math.cos(a + half), root * Math.sin(a + half));
  }
  shape.closePath();
  if (bore > 0) shape.holes.push(hole(0, 0, bore));
  const rim = root - Math.max(1.6, pitch * 0.07);
  const hub = Math.max(bore + 2, pitch * 0.2);
  if (pitch > 11 && rim > hub + 3) {
    const n = 4;
    for (let i = 0; i < n; i++) {
      shape.holes.push(windowBetween(hub, rim, (i / n) * TAU, ((i + 1) / n) * TAU, Math.max(2.2, pitch * 0.13)));
    }
  }
  const g = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: pitch > 30 ? 18 : 10 });
  g.translate(0, 0, -thickness / 2);
  return g;
}

export function ring(inner: number, outer: number, thickness: number): BufferGeometry {
  const s = new Shape();
  s.absarc(0, 0, outer, 0, TAU, false);
  s.holes.push(hole(0, 0, inner));
  const g = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 72 });
  g.translate(0, 0, -thickness / 2);
  return g;
}

/** A rectangular plate with round openings, with texture coordinates from 0 to 1 across it. */
export function plate(width: number, height: number, cy: number, thickness: number, openings: { x: number; y: number; r: number }[]): BufferGeometry {
  const s = new Shape();
  const [w, y0, y1] = [width / 2, cy - height / 2, cy + height / 2];
  s.moveTo(-w, y0);
  s.lineTo(w, y0);
  s.lineTo(w, y1);
  s.lineTo(-w, y1);
  s.closePath();
  for (const o of openings) s.holes.push(hole(o.x, o.y, o.r));
  const g = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false, curveSegments: 72 });
  g.translate(0, 0, -thickness / 2);
  planarUv(g, -w, y0, width, height);
  return g;
}

/**
 * Lay a texture flat across the outward face. Edges and the inner face take the
 * blank corner of the sheet, so engraving never shows through, mirrored.
 */
export function planarUv(g: BufferGeometry, x0: number, y0: number, w: number, h: number): void {
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  const normal = g.getAttribute('normal');
  for (let i = 0; i < pos.count; i++) {
    if (normal.getZ(i) > 0.5) uv.setXY(i, (pos.getX(i) - x0) / w, (pos.getY(i) - y0) / h);
    else uv.setXY(i, 0.004, 0.004);
  }
  uv.needsUpdate = true;
}

/** A long, tapering pointer lying along +y from its hub. */
export function needle(length: number, base: number, tip: number, thickness: number, tail = 0): BufferGeometry {
  const s = new Shape();
  s.moveTo(-base / 2, -tail);
  s.lineTo(base / 2, -tail);
  s.lineTo(tip / 2, length - tip * 1.6);
  s.lineTo(0, length);
  s.lineTo(-tip / 2, length - tip * 1.6);
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: thickness, bevelEnabled: false });
  g.translate(0, 0, -thickness / 2);
  return g;
}
