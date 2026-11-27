// Peach trees and fallen blossom for the Mirror Orchard.
import * as THREE from 'three';
import * as T from '../kit/tex.js';

const R = s => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const SWAY = { uTime: { value: 0 } };

export function swayPeaches(t) { SWAY.uTime.value = t; }

// ---------------------------------------------------------------- a peach tree
// the blossom card: a spray of five-petalled peach flowers, white at the heart to rose at the tips, red stamens, a few
// buds; on a clear ground (cut by its alpha)
let BLOSSOM = null;
function blossomTex() {
  if (BLOSSOM) return BLOSSOM;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const flower = (x, y, r, rot, tone) => {
    for (let k = 0; k < 5; k++) {
      const a = rot + k * Math.PI * 2 / 5; g.save(); g.translate(x, y); g.rotate(a);
      const gr = g.createRadialGradient(0, 0, r * 0.1, 0, -r * 0.55, r * 0.75);
      gr.addColorStop(0, `rgba(255,${246 - tone * 20},${250 - tone * 16},1)`); gr.addColorStop(0.55, `rgba(${252 - tone * 8},${196 - tone * 50},${214 - tone * 40},1)`); gr.addColorStop(1, `rgba(${236 - tone * 20},${120 - tone * 40},${158 - tone * 40},1)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0);
      g.bezierCurveTo(-r * 0.55, -r * 0.25, -r * 0.5, -r * 0.95, -r * 0.08, -r * 0.92); g.lineTo(0, -r * 0.82); g.lineTo(r * 0.08, -r * 0.92);   // (the notch at the tip)
      g.bezierCurveTo(r * 0.5, -r * 0.95, r * 0.55, -r * 0.25, 0, 0); g.fill(); g.restore();
    }
    g.fillStyle = 'rgba(150,30,50,1)'; for (let k = 0; k < 9; k++) { const a = k * 0.7 + rot, d = r * (0.12 + (k % 3) * 0.05); g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.045, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,236,150,1)'; g.beginPath(); g.arc(x, y, r * 0.09, 0, 7); g.fill();
  };
  const spots = [[128, 128, 44], [70, 92, 34], [186, 84, 32], [80, 180, 33], [180, 176, 36], [128, 54, 26], [42, 140, 22], [214, 132, 22], [130, 212, 24]];
  spots.forEach(([x, y, r], i) => flower(x, y, r, R(i) * 6, R(i + 9)));
  for (let k = 0; k < 7; k++) { const a = R(k + 30) * 6.28, d = 70 + R(k + 40) * 40; g.fillStyle = 'rgba(214,70,110,1)'; g.beginPath(); g.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 7, 10, a, 0, 7); g.fill(); }   // (buds)
  BLOSSOM = new THREE.CanvasTexture(c); BLOSSOM.colorSpace = THREE.SRGBColorSpace; BLOSSOM.anisotropy = 4; return BLOSSOM;
}
// a tube along points, its radius going from r0 to r1 (bark u round it, v along it)
function tube(pts, r0, r1, radial, out) {
  const base = out.P.length / 3, up = new THREE.Vector3(0, 1, 0), t = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3();
  let len = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]; t.subVectors(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]).normalize();
    n.crossVectors(Math.abs(t.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, t).normalize(); b.crossVectors(t, n);
    if (i) len += p.distanceTo(pts[i - 1]);
    const r = r0 + (r1 - r0) * i / (pts.length - 1);
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2, cx = Math.cos(a), sy = Math.sin(a);
      const nx = n.x * cx + b.x * sy, ny = n.y * cx + b.y * sy, nz = n.z * cx + b.z * sy;
      out.P.push(p.x + nx * r, p.y + ny * r, p.z + nz * r); out.N.push(nx, ny, nz); out.U.push(j / radial, len * 1.6);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < radial; j++) {
    const a = base + i * (radial + 1) + j, c = a + radial + 1; out.I.push(a, a + 1, c, a + 1, c + 1, c);   // (wound so the outside faces out)
  }
}
// a bough from p along d, bending up (or out) as it goes, a little crooked: its points
function bough(rnd, p, d, len, n, lift) {
  const out = [p.clone()], q = p.clone(), dir = d.clone().normalize();
  for (let i = 1; i <= n; i++) {
    dir.y += lift / n; dir.x += (rnd() - 0.5) * 0.35; dir.z += (rnd() - 0.5) * 0.35; dir.normalize();
    q.addScaledVector(dir, len / n); out.push(q.clone());
  }
  return out;
}
// one tree's shape (its local frame: the foot at the origin): the trunk's geometry, and its blossom cards
// [x, y, z, rotY, rotX, rotZ, size, tone, nx, ny, nz] (n: the way out of the crown, for its light)
function treeShape(seed) {
  let q = seed * 7919 + 17; const rnd = () => { q = (q * 16807) % 2147483647; return q / 2147483647; };
  const out = { P: [], N: [], U: [], I: [] }, tips = [], cards = [];
  // an old peach: a short thick trunk, flared at the foot and leaning, parting low into three or four heavy limbs that
  // spread wide and climb; short twigs at their ends. The crown is wider than tall, a flattened dome of blossom, the
  // limbs inside it (only their lower runs show, dark under the bloom)
  const lean = new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(0.45);
  const trunk = bough(rnd, new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(lean.x, 1, lean.z), 0.62 + rnd() * 0.25, 6, 0);
  tube(trunk, 0.24, 0.15, 9, out);
  tube([new THREE.Vector3(0, -0.12, 0), new THREE.Vector3(lean.x * 0.05, 0.12, lean.z * 0.05)], 0.36, 0.22, 9, out);   // (the flare at the foot, roots into the ground)
  const top = trunk[trunk.length - 1], nl = 3 + Math.floor(rnd() * 2), a0 = rnd() * 6.28;
  for (let k = 0; k < nl; k++) {
    const a = a0 + k * 6.28 / nl + (rnd() - 0.5) * 0.6, d = new THREE.Vector3(Math.cos(a), 0.55 + rnd() * 0.35, Math.sin(a));
    const limb = bough(rnd, top.clone().addScaledVector(d, 0.02), d, 0.85 + rnd() * 0.35, 6, 0.25);
    tube(limb, 0.14, 0.06, 8, out);
    const end = limb[limb.length - 1], nb = 2 + Math.floor(rnd() * 2);
    for (let j = 0; j < nb; j++) {
      const b = a + (j - (nb - 1) / 2) * 0.8 + (rnd() - 0.5) * 0.4, dd = new THREE.Vector3(Math.cos(b), 0.3 + rnd() * 0.4, Math.sin(b));
      const tw = bough(rnd, end, dd, 0.35 + rnd() * 0.2, 3, 0.15); tube(tw, 0.055, 0.02, 6, out); tips.push(tw[tw.length - 1]);
    }
    tips.push(limb[4], limb[2].clone().add(new THREE.Vector3(0, 0.25, 0)), end.clone().add(new THREE.Vector3(0, 0.15, 0)));
  }
  tips.push(top.clone().add(new THREE.Vector3(0, 0.55, 0)), top.clone().add(new THREE.Vector3(0.25, 0.45, -0.2)), top.clone().add(new THREE.Vector3(-0.25, 0.45, 0.2)));   // (the crown's middle, over the fork)
  // the crown: the blossom in big soft clusters round the twigs' ends and along the limbs, the whole a flattened dome,
  // thick enough that the limbs show only below it
  const cen = new THREE.Vector3(); for (const t of tips) cen.add(t); cen.divideScalar(tips.length); cen.y += 0.15;
  for (const t of tips) {
    const n = 20 + Math.floor(rnd() * 9);
    for (let k = 0; k < n; k++) {
      const u = rnd() * 6.28, v = Math.acos(rnd() * 2 - 1), r = 0.22 + Math.pow(rnd(), 0.5) * 0.3;
      const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * r * 1.15, Math.cos(v) * r * 0.7 + 0.08, Math.sin(v) * Math.sin(u) * r * 1.15).add(t);
      const nn = p.clone().sub(cen); nn.y = nn.y * 1.4 + 0.35; nn.normalize();
      cards.push([p.x, p.y, p.z, rnd() * 6.28, -1.25 + rnd() * 0.8, (rnd() - 0.5) * 0.8, 0.42 + rnd() * 0.2, rnd(), nn.x, nn.y, nn.z]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.U, 2)); geo.setIndex(out.I);
  let crown = 0; for (const c of cards) crown = Math.max(crown, Math.hypot(c[0], c[2]));
  return { geo, cards, crown, top: Math.max(...cards.map(c => c[1])) };
}
const SHAPES = []; const shapes = () => { if (!SHAPES.length) for (let s = 0; s < 8; s++) SHAPES.push(treeShape(s + 3)); return SHAPES; };
// the blossom's material: the card's own colour by its tone, lit along the crown's outward normal (aOut) so a crown
// reads as a soft lit volume, a little glow of its own (light through petals), swaying in the wind
function blossomMat() {
  const tex = blossomTex();
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.72, emissive: new THREE.Color(0.55, 0.22, 0.3), emissiveMap: tex, emissiveIntensity: 0.22 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = SWAY.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec3 aOut;')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(mat3(viewMatrix) * aOut);\n#ifdef FLIP_SIDED\ntransformedNormal = - transformedNormal;\n#endif')
      .replace('#include <project_vertex>', `vec4 mvPosition = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 2.3, hh = max(0.0, mvPosition.y - 1.0);
        mvPosition.x += sin(uTime * 1.4 + ph) * 0.02 * hh; mvPosition.z += cos(uTime * 1.1 + ph * 1.3) * 0.015 * hh;
        #endif
        mvPosition = modelViewMatrix * mvPosition; gl_Position = projectionMatrix * mvPosition;`);
    // both faces lit as the outward one (a card's back would go dark under the crown's light)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  return m;
}
// trees at [x, z, y, scale, rotY, shape]: the trunks (an instanced mesh a shape: each tree cut away on its own over a
// flier, src/battle.js) and all the blossom as one instanced mesh of cards; returns the group
export function forestOf(list, density = 1) {
  const g = new THREE.Group(), sh = shapes(), bark = T.material(T.use('taohua-reimagine.barkTex'), { color: 0xffffff }, [1, 1]);
  const d = new THREE.Object3D(), c = new THREE.Object3D();
  for (let s = 0; s < sh.length; s++) {
    const mine = list.filter(t => t[5] === s); if (!mine.length) continue;
    const m = new THREE.InstancedMesh(sh[s].geo, bark, mine.length);
    mine.forEach(([x, z, y, k, ry, , kx = k], i) => { d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(kx, k, kx); d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m);
  }
  let n = 0; for (const t of list) n += Math.ceil(sh[t[5]].cards.length * density);
  const geo = new THREE.PlaneGeometry(1, 1), aOut = new Float32Array(n * 3);
  const cards = new THREE.InstancedMesh(geo, blossomMat(), n), col = new THREE.Color(); let i = 0;
  for (const [x, z, y, k, ry, s, kx = k] of list) {
    d.position.set(x, y, z); d.rotation.set(0, ry, 0); d.scale.set(kx, k, kx); d.updateMatrix();
    const cs = sh[s].cards, step = 1 / density;
    for (let f = 0; f < cs.length && i < n; f += step) {
      const [px, py, pz, rx, rx2, rz, sz, tone, nx, ny, nz] = cs[Math.floor(f)];
      c.position.set(px, py, pz); c.rotation.set(rx2, rx, rz); c.scale.setScalar(sz); c.updateMatrix(); c.matrix.premultiply(d.matrix);
      cards.setMatrixAt(i, c.matrix);
      const v = new THREE.Vector3(nx, ny, nz).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry); aOut.set([v.x, v.y, v.z], i * 3);
      col.setRGB(1, 0.92 + tone * 0.08, 0.95 + tone * 0.05).multiplyScalar(0.85 + tone * 0.2); if (tone > 0.85) col.setRGB(1, 1, 1);   // (a few trees' worth of white blossom)
      cards.setColorAt(i, col); i++;
    }
  }
  cards.count = i; geo.setAttribute('aOut', new THREE.InstancedBufferAttribute(aOut, 3));
  cards.castShadow = true; cards.receiveShadow = true; cards.frustumCulled = false;
  cards.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blossomTex(), alphaTest: 0.42 });
  g.add(cards); return g;
}
// fallen petals lying on the ground: at [x, y, z] (instanced, flat, each turned its own way)
export function fallen(pts) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 40, 2, 32, 30, 30); gr.addColorStop(0, '#fff2f4'); gr.addColorStop(1, '#ee8fac');
  g.fillStyle = gr; g.beginPath(); g.moveTo(32, 62); g.bezierCurveTo(4, 40, 10, 4, 28, 6); g.lineTo(32, 12); g.lineTo(36, 6); g.bezierCurveTo(54, 4, 60, 40, 32, 62); g.fill();
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.PlaneGeometry(0.07, 0.08); geo.rotateX(-Math.PI / 2);
  const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, roughness: 0.8, side: THREE.DoubleSide }), pts.length), d = new THREE.Object3D(), col = new THREE.Color();
  pts.forEach(([x, y, z], i) => { d.position.set(x, y + 0.012, z); d.rotation.set((R(i) - 0.5) * 0.3, R(i + 7) * 6.28, 0); d.scale.setScalar(0.7 + R(i + 3) * 0.7); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, col.setScalar(0.85 + R(i + 5) * 0.2)); });
  m.receiveShadow = true; m.frustumCulled = false; return m;
}
