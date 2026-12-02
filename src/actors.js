// Characters: the original pixel sprites as lit billboards standing in the 3D world (HD-2D style).
import * as THREE from 'three';
import { groundH } from './world.js';
import { AUTHORED_SPRITES, isLegacy, LEGACY, ONE_POSE } from './sprites.js';
import { loadOfficerSheets } from './extra-content.js';
import { steppers } from './kit/terrain.js';

const AD = globalThis.ANIM_DATA;
const TMP = new THREE.Vector3();
const HD = 4;                 // HD sheets are 4x the 32px originals
const FACE = { down: [0, 1, 0, 2], up: [3, 4, 3, 5], left: [6, 7, 6, 8] };
const ATK_DIR = { down: 0, up: 1, left: 2, right: 2 };

function load(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(src)); i.src = src; }); }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// remove the black ground shadow baked into the bottom of each 32px frame (the 3D scene casts real ones);
// the mask is computed on the SD frame and applied to the 4x HD art
function stripShadow(sdImg, hdImg, rows) {
  const W = sdImg.width, H = sdImg.height, s = canvas(W, H), sg = s.getContext('2d'); sg.drawImage(sdImg, 0, 0);
  const sd = sg.getImageData(0, 0, W, H).data;
  const out = canvas(hdImg.width, hdImg.height), og = out.getContext('2d'); og.drawImage(hdImg, 0, 0);
  const od = og.getImageData(0, 0, out.width, out.height);
  const op = (x, y) => x >= 0 && y >= 0 && x < W && y < H && sd[(y * W + x) * 4 + 3] > 0;
  const dark = (x, y) => { const i = (y * W + x) * 4; return sd[i] + sd[i + 1] + sd[i + 2] < 40; };
  const colored = (x, y) => op(x, y) && !dark(x, y);
  for (let y = 0; y < H; y++) {
    const fy = y % 32; if (fy < 25 || (rows && !rows.includes(Math.floor(y / 32)))) continue;
    for (let x = 0; x < W; x++) {
      if (!op(x, y) || !dark(x, y)) continue;
      if (colored(x - 1, y) || colored(x + 1, y) || colored(x, y - 1)) continue;
      for (let yy = 0; yy < HD; yy++) for (let xx = 0; xx < HD; xx++) od.data[((y * HD + yy) * out.width + x * HD + xx) * 4 + 3] = 0;
    }
  }
  og.putImageData(od, 0, 0); return out;
}
function upscale(img, k) { const c = canvas(img.width * k, img.height * k), g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, c.width, c.height); return c; }
// one upload a sheet: each unit takes its own texture (its frame is its own offset) on the sheet's one source; a new
// CanvasTexture made a source of its own, and every unit of a kind uploaded the kind's sheets again (11-56 MB over a
// battle: tools/qa/memory.js)
const SOURCES = new WeakMap();
// A sample of a hero repainted for the remade scenes (the user's ask, 2026-11-15: 林雲; tools/hd/repaint.js writes
// assets/remade/): the same frames in the same cells at 8x (256 px a frame), smooth edges and retuned colours, shown with #...&repaint. Its
// sheets come with the baked shadow already gone and are filtered smoothly (SMOOTH), not as crisp pixels.
const REMADE = new Set(typeof location !== 'undefined' && /[#&]repaint\b/.test(location.hash) ? ['p0'] : []), SMOOTH = new WeakSet();
const BIAS = -1;
const smooth = img => { const c = canvas(img.width, img.height); c.getContext('2d').drawImage(img, 0, 0); SMOOTH.add(c); return c; };
export function tex(c) { const t = new THREE.CanvasTexture(c); if (SOURCES.has(c)) t.source = SOURCES.get(c); else SOURCES.set(c, t.source); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = SMOOTH.has(c) ? THREE.LinearFilter : THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; }

export class SpriteBank {
  async load(names) {
    this.sheets = this.sheets || {};   // kept across battles: only new sprites load
    await Promise.all(names.filter(n => !this.sheets[n]).map(async n => {
      if (Object.hasOwn(AUTHORED_SPRITES, n)) {
        const [{ officerSheets }, image] = await Promise.all([loadOfficerSheets(), load(AUTHORED_SPRITES[n].url)]);
        this.sheets[n] = officerSheets(n, image); return;
      }
      if (!isLegacy(n)) {             // the generated 32px sheet (tools/rom/export.py) and its xBR 4x (tools/hd/upscale.js)
        const sd = await load('assets/units/' + n + '.png');
        let hd; try { hd = await load('assets/units/hd/' + n + '.png'); } catch (e) { hd = upscale(sd, HD); }
        const e = { walk: stripShadow(sd, hd), acts: {} };
        // its action frames for each attack type it is seen with (tools/rom/actions.py: attack, hurt, guard, cast);
        // none for a sheet of one pose, whose action blobs are other sprites' tiles (src/sprites.js ONE_POSE)
        for (const t of ONE_POSE.has(n) ? [] : ((globalThis.ACTIONS || {}).sheets || {})[n] || []) {
          const f = n + '-' + t + '.png', asd = await load('assets/units/act/' + f);
          let ahd; try { ahd = await load('assets/units/act/hd/' + f); } catch (err) { ahd = upscale(asd, HD); }
          const act = stripShadow(asd, ahd, [0, 2, 3]); e.acts[t] = { act, atk: this.attackComposite(act, t, true) };
        }
        this.sheets[n] = e; return;
      }
      if (REMADE.has(n)) {
        const [walk, flash, act] = await Promise.all(['spr', 'sprf', 'act'].map(k => load('assets/remade/' + k + '_' + n + '.png')));
        const e = { walk: smooth(walk), flash: smooth(flash), act: smooth(act) };
        e.atk = this.attackComposite(e.act, AD.act[n].type); SMOOTH.add(e.atk); this.sheets[n] = e; return;
      }
      const [walk, walkSD] = await Promise.all([load('assets/spr_' + n + '.png'), load('assets/sd/spr_' + n + '.png')]);
      const e = { walk: stripShadow(walkSD, walk) };
      try { const [f, fs] = await Promise.all([load('assets/sprf_' + n + '.png'), load('assets/sd/sprf_' + n + '.png')]); e.flash = stripShadow(fs, f); } catch (err) { /* no flash sheet */ }
      if (AD && AD.act[n]) {
        const [act, actSD] = await Promise.all([load('assets/act_' + n + '.png'), load('assets/sd/act_' + n + '.png')]);
        e.act = stripShadow(actSD, act, [0, 2, 3]);
        e.atk = this.attackComposite(e.act, AD.act[n].type);
      } else {   // a legacy sheet the 磻溪 build gave no actions (姜子牙): the generated ones of its graphic
        const g = Object.keys(LEGACY).find(k => LEGACY[k] === n), gn = g && (+g).toString(16).padStart(6, '0');
        e.acts = {};
        for (const t of ((globalThis.ACTIONS || {}).sheets || {})[gn] || []) {
          const f = gn + '-' + t + '.png', asd = await load('assets/units/act/' + f);
          let ahd; try { ahd = await load('assets/units/act/hd/' + f); } catch (err) { ahd = upscale(asd, HD); }
          const act = stripShadow(asd, ahd, [0, 2, 3]); e.acts[t] = { act, atk: this.attackComposite(act, t, true) };
        }
      }
      this.sheets[n] = e;
    }));
  }
  // join each attack frame with its weapon piece, as placed by the ROM table at 0xE714, into 64px cells
  // (raw: the piece is stored as its 2x4 tiles in the VDP's column order, tools/rom/actions.py; a 4x2 piece is re-tiled)
  attackComposite(act, typ, raw) {
    const HD = act.width / 288;   // (the sheet's own scale: 4, or a repainted sheet's 8)
    const recs = AD.attack.records[typ], c = canvas(9 * 64 * HD, 64 * HD), g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    for (let di = 0; di < 3; di++) for (let k = 0; k < 3; k++) {
      const col = di * 3 + k, ox = col * 64 * HD + 16 * HD, oy = 16 * HD;
      g.drawImage(act, col * 32 * HD, 0, 32 * HD, 32 * HD, ox, oy, 32 * HD, 32 * HD);
      if (typ !== 2) {
        const [w, h] = typ === 1 && di < 2 ? [32, 16] : [16, 32], r = recs[di];
        if (raw && w === 32) for (let i = 0; i < 8; i++) {   // tile i: at (i >> 2, i & 3) in the 2x4 store, (i >> 1, i & 1) in the 4x2 piece
          const T = 8 * HD; g.drawImage(act, col * 32 * HD + (i >> 2) * T, 32 * HD + (i & 3) * T, T, T, ox + r.ex * HD + (i >> 1) * T, oy + r.ey * HD + (i & 1) * T, T, T);
        }
        else g.drawImage(act, col * 32 * HD, 32 * HD, w * HD, h * HD, ox + r.ex * HD, oy + r.ey * HD, w * HD, h * HD);
      }
    }
    return c;
  }
  // a small canvas portrait (first walk frame) for UI
  portrait(n, scale) {
    const e = this.sheets[n], c = canvas(32 * scale, 32 * scale), g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const fw = e.walk.width / 9; g.imageSmoothingEnabled = SMOOTH.has(e.walk); g.drawImage(e.walk, 0, 0, fw, fw, 0, 0, 32 * scale, 32 * scale); return c;
  }
  // the same, marking time facing down as on the map (the walk cycle's down frames, 165 ms each); stops when the canvas
  // leaves the page. still: standing, not marking time (a hero not chosen on the 出戰人選 page)
  walker(n, scale, still) {
    const e = this.sheets[n], c = canvas(32 * scale, 32 * scale), g = c.getContext('2d'), fw = e.walk.width / 9; g.imageSmoothingEnabled = SMOOTH.has(e.walk);
    let k = 0;
    const draw = () => { g.clearRect(0, 0, c.width, c.height); g.drawImage(e.walk, FACE.down[k % 4] * fw, 0, fw, fw, 0, 0, 32 * scale, 32 * scale); };
    draw(); if (still) return c;
    const id = setInterval(() => {
      if (!c.isConnected) { clearInterval(id); return; }
      k++; draw();
    }, 165);
    return c;
  }
}

const shadowTex = (() => {
  const c = canvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
})();

// the battle camera's turn (Q / E; battle.js sets it every frame from Cam.turn): the sprites' shadow casters turn with
// the sun (world.turnLight), and while turned a unit hidden behind scenery shows through it as a pale silhouette (the
// sets are built so nothing stands between the unturned camera and a unit; turned, walls do: battles 5, 6) [the user's call, 2026-10-29]
export const VIEW = { turn: 0 };
export const MOVE_PREVIEW_SPEED = 0.64;
const MOVE_OVERLAP_ORDER = 9.1;
const XRAY = (map, g) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(0.7, 0.85, 1), transparent: true, opacity: 0.5, alphaTest: 0.5, depthWrite: false, depthFunc: THREE.GreaterDepth, side: THREE.DoubleSide }));
// sprite material: lit by the scene, never fully dark, with hit flash and an ember dissolve for deaths
// crisp: a repainted sheet (8x) is shown at a third of its size at play distance, where the mipmaps' blend softens it
// (the user's report, 2026-11-15: "still a bit blurry"): its texture is read a mip level finer (uBias), in a program of its own
function spriteMaterial(map, crisp) {
  const m = new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: new THREE.Color(0.42, 0.42, 0.42), alphaTest: 0.5, side: THREE.DoubleSide });
  m.userData.u = { uDissolve: { value: 0 }, uFlash: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) }, uStone: { value: 0 }, uStoneCol: { value: new THREE.Color(1, 1, 1) }, uGain: { value: 1 } };
  if (crisp) { m.userData.u.uBias = { value: BIAS }; m.customProgramCacheKey = () => 'crisp'; }
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, m.userData.u);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uDissolve, uFlash, uStone, uGain; uniform vec3 uTint, uStoneCol;
      vec3 stone(vec3 c){ float l = dot(c, vec3(0.3, 0.55, 0.15)); return mix(c, vec3(0.1 + 0.82 * l) * uStoneCol, uStone); }
      float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
      float vn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(hs(i),hs(i+vec2(1,0)),f.x), mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x), f.y); }`)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
      float dn = vn2(vMapUv * 48.0) * 0.7 + vn2(vMapUv * 120.0) * 0.3;
      if (uDissolve > 0.0 && dn < uDissolve * 1.15 - 0.05) discard;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb = stone(diffuseColor.rgb);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance = stone(totalEmissiveRadiance);
      totalEmissiveRadiance = totalEmissiveRadiance * uTint + vec3(uFlash) * diffuseColor.rgb * 2.5 + vec3(uFlash * 0.4);
      if (uDissolve > 0.0) totalEmissiveRadiance += vec3(1.0, 0.45, 0.1) * 4.0 * (1.0 - smoothstep(0.0, 0.12, dn - (uDissolve * 1.15 - 0.05)));`)
      .replace('#include <opaque_fragment>', `outgoingLight *= uGain;
      #include <opaque_fragment>`);
    if (crisp) {
      const biased = (chunk, call) => { const src = THREE.ShaderChunk[chunk]; if (!src.includes(call + ' )')) throw new Error('spriteMaterial: ' + chunk + ' no longer reads its texture as expected'); return src.replace(call + ' )', call + ', uBias )'); };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n      uniform float uBias;')
        .replace('#include <map_fragment>', biased('map_fragment', 'texture2D( map, vMapUv')).replace('#include <emissivemap_fragment>', biased('emissivemap_fragment', 'texture2D( emissiveMap, vEmissiveMapUv'));
    }
  };
  return m;
}

export class Actor {
  constructor(bank, unit, scene) {
    this.u = unit; this.bank = bank; this.sheet = bank.sheets[unit.sprite];
    if (this.sheet.acts) {   // a generated sheet: the action frames of this unit's attack type (else the first it has)
      const ts = Object.keys(this.sheet.acts), t = this.sheet.acts[unit.atkType] ? unit.atkType : ts[0];
      if (t != null) this.sheet = Object.assign({}, this.sheet, this.sheet.acts[t]);
    }
    this.pos = new THREE.Vector3(unit.x + 0.5, 0, unit.y + 0.5); this.pos.y = groundH(this.pos.x, this.pos.z); steppers.add(this);   // (the grass round its feet trodden: kit/terrain.js)
    this.off = new THREE.Vector2(); this.act = null; this.walking = false; this.flash = 0; this.dissolve = 0; this.hover = unit.sprite === 'ghost' ? 0.22 : 0;
    // normal frames (32px cells) and attack composites (64px cells)
    this.texWalk = tex(this.sheet.walk); this.texWalk.repeat.set(1 / 9, 1);
    if (this.sheet.stance) this.texStance = tex(this.sheet.stance);
    if (this.sheet.stride) this.texStride = tex(this.sheet.stride);
    if (this.sheet.flash) { this.texFlash = tex(this.sheet.flash); this.texFlash.repeat.set(1 / 9, 1); }
    if (this.sheet.act) { this.texAct = tex(this.sheet.act); this.texAct.repeat.set(1 / 9, 1 / 4); this.texAtk = tex(this.sheet.atk); this.texAtk.repeat.set(1 / 9, 1); }
    if (this.sheet.right) {
      const { walk, atk, act } = this.sheet.right;
      this.texRight = { walk: tex(walk), atk: tex(atk), act: tex(act) };
      this.texRight.act.repeat.y = 1 / 4;
    }
    const g1 = new THREE.PlaneGeometry(1, 1); g1.translate(0, 0.5, 0);
    const g2 = new THREE.PlaneGeometry(2, 2); g2.translate(0, 0.5, 0);
    const crisp = SMOOTH.has(this.sheet.walk);
    this.mat = spriteMaterial(this.texWalk, crisp);
    this.mesh = new THREE.Mesh(g1, this.mat); this.big = new THREE.Mesh(g2, spriteMaterial(this.texAtk || this.texWalk, crisp));
    this.big.visible = false;
    // shadow caster: same frame, turned to face the sun, invisible to the camera
    // (three r160's shadow pass takes map and alphaTest from the object's own material, even over customDepthMaterial:
    // without them here every sprite casts its whole quad, a rectangle)
    this.caster = new THREE.Mesh(g1, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, map: this.texWalk, alphaTest: 0.5 }));
    this.caster.castShadow = true;
    this.caster.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.texWalk, alphaTest: 0.5 });
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.xray = [XRAY(this.texWalk, g1), XRAY(this.texWalk, g2)]; for (const x of this.xray) { x.renderOrder = 9; x.visible = false; }
    this.root = new THREE.Group(); this.root.add(this.mesh, this.big, this.caster, this.blob, ...this.xray); scene.add(this.root);
    this.mesh.renderOrder = this.big.renderOrder = 2;
  }
  // which of down/up/left/right to show, given the unit's world facing and the camera yaw
  viewDir(yaw) {
    const f = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] }[this.previewFacing ?? this.u.facing];
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), dx = Math.sin(yaw), dz = Math.cos(yaw);
    const sx = f[0] * rx + f[1] * rz, sy = f[0] * dx + f[1] * dz;
    return Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? 'right' : 'left') : (sy > 0 ? 'down' : 'up');
  }
  update(t, cam, yaw, pitch, moveLayer = 0) {
    this.camPitch = pitch;
    const u = this.u, vd = this.viewDir(yaw), flip = vd === 'right';
    const right = flip && this.texRight;
    let tx = right ? right.walk : this.texWalk, frame, mesh = this.mesh;
    if (this.act && this.act.kind === 'tex') {   // a one-off frame (a level-up pose made for the remake): a 256 px canvas on the big plane, body in its middle 128
      mesh = this.big; tx = this.act.tex; frame = 0;
    } else if (this.act && this.act.kind === 'atk' && this.texAtk) {
      mesh = this.big; tx = right ? right.atk : this.texAtk;
      frame = (right ? 0 : ATK_DIR[vd] * 3) + this.act.frame;
    } else if (this.act && this.act.kind === 'pose' && this.texAct) {
      // act sheet row 2/3: hurt (0-2), guard (3-5) by direction, cast (6-8) by frame; row 3 is the flash palette
      tx = right ? right.act : this.texAct; tx.offset.y = 1 - (this.act.row + 1) / 4;
      frame = right ? this.act.base / 3 : this.act.base + (this.act.fixed ?? ATK_DIR[vd]);
    } else {
      if (this.flashPal && this.texFlash) tx = this.texFlash;
      // the cycle runs on its own clock, so a change of pace (walking/standing, a scene's slow march: walkMs) never jumps a frame
      const ms = this.walking ? (this.walkMs || 95) / (this.previewFacing ? MOVE_PREVIEW_SPEED : 1) : 165;
      this.anim = (this.anim == null ? t * 1000 / ms : this.anim + Math.max(0, t - this.animT) * 1000 / ms); this.animT = t;
      const tick = Math.floor(this.anim);
      // units that have acted this round stand still on their first frame; the rest mark time like the original
      // each unit marks time out of step with its neighbours: a phase fixed when it first shows (from the cell it stood
      // on then: a phase from the current cell would skip a frame every cell crossed on a walk)
      if (this.phase == null) this.phase = (u.x * 3 + u.y + (parseInt(u.slot, 10) || 0)) & 3;
      // and a sleeper stands still, on its first frame, till it wakes [the user's report, 2026-11-17: asleep, a hero still
      // marked time with his walk] (tools/qa/sleep.js)
      const step = (u.done || (u.status && u.status.sleep > 0)) && !this.walking ? 0 : (tick + this.phase) % 4;
      frame = u.sprite === 'jiang_bound' ? tick % 2 : u.still != null ? u.still : ONE_POSE.has(u.sprite) ? 0 : FACE[flip ? 'left' : vd][step];   // (ONE_POSE: frame 0 in every facing, src/sprites.js)
      if (right) frame %= 3;
      if (this.texStance && !this.walking && u.still == null && step % 2 === 0) {
        tx = this.texStance;
        frame = flip ? 3 : ATK_DIR[vd];
      } else if (this.texStride && u.still == null && (vd === 'left' || flip)) {
        tx = this.texStride;
        frame = (flip ? 4 : 0) + step;
      }
      if (this.u.sprite === 'jiang_bound') { tx.repeat.x = 1 / 2; }
    }
    const nFrames = this.act?.kind === 'tex' ? 1 : tx === this.texStance ? 4 : tx === this.texStride ? 8 : u.sprite === 'jiang_bound' && tx === this.texWalk ? 2 : right ? 3 : 9;
    tx.offset.x = frame / nFrames;
    const mirror = flip && (!right || nFrames === 1) && !(this.act?.kind === 'pose' && this.act.fixed != null);
    tx.repeat.x = (mirror ? -1 : 1) / nFrames; if (mirror) tx.offset.x = (frame + 1) / nFrames;
    mesh.material.map = tx; mesh.material.emissiveMap = tx;
    this.mesh.visible = mesh === this.mesh; this.big.visible = mesh === this.big;
    // billboard: stand upright, face the camera around the vertical axis
    const lx = this.pos.x + this.off.x, lz = this.pos.z + this.off.y;
    const bob = (this.hover ? this.hover + Math.sin(t * 2.4 + u.x) * 0.06 : 0) + (this.lift || 0);   // lift: a scripted height (a fall from the sky)
    this.root.position.set(0, 0, 0);
    // lean the sprite back toward the camera so it never reads as squashed from high angles (HD-2D trick)
    const tilt = Math.max(0, (this.camPitch || 0.9) - 0.35) * 0.75;
    for (const m of [this.mesh, this.big]) { m.position.set(lx, this.pos.y + bob, lz); m.rotation.set(-tilt, yaw, this.spin || 0, 'YXZ'); m.scale.setScalar(this.size ?? 1); if (this.sqz) { m.scale.x *= 1 - this.sqz; m.scale.y *= 1 + this.sqz * 0.3; } }   // (sqz: squeezed from the sides, 0-1: 地裂天崩's closing ground)
    // @qa scene:0 job:lying   (only scene 0's carcass lies: src/sprites.js LYING)
    if (this.lie) {   // drawn lying on the ground seen from above (scene 0's carcass): laid flat on it, its foot where a standing sprite's feet are
      for (const m of [this.mesh, this.big]) { m.rotation.set(-Math.PI / 2, 0, 0); m.position.y = groundH(lx, lz) + 0.02; }
    } else if (this.centre) {   // a scripted point in the air the sprite's middle sits on, turning about it (the 昌平村 descent)
      for (const m of [this.mesh, this.big]) m.position.copy(this.centre).sub(TMP.set(0, 0.5 * (this.size ?? 1), 0).applyEuler(m.rotation));
    } else {
      // keep the sprite in front of the ground it stands on
      const cam2 = TMP.set(cam.position.x - lx, 0, cam.position.z - lz).normalize().multiplyScalar(0.12);
      this.mesh.position.add(cam2); this.big.position.add(cam2);
      // front: brought that far toward the camera along its own ray (the same place on the screen, its size kept), in
      // front of what stands on its cell: a chest's box hid all but the head of whoever stood on it [the user's report,
      // 2026-11-22] (battle.js sets it; a unit in front still comes in front of it)
      if (this.front) for (const m of [this.mesh, this.big]) { const toC = TMP.copy(cam.position).sub(m.position), d = toC.length(); m.position.addScaledVector(toC.normalize(), this.front); m.scale.multiplyScalar((d - this.front) / d); }
    }
    // @qa scene:0 job:lying   (only scene 0's carcass lies: src/sprites.js LYING)
    this.caster.visible = !this.centre && !this.lie;
    const sunYaw = Math.atan2(-0.55, 0.32) + Math.PI + VIEW.turn;
    this.caster.position.set(lx, this.pos.y + bob, lz); this.caster.rotation.set(0, sunYaw, 0);
    this.caster.customDepthMaterial.map = tx; this.caster.material.map = tx;
    // A cached idle shadow can hold its silhouette across the sprite's idle cycle. Movement, turns and poses still redraw it.
    this.caster.userData.shadowFrame = this.walking || this.act || u.still != null ? tx.offset.x : vd;
    this.blob.position.set(lx, this.pos.y + 0.025, lz + 0.02); this.blob.scale.setScalar(this.hover ? 0.7 : 1);
    // fade: a quiet fade out and in (0-1; a story actor walking off the original's screen, src/scene.js), unlike the
    // ember dissolve of a death; a ghost keeps its own translucency on top
    const fade = this.fade ?? 1, see = fade > 0.995;
    // @qa scene:0 job:lying   (only scene 0's carcass lies: src/sprites.js LYING)
    this.blob.material.opacity = this.centre || this.lie ? 0 : (1 - this.dissolve) * (this.hover ? 0.6 : 1) * fade;
    for (const sprite of [this.mesh, this.big]) {
      const m = sprite.material;
      if (moveLayer > 0) sprite.renderOrder = MOVE_OVERLAP_ORDER;
      else if (sprite.renderOrder === MOVE_OVERLAP_ORDER) sprite.renderOrder = this.over ? 6.5 : 2;
      m.userData.u.uFlash.value = this.flash; m.userData.u.uDissolve.value = this.dissolve;
      m.userData.u.uTint.value.setScalar(this.glow ?? 1);   // glow: the cast lifted while the land around darkens (src/scene.js, the prologue's red)
      m.userData.u.uGain.value = this.gain ?? 1;   // gain: all its light scaled, against a dimmed exposure (src/cutfx.js think: the thinker kept as lit)
      m.userData.u.uStone.value = this.stone || 0; if (this.stoneCol) m.userData.u.uStoneCol.value.copy(this.stoneCol);   // turned to stone (the prologue's statues)
      // On a shared preview tile both sprites keep testing against the scenery, and the moving one draws last.
      const tr = !see || !!this.ghost || !!this.over || moveLayer !== 0; if (m.transparent !== tr) { m.transparent = tr; m.depthWrite = !tr; m.needsUpdate = true; }
      m.opacity = (this.ghost ? 0.62 : 1) * fade; m.alphaTest = see ? 0.5 : 0.5 * fade;
    }   // (over: a flier, drawn in the transparent pass, which comes after every opaque thing, and by its render order 6.5 after the see-through effects and flames too, under the turn arrows and emotes: battle.js syncActors)
    if (fade < 0.5) this.caster.visible = false;
    const turned = Math.abs(Math.sin(VIEW.turn / 2)) > 0.02 && see && !this.dissolve && !this.lie && !this.centre;
    [this.mesh, this.big].forEach((m, i) => { const x = this.xray[i]; x.visible = turned && m.visible; if (x.visible) { x.renderOrder = moveLayer > 0 ? MOVE_OVERLAP_ORDER + 0.1 : 9; x.position.copy(m.position); x.rotation.copy(m.rotation); x.scale.copy(m.scale); x.material.map = m.material.map; } });
    this.root.visible = this.dissolve < 1 && !this.hidden && !this.u.away && fade > 0.01;   // (away: a phantom off the map, AI 0x83)
  }
  head() { return new THREE.Vector3(this.pos.x + this.off.x, this.pos.y + 1.05 + this.hover + (this.lift || 0), this.pos.z + this.off.y); }
  chest() { return new THREE.Vector3(this.pos.x + this.off.x, this.pos.y + 0.5 + this.hover + (this.lift || 0), this.pos.z + this.off.y); }
  dispose(scene) {
    scene.remove(this.root);
    steppers.delete(this);
    // The actor owns its texture instances, while their pixel sources are shared with the bank and other actors.
    for (const t of [this.texWalk, this.texStance, this.texStride, this.texFlash, this.texAct, this.texAtk, ...Object.values(this.texRight || {})]) t?.dispose();
    const meshes = [this.mesh, this.big, this.caster, this.blob, ...this.xray];
    for (const g of new Set(meshes.map(m => m.geometry))) g.dispose();
    for (const m of meshes) m.material.dispose();
    this.caster.customDepthMaterial.dispose();
  }
}
