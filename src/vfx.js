// Effects engine: particles, rings, pillars, lightning, lights, screen beats, and the fire wall.
import * as THREE from 'three';
import { effectH, rand, FRONT_LAYER } from './world.js';

// ---------------------------------------------------------------- particles
// QA: every particle and flame added, logged while __qa.parts is an array (tools/qa/motifs.js: the shapes a spell shows)
const QA_PARTS = () => typeof window !== 'undefined' && window.__qa && Array.isArray(window.__qa.parts);
// Motifs [the user's call, 2026-11-21: no plain dots in a spell or a level-up; leaves for 旋風矢's green, and so on]: the
// round dots a spell or a level-up throws (a soft dot, a glow, a spark, big enough to read as one and lasting) take a
// shape of what the effect is made of. vfx.themed (the spells' ctx.vfx, src/levelup.js, src/casts.js) adds them under
// vfx.motif (src/motifs.js: a spell's or a hero's; set by battle.js castSpell / levelUpPlay); the plain vfx (a map's
// embers and fireflies, the deaths, the hits) is untouched. A motif is 'hue' (each dot by its colour: HUE), a shape for
// every dot, or { colour: shape, any: shape } over the hue's. 'dot' keeps it round.
export const SHAPE = { dot: null, leaf: 2, petal: 4, glint: 5, shard: 7, flame: 8, drop: 9, chip: 10, wisp: 11, snow: 12 };
const HUE = { red: 'flame', gold: 'glint', green: 'leaf', cyan: 'drop', blue: 'shard', purple: 'wisp', pink: 'petal', brown: 'chip', white: 'glint', grey: 'chip' };
export function colourOf(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); if (mx <= 0.02) return 'grey';
  const sat = (mx - mn) / mx; if (sat < 0.18) return mx > 0.8 ? 'white' : 'grey';
  const d = mx - mn, h = (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  if (h < 15 || h >= 345) return 'red';
  if (h < 42) return mx < 0.75 && sat < 0.7 ? 'brown' : 'red';
  if (h < 65) return mx < 0.7 ? 'brown' : 'gold';
  return h < 165 ? 'green' : h < 195 ? 'cyan' : h < 250 ? 'blue' : h < 300 ? 'purple' : 'pink';
}
export const motifShape = (m, r, g, b) => { const c = colourOf(r, g, b); const n = m === 'hue' ? HUE[c] : typeof m === 'string' ? m : (m[c] || m.any || HUE[c]); return SHAPE[n]; };
let motifNow = null;   // the motif of the themed call under way (synchronous: only what that call adds)
const NOMOTIF = typeof location !== 'undefined' && /[#&]nomotif\b/.test(location.hash);   // (&nomotif: the dots as they were: tools/qa/motifs.js --selftest)
const SPIN = { 2: 1, 4: 1, 10: 1, 12: 0.6 }, BIGGER = { 2: 1.8, 4: 1.8 };   // (leaves, petals, chips and flakes tumble; a leaf or petal fills less of its point than a dot)
function themeParticle(q) {
  if (!motifNow || NOMOTIF || q.shape > 1.5 || q.size < 0.035 || q.size >= 0.3 || q.life < 0.3) return;   // (a big soft glow is light, a tiny brief speck no dot)
  const k = motifShape(motifNow, q.r, q.gg, q.b); if (k == null) return;
  q.shape = k; q.size *= BIGGER[k] || 1; if (q.size1 != null) q.size1 *= BIGGER[k] || 1;
  if (k === 2 || k === 4 || k === 10) { const m = (q.r + q.gg + q.b) / 3; q.r = m + (q.r - m) * 1.7; q.gg = m + (q.gg - m) * 1.7; q.b = m + (q.b - m) * 1.7; }   // (things, not light: a leaf's green deeper, a pale dot's colour would read white)
  if (SPIN[k]) { q.spin = (Math.random() < 0.5 ? -1 : 1) * rand(0.5, 1.4) * SPIN[k]; q.ph = rand(0, 1); q.flicker = 0; }
  else if (k === 8 || k === 9 || k === 11) q.shape += Math.random() * 0.999;   // (upright, each wavering its own way)
  if (k === 9 || k === 11) q.flicker = 0;
}
const PVS = `attribute vec4 aCol; attribute float aSize; attribute float aShape; uniform float uScale;
  varying vec4 vCol; varying float vShape;
  void main(){ vCol = aCol; vShape = aShape; vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`;
const PFS = `varying vec4 vCol; varying float vShape;
  void main(){ vec2 c = gl_PointCoord - 0.5; float d = length(c);
    vec3 rgb = vCol.rgb; float a;
    float kind = floor(vShape + 0.0005);   // the shape by its whole number: a turning one carries its angle in the fraction (4.0-4.999 a petal), never past it (test/particles.mjs)
    vec2 u = vec2(c.x, -c.y);   // (up the screen)
    if (kind > 11.5) {   // a snowflake: six arms, each with a pair of side branches, a small hexagon at the heart, turned by the fraction
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c;
      float ang = atan(q.y, q.x), k = floor(ang / 1.0472 + 0.5), aa = ang - k * 1.0472; vec2 f = length(q) * vec2(cos(aa), abs(sin(aa)));
      float arm = (1.0 - smoothstep(0.016, 0.034, f.y)) * (1.0 - smoothstep(0.4, 0.46, f.x));
      vec2 b0 = vec2(0.22, 0.0), b1 = vec2(0.32, 0.085), ba = b1 - b0, pa = f - b0; float hb = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
      float br = 1.0 - smoothstep(0.014, 0.03, length(pa - ba * hb));
      a = max(max(arm, br), 1.0 - smoothstep(0.06, 0.09, length(q)));
      rgb *= 0.85 + 0.35 * (1.0 - smoothstep(0.0, 0.3, length(q)));
    } else if (kind > 10.5) {   // a ghost wisp: a soft head trailing a thin tail that curls up and away (積屍氣's will-o'-the-wisp)
      float t = clamp((u.y + 0.32) / 0.78, 0.0, 1.0), sd = fract(vShape) * 6.2832;
      float off = 0.13 * sin(t * 5.5 + sd) * t, w = mix(0.17, 0.015, pow(t, 0.7));
      a = (1.0 - smoothstep(w * 0.35, w, abs(u.x - off))) * smoothstep(-0.34, -0.2, u.y) * (1.0 - smoothstep(0.42, 0.46, u.y)) * (1.0 - 0.55 * t);
      rgb = mix(rgb, vec3(1.0), (1.0 - smoothstep(0.0, 0.12, length(u - vec2(0.0, -0.18)))) * 0.5);
    } else if (kind > 9.5) {   // a rock chip: a broken stone of six faces of uneven depth, turned by the fraction, lit on one side
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c; float e = 0.0;
      for (int i = 0; i < 6; i++) { float an = float(i) * 1.0472 + 0.35 * sin(float(i) * 2.7 + r); e = max(e, dot(q, vec2(cos(an), sin(an))) / (0.26 + 0.1 * fract(sin(float(i) * 12.9 + r) * 43.7))); }
      a = 1.0 - smoothstep(0.88, 1.0, e); rgb *= 0.7 + 0.5 * smoothstep(-0.15, 0.15, q.x - q.y);
    } else if (kind > 8.5) {   // a water drop: round below, drawn up to a point, a bright fleck on its shoulder and its rim darker
      float y = u.y, bot = 1.0 - smoothstep(0.17, 0.2, length(u - vec2(0.0, -0.13)));
      float t = clamp((y + 0.13) / 0.55, 0.0, 1.0), w = 0.19 * pow(1.0 - t, 1.3);
      float top = (1.0 - smoothstep(w - 0.02, w + 0.005, abs(u.x))) * step(-0.13, y) * step(y, 0.42);
      a = max(bot, top); rgb *= 0.7 + 0.4 * smoothstep(0.2, 0.0, length(u - vec2(-0.03, -0.1)));
      rgb = mix(rgb, vec3(1.0), 1.0 - smoothstep(0.02, 0.05, length(u - vec2(-0.07, -0.06))));
    } else if (kind > 7.5) {   // a flame lick: a small fire, round at its root, wavering up to a torn tip, white-hot low in its heart
      float t = clamp((u.y + 0.34) / 0.8, 0.0, 1.0), sd = fract(vShape) * 6.2832;
      float x = u.x - 0.06 * sin(t * 7.0 + sd) * t, w = 0.23 * sin(3.1416 * pow(t, 0.55)) * (1.0 - 0.25 * t);
      a = (1.0 - smoothstep(w - 0.05, w + 0.01, abs(x))) * step(u.y, 0.46) * step(-0.34, u.y);
      a *= 1.0 - smoothstep(0.55, 0.95, t) * (0.5 + 0.5 * sin(t * 18.0 + sd * 3.0));   // the tip torn into tongues
      rgb = mix(rgb, vec3(1.0, 0.9, 0.55), 0.45 * (1.0 - smoothstep(0.0, w * 0.6 + 0.01, abs(x))) * (1.0 - smoothstep(0.15, 0.55, t)));
      rgb *= 1.0 - 0.35 * smoothstep(0.35, 0.9, t);   // (the tip cooler, redder)
    } else if (kind > 6.5) {   // an ice shard: a thin diamond turned by the shape's fraction, one face lit, a bright edge
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c;
      float e = abs(q.x) / 0.16 + abs(q.y) / 0.46; a = 1.0 - smoothstep(0.86, 1.0, e);
      rgb *= mix(0.8, 1.25, step(0.0, q.x)) + 0.35 * smoothstep(0.7, 0.95, e);
    } else if (kind > 5.5) {   // an ember: a white-hot core in a glow of its colour
      a = (1.0 - smoothstep(0.0, 0.5, d)) * 0.6 + (1.0 - smoothstep(0.1, 0.18, d)) * 0.4;
      rgb = mix(rgb, vec3(1.0, 0.95, 0.8), 1.0 - smoothstep(0.04, 0.14, d));
    } else if (kind > 4.5) {   // a glint: a four-point star turned by the shape's fraction, rays thinning to their tips
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c;
      float ra = (1.0 - smoothstep(0.0, 0.06 * (1.0 - abs(q.y) / 0.5), abs(q.x))) * (1.0 - smoothstep(0.3, 0.48, abs(q.y)));
      float rb = (1.0 - smoothstep(0.0, 0.06 * (1.0 - abs(q.x) / 0.5), abs(q.y))) * (1.0 - smoothstep(0.3, 0.48, abs(q.x)));
      a = max(max(ra, rb), 1.0 - smoothstep(0.05, 0.13, d));
    } else if (kind > 3.5) {   // a peach petal: rounded, narrow at its base, a little notch at its tip; it narrows and widens as it turns (tumbling)
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c;
      float t = clamp((q.y + 0.42) / 0.84, 0.0, 1.0), flip = 0.3 + 0.7 * abs(cos(r * 2.0));
      float w = 0.27 * flip * pow(t, 0.55) * sqrt(max(0.0, 1.0 - t * t));
      a = (1.0 - smoothstep(w - 0.025, w + 0.01, abs(q.x))) * step(abs(q.y), 0.42) * smoothstep(0.035, 0.07, length(q - vec2(0.0, 0.43)));
      rgb *= mix(vec3(0.93, 0.72, 0.8), vec3(1.06, 1.03, 1.04), smoothstep(0.0, 0.7, t)) * (0.85 + 0.25 * smoothstep(-0.2, 0.2, q.x * flip));
    } else if (kind > 2.5) {   // a grass blade: a thin curved sliver turned by the shape's fraction
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c; q.x -= 0.12 * (q.y + 0.46) * (q.y + 0.46);   // (bent)
      float w = 0.017; a = (1.0 - smoothstep(w - 0.01, w + 0.004, abs(q.x))) * (1.0 - smoothstep(0.42, 0.46, abs(q.y)));   // as thick at the tip as at the root (the user), rounded off at both ends
      rgb *= 0.8 + 0.45 * smoothstep(0.46, -0.3, q.y);
    } else if (kind > 1.5) {   // a leaf: a pointed oval turned by the shape's fraction, lit along one side
      float r = fract(vShape) * 6.2832; vec2 q = mat2(cos(r), -sin(r), sin(r), cos(r)) * c;
      float w = 0.17 * (1.0 - pow(abs(q.y) / 0.46, 2.0)); a = (1.0 - smoothstep(w - 0.03, w + 0.01, abs(q.x))) * step(abs(q.y), 0.46);
      rgb *= 0.78 + 0.5 * smoothstep(-0.15, 0.15, q.x) - 0.25 * (1.0 - smoothstep(0.0, 0.02, abs(q.x)));
    } else if (vShape > 0.5) {   // a spark: a crisp round dot (shapes: -1 a soft dot, 0 a glow, 1 a spark, 2 a leaf, 3 a blade, 4 a petal, 5 a glint, 6 an ember, 7 a shard, 8 a flame lick, 9 a water drop, 10 a rock chip, 11 a ghost wisp, 12 a snowflake; it was a square: specks of square pixels over the 3D, the user's report)
      a = 1.0 - smoothstep(0.3, 0.46, d);   // (its own colour: brightened in the middle, added light burnt it to white)
    } else a = (1.0 - smoothstep(0.0, 0.5, d)) * (vShape < -0.5 ? 1.0 : (0.35 + 0.65 * (1.0 - smoothstep(0.0, 0.22, d))));
    if (a < 0.01) discard; gl_FragColor = vec4(rgb, vCol.a * a); }`;
const blinkAt = p => { const t = ((p.age / p.blink + p.ph) % 1 + 1) % 1; return 0.04 + 0.96 * (t < 0.55 ? Math.sin(Math.PI * t / 0.55) ** 1.5 : 0); };
class Particles {
  constructor(scene, n, blending) {
    this.n = n; this.list = [];
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.size = new Float32Array(n); this.shape = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aCol', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aShape', new THREE.BufferAttribute(this.shape, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({ vertexShader: PVS, fragmentShader: PFS, uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5; scene.add(this.points);
  }
  add(p) {
    if (this.list.length >= this.n) this.list.shift();
    const q = Object.assign({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, age: 0, life: 1, size: 0.1, size1: null, r: 1, gg: 1, b: 1, a: 1, shape: 0, fadeIn: 0.08, wob: 0 }, p);
    themeParticle(q);
    if ((q.shape === 5 || q.shape === 7) && !q.spin) q.shape += Math.random() * 0.999;   // a glint or a shard: each turned its own way
    const grow = { 5: 2.2, 6: 1.3, 7: 1.5, 8: 1.7, 9: 1.5, 10: 1.3, 11: 1.9, 12: 1.9 }[Math.floor(q.shape)];   // (a glint's thin rays, a shard's sliver, an ember's halo: larger than a spark to read as one)
    if (grow) { q.size *= grow; if (q.size1 != null) q.size1 *= grow; }
    if (QA_PARTS()) window.__qa.parts.push([Math.floor(q.shape), +q.size.toFixed(3), +q.life.toFixed(2), +q.r.toFixed(2), +q.gg.toFixed(2), +q.b.toFixed(2), motifNow ? 1 : 0]);   // (tools/qa/motifs.js; the last: added through the themed handle, the spell's or level-up's own)
    this.list.push(q);
  }
  update(dt) {
    const L = this.list; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.age += dt; if (p.age >= p.life) continue;
      if (p.seek) { const k = Math.min(1, dt * p.seek.k); p.x += (p.seek.x - p.x) * k; p.y += (p.seek.y - p.y) * k; p.z += (p.seek.z - p.z) * k; }
      p.vy -= p.g * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.orb) { const dx = p.x - p.orb.x, dz = p.z - p.orb.z, a = p.orb.w * dt, c = Math.cos(a), s = Math.sin(a), pull = p.orb.pull ? Math.exp(-p.orb.pull * dt) : 1; p.x = p.orb.x + (dx * c - dz * s) * pull; p.z = p.orb.z + (dx * s + dz * c) * pull; }
      if (p.wob) { p.x += Math.sin(p.age * 3 + p.ph) * p.wob * dt; p.z += Math.cos(p.age * 2.3 + p.ph) * p.wob * dt; }
      if (p.floor && p.y < p.floor) {
        p.y = p.floor;
        if (p.settle && p.landed == null) {   // settle: it lies where it landed, as it lay, and fades over that many seconds
          p.landed = p.age; p.vx = p.vy = p.vz = p.g = p.wob = 0;
          if (p.spin) { p.shape = Math.floor(p.shape || 2) + (((p.ph || 0) + p.age * p.spin) % 1 + 1) % 1 * 0.999; p.spin = 0; }
        } else if (!p.settle) { p.vy *= -0.3; p.vx *= 0.6; p.vz *= 0.6; }
      }
      const k = p.age / p.life, gone = p.landed == null ? 1 : 1 - (p.age - p.landed) / p.settle;
      if (gone <= 0) continue;
      const fade = Math.min(1, p.age / p.fadeIn) * (1 - k * k) * gone;
      const j = w++;
      this.pos[j * 3] = p.x; this.pos[j * 3 + 1] = p.y; this.pos[j * 3 + 2] = p.z;
      // blink: a firefly's slow glow, alight for the first 55% of each period (rising and falling) and nearly dark the rest
      const flick = p.blink ? (p.lit = blinkAt(p)) : p.flicker ? 0.6 + 0.4 * Math.sin(p.age * 40 + p.ph) : 1;
      this.col[j * 4] = p.r * flick; this.col[j * 4 + 1] = p.gg * flick; this.col[j * 4 + 2] = p.b * flick; this.col[j * 4 + 3] = p.a * fade;
      this.size[j] = p.size1 == null ? p.size : p.size + (p.size1 - p.size) * k; this.shape[j] = p.spin ? Math.floor(p.shape || 2) + (((p.ph || 0) + p.age * p.spin) % 1 + 1) % 1 * 0.999 : p.shape;   // (spin: a leaf turning)
      L[w - 1] = p;
    }
    L.length = w;
    this.geo.setDrawRange(0, w);
    if (w === 0 && this.lastW === 0) return; this.lastW = w;
    for (const a of ['position', 'aCol', 'aSize', 'aShape']) { const at = this.geo.attributes[a]; at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, w) * at.itemSize); at.needsUpdate = true; }
  }
}

// ---------------------------------------------------------------- textures
function ctex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
function ringTexture() { return ctex(256, 256, (g, W) => { const gr = g.createRadialGradient(128, 128, 60, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.75, 'rgba(255,255,255,1)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); }); }
function beamTexture() { return ctex(64, 256, (g, W, H) => { const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(0.35, 'rgba(0,0,0,0)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = f; g.fillRect(0, 0, W, H); }); }

// ---------------------------------------------------------------- procedural flames, explosion puffs and smoke
// camera-facing quads shaded with scrolling fbm noise and a black-body colour ramp, so fire actually flickers and licks.
// mode 0: flame tongue (stays upright), 1: fireball puff (round, cools to embers), 2: smoke puff (normal blending)
export const NOISE = `float fh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float fn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(fh(i), fh(i + vec2(1, 0)), f.x), mix(fh(i + vec2(0, 1)), fh(i + vec2(1, 1)), f.x), f.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += fn(p) * a; p = p * 2.03 + 17.1; a *= 0.5; } return s; }
  vec3 ramp(float h){ vec3 c = mix(vec3(0.45, 0.04, 0.0), vec3(0.95, 0.2, 0.02), smoothstep(0.0, 0.3, h));
    c = mix(c, vec3(1.0, 0.42, 0.05), smoothstep(0.3, 0.6, h)); c = mix(c, vec3(1.0, 0.62, 0.15), smoothstep(0.6, 0.9, h));
    c = mix(c, vec3(1.0, 0.92, 0.62), smoothstep(0.92, 1.2, h)); return c * (0.45 + h * 0.8); }`;
const FLAME_VS = `attribute vec4 iPos; attribute vec4 iData; attribute vec3 iTint; varying vec2 vUv; varying vec4 vData; varying vec3 vTint;
  void main(){ vUv = uv; vData = iData; vTint = iTint;
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    bool upright = iData.w < 0.5 || iData.w > 2.5;   // (tongues and real fire stand up; puffs and smoke face the camera)
    vec3 up = upright ? vec3(0.0, 1.0, 0.0) : vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    float s = iPos.w, asp = iData.z;
    vec2 q = upright ? vec2(position.x, position.y + 0.5) : position.xy;   // tongues grow up from their base
    vec3 p = iPos.xyz + right * q.x * s + up * q.y * s * asp;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const FLAME_FS = `uniform float uT, uCover; varying vec2 vUv; varying vec4 vData; varying vec3 vTint;
  ${NOISE}
  void main(){
    float k = vData.x, seed = vData.y * 31.7, mode = vData.w;
    vec2 p = vUv * 2.0 - 1.0;
    vec3 col; float a;
    if (mode > 2.5) {
      // real fire (v.fire): the body of a flame shaped by turbulent noise rushing up, cut by a threshold rising with
      // height, so it burns solid low down and tears into licks and wisps (src/kit/fire.js, the same look); it flares
      // up and dies down over its life
      float y = clamp(vUv.y, 0.0, 1.0), x = vUv.x - 0.5;
      vec2 q = vec2(x * 1.5 + seed, y * 1.5 - uT * 1.5);
      vec2 w2 = vec2(fbm(q * 1.1), fbm(q * 1.1 + 4.3));
      float n = fbm(q * vec2(2.8, 2.0) + (w2 - 0.5) * 2.2); n = clamp((n - 0.5) * 2.6 + 0.5, 0.0, 1.0);
      float sway = (w2.x - 0.5) * 0.45 * y, wd = mix(0.48, 0.2, y) * (0.8 + 0.5 * w2.y);
      float env = 1.0 - smoothstep(wd * 0.35, wd, abs(x + sway));
      float h = env * (n * 1.5 - y * 1.05 + 0.22) * smoothstep(0.0, 0.26, y) * (1.0 - smoothstep(0.62, 0.97, y)) * min(1.0, k * 5.0) * (1.0 - k * k);
      a = smoothstep(0.04, 0.35, h);
      vec3 c = mix(vec3(0.35, 0.03, 0.0), vec3(0.9, 0.16, 0.01), smoothstep(0.0, 0.25, h * 1.15));
      c = mix(c, vec3(1.0, 0.45, 0.04), smoothstep(0.25, 0.55, h * 1.15)); c = mix(c, vec3(1.0, 0.75, 0.25), smoothstep(0.55, 0.8, h * 1.15));
      col = mix(c, vec3(1.0, 0.95, 0.75), smoothstep(0.85, 1.1, h * 1.15)) * vTint;
    } else if (mode < 0.5) {
      float y = clamp(vUv.y, 0.0, 1.0);
      float n = fbm(vec2(p.x * 1.4 + seed, y * 1.8 - uT * 2.6 - seed));
      float n2 = fbm(vec2(p.x * 3.2 - seed, y * 3.6 - uT * 4.8));
      float xw = p.x + (n - 0.5) * 1.1 * y + sin(y * 5.0 - uT * 7.0 + seed) * 0.1 * y;
      float w = mix(0.95, 0.02, pow(y, 0.9));
      float body = 1.0 - smoothstep(0.0, w, abs(xw));                 // soft across: hot in the middle
      float h = body * (1.05 - y * 0.8) * 1.2 - smoothstep(0.25, 1.0, y) * n2 * 0.55 + (n - 0.5) * 0.3;
      h *= smoothstep(0.0, 0.1, y) * 0.5 + 0.5;
      h *= min(1.0, k * 6.0) * (1.0 - k * k * 0.8);
      col = ramp(h) * vTint; a = smoothstep(0.12, 0.4, h) * 0.85;
    } else if (mode < 1.5) {
      float r = length(p);
      float n = fbm(p * 2.2 + seed + vec2(0.0, -uT * 0.9));
      float h = (1.0 - r * 1.15) + (n - 0.5) * 0.9 - k * 0.9;
      col = ramp(h * 0.8) * vTint; a = smoothstep(0.02, 0.25, h) * (1.0 - smoothstep(0.8, 1.0, r));
    } else {
      float r = length(p);
      float n = fbm(p * 1.8 + seed + vec2(uT * 0.15, -uT * 0.3));
      float d = (1.0 - r) + (n - 0.5) * 0.8;
      a = smoothstep(0.05, 0.45, d) * min(1.0, k * 5.0) * (1.0 - k) * 0.75;
      float lit = (1.0 - vUv.y) * max(0.0, 1.0 - k * 2.5);          // glowing from the fire below at first
      col = vTint * (0.55 + n * 0.5) + vec3(1.0, 0.45, 0.1) * lit * 0.6;
    }
    if (a < 0.01) discard;
    // premultiplied: the cooler outer flame partly covers what is behind it (keeps the colour saturated), the hot core adds light
    gl_FragColor = mode > 2.5 ? vec4(col * a, a * 0.92) : mode > 1.5 ? vec4(col, a) : vec4(col * a, a * uCover); }`;
class Flames {
  constructor(scene, n, smoke) {
    this.n = n; this.list = [];
    const base = new THREE.PlaneGeometry(1, 1), geo = this.geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index; geo.setAttribute('position', base.attributes.position); geo.setAttribute('uv', base.attributes.uv);
    this.aPos = new Float32Array(n * 4); this.aData = new Float32Array(n * 4); this.aTint = new Float32Array(n * 3);
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.aPos, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('iData', new THREE.InstancedBufferAttribute(this.aData, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('iTint', new THREE.InstancedBufferAttribute(this.aTint, 3).setUsage(THREE.DynamicDrawUsage));
    geo.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({ vertexShader: FLAME_VS, fragmentShader: FLAME_FS, uniforms: { uT: { value: 0 }, uCover: { value: 0.55 } }, transparent: true, depthWrite: false,
      blending: smoke ? THREE.NormalBlending : THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = smoke ? 4 : 5; scene.add(this.mesh);
  }
  add(o) { if (this.list.length >= this.n) this.list.shift(); this.list.push(Object.assign({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, age: 0, life: 1, size: 0.5, size1: null, asp: 1, mode: 0, tint: [1, 1, 1], seed: Math.random() }, o));
    const q = this.list[this.list.length - 1]; if (!q.tint) q.tint = [1, 1, 1];
    if (QA_PARTS()) window.__qa.parts.push(['flame' + q.mode, +q.size.toFixed(3), +q.life.toFixed(2)]); }   // (tools/qa/motifs.js)
  update(dt, t) {
    this.mat.uniforms.uT.value = t;
    const L = this.list; let w = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i]; p.age += dt; if (p.age >= p.life) continue;
      if (p.follow) { p.x = p.follow.x + (p.fx || 0); p.y = p.follow.y + (p.fy || 0); p.z = p.follow.z + (p.fz || 0); }
      p.vy -= p.g * dt; const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.orb) { const dx = p.x - p.orb.x, dz = p.z - p.orb.z, a = p.orb.w * dt, c = Math.cos(a), s = Math.sin(a); p.x = p.orb.x + dx * c - dz * s; p.z = p.orb.z + dx * s + dz * c; }
      const k = p.age / p.life, j = w++;
      this.aPos[j * 4] = p.x; this.aPos[j * 4 + 1] = p.y; this.aPos[j * 4 + 2] = p.z; this.aPos[j * 4 + 3] = p.size1 == null ? p.size : p.size + (p.size1 - p.size) * Math.sqrt(k);
      this.aData[j * 4] = k; this.aData[j * 4 + 1] = p.seed; this.aData[j * 4 + 2] = p.asp; this.aData[j * 4 + 3] = p.mode;
      this.aTint[j * 3] = p.tint[0]; this.aTint[j * 3 + 1] = p.tint[1]; this.aTint[j * 3 + 2] = p.tint[2];
      L[w - 1] = p;
    }
    L.length = w; this.geo.instanceCount = w;
    if (w === 0 && this.lastW === 0) return; this.lastW = w;
    for (const a of ['iPos', 'iData', 'iTint']) { const at = this.geo.attributes[a]; at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, w) * at.itemSize); at.needsUpdate = true; }
  }
}
// burning sphere: layered noise shell with a white-hot core and a bright rim
const BALL_FS = `uniform float uT, uHeat, uRag; uniform vec3 uTint; varying vec3 vN, vV, vP;
  ${NOISE}
  void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
    vec3 q = normalize(vP);
    vec2 w = vec2(fbm(q.xy * 1.6 + vec2(uT * 0.4, -uT * 0.9)), fbm(q.zx * 1.6 + vec2(5.2, 1.3) - uT * 0.6));
    // domain-warped noise on three planes (no seams at the poles): rolling, boiling plasma
    float n = (fbm(q.xy * 2.2 + w * 1.5 + vec2(0.0, -uT * 1.4)) + fbm(q.yz * 2.2 + w.yx * 1.5 - uT * 0.9) + fbm(q.zx * 2.2 - w * 1.5 + uT * 0.7)) / 3.0;
    n = (n - 0.5) * 1.7 + 0.5;
    float core = 1.0 - f;
    float h = core * 0.4 + (n - 0.5) * 2.0 + 0.32;
    vec3 c = ramp(h * uHeat) * uTint + vec3(1.0, 0.45, 0.08) * pow(f, 2.5) * 0.9 * uHeat;   // hot rim
    float a = smoothstep(0.05, 0.35, h + f * 0.4) * (1.0 - smoothstep(0.85, 1.0, f) * 0.8);
    if (uRag > 0.0) a *= mix(1.0, smoothstep(0.35, 0.75, n + (1.0 - f) * 0.7 - max(0.0, normalize(vP).y) * 0.25), uRag);   // (thinner toward the top: the tongues fade out into wisps)   // (the rim torn into wisps)
    gl_FragColor = vec4(c * a, a * 0.8); }`;
// (uRag, 0-1: a ragged ball of flame, not a sphere: the surface heaving in lumps that boil up it, tongues of flame licking
// up off the top, the rim torn into wisps; 0, a smooth sphere as before)
const BALL_VS = `uniform float uT, uRag; varying vec3 vN, vV, vP; ${NOISE}
  void main(){ vP = position; vN = normalize(normalMatrix * normal); vec3 p = position;
    if (uRag > 0.0) { vec3 q = normalize(position); float r = length(position);
      float lump = fbm(q.xy * 2.4 + vec2(0.0, -uT * 1.8)) + fbm(q.zx * 2.4 + vec2(3.1, uT * 1.3)) - 1.0;
      float tongue = pow(fn(vec2(atan(q.z, q.x) * 3.0 + uT * 0.7, uT * 2.6 - q.y * 1.5)), 3.5) * smoothstep(-0.2, 0.9, q.y);
      p += normal * lump * 0.4 * r * uRag; p.y += tongue * 1.8 * r * uRag; }
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`;
// ribbon trail: a camera-facing strip through the last N positions of a moving point, bright core fading to the tail
class Ribbon {
  constructor(vfx, o) {
    this.v = vfx; this.o = Object.assign({ n: 24, width: 0.12, col: [1, 1, 1], fade: 0.25, taper: 1, gain: 1.8, white: 1.2, additive: true }, o); this.pts = []; this.dead = false; this.fadeK = 1;
    const N = this.o.n, g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 2 * 3); this.uvs = new Float32Array(N * 2 * 2);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: this.o.additive ? THREE.AdditiveBlending : THREE.NormalBlending, side: THREE.DoubleSide, toneMapped: false,   // (additive: light added, white on a bright ground; else the colour laid over it)
      uniforms: { uCol: { value: new THREE.Color(...this.o.col) }, uA: { value: 1 }, uGain: { value: this.o.gain }, uWhite: { value: this.o.white }, uSolid: { value: this.o.additive ? 0 : 1 } },   // (gain, white: how far the core burns past the colour to white)
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA, uGain, uWhite, uSolid; varying vec2 vUv;
        void main(){ vec2 uv = clamp(vUv, 0.0, 1.0);   // MSAA can extrapolate varyings past the strip: keep pow() bases >= 0
          float across = 1.0 - abs(uv.y * 2.0 - 1.0); float core = across * across * across; float along = pow(1.0 - uv.x, 1.6);
          vec3 c = uCol * (0.8 + core * uGain) + vec3(core * along * uWhite); gl_FragColor = vec4(c, mix(across, min(1.0, across * 2.2), uSolid) * along * uA); }` });   // (laid over: solid across most of its width)
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    vfx.timed(this.mesh, 1e9, (k, dt) => this.tick(dt));
  }
  push(p) {
    if (this.dead) return;
    // QA (window.__qa: tools/qa/spells.js): a jump, one step far longer than the steps either side of it, draws a straight
    // line across the effect [颶風矢's streaks, wrapping from the cyclone's top to its foot in one ribbon: 2026-11-19]
    if (window.__qa && this.pts.length) { const s = p.distanceTo(this.pts[0]), q = this.steps || (this.steps = []); q.push(s); if (q.length > 3) q.shift();
      if (q.length === 3 && q[1] > 1.5 && q[1] > 6 * Math.max(q[0], q[2])) (window.__qa.ribbonJumps || (window.__qa.ribbonJumps = [])).push(+q[1].toFixed(2)); }
    this.pts.unshift(p.clone()); if (this.pts.length > this.o.n) this.pts.pop();
  }
  end() { this.dead = true; }
  tick(dt) {
    const it = this.v.items.find(i => i.mesh === this.mesh);
    if (this.dead) { this.fadeK -= dt / this.o.fade; if (this.pts.length > 2) this.pts.pop(); if (this.fadeK <= 0 && it) it.life = 0; }
    this.mat.uniforms.uA.value = Math.max(0, this.fadeK);
    const P = this.pts, n = P.length, cam = this.v.world.camera.position, tmp = new THREE.Vector3(), side = new THREE.Vector3(), view = new THREE.Vector3();
    if (n < 2) { this.geo.setDrawRange(0, 0); return; }
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      tmp.subVectors(a, b); view.subVectors(cam, P[i]); side.crossVectors(tmp, view).normalize();
      const w = this.o.width * (1 - (i / (n - 1)) * this.o.taper * 0.85);
      this.pos.set([P[i].x + side.x * w, P[i].y + side.y * w, P[i].z + side.z * w, P[i].x - side.x * w, P[i].y - side.y * w, P[i].z - side.z * w], i * 6);
      this.uvs.set([i / (n - 1), 0, i / (n - 1), 1], i * 4);
    }
    this.geo.setDrawRange(0, (n - 1) * 6); this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- the engine
export class VFX {
  constructor(world) {
    this.world = world; const S = this.scene = world.scene;
    // the themed handle: every call through it adds under this.motif (a spell's or a level-up's, battle.js; see SHAPE)
    // (themed: the motif of the moment, for src/levelup.js and src/casts.js; themedWith(m): one held, a spell's ctx.vfx,
    // so what the spell leaves running after its cast keeps its shapes)
    this.motif = null;
    const handle = m => new Proxy(this, { get: (t, k) => { const v = t[k]; if (typeof v !== 'function') return v;
      return (...a) => { const prev = motifNow; motifNow = m === undefined ? t.motif : m; try { return v.apply(t, a); } finally { motifNow = prev; } }; },
      set: (t, k, v) => { t[k] = v; return true; } });
    this.themed = handle(undefined); this.themedWith = m => handle(m || null);
    this.add = new Particles(S, 9000, THREE.AdditiveBlending);
    this.soft = new Particles(S, 4000, THREE.NormalBlending);
    this.flames = new Flames(S, 2500, false); this.smokes = new Flames(S, 700, true);
    // their twins on the front layer (world.front: a level-up's or a fall's particles over the scenery), sharing their
    // materials; a particle goes to a twin when it starts near an open front (sys)
    const twin = (o, t) => { const m = t.points || t.mesh; m.material.dispose(); m.material = t.mat = o.mat; m.layers.set(FRONT_LAYER); return t; };
    this.fr = { add: twin(this.add, new Particles(S, 3000, THREE.AdditiveBlending)), soft: twin(this.soft, new Particles(S, 1500, THREE.NormalBlending)),
      flames: twin(this.flames, new Flames(S, 1000, false)), smokes: twin(this.smokes, new Flames(S, 300, true)) };
    world.frontBusy = () => this.fr.add.list.length + this.fr.soft.list.length + this.fr.flames.list.length + this.fr.smokes.list.length > 0;
    this.items = [];                 // timed meshes: { mesh, t, life, update(k, dt) }
    this.ringTex = ringTexture(); this.beamTex = beamTexture();
    this.glowTex = ctex(128, 128, (g, W) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, W); });
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 1.6); l.position.set(0, -50, 0); l.userData.pool = true; S.add(l); this.lights.push({ l, t: 0, life: 0, base: 0 }); }   // (pool: never one of the set's lamps, World.trimLamps)
    this.screen = { shake: 0, shakeT: 0, panShakeT: 0, flash: 0, flashCol: new THREE.Color(1, 1, 1), chroma: 0, dark: 0, darkTarget: 0, darkCol: new THREE.Color(1, 1, 1), bars: 0, barsTarget: 0, heat: 0, heatTarget: 0 };
    this.hitstop = 0; this.timeScale = 1;
  }
  // ---- primitives
  sys(k, x, z) { return this.world.fronts && this.world.fronts.length && this.world.inFront(x, z) ? this.fr[k] : this[k]; }
  spark(x, y, z, o) { this.sys('add', x, z).add(Object.assign({ x, y, z }, o)); }
  smoke(x, y, z, o) { this.sys('soft', x, z).add(Object.assign({ x, y, z }, o)); }
  burst(p, o) {
    o = Object.assign({ n: 30, speed: 4, col: [1, 0.8, 0.5], size: 0.08, life: 0.7, g: 6, up: 0.4, shape: 1, spread: 1 }, o);
    for (let i = 0; i < o.n; i++) {
      const a = rand(0, Math.PI * 2), e = rand(-0.2, 1) * o.spread, v = o.speed * rand(0.35, 1);
      const c = o.cols ? o.cols[(Math.random() * o.cols.length) | 0] : o.col;
      this.spark(p.x, p.y, p.z, { vx: Math.cos(a) * v * Math.cos(e), vy: Math.sin(e) * v + o.up * o.speed, vz: Math.sin(a) * v * Math.cos(e), g: o.g, drag: 1.5, life: rand(0.5, 1) * o.life,
        size: o.size * rand(0.7, 1.3), r: c[0], gg: c[1], b: c[2], shape: o.shape, floor: effectH(p.x, p.z) + 0.02, ph: rand(0, 9), flicker: o.flicker });
    }
  }
  // a flame: real fire, as realFire (a tongue, mode 0, read as a little cone or triangle however it was drawn [the user's
  // report, 2026-11-21: 哪吒's landing, a ring of triangles]; mode 0 stays for a caller that asks for it by name)
  flame(x, y, z, o) { this.sys('flames', x, z).add(Object.assign({ x, y, z, mode: 3 }, o)); }
  realFire(x, y, z, o) { this.sys('flames', x, z).add(Object.assign({ x, y, z, mode: 3 }, o)); }   // real fire: noise-shaped flame bodies (not tongues), mode 3
  puff(x, y, z, o) { this.sys('flames', x, z).add(Object.assign({ x, y, z, mode: 1 }, o)); }
  smokePuff(x, y, z, o) { this.sys('smokes', x, z).add(Object.assign({ x, y, z, mode: 2, tint: [0.16, 0.13, 0.12] }, o)); }
  ribbon(o) { return new Ribbon(this, o); }
  fireball(radius, o) {
    o = o || {};
    const mat = new THREE.ShaderMaterial({ vertexShader: BALL_VS, fragmentShader: BALL_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
      uniforms: { uT: { value: 0 }, uHeat: { value: o.heat || 1.1 }, uRag: { value: o.ragged || 0 }, uTint: { value: new THREE.Color(...(o.tint || [1, 1, 1])) } } });
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 4), mat); m.renderOrder = 5; m.userData.mat = mat; return m;
  }
  // explosion: a cluster of fire puffs expanding and cooling, then smoke rolling up
  explode(p, size, o) {
    o = o || {}; const n = o.n || 18, tint = o.tint || [1, 1, 1];
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), e = rand(-0.1, 1.2), s = size * rand(1.5, 3.2);
      this.puff(p.x, p.y, p.z, { vx: Math.cos(a) * Math.cos(e) * s, vy: Math.sin(e) * s * 0.8 + size * 0.6, vz: Math.sin(a) * Math.cos(e) * s, drag: 3.2, life: rand(0.45, 0.85), size: size * rand(0.5, 0.9), size1: size * rand(1.4, 2.2), tint });
    }
    if (o.smoke !== false) for (let i = 0; i < n * 0.6; i++) {
      const a = rand(0, 6.28), s = size * rand(0.6, 1.6);
      this.smokePuff(p.x + rand(-0.2, 0.2) * size, p.y + size * 0.3, p.z + rand(-0.2, 0.2) * size, { vx: Math.cos(a) * s, vy: rand(0.6, 1.4) * size, vz: Math.sin(a) * s, drag: 1.4, life: rand(1.6, 2.8), size: size * 0.8, size1: size * rand(2.2, 3.2), tint: o.smokeTint || [0.14, 0.12, 0.11] });
    }
  }
  timed(mesh, life, update, onEnd) { this.scene.add(mesh); this.items.push({ mesh, t: 0, life, update, onEnd }); return mesh; }
  // soft additive glow lying on the ground (scorch, frost, holy light), fading in and out
  decal(p, col, r, life, o) {
    o = o || {};
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: this.glowTex, color: new THREE.Color(...col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, effectH(p.x, p.z) + 0.03, p.z); m.renderOrder = 3;
    return this.timed(m, life, k => { m.material.opacity = Math.min(1, k * life / (o.in || 0.25)) * Math.min(1, (1 - k) * life / (o.out || 0.5)) * (o.intensity || 1) * (o.flicker ? 0.8 + 0.2 * Math.random() : 1); });
  }
  ring(p, col, r1, life, o) {
    o = o || {};
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: this.ringTex, color: new THREE.Color(...col), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(p.x, (o.y != null ? o.y : effectH(p.x, p.z) + 0.05), p.z); m.renderOrder = 4;
    if (o.vertical) { m.rotation.set(0, o.yaw || 0, 0); }
    return this.timed(m, life, k => { const s = 0.05 + r1 * (1 - Math.pow(1 - k, 3)); m.scale.set(s, s, s); m.material.opacity = (1 - k) * (o.intensity || 2); });
  }
  pillar(p, col, radius, height, life, o) {
    o = o || {};
    const geo = new THREE.CylinderGeometry(radius, radius * (o.taper || 1), height, 32, 1, true); geo.translate(0, height / 2, 0);
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      uniforms: { uCol: { value: new THREE.Color(...col) }, uT: { value: 0 }, uA: { value: 0 } },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 uCol; uniform float uT, uA; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9,78.2))) * 43758.5); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ float s = n(vec2(vUv.x * 18.0, vUv.y * 4.0 - uT * 3.0)) * 0.6 + n(vec2(vUv.x * 40.0, vUv.y * 9.0 - uT * 6.0)) * 0.4;
          float a = (0.35 + s) * (1.0 - vUv.y) * smoothstep(0.0, 0.08, vUv.y) * uA; gl_FragColor = vec4(uCol * (1.0 + s), a); }`,
    });
    const m = new THREE.Mesh(geo, mat); m.position.set(p.x, effectH(p.x, p.z), p.z); m.renderOrder = 4;
    return this.timed(m, life, (k, dt) => { mat.uniforms.uT.value += dt; mat.uniforms.uA.value = Math.min(1, k * life / 0.2) * Math.min(1, (1 - k) * life / 0.35) * (o.intensity || 1.4); const s = o.grow ? 0.3 + 0.7 * Math.min(1, k * 3) : 1; m.scale.set(s, 1, s); });
  }
  bolt(from, to, col, life, o) {
    o = o || {};
    // jagged ribbon (two crossed strips so it reads from any camera yaw) regenerated a few times while it lives
    const segs = 22, mk = () => {
      const pts = [from.clone()];
      for (let i = 1; i < segs; i++) { const t = i / segs, p = from.clone().lerp(to, t); const j = (1 - Math.abs(t - 0.5) * 2) * (o.jag || 0.9); p.x += rand(-j, j) * 0.6; p.z += rand(-j, j) * 0.6; pts.push(p); }
      pts.push(to.clone()); return pts;
    };
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...col).multiplyScalar(3), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const group = new THREE.Group();
    const build = () => {
      group.clear(); const pts = mk();
      for (const axis of [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]) {
        const pos = []; const w = o.width || 0.09;
        for (const p of pts) { pos.push(p.x - axis.x * w, p.y, p.z - axis.z * w, p.x + axis.x * w, p.y, p.z + axis.z * w); }
        const idx = []; for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
        group.add(new THREE.Mesh(g, mat));
      }
      // forks
      for (let f = 0; f < 3; f++) {
        const s = pts[(rand(4, segs - 4)) | 0], e = s.clone().add(new THREE.Vector3(rand(-1, 1), rand(-1.4, -0.4), rand(-1, 1)));
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([s.x - 0.03, s.y, s.z, s.x + 0.03, s.y, s.z, e.x, e.y, e.z], 3));
        group.add(new THREE.Mesh(g, mat));
      }
    };
    build(); group.renderOrder = 6;
    let acc = 0;
    return this.timed(group, life, (k, dt) => { acc += dt; if (acc > 0.05) { acc = 0; build(); } mat.opacity = (1 - k) * 1.2 * (0.6 + 0.4 * Math.random()); });
  }
  light(p, col, intensity, life, dist) {
    const free = this.lights.filter(x => !x.held); if (!free.length) return;
    const L = free.reduce((a, b) => (a.t / (a.life || 1) > b.t / (b.life || 1) ? a : b));
    const s = free.find(x => x.life === 0 || x.t >= x.life) || L;
    s.l.position.copy(p); s.l.color.setRGB(...col); s.l.distance = dist || 10; s.t = 0; s.life = life; s.base = intensity * 0.55;   // effect lights stay a tint: bloom carries the glow
  }
  // one of the pool's lights held by an effect that moves (a fire bird), driven by it each frame till released. Never a
  // light of its own: a light added to the scene makes three.js build every lit material's program again (火鳳凰 froze
  // 0.63 s as the phoenix rose and 0.47 s at its first dive [the user's report, 2026-11-18]; tools/qa/spells.js frames).
  // With every light held, a stand-in that lights nothing.
  holdLight() {
    const s = this.lights.find(x => !x.held && (x.life === 0 || x.t >= x.life)) || this.lights.find(x => !x.held);
    if (!s) return { set() {}, release() {} };
    s.held = true; s.life = 0; s.l.intensity = 0;
    return { set: (p, col, intensity, dist) => { s.l.position.copy(p); if (col) s.l.color.setRGB(...col); s.l.intensity = intensity; s.l.distance = dist || 10; },
      release: () => { s.held = false; s.l.intensity = 0; s.l.position.set(0, -50, 0); } };
  }
  rain(center, life, o) {
    o = o || {}; const N = o.n || 500, pos = new Float32Array(N * 6), seed = [];
    for (let i = 0; i < N; i++) seed.push([rand(-10, 10), rand(0, 9), rand(-8, 8), rand(0.8, 1.2)]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(...(o.col || [0.55, 0.7, 1])), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    m.frustumCulled = false; m.renderOrder = 6;
    return this.timed(m, life, (k, dt, t) => {
      m.material.opacity = Math.min(1, t * 3) * Math.min(1, (life - t) * 2) * 0.55;
      for (let i = 0; i < N; i++) { const s0 = seed[i], y = 9 - ((s0[1] + t * 16 * s0[3]) % 9); const x = center.x + s0[0] + (9 - y) * -0.12, z = center.z + s0[2];
        pos.set([x, center.y + y, z, x + 0.06, center.y + y + 0.55, z], i * 6); }
      g.attributes.position.needsUpdate = true;
    });
  }
  // ---- screen
  shake(a, t, pan = false) {
    const duration = t || 0.25;
    this.screen.shake = Math.max(this.screen.shake, a);
    this.screen.shakeT = Math.max(this.screen.shakeT, duration);
    if (pan) this.screen.panShakeT = Math.max(this.screen.panShakeT, duration);
  }
  flash(col, a) { this.screen.flash = Math.max(this.screen.flash, a); this.screen.flashCol.setRGB(...col); }
  impact(p, col, power) {
    power = power || 1;
    this.ring(p, col, 2.6 * power, 0.55);
    this.burst(p.clone().setY(p.y + 0.4), { n: 36 * power, speed: 5 * power, col: [1, 1, 1], cols: [[1, 1, 1], col, col], size: 0.07, life: 0.8, shape: 1 });
    this.burst(p.clone().setY(p.y + 0.4), { n: 6, speed: 2, col, size: 0.35, life: 0.3, g: 0, shape: 0, up: 0.1 });
    this.light(p.clone().setY(p.y + 1), col, 9 * power, 0.35, 6);
    this.shake(0.12 * power, 0.28); this.hitstop = Math.max(this.hitstop, 0.06 + 0.05 * power); this.screen.chroma = Math.max(this.screen.chroma, 0.22 * power);
    this.flash(col, 0.04 * power);
  }
  // ---- per frame
  update(dt, t) {
    this.add.update(dt); this.soft.update(dt); this.flames.update(dt, t); this.smokes.update(dt, t);
    const F = this.fr; F.add.update(dt); F.soft.update(dt); F.flames.update(dt, t); F.smokes.update(dt, t);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i]; it.t += dt; let k = Math.min(1, it.t / it.life);
      // an effect that throws ends there, and the error is reported off the frame loop: one broken effect must never stop
      // the game's clock (the user's report: a bug in 火鳳凰's frame update froze the whole battle, its cast never ending)
      try { it.update && it.update(k, dt, it.t); } catch (e) { k = 1; setTimeout(() => { throw e; }); }
      if (k >= 1) { this.scene.remove(it.mesh); it.mesh.traverse(o => { if (o.geometry) o.geometry.dispose(); }); this.items.splice(i, 1); try { it.onEnd && it.onEnd(); } catch (e) { setTimeout(() => { throw e; }); } }
    }
    for (const s of this.lights) { if (s.held || s.life <= 0) continue; s.t += dt; const k = s.t / s.life; s.l.intensity = k >= 1 ? 0 : s.base * (1 - k) * (1 - k); if (k >= 1) s.life = 0; }
    const sc = this.screen;
    sc.flash *= Math.exp(-dt * 7); sc.chroma *= Math.exp(-dt * 5); sc.shakeT = Math.max(0, sc.shakeT - dt); if (!sc.shakeT) sc.shake = 0;
    sc.panShakeT = Math.max(0, sc.panShakeT - dt);
    sc.dark += (sc.darkTarget - sc.dark) * (1 - Math.exp(-dt * 3)); sc.bars += (sc.barsTarget - sc.bars) * (1 - Math.exp(-dt * 4)); sc.heat += (sc.heatTarget - sc.heat) * (1 - Math.exp(-dt * 4));
    const gr = this.world.grade.uniforms;
    gr.uFlash.value = sc.flash; gr.uFlashCol.value.copy(sc.flashCol); gr.uChroma.value = sc.chroma; gr.uDark.value = sc.dark; gr.uDarkCol.value.copy(sc.darkCol); gr.uBars.value = sc.bars; gr.uHeat.value = sc.heat;
  }
}
