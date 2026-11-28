// 沁蓮園, 聞太師's treasure garden of lotus ponds (battle 17's eight rooms; scene 35's maps 0f3b58 = room 2 and 0f3b98 =
// room 0), remade from each room's own art and terrain, as all eight share one tileset: walkways and terraces of large
// staggered limestone flags over lotus ponds, faced with damp brick, edged with balustrades of
// turned posts and carved panels, lotus-capped pillars, stairs between the levels, grass banks with shingle shores (room
// 2's meadow). The tops are one material: the flags where paved, grass, shingle and the ponds' bed by the cells' classes.
//   classify  each cell by its palette and recover the positions and joins of the painted balustrades
//   levels    the walkable cells fall into regions joined by stair runs (at least two cells wide, ground at both ends);
//             a run climbs north (the treads face the camera), STEP a row: the grass lies at 0, a region the stairs lead up
//             to above it; a walkway with no stairs stands DECK over the water. Blocked cells: water down to the bed, a
//             balustrade or column at the height of the walk beside it, a brick face at the height of the walk behind it
// lotus(src) makes one room's set: src the room's art (assets/battles/17/room-K.png, or a scene's map).
import * as THREE from 'three';
import * as T from '../kit/tex.js';
import { Levels, mats, chest, shade, merged } from '../kit/parts.js';
import { grass, shrubs, windTick } from '../kit/terrain.js';
import { sprigTex } from './seacave.js';
import { D, G } from '../rules.js';

const PROTO = {
  R: { 242400: 0.19, 242448: 0.03, '000000': 0.41, '6c4824': 0.16, b4b490: 0.11, fcfcd8: 0.07 },
  B: { 242400: 0.38, '000000': 0.27, '6c4824': 0.25, b4b490: 0.09 },
  C: { 242400: 0.19, '6c4824': 0.32, '000000': 0.28, b4b490: 0.16, fcfcd8: 0.05 },
  P: { 242400: 0.09, b4b490: 0.42, '6c4824': 0.34, fcfcd8: 0.15 },
  S: { 242400: 0.31, '000000': 0.33, '6c4824': 0.17, b4b490: 0.13, fcfcd8: 0.05 },
  W: { 242448: 0.42, '000000': 0.41, '24486c': 0.14 },
  G: { '002400': 0.6, '906c00': 0.21, b49024: 0.1, '6c4824': 0.03, b4b490: 0.03 },
  K: { 242400: 0.07, 242448: 0.09, b4b490: 0.39, '6c4824': 0.2, fcfcd8: 0.09, '000000': 0.08, '24486c': 0.03, '002400': 0.03 },
};
// the carved drum's two cells (the art repeats them exactly): a cell is a column only near one of these; a balustrade's
// end post (more pale stone) reads as one otherwise
const DRUM = [{ '6c4824': 0.34, '000000': 0.28, b4b490: 0.17, 242400: 0.16, fcfcd8: 0.05 }, { '6c4824': 0.3, '000000': 0.29, 242400: 0.22, b4b490: 0.14, fcfcd8: 0.05 }];
const PAD = 0x90b400, PAD2 = 0xfcfc00, BUD = 0xd84848, PETAL = 0xfc90b4;
const WATER = -0.3, BED = -0.75, STEP = 0.22, DECK = 0.45, RAIL = 0.55;
const MEDALLIONS = {
  'assets/battles/17/map.png': [7.8, 11.3, 0.92],
  'assets/maps/0f3b58.png': [7.8, 11.3, 0.92],
  'assets/battles/17/room-0.png': [11.5, 10, 0.94],
  'assets/maps/0f3b98.png': [11.5, 10, 0.94],
};
const R = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const CREAM = 0xfcfcd8;
// Rows of the pale finial, common to the straight sections, corners, and posts painted over brick and water.
const FINIAL = [[5, 6], [3, 4, 5, 6, 7], [3, 4, 5, 6, 7], [2, 3, 4, 5, 6, 7], [2, 3, 4, 5, 6], [4]];

function paintedRail(pixel) {
  const left = pixel(0, 9) === CREAM;
  const right = pixel(31, 6) === CREAM && pixel(31, 9) === CREAM;
  for (const half of [0, 16]) for (const mirrored of [false, true]) for (const down of [0, 1]) {
    for (let shift = -2; shift <= 2; shift++) {
      const dx = i => half + (mirrored ? 15 - i : i) + shift;
      if (pixel(dx(5), 1 + down) !== CREAM || pixel(dx(6), 1 + down) !== CREAM) continue;
      let misses = 0;
      for (let y = 1; y < FINIAL.length && misses < 2; y++)
        for (const i of FINIAL[y]) misses += pixel(dx(i), y + 1 + down) !== CREAM;
      if (misses < 2) return { left, right, post: true, shaft: down === 1, inside: mirrored ? -1 : 1, half };
    }
  }
  // The first and last half-sections sometimes continue into a tile of plain stone.
  return right || (left && pixel(0, 6) === CREAM) ? { left, right, post: false, shaft: false } : null;
}

function railAcross(west, east) {
  if (!west || !east) return false;
  // At a corner the post can cover one tile's part of the painted join.
  return (west.right && (east.left || east.half === 0)) || (east.left && west.half === 16);
}

async function pixels(src) {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  return g.getImageData(0, 0, img.width, img.height);
}
// Every cell's surfaces and painted details. Scene maps do not have interactive chest data.
function classify(img, MW, MH, terr) {
  const P = Object.entries(PROTO).map(([c, h]) => [c, new Map(Object.entries(h).map(([k, v]) => [parseInt(k, 16), v]))]);
  const DRUMS = DRUM.map(h => new Map(Object.entries(h).map(([k, v]) => [parseInt(k, 16), v])));
  const cls = [], pads = [], buds = [], wildflowers = [], chests = [], rail = [];
  for (let y = 0; y < MH; y++) { const row = [], railRow = []; for (let x = 0; x < MW; x++) {
    const pixel = (i, j) => {
      const k = ((y * 32 + j) * img.width + x * 32 + i) * 4;
      return img.data[k] << 16 | img.data[k + 1] << 8 | img.data[k + 2];
    };
    const h = new Map(); let pad = [0, 0, 0], bud = [0, 0, 0];
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) {
      const k = ((y * 32 + j) * img.width + x * 32 + i) * 4, c = img.data[k] << 16 | img.data[k + 1] << 8 | img.data[k + 2];
      h.set(c, (h.get(c) || 0) + 1 / 1024);
      if (c === PAD || c === PAD2) { pad[0] += i; pad[1] += j; pad[2]++; }
      else if (c === BUD || c === PETAL) { bud[0] += i; bud[1] += j; bud[2]++; }
    }
    let best = 'P', bd = 9;
    for (const [c, p] of P) { let d = 0; for (const k of new Set([...h.keys(), ...p.keys()])) d += Math.abs((h.get(k) || 0) - (p.get(k) || 0)); if (d < bd) { bd = d; best = c; } }
    if (best === 'C') { let dm = 9; for (const p of DRUMS) { let d = 0; for (const k of new Set([...h.keys(), ...p.keys()])) d += Math.abs((h.get(k) || 0) - (p.get(k) || 0)); dm = Math.min(dm, d); } if (dm > 0.15) best = 'R'; }
    const trim = terr[y][x] !== 1 && h.get(CREAM) > 0.015 ? paintedRail(pixel) : null;
    railRow.push(trim);
    if (terr[y][x] === 2) {
      if (trim?.post) best = 'R';
      else if (!trim && 'RBS'.includes(best) && (h.get(0x242448) || 0) + (h.get(0x24486c) || 0) > 0.17)
        best = (h.get(CREAM) || 0) + (h.get(0xb4b490) || 0) > 0.11 ? 'K' : 'W';
    }
    row.push(best);
    if (best === 'W' && pad[2] > 25) pads.push([x + pad[0] / pad[2] / 32, y + pad[1] / pad[2] / 32, pad[2]]);
    if (best === 'W' && bud[2] > 6) buds.push([x + bud[0] / bud[2] / 32, y + bud[1] / bud[2] / 32]);
    if (best === 'G' && bud[2] > 12) wildflowers.push([x + bud[0] / bud[2] / 32, y + bud[1] / bud[2] / 32]);
    // The last, non-playable row can contain the tiles used to draw the closed and opened chest.
    if (terr[y][x] !== 1 && h.get(BUD) > 0.085 && h.get(0x6c0000) > 0.065) chests.push({ x, y });
  } cls.push(row); rail.push(railRow); }
  return { cls, pads, buds, wildflowers, chests, rail };
}
// the levels: per cell a height, the stair runs (as Levels ramps), the regions
export function levels(cls, terr, MW, MH, o = {}) {   // o: minWide (a stair run's least width, 2), bed (the drop's foot, BED), deck (DECK)
  const minWide = o.minWide ?? 2, bed = o.bed ?? BED, deck = o.deck ?? DECK;
  const walk = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH && terr[y][x] !== 2 && terr[y][x] !== 1;
  const kind = (x, y) => cls[y][x] === 'G' || cls[y][x] === 'K' ? 'G' : cls[y][x] === 'S' ? 'S' : 'P';
  const k = Array.from({ length: MH }, (_, y) => Array.from({ length: MW }, (_, x) => walk(x, y) ? kind(x, y) : null));
  const comps = test => { const id = Array.from({ length: MH }, () => new Array(MW).fill(-1)), out = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { if (id[y][x] >= 0 || !test(x, y)) continue;
      const c = [], q = [[x, y]]; id[y][x] = out.length;
      while (q.length) { const [a, b] = q.pop(); c.push([a, b]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy; if (nx >= 0 && ny >= 0 && nx < MW && ny < MH && id[ny][nx] < 0 && test(nx, ny)) { id[ny][nx] = out.length; q.push([nx, ny]); } } }
      out.push(c); }
    return { id, out }; };
  for (let y = MH - 2; y >= 0; y--) for (let x = 0; x < MW; x++) if (k[y][x] === 'P' && (cls[y][x] === 'C' || cls[y][x] === 'R') && k[y + 1][x] === 'S') k[y][x] = 'S';   // a stair's top tread reads like a column's shadowed stone
  // stair runs: two cells wide or more, walkable ground beyond both ends (north and south); the rest is flagstone
  const S = comps((x, y) => k[y][x] === 'S'), runs = [];
  for (const c of S.out) {
    const xs = c.map(p => p[0]), ys = c.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1;
    const wide = Math.max(...[...new Set(ys)].map(y => c.filter(p => p[1] === y).length)) >= minWide;
    const north = c.some(([x, y]) => y === y0 && walk(x, y0 - 1) && k[y0 - 1][x] !== 'S'), south = c.some(([x, y]) => y === y1 - 1 && walk(x, y1) && k[y1][x] !== 'S');
    if (wide && north && south) runs.push({ cells: c, x0, x1, y0, y1 }); else for (const [x, y] of c) k[y][x] = 'P';
  }
  const Rg = comps((x, y) => k[y][x] && k[y][x] !== 'S'), H = Rg.out.map(() => null);
  const edges = runs.map(r => {   // the region north of the run and the one south of it (by the cells beyond its ends)
    const at = (x, y) => (y >= 0 && y < MH && Rg.id[y][x] >= 0 ? Rg.id[y][x] : -1);
    const n = r.cells.map(([x, y]) => y === r.y0 ? at(x, y - 1) : -1).find(v => v >= 0), s = r.cells.map(([x, y]) => y === r.y1 - 1 ? at(x, y + 1) : -1).find(v => v >= 0);
    return { r, n, s, rise: (r.y1 - r.y0) * STEP };
  });
  const greens = Rg.out.map(c => c.filter(([x, y]) => k[y][x] === 'G').length);
  // the seed: grass first (the most), else a walk at the foot of the stairs (no stairs lead down from it... into it from below), the biggest
  const foot = i => !edges.some(e => e.n === i && e.s != null && H[e.s] === null);
  const seedOf = () => { let best = -1; const score = i => (greens[i] ? 1e6 + greens[i] : 0) + (foot(i) ? 1e4 : 0) + Rg.out[i].length;
    for (let i = 0; i < H.length; i++) if (H[i] === null && (best < 0 || score(i) > score(best))) best = i; return best; };
  const linked = new Set(edges.flatMap(e => [e.n, e.s]));
  const nearH = i => {   // a walk no stairs lead to: the height of the nearest walk already placed (within 3 cells), else DECK
    let best = null, bd = 9;
    for (const [x, y] of Rg.out[i]) for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const yy = y + dy, xx = x + dx;
      if (yy < 0 || xx < 0 || yy >= MH || xx >= MW) continue; const j = Rg.id[yy][xx]; if (j < 0 || j === i || H[j] === null) continue;
      const d = Math.abs(dx) + Math.abs(dy) + (greens[j] > Rg.out[j].length / 2 && greens[i] <= Rg.out[i].length / 2 ? 4 : 0); if (d < bd) { bd = d; best = H[j]; } }   // (a paved pocket keeps to the paving)
    return best;
  };
  for (let s = seedOf(); s >= 0; s = seedOf()) {
    H[s] = greens[s] > Rg.out[s].length / 2 ? 0 : (!linked.has(s) && nearH(s) !== null ? nearH(s) : deck); const q = [s];
    while (q.length) { const a = q.pop(); for (const e of edges) {
      if (e.s === a && e.n != null && H[e.n] === null) { H[e.n] = H[a] + e.rise; q.push(e.n); }
      if (e.n === a && e.s != null && H[e.s] === null) { H[e.s] = Math.max(H[a] - e.rise, greens[e.s] ? 0 : 0.15); q.push(e.s); }
    } }
  }
  const h = Array.from({ length: MH }, (_, y) => Array.from({ length: MW }, (_, x) => Rg.id[y][x] >= 0 ? H[Rg.id[y][x]] : null));
  const ramps = edges.filter(e => e.n != null && e.s != null).map(e => ({ x0: e.r.x0, z0: e.r.y0, x1: e.r.x1, z1: e.r.y1, y0: H[e.s], y1: H[e.n], cells: e.r.cells }));
  for (const rp of ramps) for (const [x, y] of rp.cells) h[y][x] = (rp.y0 + rp.y1) / 2;
  // blocked cells: water to the bed; balustrades and columns at the walk beside them; brick faces at the walk behind (north)
  const near = (x, y) => { let m = null; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = y + dy >= 0 && y + dy < MH && x + dx >= 0 && x + dx < MW ? h[y + dy][x + dx] : null; if (v !== null && walk(x + dx, y + dy) && (m === null || v > m)) m = v; } return m; };
  for (let pass = 0; pass < 3; pass++) for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    if (walk(x, y) || (h[y][x] !== null && pass === 0)) continue;
    const c = cls[y][x];
    if (c === 'W') { h[y][x] = bed; continue; }
    if (c === 'G' || c === 'K') { h[y][x] = c === 'K' ? -0.05 : 0; continue; }
    if (c === 'B') { let v = null; for (let j = y - 1; j >= 0 && v === null; j--) if (walk(x, j)) v = h[j][x]; else if (cls[j][x] === 'W') break; h[y][x] = v ?? near(x, y) ?? deck; continue; }
    const v = near(x, y); if (v !== null) h[y][x] = v; else if (pass === 2) h[y][x] = deck;
  }
  return { h, ramps, walk };
}

function gardenGround(cls, terr, rail, MW, MH) {
  const { h, ramps, walk } = levels(cls, terr, MW, MH);
  const tread = (x, z) => walk(x, z) && cls[z][x] === 'S';
  // The room 1 approach and the treasure court exit carry on to the map boundary.
  for (const north of [true, false]) {
    const edge = north ? 0 : MH - 2, dir = north ? 1 : -1;
    for (let x = 0; x < MW;) {
      const x0 = x++;
      if (!tread(x0, edge)) continue;
      while (x < MW && tread(x, edge)) x++;
      if (x - x0 < 2) continue;
      let landing = edge + dir;
      while (landing > 0 && landing < MH - 1 && cls[landing].slice(x0, x).every((_, i) => tread(x0 + i, landing))) landing += dir;
      if (!north && landing > 0 && cls[landing].slice(x0, x).every((c, i) => c === 'R' && walk(x0 + i, landing))) landing--;
      const flat = h[landing]?.[x0];
      if (flat == null || !walk(x0, landing)) continue;
      const z0 = north ? edge : landing + 1, z1 = north ? landing : edge + 1;
      const rise = (z1 - z0) * STEP, cells = [];
      for (let z = z0; z < z1; z++) for (let xx = x0; xx < x; xx++) cells.push([xx, z]);
      ramps.push({ x0, x1: x, z0, z1, y0: north ? flat : Math.max(0.15, flat - rise), y1: north ? flat + rise : flat, cells });
    }
  }
  const flights = [...ramps];
  const slope = new Set(flights.flatMap(r => r.cells.map(([x, z]) => z * MW + x)));
  const pavement = (x, z) => walk(x, z) && !'GKW'.includes(cls[z][x]) && !slope.has(z * MW + x);
  // Retaining faces painted out over water belong to the edge of their landing. Enclosed
  // patches of the same dark brick palette are shadows or paving within that landing.
  const poolEdge = new Set(), shore = [];
  for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) if (cls[z][x] === 'W') shore.push([x, z]);
  for (let i = 0; i < shore.length; i++) {
    const [x, z] = shore[i];
    for (const [xx, zz] of [[x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]]) {
      const id = zz * MW + xx;
      if (cls[zz]?.[xx] !== 'B' || rail[zz][xx] || walk(xx, zz) || poolEdge.has(id)) continue;
      poolEdge.add(id);
      shore.push([xx, zz]);
    }
  }
  const heights = rail.map((row, z) => row.map((part, x) => {
    if (!part || walk(x, z)) return h[z][x];
    if (part.shaft && pavement(x + part.inside, z)) return h[z][x + part.inside];
    // Start with adjacent flagstones, then use nearby flagstones for a corner or end post.
    for (const distance of [1, 2, 3]) {
      let height = -Infinity;
      for (let dz = -distance; dz <= distance; dz++) {
        const dx = distance - Math.abs(dz);
        for (const xx of [x - dx, x + dx]) if (pavement(xx, z + dz)) height = Math.max(height, h[z + dz][xx]);
      }
      if (height > -Infinity) return height;
    }
    return h[z][x];
  }));
  // A stair's side rail and its support follow the same treads as the stairs. Wider paved landings stay level.
  const shoulder = new Map();
  for (const r of flights) for (const x of [r.x0 - 1, r.x1]) {
    if (x < 0 || x >= MW) continue;
    const drop = (r.y1 - r.y0) / (r.z1 - r.z0);
    for (let z = r.z0; z < r.z1; z++) {
      const p = rail[z][x];
      if (!p?.post || walk(x, z) || (p.left && p.right)) continue;
      // The cheeks on the lawn side finish at the bank, one tread below the middle of the flight.
      const inset = r.y0 === 0 ? drop / 3 : 0;
      const at = zz => Math.max(r.y0, r.y1 - drop * (zz - r.z0) - inset);
      const y1 = inset && z === r.z1 - 1 ? r.y0 + inset : at(z), y0 = at(z + 1);
      // A cross-rail along a lower landing can meet the stair side without rising with it.
      if ((p.left || p.right) && Math.abs(heights[z][x] - r.y0) < 0.01 && z > r.z0) continue;
      ramps.push({ x0: x, x1: x + 1, z0: z, z1: z + 1, y0, y1, cells: [[x, z]] });
      heights[z][x] = (y0 + y1) / 2;
      shoulder.set(z * MW + x, r);
    }
  }
  // Use one landing for each painted cross-rail. A corner tile can touch the other terrace
  // across a retaining wall, so the rail run is a better guide than that tile's nearest paving.
  for (let z = 0; z < MH; z++) for (let x = 0; x + 1 < MW;) {
    const row = rail[z], start = x++;
    while (row[x - 1]?.right && row[x]?.left) x++;
    if (x - start < 2) continue;
    const votes = new Map();
    for (let i = start; i < x; i++) {
      const flight = shoulder.get(z * MW + i), top = flight?.z0 === z;
      const y = top ? flight.y1 : heights[z][i];
      const beside = [z - 1, z + 1].some(zz => pavement(i, zz) && Math.abs(h[zz][i] - y) < 0.02);
      votes.set(y, (votes.get(y) || 0) + (top ? 4 : beside ? 3 : 1));
    }
    const [landing] = [...votes].sort(([a, av], [b, bv]) => bv - av || a - b)[0];
    for (let i = start; i < x; i++) if (!walk(i, z) && !shoulder.has(z * MW + i)) heights[z][i] = landing;
  }
  for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) {
    if (walk(x, z)) continue;
    if (rail[z][x]) h[z][x] = heights[z][x];
    else if (poolEdge.has(z * MW + x)) h[z][x] = BED;
    // The chest tile swatches share the last row. Extend the actual floor at the map's edge.
    if (z === MH - 1 && terr[z][x] === 1) {
      const above = cls[z - 1][x];
      if (above === 'G' || (above !== 'W' && walk(x, z - 1))) {
        const flight = flights.find(r => r.z1 === z && x >= r.x0 && x < r.x1);
        h[z][x] = flight ? flight.y0 : h[z - 1][x];
        cls[z][x] = above === 'G' ? 'G' : 'P';
      } else {
        h[z][x] = BED;
        cls[z][x] = 'W';
      }
    }
  }
  return { h, ramps, walk, shoulder };
}

// Warped groups of wind ripples carry the sky reflection across the pond. Long waves and fine ripples
// travel at different speeds, with smoother patches where the wind drops.
function pondWater() {
  const m = new THREE.MeshStandardMaterial({ color: 0x102d3c, roughness: 0.22, envMapIntensity: 0.45 });
  const u = m.userData.u = { uTime: { value: 0 } };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform float uTime;
      float pondHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1099, 0.0877));
        q += dot(q, q.yzx + 19.19);
        return fract((q.x + q.y) * q.z);
      }
      float pondNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(pondHash(i), pondHash(i + vec2(1, 0)), f.x),
                   mix(pondHash(i + vec2(0, 1)), pondHash(i + 1.0), f.x), f.y);
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      vec2 p = vWp.xz;
      float gust = pondNoise(p * vec2(0.27, 0.5) + vec2(uTime * 0.04, uTime * 0.02));
      float drift = pondNoise(p * 0.73 - vec2(uTime * 0.05, 0.0) + 9.0);
      vec2 dirA = vec2(1.4, 4.3), dirB = vec2(2.1, 9.0);
      float a = dot(p, dirA) + gust * 8.0 - uTime * 0.72;
      float b = dot(p, dirB) + gust * 11.0 + drift * 3.0 - uTime * 1.45;
      vec2 slope = dirA * cos(a) * 0.009 + dirB * cos(b) * (0.001 + gust * 0.003);
      vec3 wN = normalize(vec3(-slope.x, 1.0, -slope.y));
      normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      vec3 vv = normalize(cameraPosition - vWp);
      float fres = pow(1.0 - clamp(dot(wN, vv), 0.0, 1.0), 3.0);
      float skyPatch = pondNoise(p * 0.17 + vec2(4.0, 6.0));
      float ridge = pow(0.5 + 0.5 * sin(a), 6.0) * (0.24 + 0.76 * drift);
      float ripples = 0.66 * ridge + 0.34 * (0.5 + 0.5 * sin(b)) * gust;
      vec3 pool = mix(vec3(0.019, 0.056, 0.081), vec3(0.029, 0.091, 0.109), skyPatch);
      totalEmissiveRadiance += pool + vec3(0.15, 0.21, 0.22) * fres
        + vec3(0.027, 0.047, 0.052) * ripples;`);
  };
  m.customProgramCacheKey = () => 'lotusWater';
  return m;
}
// One material for the tops of the flags, stairs, grass, shingle and pond beds. The soft
// copy of the cell classes is warped for the natural edges.
function topMat(cls, MW, MH, treads, treadTex, medallion, rosette) {
  const d = new Uint8Array(MW * MH * 4);
  for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) {
    const k = cls[z][x], i = z * MW + x;
    if (treads.has(i)) d[i * 4] = 128;
    else d[i * 4 + (k === 'G' ? 1 : k === 'K' ? 2 : k === 'W' ? 3 : 0)] = 255;
  }
  // The hard copy records up to four exposed edges on each paving cell, in its green channel.
  const cells = d.slice();
  const edge = (x, z) => !cls[z]?.[x] || ('GKW'.includes(cls[z][x]) && !treads.has(z * MW + x));
  for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) {
    const i = (z * MW + x) * 4;
    if (cells[i] !== 255) continue;
    cells[i + 1] = Number(edge(x - 1, z)) + 2 * Number(edge(x + 1, z))
      + 4 * Number(edge(x, z - 1)) + 8 * Number(edge(x, z + 1));
  }
  const hard = new THREE.DataTexture(cells, MW, MH, THREE.RGBAFormat); hard.needsUpdate = true;
  const soft = new THREE.DataTexture(d, MW, MH, THREE.RGBAFormat); soft.magFilter = soft.minFilter = THREE.LinearFilter; soft.needsUpdate = true;
  const m = T.material(T.use('lotus.flagTex')), U = {
    uHard: { value: hard }, uSoft: { value: soft }, uSize: { value: new THREE.Vector2(MW, MH) },
    uTurf: { value: T.turf(0x56702a).map }, uShin: { value: T.use('lotus.shingleTex').map },
    uBed: { value: new THREE.Color(0x0c140f) }, uTread: { value: treadTex.map },
    uEdging: { value: new THREE.Color(0x88928a) },
  };
  if (medallion) {
    U.uRosette = { value: rosette.map };
    U.uMedallion = { value: new THREE.Vector3(...medallion) };
  }
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; uniform sampler2D uHard, uSoft, uTurf, uShin, uTread; uniform vec2 uSize; uniform vec3 uBed, uEdging; float gPav;
      ${medallion ? 'uniform sampler2D uRosette; uniform vec3 uMedallion;' : ''}
      float th(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float tn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(th(i), th(i+vec2(1,0)), f.x), mix(th(i+vec2(0,1)), th(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec2 cu = vWp.xz / uSize; float nz = tn(vWp.xz * 2.3) * 0.6 + tn(vWp.xz * 7.0) * 0.4;
      vec2 hardCell = texture2D(uHard, cu).rg;
      float surface = hardCell.r;
      gPav = step(0.75, surface);
      vec4 cs = texture2D(uSoft, cu + (vec2(nz, tn(vWp.zx * 2.3 + 5.0)) - 0.5) * 0.7 / uSize);
      vec3 tf = texture2D(uTurf, vWp.xz * 0.35).rgb * (0.85 + 0.3 * tn(vWp.xz * 0.7)), shg = texture2D(uShin, vWp.xz * 0.45).rgb;
      float sw = smoothstep(0.35, 0.65, cs.b / max(0.001, cs.g + cs.b + cs.a) + (nz - 0.5) * 0.5), ww = smoothstep(0.45, 0.75, cs.a + (nz - 0.5) * 0.4);
      vec3 nat = mix(mix(tf, shg, sw), uBed, ww);
      float stepStone = step(0.25, surface) - gPav;
      float stoneShade = 0.94 + tn(vWp.xz * 0.48) * 0.12;
      vec3 tread = texture2D(uTread, vWp.xz * 0.5).rgb * stoneShade;
      float nose = smoothstep(0.89, 1.0, fract(vWp.z * 3.0));
      tread *= 1.0 + nose * 0.12;
      vec2 cell = fract(vWp.xz);
      vec4 edges = mod(floor(round(hardCell.g * 255.0) / vec4(1.0, 2.0, 4.0, 8.0)), 2.0);
      vec4 dist = vec4(cell.x, 1.0 - cell.x, cell.y, 1.0 - cell.y) + 1.0 - edges;
      float edgeDist = min(min(dist.x, dist.y), min(dist.z, dist.w));
      float curb = 1.0 - smoothstep(0.12, 0.145, edgeDist);
      float bead = 1.0 - smoothstep(0.007, 0.018, abs(edgeDist - 0.107));
      vec3 flag = diffuseColor.rgb * stoneShade;
      flag = mix(flag, uEdging * (1.0 + 0.16 * nz + bead * 0.28), curb * 0.82);
      ${medallion ? `
      vec2 stamp = (vWp.xz - uMedallion.xy) / (2.0 * uMedallion.z) + 0.5;
      vec4 carving = texture2D(uRosette, clamp(stamp, 0.0, 1.0));
      flag = mix(flag, carving.rgb, carving.a * 0.94);` : ''}
      diffuseColor.rgb = mix(mix(nat, tread, stepStone), flag, gPav);`)
      .replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * gPav;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = mix(0.95 - stepStone * 0.13, roughnessFactor, gPav);');
  };
  m.customProgramCacheKey = () => medallion ? 'lotusTopCarved' : 'lotusTop';
  return m;
}
// the brick faces: darker and greener toward the waterline, as stone stays wet there
function damp(m) {
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp; float dh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float dn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(dh(i), dh(i+vec2(1,0)), f.x), mix(dh(i+vec2(0,1)), dh(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      float wn = dn(vec2(vWp.x + vWp.z, vWp.y * 3.0) * 4.0), wet = 1.0 - smoothstep(${WATER.toFixed(2)} + 0.04, ${WATER.toFixed(2)} + 0.3 + wn * 0.12, vWp.y);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - wet * 0.45), vec3(0.07, 0.1, 0.05), wet * 0.3 * wn);`);
  };
  m.customProgramCacheKey = () => 'lotusDamp';
  return m;
}

// Move the front faces of the treads to the limestone material. Their vertices stay in the same solid as the terrace.
function limestoneRisers(mesh, ramps, stone) {
  const g = mesh.geometry, side = g.groups[1], index = g.index.array;
  const p = g.attributes.position, n = g.attributes.normal, brick = [], risers = [];
  for (let i = side.start; i < side.start + side.count; i += 6) {
    const a = index[i], b = index[i + 1], c = index[i + 2];
    const x = (p.getX(a) + p.getX(c)) / 2, z = p.getZ(a);
    const top = p.getY(a), bottom = p.getY(b);
    const isRiser = n.getZ(a) > 0.9 && ramps.some(r =>
      x > r.x0 && x < r.x1 && z >= r.z0 - 0.001 && z <= r.z1 + 0.001
      && top <= r.y1 + STEP + 0.002 && bottom >= r.y0 - STEP - 0.002
      && top - bottom <= Math.max(STEP, (r.y1 - r.y0) / ((r.z1 - r.z0) * 3)) + 0.002);
    const group = isRiser ? risers : brick;
    for (let j = i; j < i + 6; j++) group.push(index[j]);
  }
  if (!risers.length) return;
  index.set(brick, side.start);
  index.set(risers, side.start + brick.length);
  g.index.needsUpdate = true;
  side.count = brick.length;
  g.addGroup(side.start + brick.length, risers.length, mesh.material.length);
  mesh.material.push(stone);
}

// a balustrade post (the art's round posts with a ball on top): turned stone, plinth, shaft, collar, finial
function postGeo(extension = 0) {
  const pts = [[0, 0], [0.12, 0], [0.12, 0.05], [0.1, 0.07], [0.085, 0.09], [0.075, 0.12], [0.075, 0.38], [0.085, 0.4], [0.105, 0.42], [0.105, 0.46], [0.08, 0.48], [0.05, 0.52]];
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + 0.75 + (Math.PI / 2 - 0.75 + Math.PI / 2) * i / 8; pts.push([Math.max(0.0001, 0.078 * Math.cos(a)), 0.6 + 0.078 * Math.sin(a)]); }
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y > 0.12 ? y + extension : y)), 20);
}

function gardenRails(S, rail, land, stone, chests, shoulder) {
  const MH = rail.length, MW = rail[0].length, chestAt = new Set(chests.map(c => c.x + ',' + c.y));
  const post = postGeo(), panel = T.material(T.use('lotus.panelTex')), posts = [], panels = [], rails = [];
  const along = new THREE.Vector3(1, 0, 0), props = [];
  const points = rail.map((row, z) => row.map((p, x) => {
    if (!p || chestAt.has(x + ',' + z)) return null;
    const px = x + (p.post ? 0.5 : p.left ? 0.19 : 0.81), pz = z + 0.6;
    const flight = shoulder.get(z * MW + x), foot = land.at(px, pz);
    const corner = flight?.z0 === z && (railAcross(row[x - 1], p) || railAcross(p, row[x + 1]));
    return { ...p, foot, flight, point: new THREE.Vector3(px, corner ? flight.y1 : foot, pz) };
  }));
  // Keep the rail down a flight straight between its end posts. Let the shafts take up
  // the small differences between individual tread heights and the slope of the rail.
  const stairRuns = new Map();
  for (let x = 0; x < MW; x++) for (let z = 0; z < MH; z++) {
    const p = points[z][x];
    if (!p?.flight) continue;
    const key = p.flight.z0 * MW + x, run = stairRuns.get(key) || [];
    run.push(p);
    stairRuns.set(key, run);
  }
  for (const run of stairRuns.values()) {
    const first = run[0].point, last = run.at(-1).point;
    for (const p of run.slice(1, -1)) p.point.y = THREE.MathUtils.lerp(first.y, last.y, (p.point.z - first.z) / (last.z - first.z));
  }
  function span(a, b) {
    const dir = b.clone().sub(a), length = dir.length() - 0.15;
    const at = a.clone().lerp(b, 0.5), angle = new THREE.Quaternion().setFromUnitVectors(along, dir.normalize());
    function piece(geo, mat, y, pieces) {
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(at).y += y;
      m.quaternion.copy(angle);
      pieces.push(m);
    }
    // The overlapping mouldings meet the post at slightly different depths.
    piece(new THREE.BoxGeometry(length - 0.014, RAIL - 0.2, 0.075), panel, 0.06 + (RAIL - 0.2) / 2, panels);
    piece(new THREE.BoxGeometry(length + 0.018, 0.055, 0.12), stone, 0.0275, rails);
    piece(new THREE.BoxGeometry(length + 0.01, 0.027, 0.105), stone, RAIL - 0.145, rails);
    piece(new THREE.CylinderGeometry(0.045, 0.045, length + 0.023, 10).rotateZ(Math.PI / 2), stone, RAIL - 0.11, rails);
  }
  for (let z = 0; z < MH; z++) for (let x = 0; x < MW; x++) {
    const p = points[z][x];
    if (!p) continue;
    const east = points[z][x + 1], south = points[z + 1]?.[x];
    if (p.post) {
      const extension = p.point.y - p.foot;
      const obj = new THREE.Mesh(Math.abs(extension) > 0.001 ? postGeo(extension) : post, stone);
      obj.position.copy(p.point).y = p.foot;
      posts.push(obj);
      props.push([x, z]);
    }
    // Rail runs detected in overlapping terraces can touch in the art. Each stays at its own landing.
    if (railAcross(p, east) && Math.abs(p.point.y - east.point.y) < 0.02)
      span(p.point, east.point.clone().setY(p.point.y));
    if (p.post && south?.post && (p.shaft || south.shaft || p.flight || south.flight || (!p.left && !p.right && !south.left && !south.right))) {
      const rise = Math.abs(p.point.y - south.point.y);
      const sameFlight = p.flight && p.flight === south.flight;
      if (rise < 0.05 || sameFlight || ((p.flight || south.flight) && rise <= STEP + 0.01)) span(p.point, south.point);
    }
    if (x === 0 && p.left) span(p.point.clone().setX(0), p.point);
    if (x === MW - 1 && p.right) span(p.point, p.point.clone().setX(MW));
  }
  for (const [name, mat, pieces] of [['Garden rail posts', stone, posts], ['Garden rail panels', panel, panels], ['Garden rail caps', stone, rails]]) {
    if (!pieces.length) continue;
    const mesh = merged(mat, pieces);
    mesh.name = name;
    S.add(mesh);
  }
  return props;
}

// The same warm limestone as the balustrade, with bronze at the joints and a lotus cut into the cap.
// Bake the mouldings and shaft together so added detail does not add draw calls per pillar.
function column(stone, rosette) {
  const bronze = new THREE.MeshStandardMaterial({ color: 0xa17c43, roughness: 0.72, metalness: 0.36 });
  const body = [], bands = [];
  function disk(bottom, top, height, level, sides = 48, pieces = body) {
    const geo = new THREE.CylinderGeometry(top, bottom, height, sides);
    if (sides === 8) geo.rotateY(Math.PI / 8);
    const mesh = new THREE.Mesh(geo);
    mesh.position.y = level + height / 2;
    pieces.push(mesh);
  }
  function collar(profile, level, depth) {
    const geo = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 60);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const angle = Math.atan2(x, z);
      const petal = Math.pow((1 + Math.cos(12 * angle)) * 0.5, 2.5);
      const relief = Math.sin(Math.PI * THREE.MathUtils.clamp((y - 0.01) / 0.15, 0, 1));
      const scale = 1 + depth * petal * relief;
      p.setXYZ(i, x * scale, y, z * scale);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo);
    mesh.position.y = level;
    body.push(mesh);
  }

  disk(0.408, 0.398, 0.065, 0, 8);
  disk(0.398, 0.369, 0.047, 0.065, 8);
  disk(0.338, 0.326, 0.05, 0.112);
  collar([[0.323, 0], [0.342, 0.024], [0.33, 0.059], [0.30, 0.11], [0.276, 0.156]], 0.15, 0.21);
  disk(0.282, 0.282, 0.024, 0.302, 48, bands);

  const shaft = new THREE.CylinderGeometry(0.268, 0.28, 0.72, 96, 12);
  const p = shaft.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const flute = Math.pow((1 + Math.cos(12 * Math.atan2(z, x))) * 0.5, 2.2);
    const scale = 1 - 0.075 * flute * Math.sin(Math.PI * (y + 0.36) / 0.72);
    p.setXYZ(i, x * scale, y, z * scale);
  }
  shaft.computeVertexNormals();
  const stem = new THREE.Mesh(shaft);
  stem.position.y = 0.684;
  body.push(stem);

  disk(0.277, 0.28, 0.027, 1.03, 48, bands);
  collar([[0.27, 0], [0.278, 0.035], [0.291, 0.075], [0.312, 0.11], [0.341, 0.148]], 1.055, 0.14);
  disk(0.337, 0.377, 0.042, 1.202);
  disk(0.375, 0.375, 0.022, 1.244, 48, bands);
  disk(0.375, 0.356, 0.061, 1.266);
  const carved = new THREE.Mesh(new THREE.PlaneGeometry(0.635, 0.635).rotateX(-Math.PI / 2), T.material(rosette));
  carved.position.y = 1.329;
  carved.receiveShadow = true;
  carved.userData.noRangeSurface = true;
  const group = new THREE.Group();
  group.name = 'Garden limestone pillar';
  group.add(merged(stone, body), merged(bronze, bands), carved);
  return group;
}
// a lily pad's leaf: round with its notch, veins from the stem out, a paler waxy rim (alpha outside the leaf)
function padTex() {
  return T.use('lotus.padTex');
}
// A closed bud with five fluted petals, pale at the base and deep rose at the tip.
function budGeo() {
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(Math.max(0.0005, 0.07 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.1)), 0.7) * (1 - 0.45 * t)), t * 0.24)); }
  const g = new THREE.LatheGeometry(pts, 20), p = g.attributes.position, C = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), t = y / 0.24, a = Math.atan2(z, x), k = 1 + 0.12 * Math.abs(Math.cos(a * 2.5)) * Math.sin(Math.PI * t);
    p.setXYZ(i, x * k, y, z * k);
    const c = t < 0.35 ? T.mixc([0.62, 0.72, 0.42], [0.95, 0.72, 0.72], t / 0.35) : T.mixc([0.95, 0.72, 0.72], [0.78, 0.16, 0.26], (t - 0.35) / 0.65); C.set(c, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}

// Two cupped rings of pointed petals. The inside ring stands taller around the golden seed head.
function bloomGeo() {
  const pos = [], colors = [], idx = [];
  const base = [0.92, 0.79, 0.65], tip = [0.68, 0.06, 0.19];
  for (const [n, length, width, lift, turn] of [[8, 0.28, 0.095, 0.11, 0], [6, 0.19, 0.07, 0.17, 0.32]]) {
    for (let i = 0; i < n; i++) {
      const angle = i * Math.PI * 2 / n + turn, c = Math.cos(angle), s = Math.sin(angle), first = pos.length / 3;
      for (let row = 0; row <= 6; row++) for (let col = 0; col <= 4; col++) {
        const t = row / 6, u = col / 2 - 1, taper = Math.max(0.015, Math.pow(Math.sin(Math.PI * t), 0.85));
        const r = 0.025 + length * t, w = width * u * taper;
        pos.push(c * r - s * w, lift * t * t + 0.026 * u * u * taper, s * r + c * w);
        colors.push(...T.mixc(base, tip, t * (0.84 + 0.16 * Math.abs(u))));
        if (row < 6 && col < 4) { const a = first + row * 5 + col; idx.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
      }
    }
  }
  const core = new THREE.SphereGeometry(0.073, 10, 6).scale(1, 0.55, 1).translate(0, 0.04, 0);
  const offset = pos.length / 3;
  for (let i = 0; i < core.attributes.position.count; i++) {
    pos.push(core.attributes.position.getX(i), core.attributes.position.getY(i), core.attributes.position.getZ(i));
    colors.push(0.83, 0.49, 0.10);
  }
  for (const i of core.index.array) idx.push(offset + i);
  core.dispose();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function gardenPlants(S, cls, pads, buds, wildflowers, LV) {
  const leaves = [], pondFlowers = [], flowers = [], closed = [], stems = [], floating = [];
  const thin = (list, seed) => list.map(plant => [R(seed(plant)), plant]).sort((a, b) => a[0] - b[0])
    .slice(0, Math.round(list.length * 0.7)).map(([, plant]) => plant);
  const flowerCells = new Set(buds.map(([x, z]) => Math.floor(x) + ',' + Math.floor(z)));
  const inset = (v, margin) => Math.floor(v) + THREE.MathUtils.clamp(v % 1, margin, 1 - margin);
  function flower(x, z, base, height, scale, open, afloat = true) {
    const seed = x * 7 + z * 13;
    const tilt = (R(seed) - 0.5) * 0.26;
    const yaw = R(seed + 1) * 2 * Math.PI;
    const xTip = Math.sin(tilt) * height * Math.cos(yaw), zTip = -Math.sin(tilt) * height * Math.sin(yaw);
    const phase = afloat ? R(seed + 21) * Math.PI * 2 : null, root = afloat ? 0.028 : 0;
    const stem = [x + xTip * 0.5, base + (height - root) * 0.5, z + zTip * 0.5, 0.014 * scale, height + root, yaw, -tilt, phase];
    const bloom = [x + xTip, base + height, z + zTip, scale, scale, yaw, -tilt, phase];
    if (afloat) pondFlowers.push({ stem, bloom, open, seed });
    else { flowers.push(bloom); stems.push(stem); }
  }
  for (const [x, z, area] of pads) {
    const size = 0.79 + R(x * 9 + z) * 0.25 + Math.min(area, 220) / 630;
    leaves.push([inset(x, 0.24), WATER + 0.01, inset(z, 0.24), size, size, R(x + z * 3) * 6.28, 0]);
    if (area > 110) {
      const dx = x % 1 < 0.5 ? 0.22 : -0.22, dz = z % 1 < 0.5 ? 0.22 : -0.22;
      leaves.push([inset(x, 0.15) + dx, WATER + 0.022, inset(z, 0.15) + dz, 0.70, 0.7, R(z + x * 2) * 6.28, 0]);
    }
    if (!flowerCells.has(Math.floor(x) + ',' + Math.floor(z)) && (area > 110 || R(x + z * 7) > 0.55))
      flower(inset(x, 0.29), inset(z, 0.29), WATER, 0.32 + R(x * 3 + z) * 0.27, 0.83, true);
  }
  for (const [x, z] of buds) {
    const seed = x * 11 + z * 5;
    flower(inset(x, 0.30), inset(z, 0.30), WATER, 0.34 + R(seed) * 0.32, 0.83 + R(seed + 2) * 0.21, R(seed + 4) > 0.33);
  }

  // The rendered pond continues outside the grid. A few stands follow exposed grassy banks at its edge.
  for (const side of [0, cls[0].length - 1]) for (let z = 2; z < cls.length - 1; z += 3) {
    if (cls[z][side] !== 'G' || cls[z - 1][side] !== 'G') continue;
    const dir = side === 0 ? -1 : 1, edge = side === 0 ? 0 : side + 1;
    const seed = side + z * 3;
    const x = edge + dir * (0.48 + R(seed) * 0.72), zz = z - 0.4 + R(seed + 1) * 1.25;
    leaves.push([x, WATER + 0.01, zz, 1.24, 1.24, z, 0],
      [x + dir * 0.33, WATER + 0.022, zz - 0.24, 0.93, 0.93, z + 2, 0],
      [x - dir * 0.2, WATER + 0.02, zz + 0.24, 0.67, 0.67, z + 1, 0]);
    flower(x + dir * 0.14, zz - 0.17, WATER, 0.36 + R(seed + 2) * 0.24, 0.93 + R(seed + 3) * 0.22, true);
    if (R(seed + 4) > 0.35) flower(x + dir * 0.39, zz + 0.14, WATER, 0.33, 0.76, false);
  }
  for (const { stem, bloom, open } of thin(pondFlowers, p => p.seed + 12)) {
    (open ? flowers : closed).push(bloom);
    stems.push(stem);
  }
  for (const [x, z] of wildflowers) for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + x, px = x + Math.cos(a) * 0.13, pz = z + Math.sin(a) * 0.13;
    flower(px, pz, LV.at(px, pz), 0.13 + R(x + z + i) * 0.12, 0.36, true, false);
  }

  const petalM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, side: THREE.DoubleSide, alphaTest: 0.5 });
  const stemM = new THREE.MeshStandardMaterial({ color: 0x527639, roughness: 0.85, alphaTest: 0.5 });
  const padM = T.material(padTex(), { side: THREE.DoubleSide, alphaTest: 0.5 });
  const leaf = new THREE.CircleGeometry(0.205, 26);
  const p = leaf.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, i === 0 ? 0 : 0.018 + Math.sin(i * 2.4) * 0.006);
  leaf.rotateX(-Math.PI / 2);
  leaf.computeVertexNormals();
  const d = new THREE.Object3D(), tint = new THREE.Color();
  const batches = [
    ['Lotus leaves', thin(leaves, ([x, , z]) => x * 17 + z * 3).map(p => [...p, R(p[0] + p[2] * 5) * Math.PI * 2]), leaf, padM],
    ['Lotus and meadow blooms', flowers, bloomGeo(), petalM],
    ['Lotus buds', closed, budGeo(), petalM],
    ['Flower stems', stems, new THREE.CylinderGeometry(0.75, 1, 1, 6), stemM],
  ];
  for (const [name, plants, geo, mat] of batches) {
    if (!plants.length) { geo.dispose(); continue; }
    const mesh = new THREE.InstancedMesh(geo, mat, plants.length);
    mesh.name = name;
    // These plants dress the surface. A cell's range and flier height still read the ground or water beneath.
    mesh.userData.noRangeSurface = true;
    mesh.receiveShadow = true;
    const moving = [];
    plants.forEach(([x, y, z, width, height, yaw, tilt, phase], i) => {
      d.position.set(x, y, z);
      d.rotation.set(0, yaw, tilt, 'YXZ');
      d.scale.set(width, height, width);
      d.updateMatrix();
      mesh.setMatrixAt(i, d.matrix);
      if (phase != null) moving.push([i * 16 + 12, x, y, z, phase]);
      const k = 0.84 + R(x * 7 + z * 3) * 0.16;
      mesh.setColorAt(i, tint.setRGB(k, k, k));
    });
    if (moving.length) {
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.computeBoundingSphere();
      mesh.boundingSphere.radius += 0.06;
      floating.push([mesh.instanceMatrix, moving]);
    }
    S.add(mesh);
  }
  return t => {
    for (const [matrices, plants] of floating) {
      for (const [i, x, y, z, phase] of plants) {
        matrices.array[i] = x + 0.022 * Math.sin(0.54 * t + phase);
        matrices.array[i + 1] = y + 0.011 * Math.sin(0.89 * t + phase);
        matrices.array[i + 2] = z + 0.017 * Math.cos(0.48 * t + phase);
      }
      matrices.needsUpdate = true;
    }
  };
}

export function lotus(src) {
  let LV = null, slopes = [], props = [], world = null, M = null, chestG = new Map();
  async function build(E, FX) {
    const S = E.world.scene; M = mats(); world = E.world; chestG = new Map();
    const MW = D.mapW, MH = D.mapH, img = await pixels(src), terr = D.terrain;
    const { cls, pads, buds, wildflowers, rail, chests: paintedChests } = classify(img, MW, MH, terr);
    const chests = D.n === 'scene' ? paintedChests : G.chests || D.chests || [];
    const { h, ramps, walk, shoulder } = gardenGround(cls, terr, rail, MW, MH);
    // blocked cells low enough to read as open ground: a pebble shore sinks toward the water; the rest are held by a
    // model (balustrade, column, or a bush on grass) and listed as props (tools/qa/sets.js)
    const low = [], bushes = [];
    // a small pocket of walkable ground the rest of the walk never joins (room 2's grass corner at (22, 0-5)): no one stands
    // there, so it is decoration (bushes on its grass), not open ground
    { const seen = new Set();
      for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) { if (!walk(x, y) || seen.has(x + ',' + y)) continue;
        const c = [], q = [[x, y]]; seen.add(x + ',' + y);
        while (q.length) { const [a, b] = q.pop(); c.push([a, b]); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = a + dx, ny = b + dy, k = nx + ',' + ny; if (nx >= 0 && ny >= 0 && nx < MW && ny < MH && walk(nx, ny) && !seen.has(k)) { seen.add(k); q.push([nx, ny]); } } }
        if (c.length < 16 && !c.some(([a, b]) => terr[b][a] === 3 || terr[b][a] === 4)) for (const [a, b] of c) { low.push([a, b]); if (cls[b][a] === 'G') bushes.push([a + 0.5, h[b][a] ?? 0, b + 0.5]); }
      } }
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (walk(x, y) || cls[y][x] === 'W') continue;
      if (cls[y][x] === 'K') { h[y][x] = -0.35; continue; }
      if (cls[y][x] === 'R' || cls[y][x] === 'C' || (h[y][x] ?? 0) < 0.15) low.push([x, y]);
      if (cls[y][x] === 'G' && (h[y][x] ?? 0) < 0.15) bushes.push([x + 0.5, (h[y][x] ?? 0), y + 0.5]);
    }
    // Three treads per tile, built into the same solid as the deck and the stair cheeks.
    LV = new Levels(MW, MH, 3);
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) LV.set(x, y, x + 1, y + 1, h[y][x] ?? BED);
    for (const r of ramps) {
      const n = (r.z1 - r.z0) * 3;
      for (let i = 0; i < n; i++) {
        const z = r.z1 - i / 3, height = r.y0 + (i + 1) / n * (r.y1 - r.y0);
        LV.set(r.x0, z - 1 / 3, r.x1, z, height);
      }
    }
    slopes = ramps.flatMap(r => r.cells);
    const treadTex = T.use('lotus.flagTex', false), rosette = T.use('lotus.rosetteTex');
    const stone = T.material(T.use('lotus.stoneTex')), brick = damp(T.material(T.use('lotus.brickTex')));
    const treads = new Set(slopes.map(([x, z]) => z * MW + x));
    const floor = LV.mesh(topMat(cls, MW, MH, treads, treadTex, MEDALLIONS[src], rosette), brick, BED - 0.4, 0.5);
    limestoneRisers(floor, ramps, T.material(treadTex));
    S.add(floor);
    // the water over every pond, and on past the map
    const water = new THREE.Mesh(new THREE.PlaneGeometry(MW + 40, MH + 40).rotateX(-Math.PI / 2), pondWater()); water.position.set(MW / 2, WATER, MH / 2); S.add(water);   // (no shadows on it: the walkways' fell black on the ponds)
    water.material.userData.water = true;   // (src/battle.js overWater: a pond lies at one level, its shore's: a flier over it stood on the water, under the walk [the user's report, 2026-11-16])
    const bed = new THREE.Mesh(new THREE.PlaneGeometry(MW + 40, MH + 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x0c1410, roughness: 1 })); bed.position.set(MW / 2, BED - 0.42, MH / 2); S.add(bed);
    props = gardenRails(S, rail, LV, stone, chests, shoulder);
    // One pillar at the foot of each run of blocked column cells.
    const seen = new Set();
    let pillar;
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
      if (walk(x, y) || cls[y][x] !== 'C' || seen.has(x + ',' + y)) continue;
      let y1 = y; while (y1 + 1 < MH && !walk(x, y1 + 1) && cls[y1 + 1][x] === 'C') y1++;
      for (let j = y; j <= y1; j++) { seen.add(x + ',' + j); props.push([x, j]); }
      pillar ??= column(stone, rosette);
      const prop = pillar.clone();
      prop.position.set(x + 0.5, h[y1][x] ?? DECK, y1 + 0.5);
      S.add(prop);
    }
    const floatPlants = gardenPlants(S, cls, pads, buds, wildflowers, LV);
    const tufts = [];
    for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) if (cls[y][x] === 'G') for (let i = 0; i < 5; i++) { const px = x + R(x * 7 + y * 13 + i), pz = y + R(x * 3 + y * 17 + i * 5); tufts.push([px, LV.at(px, pz), pz]); }
    if (tufts.length) S.add(grass(tufts, { size: 0.36, cols: ['#4a6a1e', '#5a7a24', '#3a5a18', '#6a8a2a'] }));
    for (const c of chests) if (!c.hidden || c.open) { const o = chest(M, c.x + 0.5, c.y + 0.5, LV.at(c.x + 0.5, c.y + 0.5), !!c.open, 0, 1.3); S.add(o); chestG.set(c.x + ',' + c.y, o); }
    props = props.concat(chests.map(c => [c.x, c.y]), low);
    if (bushes.length) S.add(shrubs(bushes, { size: 0.55, tex: sprigTex(['#2f5a1e', '#3e6e26', '#4f8230', '#26481a']) }));
    E.world.updaters.push((dt, t) => { water.material.userData.u.uTime.value = t; floatPlants(t); windTick(t); });
    void FX;
  }
  function openChest(x, y) {
    const g = chestG.get(x + ',' + y), S = world && world.scene; if (!S) return;
    const p = g ? g.position : new THREE.Vector3(x + 0.5, LV.at(x + 0.5, y + 0.5), y + 0.5); if (g) S.remove(g);
    const o = chest(M, p.x, p.z, p.y, true, 0, 1.3); S.add(o); chestG.set(x + ',' + y, o);
  }
  return {
    build, openChest, ground: (x, z) => { if (!LV) return 0; const v = LV.at(x, z); return v < WATER ? WATER : v; },
    get slopes() { return slopes; }, get props() { return props; },
    mood: { bg: 0x98b4b8, voidCol: false, fog: 0xa8c6c6, fogD: 0.013, sky: 0xe4f1f1, under: 0x415135, hemi: 1.05,
      sun: 0xffedcf, sunI: 2.45, sunDir: [-0.4, 0.82, 0.45], sat: 1.06, exposure: 1.0, bloom: 0.28, aoR: 0.8,
      env: { top: 0xd4e8ee, mid: 0x799887, low: 0x2a3c33, lights: [[-6, 8, 4, 0xffedcf, 3]] } },
  };
}
