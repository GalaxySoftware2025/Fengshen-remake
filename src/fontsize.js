// The text's size, the player's pick [the user's call, 2026-11-22: 選單 › 文字大小, 1x, 1.25x, 1.5x]: every
// font-size in style.css is its size times --fs (calc(Npx * var(--fs, 1))), the boxes round the text growing with it.
// Remembered in this browser, as the speed and the picture are; a QA page (&qa) stays at 1, as its shots assume, unless
// &fs=N (tools/qa/fontsize.js). Subscribers (onFontSize) refit what fits itself to the window (the camp: src/camp.js).
const KEY = 'fengshen.fontsize', QA = typeof location !== 'undefined' && /[#&]qa\b/.test(location.hash);
export const SIZES = [1, 1.25, 1.5];   // (2x dropped: the user's call, 2026-11-22)
let v = 0;
if (typeof window !== 'undefined') {
  const q = typeof location !== 'undefined' && location.hash.match(/[#&]fs=([\d.]+)/);
  if (q && SIZES.includes(+q[1])) v = SIZES.indexOf(+q[1]);
  else if (!QA) try { const s = localStorage.getItem(KEY); if (s != null && SIZES[+s]) v = +s; } catch (e) { /* no storage: 1x */ }
}
const subs = [];
export const fontSize = () => SIZES[v];
export const onFontSize = f => subs.push(f);
const apply = () => { if (typeof document !== 'undefined') document.documentElement.style.setProperty('--fs', String(SIZES[v])); };
export function setFontSize(i) {
  if (!SIZES[i] || i === v) return;
  v = i; if (!QA) try { localStorage.setItem(KEY, String(v)); } catch (e) { /* not remembered */ }
  apply(); show(); for (const f of subs) f(SIZES[v]);
}
// the control: 文字大小 [1][1.25][1.5], the picked one lit
let el = null;
function show() { if (el) for (const b of el.querySelectorAll('button')) b.classList.toggle('on', +b.dataset.f === v); }
export function mountFontSize() {
  apply(); el = document.getElementById('fontsize'); if (!el) return;
  for (const ev of ['click', 'pointerdown', 'mousedown']) el.addEventListener(ev, e => e.stopPropagation());
  for (const b of el.querySelectorAll('button')) b.addEventListener('click', () => setFontSize(+b.dataset.f));
  show();
}
