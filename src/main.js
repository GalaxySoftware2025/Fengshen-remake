// 封神英傑傳 — next-gen remake. Boot and flow.
//   campaign (no hash): title → camp (出戰人選, 出擊) → battle → result → camp …, with saves (campaign.js, camp.js, save.js)
//   direct (#battle=N, #auto, #sandbox, #arena): one battle with its default party, as in Phase 1 (test/index.html
//   adds &test: the test toolbar, src/testkit.js)
// The engine is battle.js, the rules rules.js, each battle's own parts src/battles/NN-*.js. Phase 3 adds story scenes.
import * as R from './rules.js';
import * as E from './battle.js';
import * as K from './campaign.js';
import * as Save from './save.js';
import { mountSpeed } from './speed.js';
import { mountFontSize } from './fontsize.js';
import { IS_ANDROID, mountQuality } from './quality.js';
import './uiscale.js';   // (the overlay's size follows the window's: --ui, at once and on every resize)
import { mountMenu, showControls, showQuickRecords } from './gamemenu.js';
import { defaultParty, autoPick } from './party.js';
import { rulesOf, fxOf } from './battles/index.js';
import { campScene, slotList } from './camp.js';
import * as Scene from './scene.js';
import { dress } from './sets.js';
import { pgSetup, pgLoop, arena, arenaSetup } from './testkit.js';
import * as Arena from './battles/arena.js';
import { authoredScene, battlesFor, battleWorldKey, extraBattle, extraScene, HAS_ROUND_TWO, mapWorldKey, roundFromHash, scenesFor, sceneTag } from './rounds.js';
import { loadExtraBattle, loadTitleVariant } from './extra-content.js';
import titleSet, { W as TITLE_W, H as TITLE_H } from './remake/title.js';
import { petals } from './ui.js';
import * as Audio from './audio.js';
import * as Keys from './keys.js';
import { keynav } from './keynav.js';
import { mountTouchpad } from './touchpad.js';
import * as Log from './updatelog.js';
import { mountCheat } from './cheat.js';
import { mountGamepad } from './gamepad.js';
import { mountCursor } from './cursor.js';
import * as Tex from './kit/tex.js';
import { AUTHORED_SPRITES } from './sprites.js';
const { D, G } = R;
const $ = id => document.getElementById(id);
const { opts, V, tileCenter } = E;
const requestedRound = roundFromHash(location.hash);
const linkedBattle = location.hash.match(/(?:^|[#&])battle=(\d+)/)?.[1];
let direct = opts.arena || (linkedBattle ? battlesFor(2).includes(+linkedBattle) : /auto|sandbox/.test(location.hash));   // #from= and #scene= stay in the campaign
opts.campaign = !direct;   // battle FX: the campaign plays the scene's pre- and post-battle lines as scenes

let FX = {}, loaded = 0, dirty = false;   // the battle whose world is built; dirty once a battle has been played on it
let told = false;   // direct: the scene before the battle has just played (its lines are not repeated over the map)
let thru = false;   // the test page's battle goes on into the story after a win, as the campaign does (single())
let recordSource = null;
const quickNotice = text => E.ui.toast(text, 1200);
function quickState() {
  const record = recordSource?.();
  return record ? JSON.parse(JSON.stringify({ ...record, place: K.roundPlace(record.state, record.place) })) : null;
}
function readQuickFromURL() {
  const slot = location.hash.match(/[#&]quick=([1-4])(?:&|$)/)?.[1];
  if (!slot) return null;
  const record = Save.read('quick-' + slot);
  const url = new URL(location.href);
  url.hash = url.hash.replace(/([#&])quick=[1-4](?:&|$)/, '$1').replace(/[&#]$/, '');
  history.replaceState(history.state, '', url);
  return record?.state && ['battle', 'camp', 'scene'].includes(record.kind) ? record : null;
}
function loadQuick(slot) {
  if (!Save.read(slot)) return quickNotice('此記錄已不存在');
  const url = new URL(location.href);
  const qa = /[#&]qa\b/.test(url.hash) ? '&qa' : '';
  const touch = /[#&]touch\b/.test(url.hash) ? '&touch' : '';
  const movePreview = opts.movePreview ? '&movepreview' : '';
  url.hash = 'quick=' + slot.slice(-1) + qa + touch + movePreview;
  history.replaceState(history.state, '', url);
  location.reload();
}
function campRecord(state) {
  return { kind: 'camp', place: D.name + '・出陣準備', state, direct: directOptions() };
}
function directOptions() {
  return direct ? { go: opts.go, auto: opts.auto, test: opts.test, free: opts.free, thru } : null;
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('cannot load ' + src)); document.head.appendChild(s); });
}
async function battleData(n, record) {
  const extra = extraBattle(n);
  if (extra) {
    const [extension, base] = await Promise.all([loadExtraBattle(), battleData(extra.after)]);
    return extension.record(extra, base, record?.board);
  }
  if (!(globalThis.BATTLES && globalThis.BATTLES[n])) await loadScript('data/battles/' + String(n).padStart(2, '0') + '.js');
  return globalThis.BATTLES[n];
}
// load battle n's rules and data with this party, and build its world
async function openBattle(n, round, party, record) {
  const B = opts.arena ? Arena.record(await battleData(Arena.FOES_FROM)) : await battleData(n, record);   // the 演武場: its own record and set
  const extension = B.after ? await loadExtraBattle() : null;
  FX = opts.arena ? { look: Arena.look } : extension ? await extension.fxOf(B) : await fxOf(n, round);
  const rules = opts.arena ? null : extension ? extension.rulesOf(B) : await rulesOf(n);
  R.loadBattle(B, party || defaultParty(globalThis.COMMON, B), rules, opts.arena ? arena : null);
  if (record) R.restoreBattle(record.board);
  setScreen('loading'); const fill = $('l-fill'); fill.style.width = '0%';
  const key = opts.arena || (B.after && !B.set) ? 'arena' : battleWorldKey(n, round);
  await E.loadWorld(FX, p => { fill.style.width = (p * 100) + '%'; }, !!record, FX.look?.set ? key : undefined);
  if (FX.look && FX.look.set) { await dress(E, FX.look.set); E.measureLight(); Tex.learn(key); }   // a battle on a remade set (src/remake): its pieces, particles and lights
  fillScreens(); loaded = battleWorldKey(n, round); dirty = false; window.__remake.world = 'battle:' + n;
}

// ---------------------------------------------------------------- screens
function setScreen(id) { for (const s of ['title', 'brief', 'camp', 'end', 'loading']) E.ui.show(s, s === id); E.ui.show('hud', id === null); }
const home = () => V(D.deploy[0][0] + 1, 0, D.deploy[0][1] + 1);   // just past the first deploy cell
function fillScreens() {
  document.title = '封神英傑傳・' + (direct ? D.name + ' ' : '') + '重製';
  document.querySelector('#title .t-sub').textContent = direct ? [...D.name, '之', '戰'].join(' ') : '';
  document.querySelector('#brief h2').textContent = D.name;
  const lore = document.querySelector('#brief .lore'); lore.textContent = FX.lore || ''; lore.style.display = FX.lore ? '' : 'none';
  document.querySelector('#brief .cond').innerHTML = `<div><b>勝利條件</b>${FX.winText || D.win.join(' · ')}</div><div><b>敗北條件</b>${FX.loseText || D.lose.join(' · ')}</div>`;
}
// a slow orbit over the map, behind the title and the camp
let orbiting = false;
function orbit(on, dist) {
  if (on === orbiting) return; orbiting = on;
  if (!on) { E.cam.release(home()); E.cam.snap(); return; }
  const spin = () => { if (!orbiting) return; E.cam.shot(V(R.MAP_W / 2 + 1, 0, R.MAP_H / 2), { dist: dist || 24, pitch: 0.32, yaw: E.gameT * 0.05, speed: 1, free: true }); requestAnimationFrame(spin); };
  spin(); E.cam.snap();
}
// a click on el, or confirm (keys.js)
const clickOnce = el => new Promise(res => { const key = e => { if (Keys.is(e, 'ok')) done(); }, done = () => { el.removeEventListener('click', done); window.removeEventListener('keydown', key); res(); }; el.addEventListener('click', done); window.addEventListener('keydown', key); });

// the controls page, once a browser: a player's first visit sees it before the title [the user's request, 2026-10-29];
// remembered in storage when closed (click, I, O or Space). Storage blocked: shown on every visit.
const SEEN = 'fengshen-remake.controls';
async function controlsPage() {
  try { if (localStorage.getItem(SEEN)) return; } catch (e) { /* storage blocked */ }
  await showControls();
  try { localStorage.setItem(SEEN, '1'); } catch (e) { /* not remembered */ }
}
// a battle without its own staging: the scene's pre-battle lines over the map, then its name (DESIGN §7: name only)
async function intro() {
  if (FX.intro) return FX.intro(E);   // the camera stays on the heroes (no swing out over the map first: the user's call)
  if (direct && !told) for (const l of D.intro) await E.speak(l.text, l.who);   // in the campaign (and after story()) the scene has just played them
  E.cam.release(tileCenter(...D.deploy[0]));
  await E.ui.banner(D.name, '', 1700);
}
async function endScene(res) {
  E.ui.show('hud', false);
  const solo = direct && !thru;   // one battle that starts over (a test that goes on into the story ends a win as the campaign does)
  if (res.win) {
    if (FX.victory) await FX.victory(E);
    else { await E.ui.banner('戰役勝利', D.name, 1600); if (solo) for (const l of D.outro) await E.speak(l.text, l.who); }   // the campaign plays the outro as a scene
    if (!solo) return;   // the campaign goes straight on to the scene's outro: the banner has said it (no second victory screen, whose 點擊重新開始 does not apply)
    const end = FX.end || { title: '戰役勝利', sub: '—— 待續 ——' };
    $('end-title').textContent = end.title; $('end-sub').textContent = end.sub;
  } else { $('end-title').textContent = '戰役失敗'; $('end-sub').textContent = (res.why || '') + (solo || D.fixedParty ? '' : '　·　回到出陣前，保留等級與物品'); }
  document.querySelector('#end .press').textContent = Keys.tapOr(solo || D.fixedParty ? '點擊或按 I 重新開始' : '點擊或按 I 返回出陣');
  setScreen('end'); E.ui.show('hud', false);
  await clickOnce($('end'));
}
// stage the chosen units and play the battle to its end
async function fight(chosen, state, resume, round = state?.round) {
  if (!direct) await Scene.darken();   // from the camp: the cut to the deploy view happens in the dark
  orbit(false);
  if (resume) E.resumeStage(resume); else E.stage(chosen);
  setScreen(null); if (D.music != null) Audio.music(D.music, 0.6, true);   // the battle's song (header word +20), from the top as the fighting starts (the camp has been playing it)
  for (const a of E.actors.values()) E.placeActor(a);
  const lead = R.players()[0];
  E.cam.release(lead && resume ? E.standAt(lead, lead.x, lead.y) : tileCenter(...D.deploy[0])); E.cam.snap();
  if (!resume) E.markBattle();
  recordSource = () => {
    const battle = { ...(E.battleRecord() || resume), yaw: E.cam.user.yaw };
    return { kind: 'battle', place: D.name + '・第 ' + battle.round + ' 回合',
      state: state || K.testGame(D.fixedParty ? [] : D.party, D.n, round), battle, direct: directOptions() };
  };
  if (!direct) Scene.clearFade();
  if (!resume && !opts.auto && !opts.go) await intro();
  if (opts.test) pgSetup();   // test/index.html: the test toolbar over the real battle
  E.hudRound();
  const res = await E.runBattle(resume);
  recordSource = null;
  dirty = true;
  await endScene(res);
  return res;
}

// ---------------------------------------------------------------- the title's world
// the original's title pans east over a world map at 1 px a frame (60 px/s, 1.875 cells/s) for 917 px, then fades out
// (tools/rom/title.py). Here: its map remade (src/remake/title.js), flown over from the sky the same way; at the end of
// the stretch the flight starts over through a dissolve [design: no dark frames, the user's request]: the last frame
// is kept on a canvas over the view and fades out as the flight resumes from the start. Pink petals drift over the
// screen as on the original.
// #title=reimagine: the title reimagined (src/remake/title-reimagine.js), a preview beside the game's title, not in its place
const REIMAGINE = /[#&]title=reimagine\b/.test(location.hash) && loadTitleVariant?.();
async function titleWorld() {
  const alt = REIMAGINE && await REIMAGINE, set = alt ? alt.default : titleSet, MW = alt ? alt.W : TITLE_W, MH = alt ? alt.H : TITLE_H;
  const flat = Array.from({ length: MH }, () => Array(MW).fill(0));
  R.loadBattle({ n: 'title', name: '', chapter: 0, mapW: MW, mapH: MH, terrain: flat, deploy: [[0, 0]], enemies: [], win: [], lose: [], party: { deployMax: 0, forced: [], unavailable: [], joins: [] }, intro: [], outro: [] }, [], {});
  setScreen('loading'); const fill = $('l-fill'); fill.style.width = '0%';
  await E.loadWorld({ look: { set }, sprites: [] }, p => { fill.style.width = (p * 100) + '%'; }, false, alt ? 'title:reimagine' : 'title');
  await dress(E, set); Tex.learn(alt ? 'title:reimagine' : 'title');
  loaded = 0; dirty = true; window.__remake.world = 'title:building';
}
const TITLE_VIEW = { dist: 9, pitch: 0.88, fov: 34 }, PAN = 60 / 32;   // the descent's view of a world map; cells a second
let panning = false, stopPetals = null;
function titlePan(on) {
  if (on === panning) return; panning = on;
  const cam = E.world.camera;
  if (!on) { cam.fov = 30; cam.updateProjectionMatrix(); E.vfx.screen.darkTarget = 0; if (stopPetals) stopPetals(); stopPetals = null; document.querySelectorAll('.title-xfade').forEach(c => c.remove()); return; }
  if (REIMAGINE) return REIMAGINE.then(alt => {   // its own flight: in from afar, then a slow sway (no loop)
    const t0 = performance.now(), fly = now => { if (!panning) return; const o = alt.shot((now - t0) / 1000);
      if (cam.fov !== o.fov) { cam.fov = o.fov; cam.updateProjectionMatrix(); }
      E.cam.shot(o.target, { free: true, dist: o.dist, pitch: o.pitch, yaw: o.yaw, speed: 100 }); E.cam.snap(); E.cam.update(0, 0); requestAnimationFrame(fly); };
    fly(t0); alt.overlay($('title'));
  });
  cam.fov = TITLE_VIEW.fov; cam.updateProjectionMatrix();
  const half = Math.tan(TITLE_VIEW.fov * Math.PI / 360) * TITLE_VIEW.dist * (innerWidth / innerHeight), X0 = Math.min(TITLE_W / 2, half + 0.3), X1 = Math.max(X0, TITLE_W - half - 0.3);
  let x = X0, last = performance.now(), turning = false;
  const xf = document.createElement('canvas'); xf.className = 'title-xfade'; $('gl').after(xf);   // over the 3D view, under every screen
  const place = () => { E.cam.shot(V(x, 0, TITLE_H / 2), { free: true, dist: TITLE_VIEW.dist, pitch: TITLE_VIEW.pitch, yaw: 0, speed: 100 }); E.cam.snap(); E.cam.update(0, 0); };   // the camera itself moves now, not a frame late
  const step = now => {
    if (!panning) return;
    x += PAN * Math.max(0, Math.min(0.1, (now - last) / 1000)); last = Math.max(last, now);   // a frame stamped before the pan began counts as no time
    if (x > X1 - 0.3 && !turning) {   // the end of the stretch: keep the frame just drawn, start over beneath it, dissolve
      turning = true;
      E.world.afterRender = gl => { xf.width = gl.width; xf.height = gl.height; xf.getContext('2d').drawImage(gl, 0, 0);
        xf.style.transition = 'none'; xf.style.opacity = 1; x = X0; turning = false;
        requestAnimationFrame(() => requestAnimationFrame(() => { xf.style.transition = 'opacity 1.6s ease-in-out'; xf.style.opacity = 0; })); };
    }
    place(); requestAnimationFrame(step);
  };
  place(); requestAnimationFrame(step);
  stopPetals = petals($('title'));
}

// ---------------------------------------------------------------- campaign
// the title: 新的開始 / 繼續旅程; resolves to a campaign state
async function titleMenu(preferRoundTwo = false) {
  if (!/^title/.test(window.__remake.world)) await titleWorld();
  document.title = '封神英傑傳・重製'; document.querySelector('#title .t-sub').textContent = '';
  titlePan(true); Scene.clearFade();   // the camera placed before the screen shows (dark when coming from the camp)
  window.__remake.world = 'title'; setScreen(null); E.ui.show('hud', false); await controlsPage();   // a first visit: the keys first, over the flight (the title's logo unrolls after)
  setScreen('title'); Audio.music(0x16);   // the title's song (0x3644)
  const t = $('title'); t.classList.add('menu'); $('t-menu').classList.remove('hidden', 'seen');   // (seen: shown again with no fade-in, once a box has been over it)
  const second = $('t-round-two'); second?.classList.toggle('hidden', !Save.firstRoundCleared());
  $('t-cont').disabled = !Save.any() && !Save.quickAny();
  // the version at the foot, from update-log.md's top heading; 更新日誌 opens the file (src/updatelog.js; none without it)
  Log.readLog().then(md => { const v = Log.versionOf(md); $('t-version').textContent = v ? '遊戲版本：' + v : ''; $('t-log').classList.toggle('hidden', !md); });
  // the sword points at one line: the mouse moves it, and so do up and down (keys.js); confirm picks the line it points at
  const btns = [$('t-new'), second, $('t-cont'), $('t-log')].filter(Boolean), point = b => { if (b.disabled) return; for (const x of btns) x.classList.toggle('on', x === b); };
  point(preferRoundTwo && second ? second : btns[0]); for (const b of btns) b.onmouseenter = () => point(b);
  const key = e => {
    if ($('t-menu').classList.contains('hidden')) return;
    const ok = btns.filter(b => !b.disabled && !b.classList.contains('hidden')), i = ok.findIndex(b => b.classList.contains('on'));
    const d = Keys.dirOf(e);
    if (d === 'down' || d === 'up') { point(ok[(i + (d === 'down' ? 1 : ok.length - 1)) % ok.length]); e.preventDefault(); }
    else if (Keys.is(e, 'ok') || Keys.is(e, 'fast')) { if (ok[i]) ok[i].click(); e.preventDefault(); }
  };
  window.addEventListener('keydown', key);
  try {
  for (;;) {
    const pick = await new Promise(res => { $('t-new').onclick = () => res('new'); if (second) second.onclick = () => res('second'); $('t-cont').onclick = () => res('cont'); $('t-log').onclick = () => res('log'); });
    if (pick === 'log') { await notes(t); point($('t-log')); continue; }
    if (pick === 'new' || pick === 'second') {
      t.classList.remove('menu'); $('t-menu').classList.add('hidden'); await Scene.darken(); titlePan(false);
      const state = K.newGame(pick === 'second' ? 2 : 1);
      if (state.round === 2) Save.write(Save.AUTO, state);
      return state;
    }
    const box = $('t-load'); box.classList.remove('hidden'); $('t-menu').classList.add('hidden', 'seen'); t.classList.add('picking');
    const rows = '.slots [data-slot]', first = () => box.querySelector(rows);
    const nav = keynav(box, { items: rows + ', button', start: first, prefer: '.lask button.on', groups: ['.slots'],
      back: () => { const no = box.querySelector('.lask button.on'); if (no) return no.click(); const ret = [...box.querySelectorAll('.bar button')].find(b => /返回/.test(b.textContent)); if (ret) ret.click(); } });   // the keyboard (keynav.js): a load asks first, 否 framed (O answers it)
    const load = slotList(E, box, 'load', null, async () => {
      const slot = await showQuickRecords('load');
      if (slot) loadQuick(slot);
    });
    nav.focus(first(), true);
    const s = await load;
    nav.stop();
    box.classList.add('hidden'); $('t-menu').classList.remove('hidden'); t.classList.remove('picking');
    if (s) { t.classList.remove('menu'); $('t-menu').classList.add('hidden'); await Scene.darken(); titlePan(false); return s; }
  }
  } finally { window.removeEventListener('keydown', key); }
}
// 更新日誌: update-log.md in a box over the title, read with up and down (the pad's D-pad on a phone), closed by 返回,
// cancel, confirm or Esc [the user's call, 2026-11-22]. tools/qa/updatelog.js
async function notes(t) {
  const box = $('t-notes'), text = box.querySelector('.notes'), md = await Log.readLog();
  Log.render(md || '', text); text.scrollTop = 0;
  box.classList.remove('hidden'); $('t-menu').classList.add('hidden', 'seen'); t.classList.add('picking');
  await new Promise(res => {
    const done = () => { window.removeEventListener('keydown', key, true); box.querySelector('.bar button').onclick = null; res(); };
    const key = e => {
      const d = Keys.dirOf(e);
      if (d === 'up' || d === 'down') text.scrollBy({ top: (d === 'down' ? 1 : -1) * Math.max(40, text.clientHeight * 0.6) });
      else if (Keys.is(e, 'cancel') || Keys.is(e, 'ok') || e.code === 'Escape') { if (!e.repeat) done(); }
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    };
    window.addEventListener('keydown', key, true); box.querySelector('.bar button').onclick = done;
  });
  box.classList.add('hidden'); $('t-menu').classList.remove('hidden'); t.classList.remove('picking');
}
// the story and the battles in the original's order: scene intro → (camp → battle → scene outro) → next scene …
// state0: the test page's state after a won battle (single()); a test state (state.test) never writes the auto-save
async function campaign(state0, resume = null) {
  Object.assign(window.__remake, { endScene });   // (QA: the campaign's end of a battle)
  let state = state0 || start();
  if (!state) state = await titleMenu();
  for (;;) {
    recordSource = null;
    window.__remake.state = state;
    if (state.scene === 'end') {
      const firstClear = HAS_ROUND_TWO && !state.test && state.round !== 2 && state.wins >= K.LAST_BATTLE;
      if (firstClear) Save.clearFirstRound();
      await Scene.darken(); state = await titleMenu(firstClear); continue;
    }
    if (!state.camp) {
      const tag = sceneTag(state.scene);
      const S = await Scene.sceneData(tag);
      await Scene.darken();   // the title's or camp's world goes dark before its camera lets go (no snap seen)
      orbit(false); setScreen(null); E.ui.show('hud', false); dirty = true;
      if (state.part === 'intro' && Scene.seekPast(S)) state.part = 'outro';   // #scene=N&at=F past its battle (QA shots of the outro)
      if (state.part === 'intro' && S.chapter) state.chapter = S.chapter;   // (no 第X章 card at a new chapter: the original has none [the user's call])
      // @qa scene:42 scene:54 job:flow
      recordSource = () => {
        const position = Scene.sceneRecord();
        return position ? { kind: 'scene', state, position, place: authoredScene(tag)?.title || state.place || '第 ' + state.chapter + ' 章' } : null;
      };
      const r = await Scene.play(E, tag, state.part, { round: state.round, join: cid => K.join(state, cid), summon: spell => K.summon(state, spell), gifts: K.GIFTS[tag], gift: g => K.gift(state, g), after: () => afterScene(state) }, resume?.position);
      resume = null;
      if (r === 'battle' && S.battle) { state.camp = true; state.battle = S.battle; continue; }   // stays dark: the camp fades in once its world is built
      K.nextScene(state);
      // Resume directly at the city gate if Android closes the app during this handoff.
      if (IS_ANDROID && !state.test && state.scene === 13) Save.write(Save.AUTO, state);
      continue;
    }
    // the battle's camp
    const battleResume = resume?.battle;
    resume = null;
    let chosen;
    if (battleResume) {
      await openBattle(state.battle, state.round, K.partyOf(state), battleResume);
      outroAhead(state);
    } else {
      K.enterCamp(state, await battleData(state.battle));
      if (!state.test) Save.write(Save.AUTO, state);
      G.chestFlags = JSON.parse(JSON.stringify(state.chestFlags || {}));
      if (loaded !== battleWorldKey(state.battle, state.round) || dirty) await openBattle(state.battle, state.round, K.partyOf(state));
      else if (!D.fixedParty) D.party = K.partyOf(state);
      outroAhead(state);
      if (D.fixedParty) chosen = autoPick(D.party, D.partyRules);
      else {
        await Scene.clearFade(); if (D.music != null) Audio.music(D.music, 0.6, true);
        E.stage(autoPick(D.party, D.partyRules)); setScreen('camp'); orbit(true, 20);
        recordSource = () => campRecord(state);
        const r = await campScene(E, state, () => { D.party = K.partyOf(state); });
        recordSource = null;
        if (r === 'title' && state.test) { location.href = 'test/index.html'; return; }
        if (r === 'title') { await Scene.darken(); orbit(false); state = await titleMenu(); continue; }
        if (r.load) { state = r.load; continue; }
        chosen = r.battle;
      }
    }
    const before = JSON.parse(JSON.stringify(state));
    if (!state.test && !battleResume) Save.write(Save.AUTO, before);   // auto-save before every battle
    const res = await fight(chosen, state, battleResume);
    if (res.win) {
      K.afterBattle(state, G.units, true, G.found, G.chestFlags);   // then the scene's outro
      if (IS_ANDROID && !state.test) Save.write(Save.AUTO, state);
    }
    else { state = K.afterBattle(before, G.units, false, G.found, G.chestFlags); if (!state.test) Save.write(Save.AUTO, state); }   // a loss: back to the camp as it was before the battle, but the heroes keep what they gained in it (levels, experience, items) [the user's call]
  }
}
// the map a scene's outro opens on, its textures painted ahead (the battle's own map when the outro plays on it: nothing)
async function outroAhead({ scene, round }) {
  if (scene == null) return;   // (#from=N: a camp with no scene before it)
  const S = await Scene.sceneData(sceneTag(scene)).catch(() => null); if (!S) return;
  const bi = S.events.findIndex(e => e.kind === 'battle'), m = bi >= 0 && S.events.slice(bi + 1).find(e => e.kind === 'map');
  if (m) Tex.prepaint(mapWorldKey(m.map, round), true);
}
// the world the next scene opens on ('map:<key>'), for its textures to be painted while this one ends (src/kit/tex.js)
async function afterScene(state) {
  if (state.scene == null) return null;
  const nx = K.nextScene(JSON.parse(JSON.stringify(state))); if (nx.scene === 'end' || nx.scene == null || Number.isNaN(nx.scene)) return null;
  const S = await Scene.sceneData(sceneTag(nx.scene)).catch(() => null), m = S && S.events.find(e => e.kind === 'map');
  return m ? mapWorldKey(m.map, state.round) : null;
}
// development starts: #from=N opens the camp before battle N with its roster snapshot (磻溪), #scene=S plays scene S
// (the test page's scene links: a test state, no auto-save)
function start() {
  const m = location.hash.match(/from=(\d+)/), sc = new URLSearchParams(location.hash.slice(1)).get('scene');
  if (m && globalThis.PARTIES[+m[1]]) return { ...K.snapshotGame(+m[1]), round: requestedRound };
  const expanded = extraScene(sc) || authoredScene(sc);
  const scene = /^\d+$/.test(sc || '') ? +sc : sc;
  if (expanded || scenesFor(1).includes(scene)) {
    const st = K.newGame(requestedRound);
    st.scene = scene; st.chapter = -1; st.test = true; return st;
  }
  return null;
}

// ---------------------------------------------------------------- direct (one battle, Phase 1 flow)
// the story scene that leads into battle n, as the campaign plays it (battle 1: the hunt, the escort on the road), then
// the battle's world rebuilt in the dark. A battle with its own staging (FX.intro, 磻溪) keeps that instead.
async function leadIn(n) {   // battle n's scene tag, if that scene plays it
  const tag = sceneTag(D.scene);
  const S = tag && await Scene.sceneData(tag).catch(() => null);
  return S && S.battle === n ? tag : null;
}
async function story(n, round) {
  const tag = FX.intro ? null : await leadIn(n);
  if (!tag) return false;
  await Scene.darken(); setScreen(null); E.ui.show('hud', false);
  await Scene.play(E, tag, 'intro', { round });
  await openBattle(n, round);
  E.stage(autoPick(D.party, D.partyRules)); setScreen(null); E.cam.release(tileCenter(...D.deploy[0])); E.cam.snap();
  await Scene.clearFade();
  return true;
}
async function single(resume = null) {
  const n = resume?.state.battle ?? (opts.arena ? 'arena' : +(linkedBattle || 13));
  const round = resume ? resume.state.round ?? 1 : requestedRound;
  await openBattle(n, round, resume && K.partyOf(resume.state), resume?.battle);
  if (D.set === 'wumen' && !resume) {
    const params = new URLSearchParams(location.hash.slice(1)), cast = params.get('cast');
    if (Object.hasOwn(AUTHORED_SPRITES, cast)) return previewCharacter(cast);
    if (params.has('map')) return previewMap();
  }
  if (opts.arena) { setScreen(null); pgSetup(); arenaSetup(); return pgLoop(); }
  if (/sandbox/.test(location.hash)) {   // debug: staged battle without the turn flow
    E.stage(autoPick(D.party, D.partyRules)); setScreen(null); E.hudRound(); E.cam.release(tileCenter(...D.deploy[0])); E.cam.snap();
    Object.assign(window.__remake, { E, stage: E.stage, ui: E.ui, wait: E.wait, setScreen, endScene }); return;
  }
  let test = !opts.auto && !opts.go && resume ? resume.state : null;
  thru = resume ? !!resume.direct.thru : !opts.auto && !opts.go && !!await leadIn(n);
  if (thru) opts.campaign = true;   // (battle FX: the outro is that scene's, not lines over the map)
  for (;;) {
    let chosen;
    const battleResume = resume?.battle;
    resume = null;
    if (!battleResume && (opts.auto || opts.go)) chosen = autoPick(D.party, D.partyRules);
    else if (!battleResume && D.fixedParty) {
      if (!test) {
        told = await story(n, round);
        test = K.testGame([], n, round);
      }
      if (dirty) await openBattle(n, round);
      chosen = autoPick(D.party, D.partyRules);
    } else if (!battleResume) {   // the battle's preparation, as the campaign's camp
      if (!test) { told = await story(n, round); test = K.testGame(D.party, n, round); }   // the lead-in scene first, once, as the campaign plays it
      if (dirty) await openBattle(n, round, K.partyOf(test)); else D.party = K.partyOf(test);
      Scene.clearFade(); if (D.music != null) Audio.music(D.music, 0.6, true);   // the preparation: the battle's song from the top
      E.stage(autoPick(D.party, D.partyRules)); setScreen('camp'); orbit(true, 20);
      recordSource = () => campRecord(test);
      const r = await campScene(E, test, () => { D.party = K.partyOf(test); });
      recordSource = null;
      if (r === 'title' || r.load) { location.href = 'test/index.html'; return; }
      chosen = r.battle;
    }
    const res = await fight(chosen, test, battleResume, round);
    if (test && res.win && thru) {   // on as the campaign: the scene after the battle, then the story (the test's state: no saves)
      K.afterBattle(test, G.units, true, G.found, G.chestFlags); test.scene = D.scene; direct = false; return campaign(test);
    }
    if (test) K.afterBattle(test, G.units, res.win, G.found);   // the next try keeps what was gained
    if (opts.auto || opts.go) break;
  }
}

function showMap() {
  setScreen(null); E.ui.show('hud', false);
  const { x, y, z, ...view } = FX.look.set.preview, target = V(x, y, z);
  E.cam.shot(target, { ...view, free: true }); E.cam.snap();
  return { target, view };
}

function previewMap() {
  const { target, view } = showMap();
  const dirs = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
  window.addEventListener('keydown', e => {
    if (Keys.menuLayer()) return;
    const dir = dirs[Keys.dirOf(e)], turn = Keys.is(e, 'turnLeft') ? -1 : Keys.is(e, 'turnRight') ? 1 : 0;
    if (!dir && !turn) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (turn && !e.repeat) E.cam.rotate(turn);
    if (dir) {
      const [dx, dz] = dir, angle = E.cam.user.yaw, c = Math.cos(angle), s = Math.sin(angle);
      target.x = Math.max(0, Math.min(R.MAP_W, target.x + dx * c + dz * s));
      target.z = Math.max(0, Math.min(R.MAP_H, target.z - dx * s + dz * c));
    }
    E.cam.shot(target, { ...view, free: true, speed: 5.5 });
  }, true);
}

async function previewCharacter(sprite) {
  const { name } = AUTHORED_SPRITES[sprite];
  const unit = R.makeUnit({ name, sprite, hp: 1, mhp: 1 }, 'npc', { x: 9, y: 6 });
  await E.bank.load([sprite]);
  G.units.push(unit); E.syncActors();
  setScreen(null); E.ui.show('hud', false);
  document.title = name + '・封神英傑傳重製';
  E.cam.shot(tileCenter(unit.x, unit.y), { dist: 8, pitch: 0.58, free: true }); E.cam.snap();
  const directions = ['down', 'left', 'up', 'right'];
  window.addEventListener('keydown', e => {
    if (e.repeat || Keys.menuLayer()) return;
    const turn = Keys.is(e, 'turnLeft') ? -1 : Keys.is(e, 'turnRight') ? 1 : 0;
    if (!turn) return;
    e.preventDefault(); e.stopImmediatePropagation();
    unit.facing = directions[(directions.indexOf(unit.facing) + turn + directions.length) % directions.length];
  }, true);
}

async function main() {
  if (!HAS_ROUND_TWO) $('t-round-two')?.remove();
  const resume = readQuickFromURL();
  if (resume) {
    direct = !!resume.direct;
    opts.campaign = !direct;
    if (direct) Object.assign(opts, resume.direct);
  }
  mountCheat();   // (first: its keys before any screen's; the Windows app only)
  mountSpeed(); mountQuality(); mountFontSize(); Audio.mountVolume();
  mountMenu({ quickState,
    canQuickSave: () => !!recordSource && (!document.documentElement.classList.contains('in-scene') || !!Scene.sceneRecord()),
    loadQuick, notify: quickNotice });
  mountTouchpad({ fieldTaps: opts.arena || opts.free });
  mountGamepad(); mountCursor();   // a controller's buttons as keys (src/gamepad.js); the pointer hidden while keys play (src/cursor.js)
  // the menu, top left: the game speed, the picture quality, the volume and the controls page (src/speed.js, src/quality.js, src/audio.js, src/gamemenu.js)
  E.boot(); Audio.attach();
  if (/qa/.test(location.hash)) (await import('./qa.js')).install(E);   // QA probes for tools/qa/tour.js
  await document.fonts.ready;
  Object.assign(window.__remake, { K, Save, D });
  return direct ? single(resume) : campaign(resume?.state, resume);
}
main().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', '<pre style="position:fixed;top:0;left:0;color:#f88;z-index:99">' + e.stack + '</pre>'); });
