// The touch pad: a phone's controls [the user's call, 2026-11-18: the Android app gets a virtual control panel]. On a
// touch screen (pointer: coarse; &touch shows it anywhere, for QA) a D-pad at the left and 確定 / 取消 at the right, with
// small buttons over them: 選單 (the menu, in the middle of the screen), 加速 (held), 跳過, and in a battle the camera's
// turns and the enemies' reach. Each button is a
// key of src/keys.js: it sends the same keydown / keyup the keyboard does, to window, so every screen answers it as it
// answers the keyboard (no screen has touch code of its own). The D-pad is one pad, read by the angle from its centre:
// a thumb slides from one direction to the next; a held direction repeats as a held key does (after 0.35 s, every 0.11 s).
// A tap on the game itself is a click, as before. Android's back button is 取消 (window.__back, MainActivity.java).
import { KEYS, tapOr, menuLayer } from './keys.js';
import { touchCheat } from './cheat.js';
import { mountPadLayout } from './padlayout.js';

const ANDROID = document.querySelector('meta[name="fengshen-platform"]')?.content === 'android';
const SHOW = ANDROID || /[#&]touch\b/.test(location.hash) || (matchMedia('(pointer: coarse)').matches && !/[#&]qa\b/.test(location.hash));
let layout = null;
export const supportsPadEditor = () => ANDROID;
export const editTouchpad = () => layout?.edit();
const KEY_OF = code => code.startsWith('Key') ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code;
export function press(action, type = 'keydown', repeat = false) {
  const code = KEYS[action][0];
  window.dispatchEvent(new KeyboardEvent(type, { code, key: KEY_OF(code), repeat, bubbles: true, cancelable: true }));
}
export const pressed = action => { press(action, 'keydown'); press(action, 'keyup'); };
window.__back = () => pressed('cancel');

const HOLD = 350, EVERY = 110;
function dpad(el, onTap) {
  let id = null, dir = null, tm = null, layer;
  const sameLayer = () => {
    if (layer === menuLayer()) return true;
    layer = undefined;
    set(null);
    return false;
  };
  const set = d => {
    if (d === dir) return;
    if (dir) { press(dir, 'keyup'); el.classList.remove('on-' + dir); }
    clearTimeout(tm); clearInterval(tm); dir = d;
    if (!d) return;
    el.classList.add('on-' + d); press(d);
    tm = setTimeout(() => {
      if (sameLayer()) tm = setInterval(() => { if (sameLayer()) press(d, 'keydown', true); }, EVERY);
    }, HOLD);
  };
  const read = e => {
    const r = el.getBoundingClientRect(), x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(x, y) < r.width * 0.12) return dir;   // (the dead centre: keep the direction held)
    return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
  };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); if (id != null) return;
    id = e.pointerId; layer = menuLayer(); el.setPointerCapture(id);
    const direction = read(e);
    onTap?.(direction);
    set(direction);
  });
  el.addEventListener('pointermove', e => { if (e.pointerId === id && sameLayer()) set(read(e)); });
  const end = e => { if (e.pointerId !== id) return; id = null; set(null); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
}
function button(el, action, held, onTap) {
  let id = null;
  // 選單: no key of its own; it opens (or folds) the menu, in the middle of the screen (src/gamemenu.js) [the user's call,
  // 2026-11-22: on a phone 選單 is the pad's, not a button at the top left]
  const act = action === 'menu' ? () => window.dispatchEvent(new CustomEvent('gmenu')) : () => { press(action); if (!held) press(action, 'keyup'); };
  el.addEventListener('pointerdown', e => {
    e.preventDefault(); if (id != null) return;
    id = e.pointerId; el.setPointerCapture(id); el.classList.add('on');
    if (!onTap?.(action)) act();
  });
  const end = e => { if (e.pointerId !== id) return; id = null; el.classList.remove('on'); if (held) press(action, 'keyup'); };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) el.addEventListener(t, end);
}

export function mountTouchpad({ fieldTaps = false } = {}) {
  if (!SHOW || document.getElementById('touchpad')) return;
  document.documentElement.classList.add('touch');
  for (const el of document.querySelectorAll('.t-press')) el.textContent = tapOr(el.textContent);   // (the title's prompt: 點擊開始)
  const pad = document.createElement('div'); pad.id = 'touchpad';
  pad.innerHTML = `<div class="tp-left"><div class="tp-dpad" data-act="dpad"><i class="u"></i><i class="d"></i><i class="l"></i><i class="r"></i></div></div>
    <div class="tp-right"><div class="tp-utility"><div class="tp-small"><b data-act="menu" class="tp-menu">選單</b><b data-act="fast" data-held="1">加速</b><b data-act="skip">跳過</b></div>
      <div class="tp-small tp-battle"><b data-act="turnLeft">⟲</b><b data-act="danger">範圍</b><b data-act="turnRight">⟳</b></div></div>
      <div class="tp-actions"><b class="tp-big tp-ok" data-act="ok">確定</b><b class="tp-big tp-cancel" data-act="cancel">取消</b></div></div>
    <div class="tp-top"><b class="tp-toggle"></b><b data-act="menu" class="tp-gm">選單</b></div>`;
  document.body.appendChild(pad);
  const onTap = ANDROID ? touchCheat() : null;
  dpad(pad.querySelector('.tp-dpad'), onTap);
  // the D-pad's right edge (CSS px), for the dialogue box to start past it (style.css html.touch #dialog): the D-pad, 20% larger,
  // lay over a line's first words [the user's call, 2026-11-22]. Again as the window or the pad's size changes
  // (and --padR, how far in from the right its buttons' area reaches: the title's boxes keep between the two)
  const edge = () => {
    const root = document.documentElement;
    if (layout?.editing) return;
    const r = pad.querySelector('.tp-dpad').getBoundingClientRect(), q = pad.querySelector('.tp-right').getBoundingClientRect();
    const [left, right] = layout?.bounds() || [r.width ? r.right : 0, q.width ? innerWidth - q.left : 0];
    const l = Math.ceil(left) + 'px', h = Math.ceil(right) + 'px';
    if (root.style.getPropertyValue('--padL') === l && root.style.getPropertyValue('--padR') === h) return;
    root.style.setProperty('--padL', l);
    root.style.setProperty('--padR', h);
    window.dispatchEvent(new Event('padlayoutchange'));
  };
  if (ANDROID) layout = mountPadLayout(pad, edge);
  edge(); addEventListener('resize', edge); for (const e of pad.querySelectorAll('.tp-dpad, .tp-right')) new ResizeObserver(edge).observe(e);
  for (const b of pad.querySelectorAll('b[data-act]')) button(b, b.dataset.act, !!b.dataset.held, onTap);
  // the button at the top left: hides the pad, and shows it again [the user's call, 2026-11-23: "on the top left, add a
  // button that can be tabbed to show/display virtual controller", for the Android consoles with buttons of their own].
  // Hidden, 選單 stands beside the toggle outside the title, the dialogue box is centered, and field taps stay blocked.
  // The choice is kept in localStorage. See tools/qa/padtoggle.js.
  const tog = pad.querySelector('.tp-toggle');
  let off = false; try { off = localStorage.getItem('padOff') === '1'; } catch (e) { /* (storage blocked: shown) */ }
  const setOff = v => {
    off = v; document.documentElement.classList.toggle('pad-off', v); tog.textContent = v ? '顯示按鍵' : '隱藏按鍵';
    try { if (v) localStorage.setItem('padOff', '1'); else localStorage.removeItem('padOff'); } catch (e) { /* (kept for this visit only) */ }
    if (!v) edge();
  };
  setOff(off);
  tog.addEventListener('pointerdown', e => { e.preventDefault(); onTap?.('toggle'); tog.classList.add('on'); setOff(!off); });
  for (const t of ['pointerup', 'pointercancel']) tog.addEventListener(t, () => tog.classList.remove('on'));
  pad.addEventListener('contextmenu', e => e.preventDefault());
  // Allow taps on specific UI targets before events can reach the field. Android allows direct 選單 taps when the
  // player hides the pad. Screens that hide the entire touchpad element handle their own touches.
  const OPEN = '#touchpad, #ld';
  const TOOLS = 'body.tools :is(#pg, .pg-fly, #pg-pop)';
  const BLOCKED = '#hud.hidden, #dialog:not(.hidden)';
  const guard = e => {
    if (!e.isTrusted || getComputedStyle(pad).display === 'none') return;
    const t = e.target;
    if (t?.closest?.(OPEN + ', #controls:is(.quick-records, .pad-editor) .panel')) return;
    const menuTargets = off
      ? '#gmenu.open .gm-panel, #controls:not(.hidden).title-confirm .panel'
      : '#gmenu.open :is(.gm-pad, .gm-quick-save, .gm-quick-load)';
    if (ANDROID && t?.closest?.(menuTargets)) return;
    // Android's arena and free placement use the canvas. The test toolbar has its own touch targets.
    const move = e.type.endsWith('move');
    if (ANDROID && ((fieldTaps && t?.id === 'gl') || (!move && t?.closest?.(TOOLS))) && !menuLayer() && !document.querySelector(BLOCKED)) return;
    e.stopImmediatePropagation(); if (e.cancelable && !move) e.preventDefault();
  };
  for (const t of ['pointerdown', 'pointerup', 'pointermove', 'pointercancel', 'mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'touchstart', 'touchend', 'touchmove', 'contextmenu']) window.addEventListener(t, guard, { capture: true, passive: false });
  // its two areas (the D-pad's, the buttons' with the gaps between them) are the pad's alone [the user's call, 2026-11-21:
  // a thumb held on the D-pad moved the battle's cursor to the cell under it, the battle taking each slight shift for a
  // pointer over the field]: nothing that starts or moves in them goes on to the game (its buttons have acted by then:
  // their own listeners run first); a touch on a gap does nothing (no mouse events or click after it)
  for (const zone of pad.querySelectorAll('.tp-left, .tp-right, .tp-top')) {
    for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'touchstart', 'touchmove', 'touchend', 'wheel']) zone.addEventListener(t, e => e.stopPropagation());
    zone.addEventListener('pointerdown', e => e.preventDefault());
  }
  // the battle's buttons only in a battle (the camera's turns and the reach mean nothing elsewhere)
  setInterval(() => { const w = window.__remake && window.__remake.world; pad.classList.toggle('in-battle', typeof w === 'string' && w.startsWith('battle')); }, 500);
}
