// The Android editor stores positions as fractions of each group's available travel.
import * as Keys from './keys.js';

const STORAGE = 'fengshen.pad.layout';
const GROUPS = [
  ['.tp-left', '方向鍵'],
  ['.tp-actions', '確定／取消'],
  ['.tp-utility', '功能鍵'],
];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const unit = n => clamp(n, 0, 1);
function read() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE));
    return GROUPS.map((_, i) => {
      const p = data?.[i];
      return p && [p.x, p.y, p.scale].every(Number.isFinite)
        ? { x: unit(p.x), y: unit(p.y), scale: clamp(p.scale, 0.65, 1.5) } : null;
    });
  } catch (e) { return GROUPS.map(() => null); }
}

export function mountPadLayout(pad, onBounds) {
  const parts = GROUPS.map(([selector]) => pad.querySelector(selector));
  const root = document.documentElement;
  let saved = read(), draft = null;
  function area(part, scale) {
    const css = getComputedStyle(pad);
    const inset = side => parseFloat(css.getPropertyValue('--tp-safe-' + side)) || 0;
    const x = inset('left'), y = inset('top');
    const width = Math.max(1, innerWidth - x - inset('right'));
    const height = Math.max(1, innerHeight - y - inset('bottom'));
    const fit = Math.min(scale, width / Math.max(1, part.offsetWidth), height / Math.max(1, part.offsetHeight));
    return { x, y, w: Math.max(0, width - part.offsetWidth * fit), h: Math.max(0, height - part.offsetHeight * fit), fit };
  }
  function update() {
    for (const [i, part] of parts.entries()) {
      const position = (draft || saved)[i];
      part.classList.toggle('tp-positioned', !!position);
      if (!position) {
        part.style.left = part.style.top = part.style.transform = '';
        continue;
      }
      const { x, y, w, h, fit } = area(part, position.scale);
      part.style.left = x + w * position.x + 'px';
      part.style.top = y + h * position.y + 'px';
      part.style.transform = 'scale(' + fit + ')';
    }
    onBounds();
  }
  function bounds() {
    if (!saved.some(Boolean) || root.classList.contains('pad-off')) return null;
    let left = 0, right = 0;
    const mid = innerWidth / 2, limit = innerWidth * 0.34;
    for (const part of parts) {
      const r = part.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.left + r.width / 2 < mid) left = Math.max(left, r.right);
      else right = Math.max(right, innerWidth - r.left);
    }
    return [Math.min(left, limit), Math.min(right, limit)];
  }
  window.addEventListener('resize', update);
  const observer = new ResizeObserver(update);
  for (const part of parts) observer.observe(part);
  // The first layout runs after mountTouchpad has retained this editor.
  requestAnimationFrame(update);

  async function edit() {
    if (draft) return;
    const box = document.getElementById('controls');
    box.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-labelledby="pad-heading">
      <h3 id="pad-heading">調整鍵盤</h3><p>拖曳控制區移動位置，選擇控制區調整大小。</p>
      <div class="pad-groups"></div><label class="pad-size">大小 <input type="range" min="65" max="150" step="5" value="100"><output>100%</output></label>
      <div class="bar"><button data-reset>恢復預設</button><button data-cancel>取消</button><button data-save>套用</button></div></div>`;
    draft = saved.map(p => p && { ...p });
    box.classList.add('pad-editor');
    box.classList.remove('hidden');
    root.classList.add('pad-editing');
    pad.classList.add('editing');
    update();

    const groupButtons = box.querySelector('.pad-groups'), slider = box.querySelector('input'), output = box.querySelector('output');
    let picked = 0, drag = null;
    function pick(i) {
      picked = i;
      slider.value = Math.round((draft[i]?.scale || 1) * 100);
      output.value = slider.value + '%';
      for (const [j, part] of parts.entries()) {
        const active = i === j;
        part.classList.toggle('tp-selected', active);
        groupButtons.children[j].setAttribute('aria-pressed', active ? 'true' : 'false');
      }
    }
    for (const [i, [, label]] of GROUPS.entries()) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => pick(i);
      groupButtons.append(b);
    }
    pick(0);
    function set(i, scale, left, top) {
      const a = area(parts[i], scale);
      draft[i] = { scale, x: a.w ? unit((left - a.x) / a.w) : 0, y: a.h ? unit((top - a.y) / a.h) : 0 };
      update();
    }
    slider.oninput = () => {
      const r = parts[picked].getBoundingClientRect(), scale = +slider.value / 100, next = area(parts[picked], scale);
      set(picked, scale, r.left + (r.width - parts[picked].offsetWidth * next.fit) / 2,
        r.top + (r.height - parts[picked].offsetHeight * next.fit) / 2);
      output.value = slider.value + '%';
    };
    box.querySelector('[data-reset]').onclick = () => { draft = parts.map(() => null); update(); pick(picked); };
    const start = e => {
      const i = parts.findIndex(part => part.contains(e.target));
      if (i < 0) return;
      e.preventDefault(); e.stopImmediatePropagation();
      if (drag) return;
      pick(i);
      const r = parts[i].getBoundingClientRect();
      drag = { i, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top };
      parts[i].setPointerCapture(e.pointerId);
    };
    const move = e => {
      if (drag?.id !== e.pointerId) return;
      e.stopImmediatePropagation();
      set(drag.i, draft[drag.i]?.scale || 1, e.clientX - drag.dx, e.clientY - drag.dy);
    };
    const end = e => { if (drag?.id === e.pointerId) drag = null; };
    const keep = e => e.stopPropagation();
    const stopped = ['pointerdown', 'pointermove', 'pointerup', 'click'];
    pad.addEventListener('pointerdown', start, true);
    pad.addEventListener('pointermove', move, true);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(event, end, true);
    for (const event of stopped) box.addEventListener(event, keep);
    await new Promise(resolve => {
      const key = e => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        e.stopImmediatePropagation();
        if (e.target === slider && e.code.startsWith('Arrow')) return;
        if (e.code === 'Tab' || e.code === 'Enter' && e.target.closest('button')) return;
        e.preventDefault();
        if (e.code === 'Escape' || Keys.is(e, 'cancel')) finish(false);
      };
      const finish = apply => {
        if (apply) {
          saved = draft;
          try { localStorage.setItem(STORAGE, JSON.stringify(saved)); } catch (e) { /* usable for this session */ }
        }
        window.removeEventListener('keydown', key, true);
        box.classList.remove('pad-editor');
        box.classList.add('hidden');
        root.classList.remove('pad-editing');
        pad.classList.remove('editing');
        draft = null;
        for (const part of parts) part.classList.remove('tp-selected');
        update();
        resolve();
      };
      window.addEventListener('keydown', key, true);
      box.querySelector('[data-save]').onclick = () => finish(true);
      box.querySelector('[data-cancel]').onclick = () => finish(false);
    });
    pad.removeEventListener('pointerdown', start, true);
    pad.removeEventListener('pointermove', move, true);
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.removeEventListener(event, end, true);
    for (const event of stopped) box.removeEventListener(event, keep);
  }
  return { bounds, edit, get editing() { return !!draft; } };
}
