// Round two inserts encounters after the original scenes, keeping their battle IDs stable for saves and links.
import { AUTHORED_SCENES, BATTLE_VARIANTS, EXTRA_ENCOUNTERS, REIMAGINED_MAPS } from './extra-content.js';

export const ORIGINAL_BATTLES = Array.from({ length: 32 }, (_, i) => i + 1);
export const HAS_ROUND_TWO = EXTRA_ENCOUNTERS.length > 0;
const EXTRA_BATTLES = EXTRA_ENCOUNTERS.map(([after, beforeScene, name, text, map], i) => {
  const n = ORIGINAL_BATTLES.length + i + 1;
  return { n, tag: `extra-${n}`, after, beforeScene, name, text, map };
});
export const extraBattle = n => EXTRA_BATTLES[n - ORIGINAL_BATTLES.length - 1];
export const extraScene = tag => EXTRA_BATTLES.find(e => e.tag === tag);

export const authoredScene = tag => Object.hasOwn(AUTHORED_SCENES, tag) ? AUTHORED_SCENES[tag] : null;

const introScenes = e => [...Object.keys(AUTHORED_SCENES).filter(tag => tag !== e.tag && AUTHORED_SCENES[tag].battle === e.n), e.tag];

const ORIGINAL_SCENES = ['prologue', 'prologue2', ...Array.from({ length: 66 }, (_, i) => i)];
const ROUND_TWO_SCENES = ORIGINAL_SCENES.flatMap(id => [...EXTRA_BATTLES.filter(e => e.beforeScene === id).flatMap(introScenes), id]);
const ROUND_TWO_BATTLES = ORIGINAL_BATTLES.flatMap(n => [n, ...EXTRA_BATTLES.filter(e => e.after === n).map(e => e.n)]);
export const scenesFor = round => round === 2 ? ROUND_TWO_SCENES : ORIGINAL_SCENES;
export const battlesFor = round => round === 2 ? ROUND_TWO_BATTLES : ORIGINAL_BATTLES;
export const sceneTag = id => typeof id === 'number' ? String(id).padStart(2, '0') : id;

export const battleVariant = (n, round) => round === 2 ? BATTLE_VARIANTS[n]?.[0] : undefined;
export const reimaginedMap = (key, round) => round === 2 && REIMAGINED_MAPS.includes(key);
export const battleWorldKey = (n, round) => 'battle:' + n + (battleVariant(n, round) ? ':reimagine' : '');
export const mapWorldKey = (key, round) => 'map:' + key + (reimaginedMap(key, round) ? ':reimagine' : '');

export function roundFromHash(hash) {
  if (!HAS_ROUND_TWO) return 1;
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const [id, v] = (params.get('battle') ?? params.get('from') ?? '').split('-');
  const n = +id, scene = params.get('scene');
  if (extraBattle(n) || extraScene(scene) || authoredScene(scene)) return 2;
  if (params.get('round') === '1') return 1;
  // Existing preview links open the same presentation as a second-playthrough test battle.
  return params.get('round') === '2' || BATTLE_VARIANTS[n]?.includes(v) ||
    (n === 18 && v === 'mirror') || (n === 31 && v === 'embers') ? 2 : 1;
}

export function placeholderScene(e) {
  return { tag: e.tag, battle: e.n, frames: 1, maps: {}, camera: [], actors: {}, atlas: {}, events: [
    { f: 0, kind: 'narrate', lines: [e.name, e.text, '劇情佔位'] },
    { f: 1, kind: 'battle', n: e.n },
  ] };
}
