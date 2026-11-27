// The Windows app's cheat code [the user's call, 2026-11-22]: typing "xiaoliangliang" anywhere opens the test page
// (test/index.html, as http://localhost:8766/test/ in a browser: the battles and scenes to jump to). Only in the app (its
// fengshen:// page; &win on a QA page). Its x is no game key; from it on, each letter that goes on with the code is kept
// from the game (the code's I would confirm, its O cancel, its A step left), and the first that does not, or a pause of
// 2 s, lets the keys through again. tools/qa/cheat.js
const CODE = 'xiaoliangliang', PAUSE = 2000;
const PAD_CODE = ['up', 'up', 'down', 'down', 'left', 'left', 'right', 'right', 'cancel', 'cancel'];
const openTests = () => { location.href = 'test/index.html'; };

export function mountCheat() {
  if (!(location.protocol === 'fengshen:' || /[#&]win\b/.test(location.hash))) return;
  let got = 0, at = 0;
  window.addEventListener('keydown', e => {
    const ch = (e.key || '').toLowerCase();
    if (got && performance.now() - at > PAUSE) got = 0;
    if (ch.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) { got = 0; return; }
    if (ch === CODE[got]) got++;
    else { got = ch === CODE[0] ? 1 : 0; if (!got) return; }
    at = performance.now(); e.preventDefault(); e.stopImmediatePropagation();
    if (got === CODE.length) { got = 0; openTests(); }
  }, true);
  window.addEventListener('keyup', e => { if (got && (e.key || '').length === 1) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}

// Android passes one action from each new contact on its on-screen pad. The final tap opens the launcher.
export function touchCheat() {
  const taps = [];
  let at = 0;
  return action => {
    const now = performance.now();
    if (now - at > PAUSE) taps.length = 0;
    at = now;
    taps.push(action);
    if (taps.length > PAD_CODE.length) taps.shift();
    if (!PAD_CODE.every((step, i) => step === taps[i])) return false;
    taps.length = 0;
    openTests();
    return true;
  };
}
