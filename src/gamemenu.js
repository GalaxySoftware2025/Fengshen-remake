// The menu at the top left [the user's call, 2026-11-08; the top right until 2026-11-20]: 選單 folds out 遊戲速度 (the game speed, src/speed.js), 畫面品質
// (the picture quality: 低 / 中 / 高, src/quality.js), 音量 (the volume: 0-100%, src/audio.js),
// 勝利條件 (the battle's name and conditions, as its brief words them; only in a battle or its camp, not a story scene) and
// 控制按鍵 (the controls page, as a first visit shows it). Folded, the button shows the speed when it is not ×1 (speed.js). A click
// outside, O or Esc folds it again (that click or key does nothing else); outside a story scene the keyboard's Esc opens
// it, its rows then gone through by the arrows and I. A page opened from it pauses the game (speed.js
// pause) until a click, I, O or Space closes it.
import * as Keys from './keys.js';
import { keynav } from './keynav.js';
import { padConnected } from './gamepad.js';
import { pause } from './speed.js';
import { D } from './rules.js';
import { FX } from './battle.js';
import { titleQuestion } from './camp.js';
import * as Save from './save.js';
import { supportsPadEditor, editTouchpad } from './touchpad.js';
import { sfx, SFX } from './audio.js';

const $ = id => document.getElementById(id);
const MENU_POINTERS = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'mousedown', 'mouseup', 'click'];
const keepPointer = e => e.stopPropagation();

// the controls page (#controls): resolves when closed; on a touch screen (the pad shown: html.touch) the pad's buttons,
// with a controller connected its buttons (src/gamepad.js)
export const showControls = () => showPanel('<div class="panel"><h3>操作說明</h3><table>' + (document.documentElement.classList.contains('touch') ? Keys.TOUCH_HELP : padConnected() ? Keys.PAD_HELP : Keys.HELP).map(h => `<tr><td>${h.pre ? `<small>${h.pre}</small>` : ''}${h.caps.map(c => `<kbd>${c}</kbd>`).join('')}${h.also ? `<small>${h.caps.length ? '或 ' : ''}${h.also}</small>` : ''}</td><td>${h.what}</td></tr>`).join('') +
  `</table><div class="press">${Keys.tapOr('點擊或按 I 繼續')}</div></div>`);
// the battle's conditions, as its brief words them (main.js brief)
const showConditions = () => showPanel(`<div class="panel cond-panel"><h3>勝利條件</h3><h2>${D.name}</h2><div class="cond"><div><b>勝利條件</b>${FX.winText || D.win.join(' · ')}</div><div><b>敗北條件</b>${FX.loseText || D.lose.join(' · ')}</div></div><div class="press">${Keys.tapOr('點擊或按 I 繼續')}</div></div>`);
// a page over the game (#controls): resolves when closed; every key and click while it shows is its own
function showPanel(html) {
  const box = $('controls');
  box.innerHTML = html;
  box.classList.remove('hidden');
  return new Promise(res => {
    const key = e => { e.preventDefault(); e.stopImmediatePropagation(); if (['ok', 'cancel', 'fast'].some(a => Keys.is(e, a))) done(); };
    // closed by a click begun on it: the tap on the pad's 確定 that opened it (the pad then hidden) went on to a click on the
    // page under the finger and closed it at once [the user's report, 2026-11-22: 勝利條件, 控制按鍵 on a phone]
    let armed = false; const arm = () => { armed = true; };
    const click = e => { e.stopPropagation(); if (armed) done(); };
    // on a touch screen nothing of a tap on it goes on to the game (the battle follows the finger: its cursor moved)
    const keep = e => e.stopPropagation(), EV = ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'mousemove', 'mouseup', 'touchstart', 'touchmove', 'touchend'], touch = document.documentElement.classList.contains('touch');
    const done = () => { box.removeEventListener('click', click); box.removeEventListener('pointerdown', arm); box.removeEventListener('mousedown', arm); if (touch) for (const t of EV) box.removeEventListener(t, keep); window.removeEventListener('keydown', key, true); box.classList.add('hidden'); res(); };
    box.addEventListener('pointerdown', arm); box.addEventListener('mousedown', arm); if (touch) for (const t of EV) box.addEventListener(t, keep);
    box.addEventListener('click', click); window.addEventListener('keydown', key, true);
  });
}

function confirmTitle() {
  const box = $('controls');
  box.innerHTML = '<div class="panel" role="dialog" aria-modal="true" aria-labelledby="return-title"><h3 id="return-title">回到標題</h3></div>';
  return new Promise(resolve => {
    const done = confirmed => {
      nav.stop();
      window.removeEventListener('keydown', key, true);
      box.classList.add('hidden');
      box.classList.remove('title-confirm');
      resolve(confirmed);
    };
    const no = () => done(false);
    const key = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code === 'Escape' && !e.repeat) no();
    };
    const question = titleQuestion('回到標題', true, () => done(true), no);
    box.firstElementChild.append(question);
    box.classList.add('title-confirm');
    box.classList.remove('hidden');
    const nav = keynav(box, { items: 'button', start: () => question.querySelector('.on'), back: no });
    nav.focus(question.querySelector('.on'), true);
    window.addEventListener('keydown', key, true);
  });
}

export function showQuickRecords(mode, record) {
  const box = $('controls'), saving = mode === 'save';
  const label = saving ? '即時存檔' : '即時讀檔';
  box.innerHTML = `<div class="panel quick-panel" role="dialog" aria-modal="true" aria-labelledby="quick-heading">
    <h3 id="quick-heading">${label}</h3><div class="quick-slots"></div><div class="quick-confirm"></div><div class="bar"><output aria-live="polite"></output><button>返回</button></div></div>`;
  box.classList.add('quick-records');
  box.classList.remove('hidden');
  return new Promise(resolve => {
    const slots = box.querySelector('.quick-slots'), prompt = box.querySelector('.quick-confirm');
    const back = box.querySelector('.bar button'), status = box.querySelector('output');
    let selected = null;
    function decline() {
      prompt.replaceChildren();
      const row = selected;
      selected = null;
      for (const b of slots.children) b.disabled = b.dataset.empty === '1' && !saving;
      back.disabled = false;
      nav.focus(row || back);
    }
    function done(slot) {
      nav.stop();
      window.removeEventListener('keydown', key, true);
      box.classList.add('hidden');
      box.classList.remove('quick-records');
      resolve(slot);
    }
    function key(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (Keys.dirOf(e) || Keys.is(e, 'ok') || Keys.is(e, 'cancel')) return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (e.code === 'Escape' && !e.repeat) cancel();
    }
    const cancel = () => selected ? decline() : done(null);
    back.onclick = cancel;
    const nav = keynav(box, { items: 'button', start: () => slots.querySelector('button:not(:disabled)') || back,
      prefer: '.lask button.on', groups: ['.quick-panel'], back: cancel });
    function draw() {
      slots.replaceChildren();
      for (const [i, { slot, state }] of Save.quickList().entries()) {
        const row = document.createElement('button'), slotName = '記錄' + (i + 1);
        row.type = 'button';
        row.dataset.slot = slot;
        row.dataset.empty = state ? '0' : '1';
        row.disabled = !saving && !state;
        for (const text of [slotName, state?.place || '空白', state ? new Date(state.at).toLocaleString() : '']) {
          const span = document.createElement('span');
          span.textContent = text;
          row.append(span);
        }
        row.onclick = () => {
          status.value = '';
          selected = row;
          for (const button of slots.children) button.disabled = true;
          back.disabled = true;
          const action = saving ? (state ? '覆蓋' : '儲存至') : '讀取';
          prompt.append(titleQuestion(action + slotName, !saving, () => {
            if (!saving) return done(slot);
            if (!Save.write(slot, record)) { status.value = '無法儲存即時存檔'; return decline(); }
            sfx(SFX.saved);
            status.value = '已儲存至' + slotName;
            decline();
            draw();
            nav.focus(slots.querySelector(`[data-slot="${slot}"]`));
          }, decline));
        };
        slots.append(row);
      }
    }
    window.addEventListener('keydown', key, true);
    draw();
    nav.focus(slots.querySelector('button:not(:disabled)') || back, true);
  });
}

export function mountMenu({ quickState, canQuickSave, loadQuick, notify } = {}) {
  const root = $('gmenu'), panel = root.querySelector('.gm-panel');
  const isOpen = () => !panel.classList.contains('hidden');
  const fold = open => { panel.classList.toggle('hidden', !open); root.classList.toggle('open', open); };
  // Keep the dialog's closing click here even after its button hides the overlay.
  for (const layer of [root, $('controls')]) for (const event of MENU_POINTERS) layer.addEventListener(event, keepPointer);
  // A held key belongs to the screen where it was pressed, including controller repeats.
  const pressedIn = new Map();
  window.addEventListener('keydown', e => {
    const key = e.code || e.key, layer = Keys.menuLayer();
    if (!e.repeat) pressedIn.set(key, layer);
    else if (pressedIn.has(key) && pressedIn.get(key) !== layer) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('keyup', e => pressedIn.delete(e.code || e.key), true);
  window.addEventListener('blur', () => pressedIn.clear());
  // 勝利條件 only where there is a battle to tell of: on its field or in its camp (not a story scene, nor the title)
  const inBattle = () => !!(D.win && D.name) && [$('hud'), $('camp')].some(e => e && !e.classList.contains('hidden'));
  const quickSave = root.querySelector('.gm-quick-save'), padEditor = root.querySelector('.gm-pad');
  padEditor.classList.toggle('hidden', !supportsPadEditor());
  const update = () => {
    root.querySelector('.gm-cond').classList.toggle('hidden', !inBattle());
    quickSave.disabled = !canQuickSave?.();
  };
  root.querySelector('.gm-open').addEventListener('click', () => { update(); fold(!isOpen()); });
  const page = show => async () => { fold(false); pause(true); try { await show(); } finally { pause(false); } };
  root.querySelector('.gm-cond').addEventListener('click', page(showConditions));
  root.querySelector('.gm-keys').addEventListener('click', page(showControls));
  padEditor.addEventListener('click', page(editTouchpad));
  quickSave.addEventListener('click', page(async () => {
    const record = quickState?.();
    if (record) await showQuickRecords('save', record);
    else notify?.('目前無法即時存檔');
  }));
  root.querySelector('.gm-quick-load').addEventListener('click', page(async () => {
    const slot = await showQuickRecords('load');
    if (slot) loadQuick?.(slot);
  }));
  root.querySelector('.gm-title').addEventListener('click', page(async () => {
    if (!await confirmTitle()) return;
    // Restart the running battle or story with the ordinary title entry point. Saves are stored separately.
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
    location.reload();
  }));
  // a click outside folds it, and is swallowed whole (down, up, click: the battle picks a cell on pointerup)
  let swallow = false;
  window.addEventListener('pointerdown', e => { swallow = false; if (!isOpen() || root.contains(e.target) || (e.target.closest && e.target.closest('#touchpad'))) return; fold(false); swallow = true; e.stopImmediatePropagation(); e.preventDefault(); }, true);   // (not the touch pad's: its D-pad and 確定 work the menu)
  // a phone's: the menu in the middle of the screen over a dimmed game (style.css html.touch #gmenu), a tap on the dim folds it
  root.addEventListener('click', e => { if (e.target === root && isOpen()) fold(false); });
  for (const ev of ['pointerup', 'mouseup', 'click']) window.addEventListener(ev, e => { if (!swallow) return; e.stopImmediatePropagation(); if (ev === 'click') swallow = false; }, true);
  window.addEventListener('keydown', e => { if (isOpen() && (Keys.is(e, 'cancel') || e.code === 'Escape')) { fold(false); e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  // the keyboard's Esc opens it, outside a story scene (there Esc skips it) [the user's call, 2026-11-22]; not the pad's or
  // a controller's (a key of their own: 跳過 must not open it in a battle); opened so, the arrows go through its rows'
  // buttons, I presses one, O or Esc folds it (keynav: its frame shown)
  const nav = keynav(panel, { items: 'button', start: () => panel.querySelector('button:not(:disabled)'), groups: ['.gm-panel'], back: () => fold(false) });
  const openFramed = () => { update(); fold(true);
    const first = [...panel.querySelectorAll('button')].find(b => b.offsetParent && !b.disabled); if (first) nav.focus(first, true); };
  // the touch pad's 選單 (src/touchpad.js): opens it, framed for the D-pad, or folds it
  // and a controller's Start outside a story scene (src/gamepad.js: as the keyboard's Esc); not on the title, which has no 選單
  window.addEventListener('gmenu', () => { if (isOpen()) fold(false); else if ($('controls').classList.contains('hidden') && $('title').classList.contains('hidden')) openFramed(); });
  window.addEventListener('keydown', e => {
    if (isOpen() || e.code !== 'Escape' || !e.isTrusted || e.repeat || document.documentElement.classList.contains('in-scene')) return;
    if (!$('controls').classList.contains('hidden') || !$('title').classList.contains('hidden')) return;   // (a page over the game closes on its own keys; the title has no 選單: its 更新日誌 closes on Esc)
    e.preventDefault(); e.stopImmediatePropagation(); openFramed();
  }, true);
}
