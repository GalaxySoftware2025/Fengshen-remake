// 畫面品質 keeps the same three picks and stored values across builds. The desktop picks bound the adaptive renderer
// (battle.js governor). Android holds its scale and passes as picked, even with a mouse connected.
// off: 1 removes ambient occlusion, 2 also removes multisampling, 3 also removes bloom (World.setQuality).
// lamps is the number of set lamps kept. grass is the share of grass tufts kept, with a further cut at a distance
// on Android (src/kit/terrain.js). bloomScale controls the size of the bloom buffers.
const KEY = 'fengshen.quality', QA = typeof location !== 'undefined' && /[#&]qa\b/.test(location.hash);
const WINDOWS = [
  { name: '低', share: 0.5, budget: 6, off: 3, lamps: 0, grass: 0.3 },
  { name: '中', share: 0.7, budget: 8, off: 1, lamps: 4, grass: 0.5 },
  { name: '高', share: 1, budget: 12, off: 0, lamps: Infinity, grass: 1 },
];
const ANDROID = [
  { name: '低', share: 0.46, off: 3, lamps: 0, grass: 0.24, distantGrass: 0.2 },
  { name: '中', share: 0.56, off: 3, lamps: 3, grass: 0.3, distantGrass: 0.25, reuseShadows: true, simpleGrass: true },
  { name: '高', share: 0.74, off: 2, lamps: 6, grass: 0.58, distantGrass: 0.45, bloomScale: 0.6 },
];
const platform = typeof document !== 'undefined' && document.querySelector('meta[name="fengshen-platform"]')?.content;
export const IS_ANDROID = platform === 'android';
export const LEVELS = IS_ANDROID ? ANDROID : WINDOWS;
// Apply each preset's scale to the display ratio, within the pixel budget of the 1440 × 900 reference window.
// A window that large or larger keeps the 1.5 ceiling. test/rescap.mjs covers both phone and desktop sizes.
const REF_PX = 1440 * 900, TOP = 1.5;
export const capOf = (q, w, h, dpr) => q.share * Math.min(dpr || 1, Math.max(TOP, TOP * Math.sqrt(REF_PX / (w * h))));
// For the web build, keep the touch-based default and the presets shared with Windows. #touch can simulate it in QA.
const TOUCH = typeof location !== 'undefined' && (/[#&]touch\b/.test(location.hash) || (!QA && typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches));
export const HOLD = IS_ANDROID || (platform !== 'windows' && TOUCH);
// the grass the frame governor keeps on a computer (battle.js QUALITY level 4: half of it), on top of the pick's share:
// its last step when frames are still late at the smallest scale with every pass off. The grass is drawn per tuft, not
// per pixel: battle 8's meadow (1.1 M triangles) cost the same at any scale [the user's report, 2026-11-22: battle 8 slow]
let grassCut = 1;
export const setGrassCut = k => { grassCut = k; };
export const grassShare = () => (LEVELS[v].grass ?? 1) * grassCut;
let v = HOLD ? 1 : 2;
if (!QA && typeof window !== 'undefined') try {
  const saved = localStorage.getItem(KEY);
  if (saved === '3' && IS_ANDROID) {
    // The former 中低 follows its settings into 中.
    v = 1;
    localStorage.setItem(KEY, '1');
  } else if (saved != null && LEVELS[+saved]) v = +saved;
} catch (e) { /* no storage: the default */ }
const subs = [];
export const quality = () => LEVELS[v];
export const qualityLevel = () => v;
export const onQuality = f => subs.push(f);
export function setQuality(i) {
  if (!LEVELS[i] || i === v) return;
  v = i; if (!QA) try { localStorage.setItem(KEY, String(v)); } catch (e) { /* not remembered */ }
  show(); for (const f of subs) f(LEVELS[v]);
}

// the 60 fps cap [the user's call]: on a 120 or 144 Hz screen the game drew (and lit the GPU) for every refresh. gate(now)
// says whether the frame at now is drawn: at most one in each 1/60 s, kept to a 60 Hz grid (2 ms early still counts, a
// 60 Hz refresh's own jitter); a frame more than one behind starts the grid again from there. test/framecap.mjs
export function frameGate(fps = 60) {
  const F = 1000 / fps; let next = -Infinity;
  return now => { if (now < next - 2) return false; next = now - next > F ? now + F : next + F; return true; };
}

// The selected button is lit.
let el = null;
function show() { if (el) for (const b of el.querySelectorAll('button')) b.classList.toggle('on', +b.dataset.q === v); }
export function mountQuality() {
  el = document.getElementById('quality'); if (!el) return;
  for (const ev of ['click', 'pointerdown', 'mousedown']) el.addEventListener(ev, e => e.stopPropagation());
  for (const b of el.querySelectorAll('button')) b.addEventListener('click', () => setQuality(+b.dataset.q));
  show();
}
