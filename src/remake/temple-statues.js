// The three carvings on 女媧's altar. The profiles are front elevations measured
// in pixels on 004fb4. Each row is [height on map, left edge, right edge,
// depth-radius]; turning the profiles gives the heads, limbs and robes closed
// backs. The carved markings are sampled from the same ROM map as the scene.
import * as THREE from 'three';
import {loadImg} from '../world.js';

const UNIT = 1 / 32;
const jade = ['#162e26', '#2e5140', '#63856a', '#a2bca0', '#d8e4ce'].map(c => new THREE.Color(c));

async function surface() {
  const img = await loadImg('assets/maps/004fb4.png');
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height).data;
  // Only the carving's ink, three jade shades and ivory highlights. At an
  // outline, adjoining lacquer, gold and paving must never tint the stone.
  const tone = (x, y) => {
    const i = 4 * (y * c.width + x), r = data[i], green = data[i + 1], b = data[i + 2];
    if (r === b && green > r) return jade[r < 72 ? 1 : r < 144 ? 2 : 3];
    if (r === green && green === b) return jade[r > 128 ? 4 : 0];
    return jade[1];
  };
  const lower = new THREE.Color();
  return (x, y, target) => {
    x -= .5;
    y -= .5;
    const a = Math.floor(x), b = Math.floor(y);
    const u = x - a, v = y - b;
    target.copy(tone(a, b)).lerp(tone(a + 1, b), u);
    lower.copy(tone(a, b + 1)).lerp(tone(a + 1, b + 1), u);
    return target.lerp(lower, v);
  };
}

function carving(cx, foot, sample, stone) {
  const group = new THREE.Group(), color = new THREE.Color();
  // The original looks down on the figures. Lean the relief back a little and
  // lift forward-projecting features toward that camera, preserving the face.
  const point = (x, y, depth) => new THREE.Vector3(
      (x - cx) * UNIT, ((foot - y) * 1.27 + depth * .68) * UNIT, (depth - (foot - y) * .24) * UNIT);
  function piece(rows, offset = 0, folds = 0) {
    const pos = [], colors = [], idx = [], sides = 64;
    function ring(row) {
      const [y, left, right, thick] = row, rx = (right - left) * .5, mid = (right + left) * .5;
      for (let i = 0; i < sides; i++) {
        const a = i / sides * Math.PI * 2, front = Math.cos(a), x = mid + rx * Math.sin(a);
        const depth = offset + thick * front * (1 + folds * Math.cos(a * 8));
        sample(x, y, color).lerp(jade[2], .22 + .65 * Math.max(0, -front));
        pos.push(...point(x, y, depth).toArray());
        colors.push(color.r, color.g, color.b);
      }
    }
    // Interpolate close enough to preserve the brows, the fingers and the
    // narrow pleats in the stone. End rings taper to a point.
    ring(rows[0]);
    for (let k = 1; k < rows.length; k++) {
      const prev = rows[k - 1], next = rows[k], count = Math.ceil((next[0] - prev[0]) * 3);
      for (let j = 1; j <= count; j++) {
        const t = j / count;
        ring(next.map((value, i) => prev[i] + (value - prev[i]) * t));
      }
    }
    const rings = pos.length / (3 * sides);
    for (let j = 1; j < rings; j++)
      for (let i = 0; i < sides; i++) {
        const a = (j - 1) * sides + i, b = (j - 1) * sides + (i + 1) % sides;
        idx.push(a, a + sides, b, b, a + sides, b + sides);
      }
    for (let i = 1; i < sides - 1; i++) {
      const last = (rings - 1) * sides;
      idx.push(0, i, i + 1, last, last + i + 1, last + i);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, stone));
  }
  function cord(path, radius, mat, closed = false) {
    const line = new THREE.CatmullRomCurve3(path.map(p => point(...p)), closed);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(line, 48, radius * UNIT, 8, closed), mat));
  }
  return {group, piece, cord};
}

function goddess(make, dark) {
  const {group, piece, cord} = make(128, 71.8);
  // Rounded knees below the bodice, the overlapping bands of robe across the lap.
  piece(
      [
        [56, 126, 130, 1], [59, 124, 132, 2.5], [64, 123, 133, 3], [66, 121.4, 134.6, 3.7],
        [68.6, 121.7, 134.4, 4.4], [70.5, 124, 132, 3.1], [71.6, 126, 130, 1.5]
      ],
      0, .05);
  piece(
      [
        [54.9, 126.4, 129.7, 1.6], [56.7, 123.1, 132.8, 2.2], [59, 123.2, 132.6, 2.8],
        [62.8, 124.7, 131.2, 2], [65.2, 126, 130, 1.8]
      ],
      .8);
  // Her two sleeves are different in the map: one sweeps down to the
  // left, the other folds up beside her cheek.
  piece(
      [
        [55.3, 123.1, 124.6, 1], [57, 121, 125, 2], [59.2, 118.4, 124.3, 2.4], [61.7, 117.6, 122.5, 2.5],
        [64.4, 118.6, 120.5, 1]
      ],
      .8, .08);
  piece(
      [
        [53.6, 135, 136, 1], [55.3, 133.8, 137.7, 1.8], [57.4, 133.3, 139.2, 2.1], [59.3, 132, 138.4, 2.3],
        [62.4, 131.2, 136.4, 2.5], [64.3, 133, 134.7, 1.2]
      ],
      1, .05);
  piece(
      [[60.7, 126.4, 129.2, 1], [62, 125.4, 130.6, 1.4], [64, 125.4, 130.4, 1.7], [66.4, 126.8, 129.4, .9]],
      2.5);
  // Jaw, cheeks and brow under the scalloped hairline.
  piece(
      [
        [47.5, 126, 130, 1.2], [49.2, 124.3, 131.7, 2.4], [51.2, 124.1, 131.8, 3], [53.7, 125.1, 130.9, 2.7],
        [55.5, 127, 129.2, 1.7]
      ],
      1.3);
  piece(
      [
        [42.8, 126, 130, 1.4], [44.3, 123, 133, 2.9], [46.6, 121.5, 134.5, 3.2], [48.5, 122.4, 133.7, 3],
        [50.4, 124, 131.8, 1.7]
      ],
      -.2);
  for (const sign of [-1, 1]) {
    const path = pts => pts.map(([x, y, z]) => [128 + sign * x, y, z]);
    cord(
        path([
          [.5, 44.3, 0], [1.7, 41.4, 0], [4.4, 40.7, -.2], [7.1, 42.6, -.2], [7.7, 44.8, 0], [6.1, 46.5, .3],
          [4.6, 45.3, .8]
        ]),
        .84, dark, true);
    cord(
        path([
          [2.4, 56.8, -1], [7.4, 51.2, -1.2], [12.3, 46.8, -1.3], [14.4, 48.5, -1.2], [14.9, 52, -.9],
          [14, 54.1, -.7], [11.1, 54.6, -.35], [8.9, 56.8, 0]
        ]),
        .47, dark);
  }
  return group;
}

function boy(make) {
  const {group, piece} = make(100.5, 80.7);
  // The divided tunic ends above two distinct outward-pointing boots.
  piece(
      [
        [69, 97, 100, 1.4], [72, 96.1, 100.3, 2.2], [75.2, 96.5, 99.3, 1.6], [76.8, 95, 99.4, 1.8],
        [78.8, 93.6, 98.6, 2.2], [80.6, 94.2, 97.1, 1]
      ],
      .4);
  piece(
      [
        [69, 101, 104, 1.4], [72, 100.8, 104.9, 2.2], [75.2, 101.7, 104.5, 1.6], [76.8, 101.5, 105.6, 1.8],
        [78.8, 102, 107.5, 2.2], [80.6, 104, 106.7, 1]
      ],
      .4);
  piece(
      [
        [63.8, 99, 102, 1], [65.2, 96.2, 104.9, 2.8], [68.8, 96, 105, 3], [71.5, 95.3, 105.6, 2.5],
        [73.7, 96, 105.1, 2.4], [75.4, 97.5, 103.5, 1.4]
      ],
      0, .09);
  for (const sign of [-1, 1]) {
    const sleeve = [
      [64, 3.4, 5.2, 1], [65.7, 3.9, 6.9, 1.6], [67.5, 4.8, 8.9, 2.2], [69.5, 5.6, 8.7, 1.8],
      [72.2, 6.2, 9.8, 1.1]
    ];
    piece(sleeve.map(([y, l, r, d]) => [y, 100.5 + (sign > 0 ? l : -r), 100.5 + (sign > 0 ? r : -l), d]), .5);
  }
  piece(
      [
        [56.1, 98.8, 102, 1], [58.1, 95.8, 105.3, 2.8], [60.8, 95.5, 105.2, 3.1], [63.2, 96.9, 104.1, 2.5],
        [65.6, 99, 102.2, 1.5]
      ],
      1.1);
  piece([[54, 98, 102.8, 1.6], [55.6, 95.5, 105, 2.7], [57.8, 94.3, 106.7, 3.1], [60, 95, 106, 2.6]], -.1);
  piece([[50, 99, 101.5, .9], [51, 97.8, 103, 1.8], [53.5, 98.1, 102.7, 1.8], [55.3, 98.6, 102.5, 1.5]], -.3);
  return group;
}

function girl(make) {
  const {group, piece} = make(155.5, 80.8);
  piece(
      [
        [64, 153.5, 157.6, 1], [66.3, 151.6, 159.4, 2], [71.8, 152.2, 159, 2.2], [74.5, 151.4, 159.5, 2.7],
        [77.7, 149.8, 161.6, 3.2], [79.9, 150.5, 160.9, 2.9], [80.7, 151.5, 160, 2.5]
      ],
      0, .07);
  // Paired broad cuffs hide her hands; the continuous skirt covers the feet.
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? 151.9 : 159.4;
    piece(
        [
          [65.2, side - .5, side + .5, 1], [67.2, side - 2.5, side + 2.4, 2.1],
          [69.6, side - 3.6, side + 3.5, 2.4], [71.6, side - 3.4, side + 3.1, 2.6],
          [73.1, side - 1.7, side + 1, 1.6]
        ],
        1.3);
  }
  piece(
      [
        [55.5, 153.4, 157.3, 1], [57.3, 150.9, 160.2, 2.8], [60.2, 150.4, 160.4, 3.1],
        [63.1, 151.5, 159.3, 2.5], [65.3, 154.1, 157.2, 1.2]
      ],
      1.1);
  piece(
      [[53.6, 153.3, 157.3, 1], [55.3, 150.2, 160.8, 2.8], [57.6, 150, 161, 3], [60.2, 151, 160, 2.2]], -.4);
  for (const cx of [150.1, 160.7]) {
    piece(
        [
          [51.6, cx - .8, cx + .6, 1], [52.8, cx - 2.1, cx + 1.8, 1.7], [54.8, cx - 2.6, cx + 2.7, 2.4],
          [56.7, cx - 1.6, cx + 1.8, 1.6], [57.2, cx - .4, cx + .6, .8]
        ],
        -.5);
  }
  return group;
}

export async function altarStatues() {
  const sample = await surface(),
        stone = new THREE.MeshStandardMaterial({vertexColors: true, roughness: .57});
  const dark = new THREE.MeshStandardMaterial({color: jade[1], roughness: .53});
  const make = (cx, foot) => carving(cx, foot, sample, stone);
  return [boy(make), goddess(make, dark), girl(make)];
}
