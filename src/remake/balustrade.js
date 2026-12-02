import * as THREE from 'three';
import { box, merged } from '../kit/parts.js';

// Build posts, capstones and rail panels for each continuous run.
export function balustrade(mat, runs, y) {
  const parts = [];
  for (const pts of runs) for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i]; parts.push(box(mat, x - 0.05, y, z - 0.05, x + 0.05, y + 0.42, z + 0.05, 1));
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mat); cap.scale.set(1, 1.3, 1); cap.position.set(x, y + 0.47, z); parts.push(cap);
    if (i + 1 < pts.length) { const [x2, z2] = pts[i + 1], len = Math.hypot(x2 - x, z2 - z), a = Math.atan2(z2 - z, x2 - x), mx = (x + x2) / 2, mz = (z + z2) / 2;
      for (const [y0, y1, t] of [[0.32, 0.38, 0.05], [0.06, 0.26, 0.03]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(len - 0.1, y1 - y0, t), mat); b.position.set(mx, y + (y0 + y1) / 2, mz); b.rotation.y = -a; parts.push(b); } }
  }
  return parts.length ? merged(mat, parts) : new THREE.Group();
}
