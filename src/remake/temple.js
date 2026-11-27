// 女媧's temple in heaven (map 004fb4), remade: celestial jade tiles, a blue carpet with a mandala inlaid in gold, the
// tiered altar with a green-jade statue of 女媧 in an ivory halo between her 童子 and 童女, offerings; lacquer columns and
// lattice under swagged gold valances, curtains tied back; six cold lacquered cauldrons; the floor ends in
// a marble balustrade over a sea of clouds.
import * as THREE from 'three';
import * as T from '../kit/tex.js';
import { Levels, mats, box, pillar, latticeWall, curtain, shade, merged } from '../kit/parts.js';
import { craneBird, flap } from './title.js';
import { altarStatues } from './temple-statues.js';
import { darken } from '../cutfx.js';

// one level floor: the original's step across row 4.6 is left out [the user's call: it divided the room in two]
const UP = 0;
function levels() { return new Levels(8, 10, 4).set(0, 1.8, 8, 9.1, 0); }
const LV = levels();

function disc(draw, n = 1024) { const c = document.createElement('canvas'); c.width = c.height = n; draw(c.getContext('2d'), n); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// the mandala: concentric rings of lotus petals and key-fret, gold on the blue
function mandalaTex() {
  return disc((g, n) => {
    const c = n / 2; g.translate(c, c); g.strokeStyle = '#e8c870'; g.fillStyle = '#e8c870';
    for (const [r, w] of [[0.49, 5], [0.46, 2], [0.33, 3], [0.3, 1.5], [0.15, 3]]) { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r * n, 0, 7); g.stroke(); }
    for (let k = 0; k < 24; k++) { g.save(); g.rotate(k * Math.PI / 12); g.beginPath(); g.ellipse(0, -0.395 * n, 0.03 * n, 0.06 * n, 0, 0, 7); g.lineWidth = 2.5; g.stroke(); g.restore(); }
    for (let k = 0; k < 12; k++) { g.save(); g.rotate(k * Math.PI / 6 + 0.26); g.beginPath(); g.moveTo(0, -0.16 * n); g.quadraticCurveTo(0.06 * n, -0.23 * n, 0, -0.29 * n); g.quadraticCurveTo(-0.06 * n, -0.23 * n, 0, -0.16 * n); g.fill(); g.restore(); }
    g.beginPath(); g.arc(0, 0, 0.06 * n, 0, 7); g.fill();
  });
}
// the braziers, after the original's: a purple cauldron, a low round belly with a band of key-fret, a wide flaring
// mouth gilt at the lip (cold: dark ash inside, no fire), on three cabriole legs that curl out at the foot, with two
// upright loop handles; s: size
function cauldron(body, gold, x, z, y, s) {
  const g = new THREE.Group(), L = (pts, m, n = 48) => shade(new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r * s, h * s)), n), m));
  const b = 0.2;   // the belly's foot, above the floor
  g.add(L([[0, b], [0.2, b + 0.005], [0.3, b + 0.05], [0.35, b + 0.13], [0.34, b + 0.22], [0.29, b + 0.28], [0.27, b + 0.31], [0.33, b + 0.39], [0.42, b + 0.45], [0.44, b + 0.47]], body));
  g.add(L([[0.41, b + 0.47], [0.31, b + 0.4], [0.24, b + 0.33], [0.05, b + 0.3], [0, b + 0.3]], T.material(T.bronze(), { color: new THREE.Color(0.45, 0.32, 0.28), side: THREE.DoubleSide })));   // inside: dark, sooted bronze
  g.add(L([[0.415, b + 0.452], [0.445, b + 0.466], [0.45, b + 0.48], [0.42, b + 0.482], [0.405, b + 0.468]], gold, 64));   // the gilt lip
  g.add(L([[0.27, b + 0.295], [0.28, b + 0.31], [0.295, b + 0.33], [0.28, b + 0.335], [0.265, b + 0.31]], gold));     // the neck ring
  // the band of key-fret round the belly: small gilt blocks in a meander
  const fret = [];
  for (let k = 0; k < 28; k++) {
    const a = k / 28 * Math.PI * 2, r = 0.352 * s;
    for (const [dy, w, h] of [[0.0, 0.05, 0.012], [0.03, 0.012, 0.04], [0.06, 0.05, 0.012]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w * s, h * s, 0.012 * s), gold); m.position.set(Math.cos(a) * r, (b + 0.14 + dy) * s, Math.sin(a) * r); m.rotation.y = -a + Math.PI / 2; fret.push(m);
    }
  }
  g.add(merged(gold, fret));
  // the ash: a low grey-brown mound, a few incense stubs standing in it
  const ash = shade(new THREE.Mesh(new THREE.SphereGeometry(0.27 * s, 32, 8, 0, Math.PI * 2, 0, 0.5), T.material(T.dirt(0x4e4038, 'ash'), { roughness: 1 })), false);
  ash.scale.y = 0.25; ash.position.y = (b + 0.28) * s; g.add(ash);
  const stick = new THREE.MeshStandardMaterial({ color: 0x8a2a18, roughness: 0.8 });
  for (const [dx, dz, h] of [[-0.05, 0.02, 0.1], [0.02, -0.04, 0.13], [0.06, 0.05, 0.08]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.006 * s, 0.006 * s, h * s, 6), stick); m.position.set(dx * s, (b + 0.33 + h / 2) * s, dz * s); g.add(m); }
  for (let k = 0; k < 3; k++) {   // legs: out from under the belly, down, and curled out at the foot
    const a = k * Math.PI * 2 / 3 + Math.PI / 2, d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), at = (r, h) => d.clone().multiplyScalar(r * s).setY(h * s);
    const c = new THREE.CatmullRomCurve3([at(0.22, b + 0.08), at(0.3, b - 0.02), at(0.27, 0.1), at(0.28, 0.03), at(0.34, 0.02), at(0.37, 0.06)]);
    g.add(shade(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.045 * s, 10), body)));
    const knee = shade(new THREE.Mesh(new THREE.SphereGeometry(0.06 * s, 12, 8), gold)); knee.position.copy(at(0.29, b - 0.01)); g.add(knee);
  }
  for (const sx of [-1, 1]) {   // upright handles on the lip
    const h = shade(new THREE.Mesh(new THREE.TorusGeometry(0.07 * s, 0.018 * s, 8, 20, Math.PI), gold)); h.position.set(sx * 0.43 * s, (b + 0.47) * s, 0); h.rotation.y = Math.PI / 2; g.add(h);
  }
  g.position.set(x, y, z); return g;
}

async function build(E, FX) {
  const S = E.world.scene, M = mats({ lacquer: 0xb8201a, silk: 0xf2aa1e });
  const tiles = T.material(T.weave(0xbcdcc0, 8), { envMapIntensity: 0.7 }, [0.7, 0.7]);
  const marbleM = T.material(T.marble(0xf4eef4, 0x9a8ab8, 1), { envMapIntensity: 0.8 }, [0.5, 0.5]);
  S.add(LV.mesh(tiles, marbleM, -1.4, 0.5));
  // the carpet and its mandala
  const rugM = T.material(T.carpet(0x1a3684), {});
  for (const [z0, z1] of [[2.0, 9.05]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5, z1 - z0).rotateX(-Math.PI / 2), rugM.clone());
    for (const k of ['map', 'normalMap', 'roughnessMap']) { m.material[k] = rugM[k].clone(); m.material[k].repeat.set(1, (z1 - z0) / 2.4); m.material[k].needsUpdate = true; }
    m.position.set(4, LV.at(4, (z0 + z1) / 2) + 0.012, (z0 + z1) / 2); m.receiveShadow = true; S.add(m);
  }
  const mt = mandalaTex(), md = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 3.1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: mt, transparent: true, depthWrite: false, emissiveMap: mt, emissive: new THREE.Color(1, 0.8, 0.45), emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }));
  md.position.set(4, 0.03, 6.6); md.receiveShadow = true; S.add(md);
  FX.glow(E, { x: 4.25, y: 5.4, r: 2.0, col: 0xfff0c0, i: 1.2 });
  // the back: lacquer columns, lattice bays, swagged valances, curtains tied back to the sides
  S.add(latticeWall(M, 0, 8, 1.75, UP, 3.0, 4));
  for (const x of [0.2, 2.55, 5.45, 7.8]) S.add(pillar(M, x, 1.95, UP, 3.0, 0.2));
  for (let k = 0; k < 4; k++) {   // valance swags: a draped arc of silk between columns
    const x0 = k * 2, w = 2, geo = new THREE.PlaneGeometry(w, 0.6, 24, 6), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + w / 2) / w, v = (p.getY(i) + 0.3) / 0.6, sag = Math.sin(u * Math.PI) * 0.35 * (1 - v * 0.6); p.setXYZ(i, x0 + u * w, UP + 3.0 - (1 - v) * 0.5 - sag, 2.0 + Math.sin(u * Math.PI) * 0.12 + Math.sin(u * 30) * 0.015); }
    geo.computeVertexNormals(); S.add(shade(new THREE.Mesh(geo, M.silk)));
  }
  S.add(curtain(M, 0.3, 1.6, 2.15, UP + 3.0, 2.9, 'l', 4), curtain(M, 6.4, 7.7, 2.15, UP + 3.0, 2.9, 'r', 4));
  // the altar: a tiered marble table, the red altar cloth, offerings; the jade figures on the two shelves
  const alt = new THREE.Group(), y0 = UP;
  alt.add(box(marbleM, 2.6, y0, 1.85, 5.4, y0 + 0.28, 3.05), box(M.gold, 2.58, y0 + 0.28, 1.83, 5.42, y0 + 0.31, 3.07));
  alt.add(box(marbleM, 3.4, y0 + 0.31, 1.85, 4.6, y0 + 0.55, 2.6), box(M.gold, 3.38, y0 + 0.55, 1.83, 4.62, y0 + 0.58, 2.62));
  const cloth = T.material(T.silk(0xc81818), { sheen: 1, sheenColor: new THREE.Color(1, 0.5, 0.4), side: THREE.DoubleSide });
  const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), cloth); cl.position.set(4, y0 + 0.06 + 0.25 - 0.02, 3.06); alt.add(cl);
  alt.add(box(M.gold, 3.55, y0 + 0.04, 3.065, 4.45, y0 + 0.08, 3.075));
  const [boy, nuwa, girl] = await altarStatues();
  nuwa.position.set(4, y0 + 0.58, 2.34);
  boy.position.set(3.14, y0 + 0.31, 2.52);
  girl.position.set(4.86, y0 + 0.31, 2.52);
  alt.add(boy, nuwa, girl);
  // The original's plain ivory disc sits immediately behind the carving,
  // with a fine jade rim and enough headroom for the two open crown loops.
  const halo = new THREE.Group();
  halo.add(new THREE.Mesh(new THREE.CircleGeometry(.68, 80), new THREE.MeshStandardMaterial({
    color: 0xe4ebdb, emissive: 0xa3ba9d, emissiveIntensity: .18, roughness: .72
  })));
  halo.add(new THREE.Mesh(new THREE.TorusGeometry(.68,.014,8,80), new THREE.MeshStandardMaterial({color:0x6c906e,roughness:.65})));
  halo.rotation.x = -.16;
  halo.scale.y = 1.09;
  halo.position.set(4, y0 + 1.29, 2.10);
  alt.add(halo);
  const peach = new THREE.MeshStandardMaterial({ color: 0xf09a50, roughness: 0.6, emissive: 0x401808 });
  for (const [x, z] of [[3.5, 2.75], [3.65, 2.8], [3.58, 2.68]]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 10), peach); p.position.set(x, y0 + 0.36, z); alt.add(p); }
  const porc = T.material(T.jade(0xf4f6ff), { clearcoat: 1 });
  for (const x of [4.35, 4.6]) { const v = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.08, 0.06], [0.05, 0.14], [0.025, 0.2], [0.04, 0.24], [0, 0.24]].map(([a, b]) => new THREE.Vector2(a, b)), 20), porc); v.position.set(x, y0 + 0.31, 2.8); alt.add(v); }
  S.add(shade(alt));
  // the braziers: purple cauldrons (the two by the door in red lacquer), cold as in the original
  const purple = T.material(T.lacquer(0x6a4aa8, 'heavenPurple'), { clearcoat: 0.8 }), red = T.material(T.lacquer(0xb0201a, 'heavenRed'), { clearcoat: 0.8 });
  for (const [x, z, body] of [[2.25, 2.55, purple], [5.75, 2.55, purple], [0.55, 3.6, purple], [7.45, 3.6, purple], [0.55, 6.7, red], [7.45, 6.7, red]])
    S.add(cauldron(body, M.gold, x, z, LV.at(x, z), 1.0));
  // the balustrade at the floor's front edge, over the clouds
  const posts = [];
  for (let x = 0; x <= 8.001; x += 0.5) posts.push(box(marbleM, x - 0.06, 0, 9.0, x + 0.06, 0.48, 9.12));
  for (const x of [0.06, 7.94]) for (let z = 4.8; z < 9; z += 0.5) posts.push(box(marbleM, x - 0.06, 0, z - 0.06, x + 0.06, 0.48, z + 0.06));
  S.add(merged(marbleM, posts), box(marbleM, -0.05, 0.42, 8.98, 8.05, 0.5, 9.14), box(marbleM, -0.05, 0.08, 9.0, 8.05, 0.13, 9.12));
  for (const x of [0.06, 7.94]) S.add(box(marbleM, x - 0.07, 0.42, 4.8, x + 0.07, 0.5, 9.1));
  heaven(E);
}
// heaven round the temple: soft billows of cloud banked against the platform's sides and front, rising and turning
// slowly, so it floats; and now and then a pair of red-crowned cranes (title.js's birds) gliding past below
function puffTex() {
  return disc((g, n) => {
    // a heap of lobes, bigger in the middle, lit from above (bright tops, blue-grey undersides), all fading to nothing
    // well inside the square so no edge ever shows
    for (let k = 0; k < 22; k++) {
      const u = (Math.random() - 0.5) * 0.5, r = n * (0.07 + 0.09 * (1 - Math.abs(u) * 2) * (0.6 + 0.4 * Math.random())), x = n * (0.5 + u), y = n * (0.56 - (0.06 + 0.1 * Math.random()) * (1 - Math.abs(u) * 2));
      const gr = g.createRadialGradient(x, y - r * 0.35, 0, x, y, r); gr.addColorStop(0, 'rgba(255,253,246,0.9)'); gr.addColorStop(0.5, 'rgba(236,236,248,0.55)'); gr.addColorStop(1, 'rgba(190,198,232,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }, 256);
}
function heaven(E) {
  const S = E.world.scene, tex = puffTex(), puffs = [];
  // scattered loosely round the platform's sides and front, not in rows [the user's call, 2026-10-29: they stood in
  // lines]: each one out from an edge, most close in and a few drifting farther, kept a little apart from the others;
  // big billows and small wisps, at a few heights (seeded: the same heaven on every visit)
  let seed = 2026; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const at = [];
  for (let tries = 0; at.length < 44 && tries < 4000; tries++) {
    const side = rnd(), out = 0.15 + Math.pow(rnd(), 1.8) * 3.8, sz = rnd() < 0.3 ? 0.9 + rnd() * 0.7 : 1.6 + rnd() * 1.6;
    const [x, z] = side < 0.32 ? [-out, 1.2 + rnd() * 8.8] : side < 0.64 ? [8 + out, 1.2 + rnd() * 8.8] : [-1.6 + rnd() * 11.2, 9.3 + out];
    if (at.some(c => Math.hypot(c[0] - x, c[1] - z) < (c[2] + sz) * 0.3)) continue;   // (clear of the others by their sizes)
    at.push([x, z, sz]);
  }
  for (const [x, z, sz] of at) {
    const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(1, 0.97, 0.94), transparent: true, depthWrite: false, opacity: 0.7 + rnd() * 0.2 }));
    m.scale.set(sz, sz * (0.55 + rnd() * 0.25), 1); m.position.set(x, -1.1 + sz * 0.3 + rnd() * 0.45, z);   // above the cloud sea (-1.2): never cut by it
    m.renderOrder = 1; S.add(m);   // (was inside the comment above: never shown until the user's call, 2026-10-29)
    puffs.push({ m, y: m.position.y, ph: rnd() * 6, rot: (rnd() - 0.5) * 0.1 });
  }
  const birds = [0, 1].map(i => { const c = craneBird(i); c.b.scale.setScalar(1.6); c.b.visible = false; S.add(c.b); return c; });
  let fly = null, wait = 4;
  E.world.updaters.push((dt, t) => {
    for (const p of puffs) { p.m.position.y = p.y + Math.sin(t * 0.3 + p.ph) * 0.08; p.m.material.rotation += p.rot * dt; }
    if (!fly) { if ((wait -= dt) > 0) return; fly = { x: -6, z: 4 + Math.random() * 5, dir: Math.random() < 0.5 ? 1 : -1 }; }
    fly.x += dt * 0.9;
    birds.forEach((c, i) => {
      flap(c, dt, t); c.b.visible = true;
      const x = fly.dir > 0 ? fly.x - i * 0.7 : 14 - fly.x + i * 0.7;
      c.b.position.set(x, -0.55 + Math.sin(t * 0.5 + c.seed) * 0.06 - i * 0.1, fly.z + i * 0.55); c.b.rotation.y += fly.dir > 0 ? 0 : Math.PI;
    });
    if (fly.x > 20) { fly = null; wait = 14 + Math.random() * 10; for (const c of birds) c.b.visible = false; }
  });
}

export default {
  build, ground: (x, z) => LV.at(x, z),
  native(E, ev, clock) { if (ev.name === 'redden') darken(E, ev, clock); },   // (scene 65: heaven sinks to dark before the closing words, 0x21732)
  // [design, the user's: the pink void did not read as heaven] a sea of sunlit cloud: ivory tops with a golden rim,
  // azure folds, deep blue in the gaps, a warm haze toward the horizon
  mood: { bg: 0xf6e6d2, voidCol: 0xf6e6d2, fog: 0xf2e4d4, fogD: 0.003, sky: 0xfff2de, under: 0x8a98c8, hemi: 1.0,
    sun: 0xfff0d0, sunI: 2.4, sunDir: [-0.3, 0.9, 0.5], sat: 1.06, exposure: 1.0, bloom: 0.42,
    clouds: { a: 0xfff1da, b: 0x9cb0e6, d: 0x6c8cd8, g: 0xffb860, haze: 0xfbe6cc, sun: [-0.5, 0.6, 0.4] },
    env: { top: 0xfff4e8, mid: 0xdcd8ee, low: 0x8a9ccc, lights: [[0, 8, 4, 0xffffff, 6], [-6, 3, -4, 0xffe0b0, 4]] } },
};
