// The camp between battles: the original's menus (查看人物, 勝利條件, 道具 (裝備物品 here), 選擇人物 (出戰人選 here), 出擊, 儲存記錄; and
// 讀取記錄), drawn as ink-and-gold panels over the next battle's map. Also the save-slot list, shared with the title.
import * as R from './rules.js';
import * as K from './campaign.js';
import * as Save from './save.js';
import { autoPick } from './party.js';
import { sfx, SFX } from './audio.js';
import { uiScale } from './uiscale.js';
import { onFontSize } from './fontsize.js';
import { keynav } from './keynav.js';
import { itemDesc, spellDesc } from './ui.js';
const { D } = R;
const $ = id => document.getElementById(id);
const C = () => globalThis.COMMON;
const CN = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const names = cids => cids.map(c => C().heroes[c].name).join('、') || '—';
const dateText = t => { const d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

// ---------------------------------------------------------------- save slots (camp and title)
// mode 'save' | 'load'; resolves to the loaded state (load), true (saved) or null (closed)
export function slotList(E, box, mode, state, quickLoad) {
  return new Promise(res => {
    const draw = () => {
      box.innerHTML = `<h3>${mode === 'save' ? '儲存記錄' : '讀取記錄'}</h3>`;
      const t = h('div', 'slots'); t.appendChild(h('div', 'sl head', '<span></span><span>場所</span><span>等級</span><span>次數</span><span></span>'));
      for (const { slot, state: s } of Save.list()) {
        const sum = s && K.summary(s), row = h('div', 'sl' + (s ? '' : ' empty') + (mode === 'save' && slot === Save.AUTO ? ' locked' : ''));
        row.innerHTML = `<span>${slot === Save.AUTO ? '自動記錄' : '記錄' + CN[slot + 1]}</span>` + (s ? `<span>${sum.place}</span><span>${sum.lv}</span><span>${sum.saves}</span><span class="dt">${dateText(s.at)}</span>` : '<span>—</span><span></span><span></span><span></span>');
        const name = slot === Save.AUTO ? '自動記錄' : '記錄' + CN[slot + 1];
        row.onclick = () => {
          if (mode === 'load') { if (s) ask(slot, `要${verb('讀取')}${name}嗎？`, () => res(s)); return; }   // [the user's call, 2026-11-22: asked first, as a save is]
          if (slot === Save.AUTO) return E.ui.toast('自動記錄由遊戲自動儲存，無法手動儲存', 1400);   // shown to save too, as the bottom row, but the game's own (written before every battle) [the user's call]
          // [design, the user's request: the original saves at once] ask first, as 出擊 does (否 lit), naming an overwrite
          ask(slot, s ? `要${verb('覆蓋')}${name}嗎？` : `要${verb('儲存')}至${name}嗎？`, () => {
            state.saves++;
            if (!Save.write(slot, state)) { state.saves--; draw(); return E.ui.toast('無法儲存（瀏覽器不允許存檔）', 1400); }
            sfx(SFX.saved);   // the original's sound for a save (0x8061)
            E.ui.toast('已儲存至' + name, 900); draw();
          });
        };
        row.dataset.slot = slot;
        t.appendChild(row);
      }
      box.appendChild(t);
      const bar = h('div', 'bar');
      if (mode === 'save') { const b = h('button', '', '匯出檔案'); b.onclick = () => Save.exportFile(state); bar.appendChild(b); }
      if (quickLoad && Save.quickAny()) { const b = h('button', '', '即時讀檔'); b.onclick = quickLoad; bar.appendChild(b); }
      const x = h('button', '', '返回'); x.onclick = () => res(null); bar.appendChild(x);
      box.appendChild(bar);
    };
    // a question over the list, 否 lit (the keyboard's frame on it: keynav prefer), the slot it is about marked
    const ask = (slot, text, yesDo) => {
      draw(); if (slot != null) [...box.querySelectorAll('.sl')].find(r => r.dataset.slot === String(slot)).classList.add('pick');
      const q = h('div', 'lask', `<span>${text}</span>`), yes = h('button', '', '是'), no = h('button', 'on', '否');
      no.onclick = () => draw(); yes.onclick = yesDo;
      q.append(yes, no); box.insertBefore(q, box.querySelector('.bar'));
    };
    draw();
  });
}
// the open camp's fit, run again when the text's size changes (src/fontsize.js)
let refit = null; onFontSize(() => { if (refit) requestAnimationFrame(refit); });
// the action a question asks about, in its own colour (覆蓋, 儲存, 讀取, 回到標題) [the user's call, 2026-11-22]
export const verb = w => `<em class="verb">${w}</em>`;
export function titleQuestion(label, warn, accept, decline) {
  const q = h('div', 'lask', `<span>要${verb(label)}嗎？${warn ? '（尚未儲存的進度將會失去）' : ''}</span>`);
  const yes = h('button', '', '是'), no = h('button', 'on', '否');
  yes.onclick = accept; no.onclick = decline;
  q.append(yes, no);
  return q;
}

// ---------------------------------------------------------------- the camp
// (shown only on the camp's menu: the jobs that open it, not every scene the campaign passes on the way)
// @qa job:hud job:saving job:flow
const MENU = [['people', '查看人物'], ['cond', '勝利條件'], ['pick', '出戰人選'], ['items', '裝備物品'], ['go', '出　　擊'], ['save', '儲存記錄'], ['load', '讀取記錄'], ['title', '回到標題']];   // 出戰人選 (the original's 選擇人物, renamed: the user's call) before 裝備物品 [the user's call; the original lists 道具 first]
// a page's first item, where the keyboard's frame goes when the menu opens it (勝利條件 has none: the frame stays on the menu);
// 讀取記錄: 記錄一, as 儲存記錄 [the user's call, 2026-11-21: it framed the first slot holding a record, 自動記錄 at the
// bottom when only that held one]
const FIRST = { people: ['.htabs .pt'], items: ['.htabs .pt'], pick: ['.lh:not(.ro)'], save: ['.sl:not(.head):not(.locked)'], load: ['.sl:not(.head)'] };
const statLine = r => `生命 ${r.mhp}　法力 ${r.mmp}　攻 ${r.atk}　防 ${r.df}　速 ${r.spd}　移 ${r.move}`;
function itemName(id) { const it = C().items[id]; return it.name + (it.equip ? '<i class="eq">裝</i>' : ''); }

function people(E, box, state) {
  let cur = state.roster[0].cid;
  const draw = () => {
    box.innerHTML = '<h3>查看人物</h3>';
    const out = cid => !(state.pick || []).includes(cid);   // not chosen for the next battle: greyed, as on 裝備物品 and 出戰人選 [the user's call]
    const wrap = h('div', 'people'), list = h('div', 'htabs'), card = h('div', 'pcard' + (out(cur) ? ' out' : ''));   // the heroes as 裝備物品's tabs, the card under them
    for (const r of state.roster) {
      const p = D.party.find(u => u.cid === r.cid) || r, t = h('div', 'pt' + (r.cid === cur ? ' on' : '') + (out(r.cid) ? ' out' : ''));
      t.appendChild(E.bank.portrait(p.sprite, 2)); t.insertAdjacentHTML('beforeend', `<span>${C().heroes[r.cid].name}</span><small>Lv ${r.lv}</small>`);
      t.onclick = () => { cur = r.cid; draw(); }; list.appendChild(t);
    }
    const r = K.heroRec(state, cur), H = C().heroes[cur], g = H.growth, next = r.lv < 99 ? g[r.lv].map((v, i) => v - g[r.lv - 1][i]) : null;
    const p = D.party.find(u => u.cid === cur);
    card.appendChild(E.bank.walker(p.sprite, 4, out(cur)));   // the chosen hero marking time, as on 裝備物品 [the user's call]; grey and standing if not going
    card.insertAdjacentHTML('beforeend', `<div class="pn"><b>${H.name}</b><span>${H.cls}・${H.elem}　Lv ${r.lv}　經驗 ${r.exp}</span></div>
      <div class="ps">${statLine(r)}</div>
      ${next ? `<div class="pg"><b>下一級</b>生命 +${next[0]}　法力 +${next[1]}　攻 +${next[2]}　防 +${next[3]}　速 +${next[4]}${g[r.lv][5] !== 255 ? '　學會「' + C().spells[g[r.lv][5]].name + '」' : ''}</div>` : ''}
      <div class="pl"><b>法術</b>${r.spells.map(i => `<span title="${spellDesc(C().spells[i])}">${C().spells[i].name}<small>${C().spells[i].mp}</small></span>`).join('') || '—'}</div>
      <div class="pl"><b>道具</b>${r.items.map(i => `<span title="${itemDesc(i, C())}">${itemName(i)}</span>`).join('') || '—'}</div>
      ${D.partyRules.forced.includes(cur) ? '<div class="pf">此戰必須出陣</div>' : D.partyRules.unavailable.includes(cur) ? '<div class="pf off">此戰無法出陣</div>' : ''}`);
    wrap.append(list, card); box.appendChild(wrap);
  };
  draw();
}
function conditions(E, box) {
  const P = D.partyRules;
  box.innerHTML = `<h3>勝利條件</h3><div class="ccard"><h2>${D.name}</h2>
    <div class="cond"><div><b>勝利條件</b>${D.win.join(' · ')}</div><div><b>敗北條件</b>${D.lose.join(' · ')}</div>
    <div><b>出陣人數</b>最多${CN[P.deployMax] || P.deployMax}人</div><div><b>必須出陣</b>${names(P.forced)}</div><div><b>無法出陣</b>${names(P.unavailable)}</div></div></div>`;
}
// 裝備物品, after the original's 道具 screen (its 裝備 / 卸下 choice, then a hero; the party's bag listed on the left with
// each item's icon and count, the hero's eight slots ringed round the hero's figure, the item's effect in a box below):
// here both at once [design: no mode to pick] - the chosen hero's figure in a ring of eight slots (click one: back to
// the bag), the bag beside it (click: give it to the hero; greyed when the hero cannot hold it), the effect below
const ICON = id => `<img class="ico" src="assets/items/hd/${String(id).padStart(2, '0')}.png" alt="">`;
// an item moving between the bag and a hero's slot [the user's call]: its icon glides straight from where it was to where it lands
// (hidden there until it arrives), then pops; the original only confirms it (0x806b, played by the caller)
function fly(id, from, toEl) {
  if (!from || !toEl) return;
  const to = toEl.getBoundingClientRect(), f = document.createElement('div'); f.className = 'iflight'; f.innerHTML = ICON(id);
  const sz = Math.min(Math.max(to.width, 32), Math.max(to.height, 32), 56), x0 = from.left + from.width / 2, y0 = from.top + from.height / 2, x1 = to.left + to.width / 2, y1 = to.top + to.height / 2;
  f.style.width = f.style.height = sz + 'px'; document.body.appendChild(f); toEl.style.visibility = 'hidden';
  const t0 = performance.now(), T = 300;
  const step = now => {
    const k = Math.min(1, (now - t0) / T), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    f.style.transform = `translate(${x0 + (x1 - x0) * e - sz / 2}px, ${y0 + (y1 - y0) * e - sz / 2}px)`;   // straight there [the user's call]
    if (k < 1) return requestAnimationFrame(step);
    f.remove(); toEl.style.visibility = ''; toEl.animate([{ transform: 'scale(1.35)', filter: 'brightness(1.8)' }, { transform: 'scale(1)', filter: 'none' }], { duration: 220, easing: 'ease-out' });
  };
  requestAnimationFrame(step);
}
function items(E, box, state, refreshParty, nav) {
  let cur = state.roster[0].cid;
  const draw = () => {
    box.innerHTML = '<h3>裝備物品</h3>';
    const tabs = h('div', 'htabs'), out = cid => !(state.pick || []).includes(cid);   // not chosen for the next battle: greyed, as on 出戰人選 [the user's call]
    for (const r of state.roster) {
      const p = D.party.find(u => u.cid === r.cid), t = h('div', 'pt' + (r.cid === cur ? ' on' : '') + (out(r.cid) ? ' out' : ''));
      t.appendChild(E.bank.portrait(p.sprite, 2)); t.insertAdjacentHTML('beforeend', `<span>${C().heroes[r.cid].name}</span>`);
      t.onclick = () => { cur = r.cid; draw(); }; tabs.appendChild(t);
    }
    const r = K.heroRec(state, cur), p = D.party.find(u => u.cid === cur);
    const say = id => { desc.classList.toggle('off', id == null);   // the effect only while the cursor is on an item [the user's call]
      desc.innerHTML = id == null ? '' : `${ICON(id)}<div><b>${C().items[id].name}</b>${C().items[id].equip ? '<i class="eq">裝</i>' : ''}<br>${itemDesc(id, C())}</div>`; };
    // the hero in a ring of eight slots (the original's: three either side, one above, one below)
    const ring = h('div', 'iring'), fig = h('div', 'ifig' + (out(cur) ? ' out' : '')); fig.appendChild(E.bank.walker(p.sprite, 4, out(cur)));   // marking time [the user's call]; grey and standing if not going
    fig.insertAdjacentHTML('beforeend', `<b>${C().heroes[cur].name}</b><small>${r.items.length} / ${K.MAX_HELD}</small>`); ring.appendChild(fig);
    for (let slot = 0; slot < K.MAX_HELD; slot++) {
      const id = r.items[slot], c = h('div', 'islot s' + slot + (id == null ? ' empty' : ''), id == null ? '' : ICON(id));
      if (id != null) {
        c.title = C().items[id].name; c.onmouseenter = () => say(id); c.onmouseleave = () => say(null);
        c.onclick = () => { const from = c.getBoundingClientRect(), err = K.take(state, cur, slot); if (err) return E.ui.toast(err, 900);
          sfx(SFX.ok); refreshParty(); draw(); const row = box.querySelector(`.ibag .it[data-id="${id}"]`); fly(id, from, row && (row.querySelector('.ico') || row)); };
      }
      ring.appendChild(c);
    }
    const bag = h('div', 'ibag'); bag.innerHTML = '<h4>行囊</h4>';
    const ids = Object.keys(state.bag).map(Number).sort((a, b) => a - b);
    for (const [index, id] of ids.entries()) {
      const ok = K.mayHold(r, C().items[id]), row = h('div', 'it' + (ok ? '' : ' no'), `${ICON(id)}<span>${itemName(id)}</span><small>${state.bag[id]}</small>`);
      row.onmouseenter = () => say(id); row.onmouseleave = () => say(null);
      row.dataset.id = id;
      row.onclick = () => {
        const from = (row.querySelector('.ico') || row).getBoundingClientRect(), scroll = bag.scrollTop;
        const err = K.give(state, cur, id); if (err) return E.ui.toast(err, 1100);
        sfx(SFX.ok); refreshParty(); draw();
        const nextBag = box.querySelector('.ibag'), rows = nextBag.querySelectorAll('.it:not(.none)');
        nextBag.scrollTop = scroll;
        nav.focus(nextBag.querySelector(`[data-id="${id}"]`) || rows[Math.min(index, rows.length - 1)] || box.querySelector('.pt.on'));
        const held = K.heroRec(state, cur).items;
        fly(id, from, box.querySelector('.islot.s' + held.lastIndexOf(id)));
      };
      bag.appendChild(row);
    }
    if (!ids.length) bag.appendChild(h('div', 'it none', '行囊是空的'));
    const stats = h('div', 'ps', statLine(r)), desc = h('div', 'idesc2'), side = h('div', 'iside'); side.append(bag, desc);
    const cols = h('div', 'icols2'); cols.append(ring, side);
    box.append(tabs, stats, cols); say(null);
  };
  draw();
}

// resolves to { battle: chosen units }, 'title', or { load: state }
// 出戰人選 (the original's 選擇人物) [ROM op 10's cap, forced and unavailable flags], after the original's: 出場人數 n / cap over the roster's
// figures, grey until chosen and in colour once chosen; the pointed hero's level and stats in a box below. The choice
// stays while the camp is open (the original keeps it between its menus). With `ask` it is 出擊's screen: the lineup
// shown, not changed, under the confirmation (data/ui.js sortie) 是 / 否 (否 first, as the original's cursor)
function lineup(E, box, state, ask) {
  const P = D.partyRules, max = P.deployMax, roster = D.party;
  const forced = p => P.forced.includes(p.cid), away = p => P.unavailable.includes(p.cid), on = p => state.pick.includes(p.cid);
  return new Promise(res => {
    const draw = (cur = roster[0]) => {
      box.innerHTML = `<h3>${ask ? '出　擊' : '出戰人選'}</h3>`;
      const head = h('div', 'lhead', `<span>出場人數</span><b>${state.pick.length} / ${max}</b>`);
      const grid = h('div', 'lgrid'), info = h('div', 'linfo');
      const say = p => { const r = K.heroRec(state, p.cid) || p;
        info.innerHTML = `<b>${p.name}</b><span>${p.cls}・${p.elem}</span><span>級 <i>${r.lv}</i></span><span>攻 <i>${p.atk}</i></span><span>防 <i>${p.df}</i></span><span>體 <i>${p.mhp}</i></span><span>法 <i>${p.mmp}</i></span><span>速 <i>${p.spd}</i></span><span>移 <i>${p.move}</i>${p.moveType === 3 ? '・飛行' : ''}</span>`
          + (forced(p) ? '<em>此戰必須出陣</em>' : away(p) ? '<em class="off">此戰無法出陣</em>' : ''); };
      for (const p of roster) {
        const c = h('div', 'lh' + (on(p) ? ' on' : '') + (forced(p) ? ' must' : '') + (away(p) ? ' off' : '') + (ask ? ' ro' : ''));
        c.appendChild(E.bank.walker(p.sprite, 3, !on(p))); c.insertAdjacentHTML('beforeend', `<span>${p.name}</span>`);
        c.onmouseenter = () => say(p);
        if (!ask) c.onclick = () => {
          if (forced(p)) return E.ui.toast(p.name + '必須出陣', 800);
          if (away(p)) return E.ui.toast(p.name + '此戰無法出陣', 800);
          if (!on(p) && state.pick.length >= max) return E.ui.toast('最多' + (CN[max] || max) + '人出陣', 800);
          state.pick = on(p) ? state.pick.filter(c => c !== p.cid) : [...state.pick, p.cid]; draw(p);
        };
        grid.appendChild(c);
      }
      say(cur); box.append(head, grid, info);
      if (ask) {
        const q = h('div', 'lask', '<span>' + globalThis.UI_TEXT.sortie + '</span>'), yes = h('button', '', '是'), no = h('button', 'on', '否');
        yes.onclick = () => res(true); no.onclick = () => res(false); q.append(yes, no); box.appendChild(q);
      }
    };
    draw();
  });
}
export async function campScene(E, state, onChange) {
  const box = $('c-panel');
  $('c-place').textContent = D.name;
  E.ui.show('camp', true);
  // the battle's name on 選單's row, right of it (the menu button, src/gamemenu.js, sits over the camp's top left: the name
  // was under it [the user's report, 2026-11-21]); kept clear of it as it grows (the speed shown in it) or the window changes
  // A short window (a phone held sideways): the camp laid out at 412 high, zoomed down to the window's height, and on a
  // touch screen kept between the touch pad's D-pad and its buttons [the user's report, 2026-11-21, a Galaxy S21 at 800 x
  // 360: the pages ran off the bottom, and the pad was missing here]; --vh: the window's height in its own pixels
  const head = $('camp').querySelector('.c-head'), gm = document.querySelector('#gmenu .gm-open'), campEl = $('camp');
  const fit = () => {
    const c = campEl; c.style.zoom = ''; c.style.left = c.style.right = ''; c.style.removeProperty('--vh');
    if (matchMedia('(max-height: 520px)').matches) {
      const gutter = name => {
        const w = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
        return w > 0 ? Math.round(w + 8) : 0;
      };
      const gl = gutter('--padL'), gr = gutter('--padR');
      const z = Math.min(1, innerHeight / 412, (innerWidth - gl - gr) / 760);
      c.style.zoom = z; c.style.setProperty('--vh', innerHeight / z + 'px'); c.style.left = gl + 'px'; c.style.right = gr + 'px';
      const r = c.getBoundingClientRect(); if (Math.abs(r.left - gl) > 2) { c.style.left = gl / z + 'px'; c.style.right = gr / z + 'px'; }   // (a zoom that scales the box's own offsets too)
    } else if (uiScale() !== 1) {   // a bigger (or smaller) window: the camp zoomed as the rest of the overlay is (--ui, src/uiscale.js: 選單 with it, on its row) [the user's report, 2026-11-21: on a big screen 選單 sat over 查看人物 and the camp read small]
      const z = uiScale(); c.style.zoom = z; c.style.setProperty('--vh', innerHeight / z + 'px');
    }
    // a larger text (src/fontsize.js) makes the menu taller, and 選單 (the head row as tall as it): zoomed down further till
    // the menu's last button is on the screen (the page beside it scrolls in its own box if it must); twice, the head
    // row refitted at each zoom (選單 is not in the camp: its share of the row changes with the zoom)
    fitHead();
    for (let k = 0; k < 3; k++) {
      const last = $('c-menu').lastElementChild, bottom = last ? last.getBoundingClientRect().bottom : 0;
      if (bottom <= innerHeight - 6) break;
      const z0 = +c.style.zoom || 1, z = z0 * (innerHeight - 6) / bottom; c.style.zoom = z; c.style.setProperty('--vh', innerHeight / z + 'px'); fitHead();
    }
  };
  const fitHead = () => { if (!head) return; head.style.paddingLeft = '0px'; head.style.minHeight = ''; const g = gm && gm.offsetParent ? gm.getBoundingClientRect() : null, z = +campEl.style.zoom || 1;
    head.style.paddingLeft = g ? Math.max(0, Math.round((g.right + 16 - head.getBoundingClientRect().left) / z)) + 'px' : '';   // (in the camp's own pixels: it may be zoomed)
    // the row as tall as 選單, so the menu starts below it (選單 grows with a larger text: it lay over 查看人物, src/fontsize.js)
    if (g) { const need = (g.bottom + 4 - head.getBoundingClientRect().top) / z; if (need > head.getBoundingClientRect().height / z) head.style.minHeight = Math.ceil(need) + 'px'; } };
  const ro = typeof ResizeObserver !== 'undefined' && gm ? new ResizeObserver(fitHead) : null; if (ro) ro.observe(gm);
  window.addEventListener('resize', fit); window.addEventListener('padlayoutchange', fit);
  requestAnimationFrame(fit); fit(); refit = fit;   // (and when the text's size changes)
  const refreshParty = onChange;
  // who goes: kept from an earlier visit to this battle's camp if still allowed, else only the heroes it must take
  // (campaign.js campPick)
  K.campPick(state, D.n, D.party, D.partyRules);
  const menu = $('c-menu'); menu.innerHTML = '';
  let pick = null;
  // the keyboard (keynav.js): the menu and everything on the open page; O answers a question 否, closes the save slots,
  // else goes from the page back to the menu
  const nav = keynav($('camp'), {
    items: '#c-menu button, #c-panel .pt, #c-panel .islot:not(.empty), #c-panel .ibag .it:not(.none), #c-panel .lh:not(.ro), #c-panel .sl:not(.head):not(.locked), #c-panel button',   // (not 自動記錄 in the save list: nothing to do there)
    start: () => menu.querySelector('button.on') || menu.firstElementChild, prefer: '#c-panel .lask button.on', groups: ['#c-menu', '#c-panel'],
    back: cur => {
      const no = box.querySelector('.lask button.on'); if (no) return no.click();
      const ret = [...box.querySelectorAll('.bar button')].find(b => /返回/.test(b.textContent)); if (ret) return ret.click();
      const tab = box.querySelector('.htabs .pt.on');   // 裝備物品: from an item (a slot, the bag) back to the chosen hero first, then to the menu [the user's call]
      if (tab && cur && cur.closest('.iring, .ibag')) return nav.focus(tab);
      if (box.contains(cur)) nav.focus(menu.querySelector('button.on') || menu.firstElementChild);
    },
  });
  const open = id => {
    for (const b of menu.children) b.classList.toggle('on', b.dataset.id === id);
    box.classList.remove('hidden');
    if (id === 'people') people(E, box, state);
    else if (id === 'cond') conditions(E, box);
    else if (id === 'items') items(E, box, state, refreshParty, nav);
    else if (id === 'pick') lineup(E, box, state, false);
    else if (id === 'save' || id === 'load') slotList(E, box, id, state).then(v => {
      if (id === 'load' && v) return pick({ load: v });
      // 返回 (or O): back to the menu, the frame on the button that opened them, nothing else lit [the user's reports,
      // 2026-11-21: the frame went to 查看人物's page; then 查看人物 stayed marked as the open page beside it]
      for (const b of menu.children) b.classList.remove('on');
      box.innerHTML = ''; box.classList.add('hidden'); nav.focus(menu.querySelector(`[data-id="${id}"]`), true);
    });
  };
  const result = await new Promise(res => {
    pick = res;
    for (const [id, label0] of MENU) {
      if (state.test && (id === 'save' || id === 'load')) continue;   // the test page's camp: no saves (its state is not the story's)
      const label = state.test && id === 'title' ? '回到測試' : label0;   // (the test page, test/index.html)
      const b = h('button', '', label); b.dataset.id = id; menu.appendChild(b);
      b.onclick = async () => {
        if (id === 'go') {
          if (!state.pick.length) { E.ui.toast(globalThis.UI_TEXT.pick, 1000); return open('pick'); }
          for (const b2 of menu.children) b2.classList.toggle('on', b2 === b);
          box.classList.remove('hidden');   // (left hidden by 返回 out of the records: its question was drawn there unseen, 出擊 dead [the user's report, 2026-11-21])
          if (await lineup(E, box, state, true)) return res({ battle: state.pick.map(c => D.party.find(p => p.cid === c)) });
          return open('pick');
        }
        if (id === 'title') {   // asked first [the user's call, 2026-11-22], in the page, 否 lit
          for (const b2 of menu.children) b2.classList.toggle('on', b2 === b);
          box.classList.remove('hidden'); box.innerHTML = `<h3>${label}</h3>`;
          box.appendChild(titleQuestion(label, !state.test, () => res('title'), () => { open('people'); nav.focus(b, true); }));
          return;
        }
        open(id);
        // the frame straight onto the page's first item [the user's call, 2026-11-21: 出戰人選 on 林雲, 儲存記錄 on 記錄一]
        const first = FIRST[id] && FIRST[id].map(q => box.querySelector(q)).find(Boolean);
        if (first) nav.focus(first, true);
      };
    }
    open('people');
  });
  nav.stop(); if (ro) ro.disconnect(); window.removeEventListener('resize', fit); window.removeEventListener('padlayoutchange', fit); refit = null; campEl.style.zoom = ''; campEl.style.left = campEl.style.right = '';
  E.ui.show('camp', false);
  return result;
}
