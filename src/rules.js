// 封神英傑傳 — battle rules, shared by the 3D remake and the headless tests.
// Everything marked [ROM] was read out of the original 68000 code (see research/panxi-notes.md);
// [design] marks reconstructions. No rendering here: the battle flow (battle.js) calls a presenter.
// The battle being played is loaded with loadBattle(): the shared tables (data/common.js), that battle's generated data
// (data/battles/NN.js), the party, and the battle's rule hooks (src/battles/NN-*.js) for whatever is unique to it.
import { spriteKey } from './sprites.js';
import * as EA from './enemyai.js';
export const D = {};                  // the loaded battle: COMMON tables + BATTLES[n] + party (+ what its hooks add)
export let MAP_W = 0, MAP_H = 0;
export let H = {};                    // the loaded battle's rule hooks (see src/battles/README.md)
export const HERO_CID = 0;            // 林雲: the AI goes for him first

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const key = (x, y) => x + ',' + y;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
let rngState = (Date.now() & 0x7fffffff) || 1;
export const seed = s => { rngState = s; };
export function rand128() { rngState = (rngState * 1103515245 + 12345) & 0x7fffffff; return (rngState >> 8) & 0x7f; }

// ---------------------------------------------------------------- range shapes [ROM]
function diamond(r, self) { const o = []; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const m = Math.abs(dx) + Math.abs(dy); if (m <= r && (self || m > 0)) o.push([dx, dy]); } return o; }
const SHAPES = {
  0: [[0, 1], [-1, 0], [1, 0], [0, -1]],
  1: null,                            // from the ROM table (COMMON.shapes.s1), set by loadBattle
  2: (() => { const o = []; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const m = Math.abs(dx) + Math.abs(dy); if (m >= 2 && m <= 3) o.push([dx, dy]); } return o; })(),
  5: diamond(1, true), 6: diamond(2, true), 7: diamond(3, true),
};
const PHYS_IMMUNE = [0x0c, 0x0d, 0x10];          // [ROM] 0xF9F0
export const SPELL_IMMUNE = [0x09, 0x0e, 0x0f, 0x10];   // [ROM] 0x21354
export const limitDamage = (u, damage) => H.limitDamage ? H.limitDamage(u, damage) : damage;

export function physicalAttack(a, d) {           // [ROM] 0xF8C2
  const diff = clamp(a.lv - d.lv, -4, 4) + 4;
  const miss = rand128() < D.missTable[diff];
  const crit = rand128() < D.critTable[diff];
  let dmg = statOf(a, 'atk') - statOf(d, 'df');
  if (dmg <= 0) dmg = 1;
  if (crit) dmg *= 2;
  if (PHYS_IMMUNE.includes(d.moveType)) dmg = 0;
  return { miss, crit, dmg: limitDamage(d, dmg) };
}
// a unit of move type 8 (石頭) never strikes: its attack is to blow itself up [ROM 0x0E96A sends it to 0xF0672]. The
// blast takes everyone in the eight cells round it who stands in a hero's slot (0-9: the heroes and their guests; the
// table at 0xF856), each losing the stone's attack less its own defence, at least 1, no miss and no double [0xF0954];
// the stone is gone (its record cleared, no experience) [0xF07E4]
export const explodes = u => u.moveType === 8;
export function selfDestruct(u) {
  const hits = [];
  for (const [dx, dy] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) {
    const t = G.units.find(v => v.alive && !v.away && v.x === u.x + dx && v.y === u.y + dy && (v.slot != null ? v.slot < 10 : v.side === 'player'));
    if (t) hits.push({ t, dmg: Math.max(1, u.atk - t.df) });
  }
  return hits;
}
// attack, defence and speed as they stand: the record's own, moved by a timed change [ROM: the change is written into the
// record, kept within 0-255, and given back when its timer runs out (status +0..+5 at ff30fa + 10 * slot)]
export const statOf = (u, k) => clamp(u[k] + ((u.buf && u.buf[k]) || 0), 0, 255);
// a timed change [ROM 0x31964]: the stats move by `by`, and `turns` status ticks later (the unit's own turns) the change is
// given back; a new one on a stat already changed first gives the old one back [0x3199C]
export function timedBuff(u, stats, by, turns) {
  u.bufT ||= {};
  for (const k of stats) { u.buf[k] = clamp(u[k] + by, 0, 255) - u[k]; u.bufT[k] = turns; }
}
// what a unit holds: its items, and an enemy's drop (the spawn loader puts it in the first held slot, +0x12 [0x13344])
export const held = u => u.drop != null ? u.items.concat([u.drop]) : u.items;
export const holds = (u, id) => held(u).includes(id);
const CHARM = 0x1c;   // 硃砂符印: no sleep from 迴夢 or 迷魂香 [0x324C4], no sleep or poison from a blow [0xFD26]

// a unit's turn begins [ROM 0x1E8E6, 0x1E8EC; after the battle's turn hook and the dormant check]. First what it holds
// [0x1A52C]: each 龍涎珠 (26, stat 12) gives back 3 HP and each 紫綾仙衣 (27, stat 13) 3 MP, every copy on its own and
// to anyone holding it (the 青龍 lock is only on handing it over), shown even when nothing was gained. Then the status
// tick [0x1A87C], in its order: the timed changes (at 0, given back), seal (封: counts down, so 3 is two sealed turns),
// sleep (眠: counts down; the remake's count is the ROM's less one, the turns still to sleep through: the ROM's 3 is the
// remake's 2), poison (毒: its strength off HP every turn, never wearing off, and it can kill [0x1A9D0]: no experience,
// no drop). Returns what happened, in order, and whether the unit sleeps through this turn [0x1E93A].
export function turnStart(u) {
  const ev = [];
  for (const id of held(u)) {
    const it = D.items[id]; if (!it || (it.stat !== 12 && it.stat !== 13)) continue;
    const k = it.stat === 12 ? 'hp' : 'mp', gain = Math.max(0, Math.min(it.pow, u['m' + k] - u[k]));
    u[k] += gain; ev.push({ kind: 'regen', [k]: gain });
  }
  if (u.bufT) for (const k of ['atk', 'df', 'spd']) if (u.bufT[k] && !--u.bufT[k]) { delete u.buf[k]; ev.push({ kind: 'buffEnd', stat: k }); }
  if (u.status.seal) { u.status.seal--; ev.push({ kind: 'seal' }); }
  const asleep = u.status.sleep > 0; if (asleep) { u.status.sleep--; ev.push({ kind: 'sleep' }); }
  if (u.status.poison) {
    const dmg = Math.min(u.hp, u.status.poison); u.hp -= dmg; ev.push({ kind: 'poison', dmg });
    if (!u.hp) { u.alive = false; ev.push({ kind: 'died' }); }
  }
  return { ev, asleep: asleep && u.alive };
}
// after a blow, landed or not [ROM 0xEEB0]: a sleeper is woken (it acts on its next turn); then, if it landed, a unit
// of move type 4 or 10 may put the target to sleep and one of 5 or 11 may poison it [0xFCEE]: the chance by the level
// difference, 10/128 at four below to 90/128 at four above [table 0xF8B8], the strength its record's +3B (aip[7]: sleep
// counts, poison's damage a turn); 硃砂符印 keeps both off. Returns the status put on, if any.
const RIDER_CHANCE = [10, 20, 30, 40, 50, 60, 70, 80, 90];
export function afterBlow(a, d, r) {
  if (d.status.sleep) d.status.sleep = 0;
  if (r.miss || d.hp <= 0 || ![4, 5, 10, 11].includes(a.moveType) || holds(d, CHARM)) return null;
  if (!(rand128() < RIDER_CHANCE[clamp(a.lv - d.lv, -4, 4) + 4])) return null;
  const v = aiP(a, 0x3b);
  if (a.moveType === 4 || a.moveType === 10) { d.status.sleep = Math.max(0, v - 1); return 'sleep'; }
  d.status.poison = v; return 'poison';
}
export const spellPower = (caster, sp) => sp.pow + (caster.side === 'player' ? (caster.atk >> 2) : 0);   // [ROM] 0x21022
export function expFor(a, d, killed) {           // [ROM] 0x12372
  const e = D.expTable[clamp(a.lv - d.lv, -6, 5) + 6];
  return killed ? e : e >> 1;
}

// ---------------------------------------------------------------- state
export const G = { units: [], round: 0, terrain: [], over: null, triggerFired: false, chests: [], found: [], chestFlags: {} };   // chestFlags: ff3252, kept across battles (campaign.js)
// Unit references in hooks (callers, the active unit and new arrivals) point back into the restored unit table.
export function snapshotBattle() {
  const ids = new Map(G.units.map((u, i) => [u, i]));
  return JSON.stringify({ board: G, random: rngState }, function (key, value) {
    if (this !== G.units && ids.has(value)) return { $unit: ids.get(value) };
    if (value instanceof Set) return { $set: [...value] };
    return value;
  });
}
export function restoreBattle(snapshot) {
  const { board: state, random } = JSON.parse(snapshot);
  function restore(value) {
    if (!value || typeof value !== 'object') return value;
    if (Object.hasOwn(value, '$unit')) return state.units[value.$unit];
    if (Object.hasOwn(value, '$set')) return new Set(value.$set.map(restore));
    for (const key of Object.keys(value)) value[key] = restore(value[key]);
    return value;
  }
  restore(state);
  if (D.rooms) useRoom(state.room ?? (H.startRoom || 0));
  for (const key of Object.keys(G)) delete G[key];
  Object.assign(G, state);
  rngState = random;
}
export function makeUnit(src, side, extra) {
  return Object.assign({
    side, name: src.name, cid: src.cid, sprite: src.sprite, lv: src.lv, atk: src.atk, df: src.df, spd: src.spd,
    hp: src.hp, mhp: src.mhp, mp: src.mp, mmp: src.mmp, exp: src.exp || 0, move: src.move, moveType: src.moveType,
    rangeShape: src.rangeShape || 0, atkType: src.atkType ?? (side === 'player' ? ((globalThis.ACTIONS || {}).heroes || {})[src.cid] : undefined),   // 0 / 1 a weapon swung with its piece, 2 a bow
    items: (src.items || []).slice(), spells: (src.spells || []).slice(), drop: src.drop ?? null,   // drop: the item its spawn record gives it to hold (+0x12 [ROM 0x13344]), handed over when it falls
    ai: src.ai, aggro: src.aggro, aip: src.aip ? src.aip.slice() : null, growth: src.growth, cls: src.cls, elem: src.elem,
    x: 0, y: 0, facing: 'down', alive: true,   // (a fresh record's +1: 0, down; the battle opens with the heroes so [ROM: the deploy copies their records, 0x6B4A])
    status: { sleep: 0, seal: 0, poison: 0 }, buf: {},
  }, extra || {});
}
export const unitAt = (x, y) => G.units.find(u => u.alive && u.x === x && u.y === y);
export const players = () => G.units.filter(u => u.alive && u.side === 'player');
// who says a battle line: the unit the line names if it stands on the board, else the one standing there by the
// speaker's name, on any side (the say-lists mark most speakers 255, no unit: battle 14's 龍鬚虎, an enemy, went
// unfocused when the lookup took only the heroes, the user's report); null for a narrator or someone not on the board
export const speakerOf = (who, unit) => (unit && G.units.includes(unit) && unit.alive !== false && !unit.away ? unit : null)
  || (who ? G.units.find(u => u.alive !== false && !u.away && u.name === who) || null : null);
export const foes = u => G.units.filter(v => v.alive && v !== u && (u.side === 'player' ? v.side === 'enemy' : v.side === 'player'));
export const allies = u => G.units.filter(v => v.alive && v.side === u.side);
export const inMap = (x, y) => x >= 0 && y >= 0 && x < MAP_W && y < MAP_H;
export const cost = (u, x, y) => D.costs[u.moveType][G.terrain[y][x]];

// movement range [ROM 0xB3B6]: the cells of the ROM's own reach list (src/enemyai.js reachList: a depth-first walk that
// misses now and then a cell a cheaper way would reach, as the original's does), each with its cheapest way there
// through them for the walk (the remake's; prev)
export function reach(u) {
  const allowed = new Set(EA.reachList(u).map(([x, y]) => key(x, y)));
  const out = new Map(); out.set(key(u.x, u.y), { x: u.x, y: u.y, c: 0, prev: null, stop: true });
  const q = [[u.x, u.y]];
  while (q.length) {
    const [x, y] = q.shift(); const cur = out.get(key(x, y));
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy; if (!inMap(nx, ny) || !allowed.has(key(nx, ny))) continue;
      const c = cur.c + cost(u, nx, ny); if (c > u.move) continue;
      const o = unitAt(nx, ny);
      if (o && o.side !== u.side) continue;
      const k = key(nx, ny), old = out.get(k);
      if (old && old.c <= c) continue;
      out.set(k, { x: nx, y: ny, c, prev: key(x, y), stop: !o }); q.push([nx, ny]);
    }
  }
  return out;
}
export function pathTo(r, x, y) { const p = []; let k = key(x, y); while (k) { const n = r.get(k); p.unshift([n.x, n.y]); k = n.prev; } return p; }
export const cellsInShape = (cx, cy, shape) => (SHAPES[shape] || SHAPES[0]).map(([dx, dy]) => [cx + dx, cy + dy]).filter(([x, y]) => inMap(x, y));
export const areaCells = (tx, ty, area) => area ? diamond(area, true).map(([dx, dy]) => [tx + dx, ty + dy]).filter(([x, y]) => inMap(x, y)) : [[tx, ty]];
// where a spell or item may be cast in a regular game: on someone it is for, a foe for harm, the caster's side for help
// (never an empty cell, nor a phantom off the map) [the user's call; the test toolbar keeps every cell in range]
export const castCells = (u, cells, harm) => cells.filter(([x, y]) => { const t = unitAt(x, y); return t && !t.away && (harm ? foes(u).includes(t) : t.side === u.side); });
export function faceTo(u, x, y) { if (x !== u.x || y !== u.y) u.facing = EA.faceRule(u, x, y); }   // [ROM 0x1FF58; move type 9 never turns, 0x787A]

// ---------------------------------------------------------------- effects [ROM tables]
// the status roll [ROM 0x32422]: a seal, sleep or poison cast lands unless the roll (0-127) comes under 10 x (9 down to
// 1) by the level difference [table 0xF8A6]: 38/128 at four levels below the target, 78/128 level, 118/128 four above.
// The timed changes have no roll; no move type is immune to a status (the immune list is for damage only, 0x21354).
const statusLands = (c, t) => rand128() >= 10 * (9 - (clamp(c.lv - t.lv, -4, 4) + 4));
const RESIST = { text: '失效', resist: true, exp: 10 };   // [0x322AC: 「失效」 floats off the target; the caster still gains]
// a status put on by a cast [0x323E6, 0x37C9C]: overwrites what was there. Sleep: the remake counts the turns still to
// sleep through, the ROM's value less one (its tick comes first); 硃砂符印 keeps a sleep cast off [0x324C4]
function putStatus(c, t, k, v) {
  if (!statusLands(c, t) || (k === 'sleep' && holds(t, CHARM))) return RESIST;
  t.status[k] = k === 'sleep' ? v - 1 : v; return { text: { seal: '封法', sleep: '睡眠', poison: '中毒' }[k], status: k, exp: 10 };
}
// a timed change from a cast or an item [ROM 0x311BA up, 0x31964 down]: the pow word is the timer (high byte) and the
// amount (low byte), on attack and defence
function powChange(t, pow, sign) { timedBuff(t, ['atk', 'df'], sign * (pow & 0xff), pow >> 8); return { text: sign > 0 ? '攻防↑' : '攻防↓', exp: 10 }; }
const heal = (hp, mp) => t => { const h = Math.min(hp, t.mhp - t.hp), m = Math.min(mp, t.mmp - t.mp); t.hp += h; t.mp += m; return h || !mp ? { heal: h, exp: 10 } : { text: '法力 +' + m, exp: 10 }; };
const cure = k => t => { if (k) t.status[k] = 0; return { text: k ? '解除' : '無變化', exp: 10 }; };
// a spell's effect [ROM: each spell's routine, its entry +8]. Damage: pow + a fourth of the caster's attack (heroes'
// side), the target's defence not counted. Help and status casts give the caster a flat 10 experience [0x12460].
export function spellEffect(caster, sp) {
  const id = sp.id;
  if (id === 43) return { kind: 3 };                                         // 還魂咒: a fallen hero back (revive)
  if (id === 44) return { kind: 12, apply: cure('poison') };                 // 靈血咒: poison only [0x28B4E]
  if (id === 45) return { kind: 12, apply: cure(null) };                     // 淨衣咒: clears 麻痺, which nothing in the game sets [0x28B72]
  if (id === 46 || id === 47) return { kind: 12, afterAnimation: true, apply: t => powChange(t, sp.pow, 1) };    // 金剛咒, 真元護體: +15 for 4
  if (id === 48 || id === 49) return { kind: 13, afterAnimation: true, apply: t => powChange(t, sp.pow, -1) };   // 金剛破, 真元歸天: -6 for 3
  if (id === 50) return { kind: 13, apply: t => putStatus(caster, t, 'seal', sp.pow) };    // 封魔符
  if (id === 51) return { kind: 13, apply: t => putStatus(caster, t, 'sleep', sp.pow) };   // 迴夢
  if (sp.kind === 12) return { kind: 12, apply: heal(sp.pow, 0) };           // 歸元 .. 觀音下凡: HP (凝神 too: HP, not MP)
  return { kind: 13, apply: () => ({ dmg: spellPower(caster, sp) }) };
}
// an item's effect [ROM: each item's routine, its entry +0xA]; every use gives the user a flat 10 experience but the
// damage items' (by level, as a blow's)
export function itemEffect(user, it) {
  const id = it.id, p = it.pow;
  switch (true) {
    case id <= 3: return { kind: 12, apply: heal(p, 0) };                    // 15, 25, 40, 300 [0x3838C]
    case id <= 5: return { kind: 12, apply: heal(0, p) };
    case id === 6: return { kind: 12, apply: heal(p, p) };                   // 瑤池蟠桃: 35 each (its line says 30) [0x37A70]
    case id === 7: return { kind: 3 };                                       // 玄天聖水: as 還魂咒 [0x28300]
    case id === 8: return { kind: 12, apply: cure('poison') };               // 柴胡草
    case id === 9: return { kind: 12, apply: cure(null) };                   // 逸仙草: 麻痺 only, so not seal [0x26F50]
    case id === 0x0a: return { kind: 13, apply: cure(null) };                // 銅鑼鈸: used up, nothing changes [0x37B3E]
    case id >= 0x0b && id <= 0x0d: return { kind: 13, apply: () => ({ dmg: spellPower(user, it) }) };
    case id === 0x0e: return { kind: 13, apply: t => putStatus(user, t, 'poison', p) };    // 奇毒草: 3 a turn (硃砂符印 no help)
    case id === 0x0f: return { kind: 13, apply: t => putStatus(user, t, 'sleep', p) };     // 迷魂香
    case id === 0x10: return { kind: 13, apply: t => powChange(t, p, -1) };                // 鎖骨釘: -6 for 2
    case id === 0x11: return { kind: 13, apply: t => putStatus(user, t, 'seal', p) };      // 封咒法符
    case id === 0x1d: return { kind: 12, apply: t => { t.atk = Math.min(255, t.atk + 3); return { text: '攻擊 +3', exp: 10 }; } };   // [0x37D1E]
    case id === 0x1e: return { kind: 12, apply: t => { t.df = Math.min(255, t.df + 3); return { text: '防禦 +3', exp: 10 }; } };
    case id === 0x1f: return { kind: 12, apply: t => { t.move = Math.min(255, t.move + 1); return { text: '移動 +1', exp: 10 }; } };
    case id === 0x20: return { kind: 12, apply: t => { t.spd = Math.min(255, t.spd + 5); return { text: '速度 +5', exp: 10 }; } };
    // 舍利子: 100 experience to its target (one level, what it had kept), none to its user [0x37DEA: the experience
    // routine 0x12372 with the target as the one gaining, 0xFF0E18]; battle.js useEffect gives it once it lands
    case id === 0x21: return { kind: 12, apply: () => ({ levelExp: 100 }) };
    // 龍蛇膽, 護元金丹: +2 for 3, nothing while their own change runs (the item still used) [0x37E56, 0x37F16]
    case id === 0x22: return { kind: 12, apply: t => { if (!(t.bufT && t.bufT.atk)) timedBuff(t, ['atk'], 2, 3); return { text: '攻擊 +2', exp: 10 }; } };
    case id === 0x23: return { kind: 12, apply: t => { if (!(t.bufT && t.bufT.df)) timedBuff(t, ['df'], 2, 3); return { text: '防禦 +2', exp: 10 }; } };
    default: return null;
  }
}
// a fallen hero back [ROM 0x28300, 還魂咒 and 玄天聖水]: picked from the fallen of the heroes' slots 0-9, on the cell
// chosen, at half its HP, its statuses cleared
export const fallen = () => G.units.filter(u => !u.alive && u.side === 'player' && u.slot != null && u.slot < 10);
export function raise(u, x, y) {
  Object.assign(u, { alive: true, x, y, hp: Math.max(1, u.mhp >> 1), status: { sleep: 0, seal: 0, poison: 0 }, buf: {}, bufT: {} });
  return { heal: u.hp, exp: 10 };
}
// level-up [ROM 0x12B24] with the per-character growth tables (0x3BBEE: a row of 6 bytes a level, hp mp atk df spd and a
// spell learnt); returns what changed. As the original does it: each gain is the next row's byte less this row's, as a
// byte (so where a table goes down, the wrap: 燃燈's HP at Lv98, 118 to 109, gains 247, as in the original, whose HP is
// a word; attack, defence and speed are bytes, so for them the wrap comes back to the drop); HP and MP gain nothing once
// their maximum is 999 or more, attack, defence and speed nothing at 255; no level past 99
export function levelUp(u) {
  const g = u.growth || (u.guest && D.guestGrowth?.[u.cid]);
  if (!g) { u.lv++; return { lv: u.lv }; }
  if (u.lv >= 99 || !g[u.lv]) return { lv: u.lv };
  const before = g[u.lv - 1], after = g[u.lv]; u.lv++;
  const gain = k => (after[k] - before[k]) & 0xFF, ch = { lv: u.lv, hp: 0, mp: 0, atk: 0, df: 0, spd: 0 };
  if (u.mhp < 999 && gain(0)) { ch.hp = gain(0); u.mhp += ch.hp; u.hp += ch.hp; }   // [0x12C9A: the max HP word, +0x28]
  if (u.mmp < 999 && gain(1)) { ch.mp = gain(1); u.mmp += ch.mp; u.mp += ch.mp; }
  for (const [k, s] of [[2, 'atk'], [3, 'df'], [4, 'spd']]) if (u[s] !== 255 && gain(k)) { const v = (u[s] + gain(k)) & 0xFF; ch[s] = v - u[s]; u[s] = v; }   // [add.b: a byte]
  if (D.spells[after[5]] && !u.spells.includes(after[5])) { u.spells.push(after[5]); ch.spell = after[5]; }
  return ch;
}

// ---------------------------------------------------------------- loading
export function loadBattle(B, party, hooks, tweak) {
  for (const k of Object.keys(D)) delete D[k];
  Object.assign(D, globalThis.COMMON, B, { party: B.fixedParty || party, partyRules: B.party });
  const AT = ((globalThis.ACTIONS || {}).battles || {})[B.n] || [];   // each unit's attack type (data/actions.js: its template's +0x2B)
  D.enemies = B.enemies.map((e, i) => Object.assign({}, e, { slot: 10 + i, sprite: spriteKey(e.gfx), atkType: e.atkType ?? AT[i] }));   // slots 10.. as in the ROM's unit table
  const withSummon = e => e.summon ? { summon: Object.assign({}, e.summon, { sprite: spriteKey(e.summon.gfx) }) } : {};
  if (B.rooms) {
    D.rooms = B.rooms.map(r => Object.assign({}, r, { enemies: r.enemies.map((e, i) => Object.assign({}, e, { slot: 10 + i, sprite: spriteKey(e.gfx) }, withSummon(e))) }));
    // the battle starts on its own map with its own enemies (the header's: the ROM loads a room record only when a hero
    // takes an exit); where the room table's first record is the next room's again (battles 14 and 15: both entries point
    // at the lair, and no way leads back), the first room is that map, not the lair
    const same = (a, b) => b && a.w === b.w && a.h === b.h && JSON.stringify(a.terrain) === JSON.stringify(b.terrain);
    if (same(D.rooms[0], D.rooms[1]) && (D.rooms[0].w !== B.mapW || D.rooms[0].h !== B.mapH)) D.rooms[0] = Object.assign({}, D.rooms[0], { w: B.mapW, h: B.mapH, terrain: B.terrain, chests: B.chests || [], chestTable: B.chestTable, enemies: [] });
    // the room it opens in (battle 17's room 2, its own map) holds the header's chests: the battle loader reads the
    // header's chest table (+0x20 [ROM 0x13240]), a room record's (+0x3C) only when a hero takes an exit (battle 12's
    // room 0 names battle 10's table; its battle opens on the header's, empty)
    G.room = (hooks && hooks.startRoom) || 0; D.rooms[G.room] = Object.assign({}, D.rooms[G.room], { chests: B.chests || [], chestTable: B.chestTable }); D.chests = D.rooms[G.room].chests; D.chestTable = B.chestTable; G.chests = null;
  }
  SHAPES[1] = D.shapes.s1;
  H = hooks || {};
  if (H.load) H.load(D);              // a battle can add the units its hook spawns, or adjust the map
  if (tweak) tweak(D);                // the 演武場 (#arena) swaps in its field
  MAP_W = D.mapW; MAP_H = D.mapH;
  COND = conditions(D);
  return D;
}

// ---------------------------------------------------------------- win / lose [design: read from the condition text]
// The ROM checks each battle's conditions in its own hook code; until a battle's hooks are ported, its condition text
// (勝利條件 / 敗北條件) is read here. Named units: 「X亡」「X死亡」 lose when X dies, 「滅X」「敗X」「降X」「X、Y亡」 win when they
// have all fallen. Anything else (reach an exit, find an item, ...) needs the battle's hooks and falls back to a rout.
let COND = { win: [], lose: [] };
function conditions(D) {
  const names = s => s.split('、').map(n => n.replace(/父子$/, ''));
  const win = D.win.map(t => t === '敵方全滅' ? { rout: 1 } : /^(滅|敗|降)/.test(t) ? { dead: names(t.slice(1)) } : /亡$/.test(t) ? { dead: names(t.slice(0, -1)) } : { rout: 1, text: t });
  const lose = D.lose.map(t => t === '我方全滅' ? { all: 1 } : /(死亡|亡)$/.test(t) ? { dead: names(t.replace(/(死亡|亡)$/, '')), text: t } : null).filter(Boolean);
  return { win, lose };
}
const named = list => G.units.filter(u => list.includes(u.name));
function genericDefeat() {   // a named loss first: 林雲 alone falling is his own lose condition, not a rout
  for (const c of COND.lose) if (c.dead && named(c.dead).some(u => !u.alive)) return c.text;
  if (!players().length) return '我方全滅';
  return null;
}
function genericVictory() {
  return COND.win.some(c => {
    const us = c.dead ? named(c.dead) : [];
    return us.length ? us.every(u => !u.alive) : !G.units.some(u => u.alive && u.side === 'enemy');
  });
}
export function checkTrigger() { return H.trigger ? H.trigger(G) : false; }
export function checkVictory() { return H.victory ? H.victory(G) : genericVictory(); }
export function checkDefeat() {
  const why = H.defeat ? H.defeat(G) : genericDefeat();
  if (why) { G.over = { win: false, why }; return true; }
  return false;
}
export function afterAction() {
  const trig = checkTrigger();
  if (checkDefeat()) return { over: true, trig };
  const v = checkVictory();   // (a battle's own win may bring lines and a rout: { lines, rout }, battle.js winBeats)
  if (v) { G.over = Object.assign({ win: true }, typeof v === 'object' ? v : {}); return { over: true, trig }; }
  return { over: false, trig };
}
// the same, once a unit has walked and before it acts: a battle won on reaching a place (battle 7's gate, H.winAfterAct)
// is won only when the unit's action is done [the user's call]
export function afterMove() {
  if (!H.winAfterAct) return afterAction();
  const trig = checkTrigger();
  return { over: checkDefeat(), trig };
}
// a new round: the battle's round hook runs first (磻溪's fire spreads), then the defeat check; returns what the hook did
export function startRound() {
  G.round++;
  const ev = (H.roundStart && H.roundStart(G)) || {};
  checkDefeat();
  return ev;
}
export function setupBattle(chosen) {
  const k0 = H.startRoom || 0;   // (a battle in rooms starts in the first; battle 17's hook puts it in room 2 before anyone moves, 0x0F3C50)
  if (D.rooms) useRoom(k0);
  G.units = []; G.round = 0; G.terrain = D.terrain.map(r => r.slice()); G.over = null; G.triggerFired = false;
  G.chests = loadChests(D.chests, D.chestTable); G.found = [];
  const at = p => { const k = (D.party || []).findIndex(q => q.cid === p.cid); return k < 0 ? 99 : k; };
  [...chosen].sort((a, b) => at(a) - at(b))   // in roster order, whoever was picked first or forced (battle 8: 黃飛虎 on the north bank, (15, 13), where scene 15 leaves him; 楊戩 at (7, 21): the user's report)
    .forEach((p, i) => { const u = makeUnit(p, 'player', { slot: i }); [u.x, u.y] = D.deploy[i]; G.units.push(u); });   // slots 0.. in deploy order, as the ROM's
  for (const e of D.enemies) spawn(e);
  if (D.rooms) G.room = k0;
  if (H.setup) H.setup(G);
}
function spawn(e) {
  const side = e.side || 'enemy', u = makeUnit(e, side, { slot: e.slot, guest: e.guest, follow: e.follow });
  u.x = e.x; u.y = e.y; u.facing = e.facing || 'down';   // an enemy's from its record's +1 (data/battles: battle 1's escort left, the rest down)
  // the spawn loader [ROM 0x13354, a room's 0x1D7B0]: an AI 10 unit's zone is centred on the cell it starts on, whatever
  // its record says
  if (u.ai === 10) { setAiP(u, 0x34, u.x); setAiP(u, 0x35, u.y); }
  // ... a phantom (AI 0x83) and a unit of move type 6 or 7 keep their starting cell as their post (+0x3A, +0x3B: where a
  // phantom shows itself, where the fallen come back, revive); a phantom starts away, off the map
  if (u.ai === 0x83 || u.moveType === 6 || u.moveType === 7) { setAiP(u, 0x3a, u.x); setAiP(u, 0x3b, u.y); }
  if (u.ai === 0x83) { u.x = u.y = -1; u.away = true; }
  if (e.summon) { u.summon = e.summon; u.wake = e.wake; if (e.calls) u.calls = e.calls.slice(); }   // a summoner's or a phantom's call (AI 0x82, 0x83)
  G.units.push(u);
  return u;
}

// ---------------------------------------------------------------- rooms [ROM 0x1D52A]
// A battle fought through several maps (battle 10's cave, battle 11's training hall: D.rooms). Before each unit's turn
// its hook looks at the heroes (slots 0-9, in order): one standing on an exit (terrain 4 leads on, 3 back) takes the
// party to the next or the previous room. Returns +1, -1 or 0.
export function roomExit() {
  if (!D.rooms) return 0;
  for (const u of G.units.filter(v => v.side === 'player' && v.alive && v.slot < 10).sort((a, b) => a.slot - b.slot)) {
    const t = G.terrain[u.y] && G.terrain[u.y][u.x];
    if (t === 4 && G.room + 1 < D.rooms.length) return 1;
    if (t === 3 && G.room > 0) return -1;
  }
  return 0;
}
// into room k: its map; the heroes on its cells by slot (coming back, its back cells), facing down; its enemies spawned
// afresh (a room left and entered again is full again); its chests loaded afresh from its table, as the ROM's room change does
// (0x1D6F8, 0x1E42E: a chest opened before is closed again and holds its second item, loadChests);
// the round count back to 0
export function enterRoom(k, back = false) {
  const r = useRoom(k);
  G.room = k;
  G.terrain = r.terrain.map(row => row.slice());
  const cells = (back ? r.back : r.fwd).cells;
  G.units = G.units.filter(u => u.side === 'player');
  for (const u of G.units) { if (!u.alive) continue; const c = cells[u.slot]; if (c) [u.x, u.y] = c; u.facing = 'down'; }
  for (const e of r.enemies) spawn(e);
  G.chests = loadChests(r.chests, r.chestTable);
  G.round = 0;
}
function useRoom(k) {
  const r = D.rooms[k];
  D.mapW = MAP_W = r.w; D.mapH = MAP_H = r.h; D.terrain = r.terrain;
  D.chests = r.chests; D.chestTable = r.chestTable;
  return r;
}
// a guest on the heroes' side (battles 6 and 7's 文王, side 'player', guest): no one commands him, his turn is his AI's
export const heroes = () => players().filter(u => !u.guest);
export const turnOrder = () => G.units.filter(u => u.alive && u.side !== 'npc').sort((a, b) => statOf(b, 'spd') - statOf(a, 'spd'));   // [ROM]

// ---------------------------------------------------------------- AI (the enemies' turn: src/enemyai.js; here the hooks'
// wake-ups, the special AIs and the heroes' autopilot [design])
function distanceField(u, targets, adjacent = true) {
  const dist = new Map(), q = [];
  const offsets = adjacent ? [[0, 1], [0, -1], [1, 0], [-1, 0]] : [[0, 0]];
  for (const t of targets) for (const [dx, dy] of offsets) {
    const x = t.x + dx, y = t.y + dy; if (!inMap(x, y) || cost(u, x, y) >= 127) continue;
    dist.set(key(x, y), 0); q.push([x, y]);
  }
  while (q.length) {
    const [x, y] = q.shift(); const d0 = dist.get(key(x, y));
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
      const c = cost(u, nx, ny); if (c >= 127) continue;
      const k = key(nx, ny); if (dist.has(k) && dist.get(k) <= d0 + c) continue;
      dist.set(k, d0 + c); q.push([nx, ny]);
    }
  }
  return dist;
}
// the AI bytes of a unit's record: +33 is u.ai, +34.. its parameters (u.aip, from the ROM record; +34 is also u.aggro)
export const aiP = (u, k) => u.aip ? u.aip[k - 0x34] : k === 0x34 ? u.aggro : k === 0x35 ? 0 : 0xff;
export function setAiP(u, k, v) {
  if (!u.aip) u.aip = [u.aggro, 0, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
  u.aip[k - 0x34] = v; if (k === 0x34) u.aggro = v;
}
// dormant enemies [ROM 0x1E804, 0x1EA0C]: AI 7, and AI 8 (the same, after the camera has shown it), wake when a hero is
// within the record's +34 range; the AI becomes the record's +35 and +34 takes +36. A battle's hook can wake them earlier (ai = 0).
export const dormant = u => u.side === 'enemy' && (u.ai === 7 || u.ai === 8);
export function wakes(u) {
  if (dormant(u)) {
    if (!players().some(p => manhattan(p, u) <= u.aggro)) return false;
    u.ai = aiP(u, 0x35); setAiP(u, 0x34, aiP(u, 0x36));
  }
  return true;
}
// the battle's turn hook [ROM header +34, called before every unit's turn at 0x1E7C0]: scripted lines and wake-ups;
// returns the lines to play ([{ who, text, unit }]) or null
export function beforeTurn(u) { return H.beforeTurn ? H.beforeTurn(G, u) : null; }
// a hook can end the heroes' round: their acted mark set (record byte +1 = 8; battle 14's lair, 0x0F2222) for this round
export const endHeroesRound = () => { for (const u of G.units) if (u.side === 'player') u.skipRound = G.round; };
export const skipsTurn = u => u.skipRound === G.round;

// ---------------------------------------------------------------- revival [ROM 0x1DAFC]
// the 13 cells tried round a spot, in the ROM's order [table 0x1D922]
export const AROUND = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0], [0, -2], [0, 2], [-2, 0], [2, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
// 0x1DAFC(type): every fallen enemy (slots 10-29) of that move type comes back at its post (record +0x3A, +0x3B: its AI
// bytes 6-7) or the first of the 13 cells round it free and open to it, healed (HP and MP to their maxima); returns those
// who came back (battle 14's fire spirits, every third round)
export function revive(type) {
  const back = [];
  for (const u of G.units) {
    if (u.side !== 'enemy' || u.alive || u.moveType !== type || u.slot == null || u.slot < 10) continue;
    const px = aiP(u, 0x3a), py = aiP(u, 0x3b);
    const at = AROUND.map(([dx, dy]) => [px + dx, py + dy]).find(([x, y]) => inMap(x, y) && cost(u, x, y) < 127 && !unitAt(x, y));
    if (!at) continue;
    [u.x, u.y] = at; u.hp = u.mhp; u.mp = u.mmp; u.alive = true; u.status = { sleep: 0, seal: 0, poison: 0 }; u.buf = {}; back.push(u);
  }
  return back;
}

// ---------------------------------------------------------------- chests [ROM 0x1BA78, 0x1BAF2; table 0x168E]
// [design, the user's call, 2026-11-22] A chest's cell is a cell like any other: anyone may stand on it (as its ground
// allows: battle 1's 金創藥 is on rock, which no one walks), and picking it as the move target moves there (the original
// walked a hero next to it and opened it, 0x117DE → 0x117FE). A hero opens a chest by attacking its cell from where his
// attack reaches. The original lists unopened chests alongside enemies (0x11FFC), then attacks the occupant of the
// selected cell (0x1167C), including an ally. An empty chest cell opens, even if the chest is hidden. The item
// goes to the hero [design: to the bag when the hero already holds 8, or when it is equipment, which only the camp puts
// on]; the bag gets them after the battle.
export const MAX_HELD = 8;
export const chestAt = (x, y) => G.chests.find(c => !c.open && c.x === x && c.y === y);
// An unopened chest makes its cell an attack target for the heroes.
export function strikeTarget(u, x, y) {
  const t = unitAt(x, y); if (t && foes(u).includes(t)) return { unit: t };
  const ch = u.side === 'player' && chestAt(x, y);
  if (!ch || t === u) return null;
  return t ? { unit: t } : { chest: ch };
}
// an item given to a hero [ROM 0x13012]: into the first free hand, unless it is equipment or the hands are full: then
// the bag (G.found, after the battle); ids past the item table (0x24 on: battle 17's note) are nothing [ROM 0x0F4D8]
function give(u, id) {
  const it = D.items[id];
  if (!it) return null;
  if (!it.equip && u.items.length < MAX_HELD) u.items.push(id); else G.found.push(id);
  return it;
}
// a chest table loaded [ROM 0x1AFF6, at a battle's start and each room change]: every chest closed; one opened before
// (its bit, 7 - slot, set in the table's flag byte, ff3252 = G.chestFlags) holds its second item instead, `again` (byte 3:
// 金創藥 for nearly all: battle 12's 疾風種子 only the first time). The flags outlive the battle (campaign.js keeps them):
// the original clears the table's on a defeat (0x8CC) because a defeat there loses what was found; the remake's heroes
// keep it [the user's call], so the flags stay too and a chest's special item comes once
export function loadChests(list, table) {
  const f = (table != null && G.chestFlags && G.chestFlags[table]) || 0;
  return (list || []).map(c => ({ x: c.x, y: c.y, item: c.slot != null && (f >> (7 - c.slot)) & 1 && c.again != null ? c.again : c.item, hidden: !!c.hidden, open: false, table, slot: c.slot }));
}
export function openChest(u, ch) {
  ch.open = true; faceTo(u, ch.x, ch.y);
  if (ch.table != null && ch.slot != null) { G.chestFlags = G.chestFlags || {}; G.chestFlags[ch.table] = (G.chestFlags[ch.table] || 0) | (1 << (7 - ch.slot)); }   // [0x1BB58]
  return give(u, ch.item);
}
// an enemy's drop [ROM 0x21420, the action's casualties]: each enemy the action leaves at 0 HP hands the item it holds to
// the unit acting (0xFF0E18), the original's 「得到」 box and chime after (0x129B0, 0x12ABE); the end-of-battle rout's
// deaths hand nothing (0x1DA7C)
export function takeDrop(u, dead) {
  if (dead.side !== 'enemy' || dead.drop == null || u.side !== 'player') return null;
  const id = dead.drop; dead.drop = null;
  const it = give(u, id); return it ? { id, it } : null;
}
// (the enemies' AI 9, 10 and the casters: src/enemyai.js)
// the heroes' side's AI 9 [ROM 0x1DEE6, from the player turn at 0xA2C]: a guest goes to the cell (+34, +35) if a path
// leads there (walking it as below), and at it waits; with no path he follows the units listed at +36 (battle 6: 林雲, 燕蓉, 楊戩, by slot): for
// the first one alive, the four cells around them, behind first (by the way they face: table 0x1DE72), the first free,
// walkable one a path reaches (enemies bar the way, allies do not: 0xBFE0 mode 0, cost up to 50) is the target. He walks
// that path as far as his reach goes (0x1E060: while the next cell is one he may stop on) and his turn ends there, even
// short of a step; with no target he waits.
const BEHIND = { right: [[-1, 0], [0, 1], [0, -1], [1, 0]], left: [[1, 0], [0, -1], [0, 1], [-1, 0]],
  down: [[0, -1], [-1, 0], [1, 0], [0, 1]], up: [[0, 1], [1, 0], [-1, 0], [0, -1]] };
export function guestPath(u, tx, ty, limit = 50, through = false) {   // the cheapest way to (tx, ty) past allies, round enemies (mode 2: through them too), or null
  const best = new Map([[key(u.x, u.y), { c: 0, prev: null }]]), q = [[u.x, u.y]];
  while (q.length) {
    q.sort((a, b) => best.get(key(...a)).c - best.get(key(...b)).c);
    const [x, y] = q.shift(), cur = best.get(key(x, y));
    if (x === tx && y === ty) { const p = []; let k = key(x, y); while (k) { const [a, b] = k.split(',').map(Number); p.unshift([a, b]); k = best.get(k).prev; } return p; }
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = x + dx, ny = y + dy; if (!inMap(nx, ny)) continue;
      const c0 = cost(u, nx, ny); if (c0 >= 127) continue;
      const o = unitAt(nx, ny); if (o && o.side !== u.side && !through) continue;
      const c = cur.c + c0, k = key(nx, ny); if (c > limit || (best.has(k) && best.get(k).c <= c)) continue;
      best.set(k, { c, prev: key(x, y) }); q.push([nx, ny]);
    }
  }
  return null;
}
function guestPlan(u, r) {
  const stay = { cell: r.get(key(u.x, u.y)), kind: 'wait', r };
  const walk = p => { let cell = stay.cell; for (const [x, y] of p.slice(1)) { const c = r.get(key(x, y)); if (!c || !c.stop) break; cell = c; } return { cell, kind: 'wait', r }; };
  const gx = aiP(u, 0x34), gy = aiP(u, 0x35);
  if (u.x === gx && u.y === gy) return stay;
  const toGoal = guestPath(u, gx, gy, 150, true); if (toGoal) return walk(toGoal);   // (0xBFE0 mode 2: enemies do not bar it)
  for (const s of u.follow || []) {
    const h = G.units.find(v => v.slot === s && v.side === u.side && v.alive); if (!h) continue;
    for (const [dx, dy] of BEHIND[h.facing] || BEHIND.down) {
      const x = h.x + dx, y = h.y + dy;
      if (!inMap(x, y) || unitAt(x, y) || cost(u, x, y) >= 127) continue;
      const p = guestPath(u, x, y); if (p) return walk(p);
    }
  }
  return stay;
}
// AI 0x82 [ROM 0x0EFD06, from the turn dispatch at 0x1354]: a summoner (battle 11's 召喚師). Asleep until a hero comes
// within its record's +32 (u.wake; then that is cleared and it acts at once); awake, its count (+35) rises every turn and
// when it reaches +34 it starts over and calls up the record at +36 (u.summon, battle 11's 鬼靈) on the first of twelve
// cells round it (table 0x11268) that record may enter and no one holds, in the first free enemy slot (10-29), unless
// 19 enemies stand already (ff0a2b); it never moves or strikes. The newcomer acts from the next round (G.joined).
const RING = [[0, -1], [0, 1], [1, 0], [-1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [0, 2], [-2, 0], [2, 0]];
// AI 0x83 [ROM 0x1EBDE, its call 0x0EFEF0 in the scene's own code]: a phantom (battle 12's 幻士). It is never on the map:
// asleep until a hero comes within its record's +32 of its post (then that is cleared and its calls count, +1C, set to 0);
// awake, its count (+35) rises every turn and when it passes +34 it starts over, and while its calls made are fewer than
// allowed (+1C < +1B, two more each time) it shows itself on the first free cell round its post (0x11266: the post, then
// the twelve of 0x11268), calls up two of the record at +36 (u.summon, battle 12's 雷角獸) on the first free cells round
// itself that record may enter, in the first free enemy slots (10-29; a fallen unit of move type 6 or 7 keeps its slot),
// and is gone again; nothing while 19 enemies stand (ff0a2b). The plan's `appear` is the cell it showed itself on.
const APPEAR = [[0, 0], [0, -1], [0, 1], [1, 0], [-1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [0, 2], [-2, 0], [2, 0]];
function phantom(u, r) {
  const stay = { cell: r.get(key(u.x, u.y)), kind: 'wait', r }, px = aiP(u, 0x3a), py = aiP(u, 0x3b);
  if (u.wake) { if (players().some(p => p.slot < 10 && Math.abs(p.x - px) + Math.abs(p.y - py) <= u.wake)) { u.wake = 0; u.calls[0] = 0; } else return stay; }
  if (G.units.filter(v => v.alive && v.side === 'enemy').length >= 19) return stay;
  const n = aiP(u, 0x35) + 1; setAiP(u, 0x35, n); if (aiP(u, 0x34) >= n) return stay;
  setAiP(u, 0x35, 0);
  if (u.calls[0] >= u.calls[1]) return stay;
  u.calls[0] += 2;
  const at = APPEAR.map(([dx, dy]) => [px + dx, py + dy]).find(([x, y]) => inMap(x, y) && !unitAt(x, y) && D.costs[u.moveType][G.terrain[y][x]] < 127);
  if (!at) return stay;
  const sm = u.summon, c = D.costs[sm.moveType]; let made = 0;
  for (const [dx, dy] of APPEAR.slice(1)) {
    if (made >= 2) break;
    const x = at[0] + dx, y = at[1] + dy; if (!inMap(x, y) || unitAt(x, y) || c[G.terrain[y][x]] >= 127) continue;
    let s = 10; while (s < 30 && G.units.some(v => v.slot === s && (v.alive || v.moveType === 6 || v.moveType === 7))) s++;
    if (s >= 30) break;
    for (const v of G.units) if (!v.alive && v.slot === s) v.slot = null;
    const v = makeUnit(Object.assign({ exp: 0, items: [] }, sm), 'enemy', { slot: s }); v.x = x; v.y = y; v.facing = 'down';
    G.units.push(v); (G.joined || (G.joined = [])).push(v); made++;
  }
  return Object.assign(stay, { appear: at });
}
function summoner(u, r) {
  const stay = { cell: r.get(key(u.x, u.y)), kind: 'wait', r };
  if (u.wake) { if (players().some(p => manhattan(p, u) <= u.wake)) u.wake = 0; else return stay; }
  if (G.units.filter(v => v.alive && v.side === 'enemy').length >= 19) return stay;
  const n = aiP(u, 0x35) + 1; setAiP(u, 0x35, n); if (aiP(u, 0x34) > n) return stay;
  setAiP(u, 0x35, 0);
  const sm = u.summon, c = D.costs[sm.moveType];
  for (const [dx, dy] of RING) {
    const x = u.x + dx, y = u.y + dy; if (!inMap(x, y) || unitAt(x, y) || c[G.terrain[y][x]] >= 127) continue;
    let s = 10; while (s < 30 && G.units.some(v => v.alive && v.slot === s)) s++;
    if (s >= 30) break;
    for (const v of G.units) if (!v.alive && v.slot === s) v.slot = null;
    const v = makeUnit(Object.assign({ exp: 0, items: [] }, sm), 'enemy', { slot: s }); v.x = x; v.y = y; v.facing = 'down'; v.calledBy = u;   // (calledBy: the call shown, src/callup.js)
    G.units.push(v); (G.joined ||= []).push(v); G.summoned = (G.summoned || 0) + 1;
    break;
  }
  return stay;
}
// AI 0x0B [ROM 0x1F1C2, from the enemy AI at 0x1ECEA]: hunt a class (battle 22: 文王 and 伯邑考). The first unit of the
// heroes' side (slots 0-9) still standing whose class is +34 is the quarry: of the cells round it (an archer, move type 1,
// the twenty of 0x111C6 at two and three cells; else the twenty-four of 0x11268, nearest first), the first that is its
// own cell (it acts where it stands) or free and walkable with a path to it (0xBFE0, cost up to 50) is the target; it
// walks that path as far as its reach goes and strikes what stands next to it (0x1FD1E, the regular strike after a move).
// With no such cell it acts this turn by the AI in +35; with the quarry gone, +35 becomes its AI for good [0x1F2F8].
const HUNT_BOW = [[0, 2], [-1, 1], [1, 1], [-1, -1], [1, -1], [-2, 0], [2, 0], [0, -2], [0, 3], [-1, 2], [1, 2], [-2, 1], [2, 1], [-3, 0], [3, 0], [-2, -1], [2, -1], [-1, -2], [1, -2], [0, -3]];
const HUNT_RING = RING.concat([[-1, -2], [1, -2], [-2, -1], [2, -1], [-2, 1], [2, 1], [-1, 2], [1, 2], [0, -3], [0, 3], [-3, 0], [3, 0]]);
function hunt(u, r) {
  const q = G.units.find(v => v.alive && !v.away && v.slot != null && v.slot < 10 && v.cid === aiP(u, 0x34));
  if (!q) { u.ai = aiP(u, 0x35); return null; }
  for (const [dx, dy] of u.moveType === 1 ? HUNT_BOW : HUNT_RING) {
    const x = q.x + dx, y = q.y + dy; let cell = null;
    if (x === u.x && y === u.y) cell = r.get(key(u.x, u.y));
    else {
      if (!inMap(x, y) || unitAt(x, y) || cost(u, x, y) >= 127) continue;
      const p = guestPath(u, x, y); if (!p) continue;
      cell = r.get(key(u.x, u.y)); for (const [px, py] of p.slice(1)) { const c = r.get(key(px, py)); if (!c || !c.stop) break; cell = c; }
    }
    const facing = EA.faceRule(Object.assign({}, u, { x: cell.x, y: cell.y }), q.x, q.y), target = EA.strikeTarget(u, cell.x, cell.y, facing);
    return { cell, kind: target ? 'attack' : 'wait', target, facing, r };
  }
  u.huntFallback = true; return null;   // (this turn by +35: planAction reads it)
}
function aiScript(u, r) {
  if (u.side === 'player' && u.guest && u.ai === 9) return guestPlan(u, r);
  if (u.side === 'player' && u.guest && u.ai === 10) return EA.berserk(u);   // (battle 24's 小龍女: src/enemyai.js berserk)
  if (u.side !== 'enemy') return null;
  if (u.ai === 0x0b) { const h = hunt(u, r); if (h) return h; if (u.huntFallback) { u.huntFallback = false; return EA.turn(u, aiP(u, 0x35)); } }
  if (u.ai === 0x82 && u.summon) return summoner(u, r);
  if (u.ai === 0x83 && u.summon) return phantom(u, r);
  return EA.turn(u);   // the rest as the ROM's (src/enemyai.js)
}
export function planAction(u, opts) {
  const r = reach(u), scripted = aiScript(u, r); if (scripted) return scripted;
  const stops = [...r.values()].filter(c => c.stop);
  const targets = foes(u);
  const heal = u.spells.map(i => D.spells[i]).find(sp => sp.kind === 12 && sp.pow > 0 && sp.mp <= u.mp);
  if (heal && !u.status.seal) {
    const hurtAllies = allies(u).filter(a => a.mhp - a.hp >= 10);
    for (const c of stops) for (const a of hurtAllies) if (cellsInShape(c.x, c.y, heal.range).some(([x, y]) => x === a.x && y === a.y)) return { cell: c, kind: 'spell', sp: heal, at: [a.x, a.y], r };
  }
  // (the enemies plan in src/enemyai.js: this is the heroes' autopilot, the test toolbar's and the sim's)
  let best = null;
  for (const c of stops) for (const [x, y] of cellsInShape(c.x, c.y, u.rangeShape)) {
    const t = targets.find(v => v.x === x && v.y === y); if (!t) continue;
    const dmg = Math.max(1, u.atk - t.df);
    const score = (dmg >= t.hp ? 1000 : 0) + (t.cid === HERO_CID ? 40 : 0) - t.hp - c.c;
    if (!best || score > best.score) best = { cell: c, kind: 'attack', target: t, score, r };
  }
  const destinations = H.autoGoal?.(G, u);
  const goal = destinations || (opts?.rescue && u.side === 'player' && u.moveType === 3 && H.goal ? H.goal(G) : null);
  if (best && !goal) return best;
  if (!targets.length && !goal) return { cell: r.get(key(u.x, u.y)), kind: 'wait', r };
  const df = distanceField(u, goal || targets, !destinations);
  let bc = null, bd = Infinity;
  for (const c of stops) { const d = df.has(key(c.x, c.y)) ? df.get(key(c.x, c.y)) : 999; if (d < bd || (d === bd && c.c < bc.c)) { bd = d; bc = c; } }
  return { cell: bc || r.get(key(u.x, u.y)), kind: 'wait', r };
}
