// 桃花林 under moonlight. The walk runs above a drowned orchard. Its five-petal
// watermark returns in beaten gold on the Southern Guardian's blue stone tablet.
import * as THREE from 'three';
import * as T from '../kit/tex.js';
import {box, chest, mats, merged, shade, stairs} from '../kit/parts.js';
import {grass, stones, windTick} from '../kit/terrain.js';
import {D, G} from '../rules.js';
import {quality} from '../quality.js';
import {levels, slopeAt, slopeMesh, STAIR_CELLS} from './taohua.js';
import {fallen, forestOf, swayPeaches} from './taohua-peaches.js';

const WATER = -0.29, TAU = 2 * Math.PI;
const rand = seed => THREE.MathUtils.euclideanModulo(Math.sin(seed * 127.1 + 9.2) * 43758.5453, 1);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function mirrorWater(E, height, center, warm = false) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: {value: 0},
      origin: {value: new THREE.Vector2(...center)},
      tint: {value: new THREE.Color(warm ? 0x344363 : 0x30636d)},
      ink: {value: new THREE.Color(warm ? 0xffab71 : 0x89ddcf)},
    },
    vertexShader: `varying vec3 point;
      void main(){ vec4 p=modelMatrix*vec4(position,1.); point=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader: `varying vec3 point; uniform float time; uniform vec2 origin; uniform vec3 tint,ink;
      void main(){
        vec2 p=point.xz-origin;
        float dist=length(p), a=atan(p.y,p.x);
        float ripple=sin(p.y*14.+sin(p.x*2.4+time*.7)+sin(p.y*3.-time*.8));
        vec3 eye=normalize(cameraPosition-point);
        float sheen=pow(1.-max(0.,eye.y),2.);
        float light=exp(-abs(p.x+sin(p.y*.9+time*.28)*.3)*.7);
        float band=dist/(1.+.13*cos(5.*a))-.12*time;
        float seal=1.-smoothstep(.008,.032,abs(fract(band*.36)-.5));
        vec3 col=tint*(.63+sheen)+ink*(.11*seal*exp(-dist*.055)+light*pow(.5+.5*ripple,8.)*.49);
        gl_FragColor=vec4(col,.66+sheen*.22);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  mat.userData.water = true;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(center[0], height, center[1]);
  E.world.scene.add(mesh);
  E.world.updaters.push((dt, t) => {
    mat.uniforms.time.value = t;
  });
}

// A brush-like five-lobed blossom incised in a jade bi disc. The open centre
// frames the way out in the forest and the inscribed stele in the inner court.
function seal(M, radius) {
  const g = new THREE.Group(), fittings = [];
  function band(r, width, material) {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, width, 10, 100), material);
    g.add(m);
  }
  band(radius, radius * .065, M.jade);
  band(radius * 1.054, radius * .012, M.gold);
  band(radius * .94, radius * .014, M.gold);
  for (let j = 0; j < 5; j++) {
    const pts = [];
    for (let k = 0; k <= 40; k++) {
      const t = k / 40, a = (j + t) * TAU / 5;
      const r = radius * (.66 + .255 * Math.pow(Math.sin(Math.PI * t), .8));
      pts.push(V(Math.sin(a) * r, Math.cos(a) * r, radius * .035));
    }
    fittings.push(
        new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, radius * .014, 6, false), M.gold));
  }
  g.add(merged(M.gold, fittings));
  return shade(g);
}

function lamp(E, color, power, reach, x, y, z) {
  const light = new THREE.PointLight(color, power, reach, 1.7);
  light.position.set(x, y, z);
  E.world.scene.add(light);
}

// Keep the chest on its post, including unopened boxes concealed in the groves.
let boxes = new Map(), chestScene, chestM, groundAt;
function openChest(x, z) {
  const key = x + ',' + z, old = boxes.get(key);
  if (old) chestScene.remove(old);
  const model = chest(chestM, x + .5, z + .5, groundAt(x + .5, z + .5), true, 0, 1.3);
  chestScene.add(model);
  boxes.set(key, model);
}
function layChests(scene, M, ground) {
  boxes = new Map();
  chestScene = scene;
  chestM = M;
  groundAt = ground;
  for (const c of G.chests || D.chests || []) {
    if (c.hidden && !c.open) continue;
    const model = chest(M, c.x + .5, c.y + .5, ground(c.x + .5, c.y + .5), c.open, 0, 1.3);
    scene.add(model);
    boxes.set(c.x + ',' + c.y, model);
  }
}

let bed = () => 0;
const bankHeight = (x, z) => Math.max(WATER, bed(x, z));

function banks(E) {
  const grid = D.terrain, w = D.mapW, h = D.mapH;
  // The eastern clearing has foot soldiers of its own. The sealed pools
  // patrolled only by fliers remain water. Chests sit on dry tussocks.
  const walkers = D.enemies.filter(u => D.costs[u.moveType][2] >= 127);
  const dry = new Set(), pending = [...D.deploy, ...walkers.map(u => [u.x, u.y])];
  while (pending.length) {
    const [x, z] = pending.pop(), key = z * w + x;
    if (x < 0 || x >= w || z < 0 || z >= h || dry.has(key) || ![0, 3, 4].includes(grid[z][x])) continue;
    dry.add(key);
    pending.push([x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]);
  }
  for (const c of G.chests || D.chests || [])
    dry.add(c.y * w + c.x);
  const onBank = (x, z) => x >= 0 && x < w && z >= 0 && z < h && dry.has(z * w + x);
  bed = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z);
    if (onBank(i, j)) return 0;
    let distance = 1;
    for (let a = i - 1; a <= i + 1; a++)
      for (let b = j - 1; b <= j + 1; b++) {
        if (onBank(a, b))
          distance = Math.min(distance, Math.hypot(Math.max(a - x, 0, x - a - 1), Math.max(b - z, 0, z - b - 1)));
      }
    const lip = .12 + .1 * Math.sin(x * 3.3 + z * 2.7);
    const slope = THREE.MathUtils.smoothstep(distance, lip, .96);
    // Sealed grassy cells are skerries. A flier can perch on the level
    // crown, while the submerged edges still read as an impassable pool.
    const islet = grid[j]?.[i] === 0 ? THREE.MathUtils.smoothstep(Math.hypot(x - i - .5, z - j - .5), .12, .44) : 1;
    return -2.5 * Math.min(slope, islet);
  };
  const geo = new THREE.PlaneGeometry(w + 4, h + 4, (w + 4) * 5, (h + 4) * 5);
  geo.rotateX(-Math.PI / 2);
  geo.translate(w / 2, 0, h / 2);
  const p = geo.attributes.position, uv = geo.attributes.uv, colors = [], tone = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = bed(x, z);
    p.setY(i, y);
    uv.setXY(i, x * .28, z * .28);
    tone.setRGB(.83, .98, .92).multiplyScalar(.86 + .14 * Math.sin(.78 * x + Math.sin(z * .9)) + .15 * Math.max(y, -2));
    colors.push(tone.r, tone.g, tone.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const surface = T.material(T.rock(0x597471, 'mirrorSchist', .65), {vertexColors: true, roughness: .68});
  const land = new THREE.Mesh(geo, surface);
  land.receiveShadow = true;
  E.world.scene.add(land);
}

// Inlaid bronze blossoms mark the pilgrims’ crossing. Use the actual connected
// path so they can be followed through the shallows from the party to the gate.
function pilgrimStones(scene, M) {
  const w = D.mapW, start = D.deploy[0][1] * w + D.deploy[0][0], end = D.terrain.flat().indexOf(4);
  const queue = [start], from = new Map([[start, null]]);
  for (let i = 0; i < queue.length && !from.has(end); i++) {
    const p = queue[i], x = p % w, z = Math.floor(p / w);
    for (const [a, b] of [[x, z - 1], [x + 1, z], [x - 1, z], [x, z + 1]]) {
      const k = b * w + a;
      if (a < 0 || a >= w || ![0, 4].includes(D.terrain[b]?.[a]) || from.has(k)) continue;
      from.set(k, p);
      queue.push(k);
    }
  }
  if (!from.has(end)) return;
  const stone = T.material(T.rock(0x708486, 'mirrorSteps'), {roughness: .48});
  const paving = [], inlay = [];
  const slab = new THREE.CylinderGeometry(.38, .42, .07, 10);
  const leaf = new THREE.SphereGeometry(1, 10, 6);
  for (let k = end, i = 0; k !== null; k = from.get(k), i++) {
    const x = k % w + .5, z = Math.floor(k / w) + .5;
    const step = new THREE.Mesh(slab, stone);
    step.position.set(x, 0, z);
    step.rotation.y = rand(k) * TAU;
    step.scale.x = 1.23;
    paving.push(step);
    if (i % 4) continue;
    for (let j = 0; j < 5; j++) {
      const a = j * TAU / 5;
      const petal = new THREE.Mesh(leaf, M.gold);
      petal.position.set(x + .105 * Math.sin(a), .037, z + .105 * Math.cos(a));
      petal.scale.set(.042, .009, .095);
      petal.rotation.y = a;
      inlay.push(petal);
    }
  }
  scene.add(merged(stone, paving), merged(M.gold, inlay));
}

function buildOrchard(E) {
  const S = E.world.scene, M = mats(), trees = [], petals = [], blades = [], gravel = [];
  banks(E);
  mirrorWater(E, WATER, [18.5, 1]);
  const chests = G.chests || D.chests || [];
  const clearance = (x, z) => {
    let d = 8;
    for (let i = Math.floor(x) - 6; i <= x + 6; i++)
      for (let j = Math.floor(z) - 6; j <= z + 6; j++) {
        if (bed(i + .5, j + .5) === 0)
          d = Math.min(d, Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(j - z, 0, z - j - 1)));
      }
    return d;
  };
  for (let z = -8; z < 34; z++)
    for (let x = -7; x < 32; x++) {
      const seed = x * 29 + z * 193, px = x + .5, pz = z + .5;
      if (bankHeight(px, pz) > WATER || rand(seed) > .53 || Math.abs(px - 18.5) < 1.6 && pz < 3 && pz > -3) continue;
      if (chests.some(c => Math.hypot(c.x + .5 - px, c.y + .5 - pz) < 1.7)) continue;
      const outside = x < 0 || x >= D.mapW || z < 0;
      if (trees.some(t => Math.hypot(px - t[0], pz - t[1]) < (outside ? 3.5 : 2))) continue;
      const space = clearance(px, pz);
      const nearBank = space < 1;
      const size = outside ? 1.3 + rand(seed + 1) * 1.25 :
          nearBank         ? .7 + rand(seed + 3) * .24 :
                             1.15 + rand(seed + 1) * .38;
      trees.push([
        px, pz, WATER - .06, size, rand(seed + 8) * TAU, Math.floor(rand(seed + 7) * 8), Math.min(size, (space + .07) / 1.85)
      ]);
    }
  const grove = forestOf(trees, .24 + .16 * quality().grass);
  S.add(grove);
  // The reflection shares the instanced geometry and blossom texture; only its
  // transform is inverted. It ends at the bank as the true crowns do.
  const reflection = grove.clone();
  reflection.scale.y = -1;
  reflection.position.y = 2 * WATER;
  reflection.traverse(m => {
    m.castShadow = false;
  });
  S.add(reflection);
  for (let k = 0; k < 7400; k++) {
    const x = rand(k + 200) * D.mapW, z = rand(k + 9911) * D.mapH, y = bed(x, z);
    if (y === 0 && Math.sin(x * 1.3 + .8 * z + Math.cos(z)) > .2) blades.push([x, 0, z]);
    if (y < -.03 && y > -.48) gravel.push([x, y, z]);
    if (y > -.55 && (y < -.04 || Math.sin(x * 1.6 + Math.cos(z * .9) * 2 + z * .7) > .25))
      petals.push([x, Math.max(y, WATER), z]);
  }
  S.add(stones(gravel, T.material(T.rock(0x526664, 'mirrorPebbles'), {roughness: .48}), {size: .17}));
  S.add(fallen(petals), grass(blades, {size: .23, cols: ['#397567', '#679486', '#638777', '#54937b']}));
  pilgrimStones(S, M);
  const gate = seal(M, 1.3);
  // Within the disc the same lake shows another sky: a low full moon and
  // its broken reflection. The horizon stays level as the ripples travel.
  const beyond = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 v; void main(){v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v; uniform float time;
      void main(){
        float line=-.12, height=v.y-line;
        vec2 p=vec2(v.x,abs(height));
        float wave=sin(v.y*88.+time*1.4+sin(v.x*8.+time*.3));
        if (height<0.) p.x+=wave*.035+height*.08*sin(v.y*27.-time*.8);
        float d=length(p-vec2(-.14,.37)), haze=exp(-abs(height)*4.);
        vec3 sky=mix(vec3(.038,.083,.19),vec3(.70,.27,.26),haze);
        sky+=vec3(1.,.59,.27)*(.34*exp(-5.*d)+1.4*(1.-smoothstep(.125,.137,d)));
        float ridge=.07+.09*sin(p.x*4.+.8)+.055*sin(p.x*11.);
        sky=mix(sky,vec3(.032,.059,.11),1.-smoothstep(ridge-.012,ridge,p.y));
        if(height<0.) sky=sky*vec3(.54,.72,.84)+vec3(.28,.15,.08)*haze*pow(.5+.5*wave,8.);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const vista = new THREE.Mesh(new THREE.CircleGeometry(1.24, 96), beyond);
  vista.position.z = -.075;
  gate.add(vista);
  gate.position.set(18.5, 1.28, .65);
  S.add(gate);
  lamp(E, 0xffb294, 6, 6, 18.5, 1.5, 1.2);
  E.world.updaters.push((dt, t) => {
    beyond.uniforms.time.value = t;
    swayPeaches(t);
    windTick(t);
  });
  layChests(S, M, bankHeight);
}

const moon = {
  bg: 0x667e99,
  voidCol: false,
  fog: 0x66869c,
  fogD: .021,
  sky: 0xc3def5,
  under: 0x695674,
  hemi: .82,
  sun: 0xbdd9ff,
  sunI: 1.85,
  sunDir: [-.65, .65, -.38],
  sat: 1.04,
  exposure: 1.04,
  bloom: .32,
  aoR: .65,
  env: {top: 0xb7d7f1, mid: 0x8096ac, low: 0x353f56, lights: [[-5, 8, -5, 0xb9e4ff, 3]]},
};
export const orchard = {
  build: buildOrchard,
  ground: bankHeight,
  openChest,
  mood: moon
};

// Hammered copper feathers. Each vane folds about its gilded shaft and the
// barbs meet it at an angle. The tips curl forward from the face of the stele.
function feather(length, width, material, gold) {
  const pos = [], uv = [], indices = [], colors = [], rows = 48;
  const spine = t => V(.18 * length * t * t, length * t, .16 * length * t * t * t);
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, mid = spine(t);
    const spread = width * Math.pow(Math.sin(Math.PI * t), .74) * (.65 + .5 * t);
    for (let i = -3; i <= 3; i++) {
      const u = i / 3, edge = Math.abs(u);
      pos.push(mid.x + u * spread, mid.y - edge * spread * .62, mid.z - edge * spread * .38);
      uv.push((u + 1) * .5, t * 3);
      const barb = .78 + .22 * Math.cos(j * 2.1 + edge * 2.6);
      colors.push(barb, .86 * barb, .78 * barb);
      if (j < rows && i < 3) {
        const a = j * 7 + i + 3;
        indices.push(a, a + 1, a + 7, a + 1, a + 8, a + 7);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const blade = new THREE.Mesh(geo, material);
  const line = new THREE.CatmullRomCurve3(Array.from({length: 9}, (_, i) => spine(i / 8).add(V(0, 0, .013))));
  const shaft = new THREE.Mesh(new THREE.TubeGeometry(line, 24, .024, 6, false), gold);
  return [blade, shaft];
}

function wingScreen(M) {
  const g = new THREE.Group(), vanes = [], shafts = [];
  const copper =
      T.material(T.lacquer(0xad462b, 'mirrorFeathers'), {vertexColors: true, side: THREE.DoubleSide, clearcoat: .65});
  for (const side of [-1, 1])
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const [v, s] = feather(3.3 + t * 3, .38 + t * .18, copper, M.gold);
      for (const m of [v, s]) {
        m.position.set(side * (.5 + t * 1.7), .3 + t * .76, -.36 * t);
        m.rotation.z = -side * (.12 + 1.28 * t);
        m.scale.x = side;
        // merged() bakes the reflection into the geometry. Reverse its
        // winding too so both wings retain an outward-facing gilded surface.
        if (side < 0) {
          const indices = m.geometry.index.array;
          for (let k = 0; k < indices.length; k += 3) {
            [indices[k + 1], indices[k + 2]] = [indices[k + 2], indices[k + 1]];
          }
        }
      }
      vanes.push(v);
      shafts.push(s);
    }
  // Preserve the individual vertex colours when batching the vanes.
  const blades = merged(copper, vanes);
  const colors = [];
  for (const v of vanes)
    for (const i of v.geometry.index.array) {
      const c = v.geometry.attributes.color;
      colors.push(c.getX(i), c.getY(i), c.getZ(i));
    }
  blades.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.add(blades, merged(M.gold, shafts));
  return g;
}

function stele(M) {
  const g = new THREE.Group(), stone = T.material(T.jade(), {color: 0x9ed9db, clearcoat: .7, roughness: .38});
  const profile = new THREE.Shape();
  profile.moveTo(-.7, 0);
  profile.lineTo(.7, 0);
  profile.lineTo(.7, 2.2);
  profile.quadraticCurveTo(.46, 2.46, 0, 2.75);
  profile.quadraticCurveTo(-.46, 2.46, -.7, 2.2);
  profile.closePath();
  const stoneBody = new THREE.Mesh(
      new THREE.ExtrudeGeometry(profile, {depth: .25, bevelSize: .09, bevelThickness: .07, bevelSegments: 3}), stone);
  g.add(shade(stoneBody));
  const outline =
      new THREE.CatmullRomCurve3(profile.getPoints(12).map(p => V(p.x * .87, p.y * .89 + .14, .326)), true, 'centripetal');
  g.add(new THREE.Mesh(new THREE.TubeGeometry(outline, 80, .018, 6, true), M.gold));
  const mark = seal(M, .42);
  mark.position.set(0, 1.65, .35);
  g.add(mark);
  // A vertical inscription in the face, below the blossom cartouche.
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 384;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffe7a0';
  ctx.textAlign = 'center';
  ctx.font = 'bold 68px serif';
  [...'青石古文書'].forEach((c, i) => ctx.fillText(c, 96, 66 + i * 75));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const words = new THREE.Mesh(
      new THREE.PlaneGeometry(.54, .99), new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false}));
  words.position.set(0, .7, .34);
  g.add(words);
  return g;
}

let terraces;
function courtHeight(x, z) {
  if (!terraces) return 0;
  const i = Math.floor(x * 4), j = Math.floor(z * 4);
  const top =
      i >= 0 && j >= 0 && i < terraces.w * 4 && j < terraces.h * 4 && Number.isFinite(terraces.H[j * terraces.w * 4 + i]);
  return Math.max(top ? terraces.at(x, z) : WATER, slopeAt(x, z));
}

function buildCourt(E) {
  const S = E.world.scene, M = mats(),
        stone = T.material(T.flags(0x678687, 0x526c70, 'mirrorFlags', 5, .19), {roughness: .56});
  const sides = T.material(T.bricks(0x335957, 5, 'mirrorCourses'), {roughness: .7});
  terraces = levels();
  S.add(terraces.mesh(stone, sides, -4, .48), slopeMesh(stone, .48));
  for (const r of terraces.ramps)
    S.add(stairs(r, stone, M.bronze, .48));
  mirrorWater(E, WATER, [12.5, -1], true);
  const dais = box(sides, 3, -4, -3.5, 22, .42, .0, .6);
  S.add(dais);
  const wings = wingScreen(M);
  wings.position.set(12.5, .45, -1.95);
  S.add(wings);
  const halo = seal(M, 2.2);
  halo.position.set(12.5, 2.35, -2.43);
  S.add(halo);
  const tablet = stele(M);
  tablet.position.set(12.5, 1.05, -.82);
  S.add(tablet);
  S.add(box(M.bronze, 11.45, .42, -1.25, 13.55, .72, -.22, .6), box(M.jade, 11.64, .72, -1.16, 13.36, 1.06, -.38, .6));
  const lit = new THREE.MeshStandardMaterial({color: 0xffdb9d, emissive: 0xffab54, emissiveIntensity: 1.7, roughness: .28});
  // Faceted bronze lamps rise from the water, framing the wings and approach.
  const profile =
      [[.52, -2], [.52, -.35], [.39, -.18], [.32, .0], [.23, .08], [.20, 1.15], [.42, 1.28], [.45, 1.4], [.32, 1.43]];
  const pillar = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(...p)), 8);
  const lantern =
      new THREE.LatheGeometry([[.23, 0], [.31, .1], [.25, .37], [.11, .48]].map(p => new THREE.Vector2(...p)), 8);
  const bronze = [], panes = [], caps = [];
  for (const [x, z, scale] of [
           [2.7, 4, 1.3], [22.3, 4, 1.3], [2.7, 12, .85], [22.3, 12, .85], [9.8, 15, .68], [15.2, 15, .68], [4, -1.1, 1.7],
           [21, -1.1, 1.7]]) {
    const post = new THREE.Mesh(pillar, M.bronze), pane = new THREE.Mesh(lantern, lit);
    post.scale.setScalar(scale);
    post.position.set(x, 0, z);
    pane.scale.setScalar(scale);
    pane.position.set(x, 1.43 * scale, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.33 * scale, .24 * scale, 8), M.gold);
    cap.position.set(x, 1.97 * scale, z);
    bronze.push(post);
    panes.push(pane);
    caps.push(cap);
  }
  S.add(merged(M.bronze, bronze), merged(lit, panes), merged(M.gold, caps));
  lamp(E, 0xffac62, 13, 10, 12.5, 3.2, .1);
  const perimeter =
      [[-4, 4, -.45, 2, 2, 3], [29, 6, -.46, 2.5, 1, 6], [4, -6, -.42, 2.6, .4, 4], [22, -6, -.42, 2.8, 1.2, 7]];
  S.add(forestOf(perimeter, .38));
  E.world.updaters.push((dt, t) => {
    tablet.position.y = 1.12 + .075 * Math.sin(t * .8);
    halo.rotation.z = .08 * Math.sin(t * .21);
    swayPeaches(t);
  });
  layChests(S, M, courtHeight);
}
export const sanctuary = {
  build: buildCourt,
  ground: courtHeight,
  slopes: STAIR_CELLS,
  openChest,
  mood: {
    ...moon,
    bg: 0x344457,
    fog: 0x506375,
    fogD: .021,
    sky: 0xb2d0d2,
    under: 0x534859,
    sun: 0xffcf9c,
    sunI: 2.6,
    bloom: .4,
    env: {top: 0xafc8d0, mid: 0x976e69, low: 0x283844, lights: [[-4, 6, 4, 0xffc996, 3]]}
  }
};
