// 佳夢關 (battle 24): presentation. The battle plays in the remade hall of scene 51 (src/remake/jiameng.js jiamengHall);
// 小龍女 comes in on the heroes' side in round 3 (24-jiameng2.js), by the default join.
import { jiamengHall } from '../remake/jiameng.js';
import { spriteKey } from '../sprites.js';
import { LONG } from './24-jiameng2.js';

export default {
  look: { set: jiamengHall },
  sprites: [spriteKey(globalThis.COMMON.heroes[LONG].gfx)],
};
