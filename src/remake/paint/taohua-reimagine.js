import * as T from '../../kit/paint.js';

// a peach tree's bark: dark grey-brown, smooth between ring-like bands (lenticels) and long shallow fissures, lichen pale
// here and there (u round the branch, v along it)
export function barkTex() {
  return ['trBark3', 512, (u, v, o) => {
    const n = T.fbm(u, v, 4, 4, 1821), f = T.fbmA(u, v, 16, 3, 3, 1822), band = T.smooth(0.82, 0.95, T.pnoise(u * 3, v * 70, 3, 1823, 70));
    const fis = T.smooth(0.06, 0.0, Math.abs(T.fbmA(u, v, 10, 3, 3, 1824) - 0.5)), lich = T.smooth(0.66, 0.8, T.fbm(u, v, 9, 3, 1825));
    let c = T.mixc([0.3, 0.24, 0.21], [0.48, 0.4, 0.35], n * 0.6 + f * 0.4);
    c = T.mixc(c, [0.56, 0.48, 0.42], band * 0.5); c = T.mixc(c, [0.14, 0.11, 0.09], fis * 0.75); c = T.mixc(c, [0.55, 0.58, 0.48], lich * 0.4);
    o.c = c; o.h = 0.5 + n * 0.15 - fis * 0.35 + band * 0.08; o.r = 0.85;
  }, 3];
}
