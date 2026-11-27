// 龍安城地牢 (battle 3): presentation. The battle plays on the remade gaol (src/remake/dungeon.js), the set of scene 3
// around it; the cells' gates stand open, as the battle's map has them (燕蓉 has broken 林雲's lock, the guards opened
// the other). The leader's order comes from the rules' turn hook (03-dungeon.js).
import dungeon from '../remake/dungeon.js';

export default {
  look: { set: dungeon },   // (its fireflies the set's: src/remake/dungeon.js)
  moveFill: 'dark',   // the move squares dark throughout (battle.js measureLight), not white as a dark interior's [the user's call]
  stage() { dungeon.open(2); dungeon.open(5); },
};
