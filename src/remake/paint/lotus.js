// The garden's procedural textures, available to the prepaint workers through src/kit/recipes.js.
import * as T from '../../kit/paint.js';

// One repeat covers two cells. The stairs use the same limestone in uninterrupted cuts.
export function flagTex(jointed = true) {
  const base = T.hex(0xd3c9b1), mortar = T.hex(0xa29780);
  return [jointed ? 'lotusFlag4' : 'lotusTread', jointed ? 512 : 256, (u, v, o) => {
    const grain = T.fbm(u, v, 65, 4, 3) - 0.5;
    const fleck = T.fbm(u, v, 153, 2, 9) - 0.5;
    const mottling = T.fbm(u, v, 10, 4, 64) - 0.5;
    let joint = 0, variation = grain * 0.08 + fleck * 0.035 + mottling * 0.102;
    if (jointed) {
      const course = v * 4, row = Math.floor(course), y = course - row;
      const run = u * 2 + (row % 2) * 0.5, slab = Math.floor(run), x = run - slab;
      const edge = Math.min(x, 1 - x, y * 0.5, (1 - y) * 0.5) + grain * 0.012;
      joint = T.smooth(0.026, 0.009, edge);
      const lip = T.smooth(0.037, 0.014, edge) * (1 - joint);
      const shade = (T.pnoise((slab % 2) * 0.94, row * 0.86, 11) - 0.5) * 0.07;
      variation += shade + lip * 0.018;
    }
    o.c = T.mixc(base.map(c => c + variation), mortar.map(c => c + grain * 0.07), joint);
    o.h = 0.5 + grain * 0.045 - joint * 0.085;
    o.r = 0.82 + grain * 0.1;
  }, 2.1];
}
// the pebble shore (the art's pale banks between the meadow and the ponds): fine grey shingle, a few flat stones, damp
export function shingleTex() {
  return ['lotusShingle', 512, (u, v, o) => {
    const n = T.fbm(u, v, 40, 3, 211), big = T.fbm(u, v, 4, 3, 212), [w0, w1, id] = T.worley(u, v, 9, 213, 0.9), flat = T.smooth(0.0, 0.08, w1 - w0) * T.smooth(0.7, 0.85, id);
    let c = T.mixc([0.42, 0.4, 0.34], [0.6, 0.58, 0.5], n * 0.6 + big * 0.4);
    c = T.mixc(c, [0.66, 0.64, 0.56], flat * 0.5);
    o.c = c; o.h = 0.4 + n * 0.2 + flat * 0.2; o.r = 0.85 - flat * 0.1;
  }, 2];
}
// the faces under the walks (the art's dark brown courses): long fired bricks, worn and bevelled, each its own shade,
// darker mortar; DAMP darkens them toward the waterline
export function brickTex() {
  return ['lotusBrick3', 1024, (u, v, o) => {
    const rows = 5, ry = Math.floor(v * rows), fy = v * rows - ry, bx = u * 2 + (ry % 2) * 0.5, ix = Math.floor(bx), fx = bx - ix;
    const id = T.pnoise(((ix % 2) + 2) % 2, ry, 2, 221, rows), chip = (T.fbm(u, v, 24, 3, 222) - 0.5) * 0.05;
    const e = Math.min(Math.min(fx, 1 - fx) * 2 / rows * 2.5, Math.min(fy, 1 - fy)) + chip, mortar = T.smooth(0.07, 0.035, e), bevel = T.smooth(0.03, 0.2, e);
    const n = T.fbm(u, v, 10, 4, 223), grain = T.pnoise(u * 200, v * 200, 200, 224);
    let c = T.mixc([0.3, 0.22, 0.15], [0.48, 0.36, 0.25], id * 0.6 + n * 0.4);
    c = T.mixc(c, [0.22, 0.16, 0.1], T.smooth(0.62, 0.82, grain) * 0.3);
    c = T.mixc(c, c.map(q => q * 0.78), 1 - bevel); c = T.mixc(c, [0.16, 0.13, 0.1], mortar);
    o.c = c; o.h = 0.3 + bevel * 0.4 + n * 0.08 - mortar * 0.25; o.r = 0.85;
  }, 3];
}
// Cut faces from the same warm limestone as the flags, with a finer grain and lighter finish.
function limestone(n, g) {
  return T.mixc([0.72, 0.67, 0.55], [0.86, 0.8, 0.68], n)
    .map(c => c - T.smooth(0.62, 0.82, g) * 0.044);
}

export function stoneTex() {
  return ['lotusStone2', 512, (u, v, o) => {
    const n = T.fbm(u, v, 6, 4, 231), g = T.pnoise(u * 160, v * 160, 160, 232), p = T.smooth(0.6, 0.8, T.fbm(u, v, 3, 3, 233));
    o.c = limestone(n, g).map(c => c - p * 0.05);
    o.h = 0.5 + n * 0.08 + g * 0.035; o.r = 0.78;
  }, 1];
}
// a balustrade panel's face (BoxGeometry's own 0..1 on each face): a recessed field in a raised frame, a carved rosette
export function panelTex() {
  return ['lotusPanel4', 512, (u, v, o) => {
    const ex = Math.min(u, 1 - u) * 2.2, ey = Math.min(v, 1 - v), e = Math.min(ex, ey), frame = T.smooth(0.16, 0.12, e), lip = T.smooth(0.1, 0.13, e) * T.smooth(0.17, 0.14, e);
    const dx = (u - 0.5) * 2.2, dy = v - 0.5, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const petal = T.smooth(0.3, 0.26, r / (0.75 + 0.25 * Math.cos(a * 8))) * T.smooth(0.0, 0.04, r), eye = T.smooth(0.07, 0.05, r);
    const n = T.fbm(u, v, 6, 4, 241), g = T.pnoise(u * 120, v * 120, 120, 242);
    const field = 1 - frame, relief = Math.max(petal * 0.8, eye);
    o.c = limestone(n, g).map(c => c * (1 - field * 0.13 + relief * 0.11 - lip * 0.2));
    o.h = 0.5 + frame * 0.3 + relief * 0.18 * field + n * 0.04; o.r = 0.78;
  }, 4];
}

// Two rings of pointed petals cut into the limestone. The same carving appears on the caps and the main landings.
export function rosetteTex() {
  const turn = Math.PI / 4;
  const groove = (distance, width) => T.smooth(width + 0.009, width * 0.55, Math.abs(distance));
  function petals(r, angle, tip) {
    const t = T.clamp((r - 0.131) / (tip - 0.131));
    const across = Math.sin(Math.PI * t) * 0.28;
    const nearest = Math.abs(angle - Math.round(angle / turn) * turn);
    const outline = groove((nearest - across) * r, 0.009);
    return outline * T.smooth(0.122, 0.142, r) * T.smooth(tip + 0.012, tip - 0.018, r);
  }
  return ['lotusRosette', 256, (u, v, o) => {
    const x = 2 * u - 1, y = 2 * v - 1, r = Math.hypot(x, y), a = Math.atan2(y, x);
    const flower = Math.max(petals(r, a, 0.61), petals(r, a + turn / 2, 0.71) * 0.84);
    const ring = Math.max(groove(r - 0.867, 0.012), groove(r - 0.807, 0.008), groove(r - 0.728, 0.006));
    const dot = Math.abs(a - Math.round(a / (2 * Math.PI / 7)) * (2 * Math.PI / 7)) * r;
    const seed = Math.max(groove(r - 0.128, 0.009), groove(Math.hypot(dot, r - 0.063), 0.016));
    const cut = Math.max(flower, ring, seed);
    const n = T.fbm(u, v, 18, 3, 251), g = T.pnoise(u * 96, v * 96, 96, 252);
    o.c = limestone(n, g).map(c => c * (1 - cut * 0.29));
    o.h = 0.5 + n * 0.035 - cut * 0.105;
    o.a = T.smooth(0.904, 0.884, r);
    o.r = 0.83;
  }, 1.4];
}
// a lily pad's leaf: round with its notch, veins from the stem out, a paler waxy rim (alpha outside the leaf)
export function padTex() {
  return ['lotusPad2', 256, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2, a = Math.atan2(dy, dx);
    const edge = 0.96 + 0.012 * Math.cos(a * 11) + 0.008 * Math.sin(a * 23);
    const notch = Math.abs(a) < 0.16 + (1 - r) * 0.06 && r > 0.10;
    const fan = Math.abs(Math.sin(a * 9 + 0.22 * Math.sin(r * 8 + a))) * r;
    const vein = T.smooth(0.08, 0.008, fan) * T.smooth(0.96, 0.63, r);
    const n = T.fbm(u, v, 8, 3, 261), lip = T.smooth(0.87, edge, r);
    let c = T.mixc([0.15, 0.32, 0.18], [0.34, 0.53, 0.22], n * 0.6 + r * 0.3);
    c = T.mixc(c, [0.49, 0.60, 0.29], vein * 0.54 + lip * 0.32);
    o.c = c; o.a = r < edge && !notch ? 1 : 0; o.h = 0.5 + lip * 0.11 - vein * 0.12; o.r = 0.44 - lip * 0.12;
  }, 1];
}
