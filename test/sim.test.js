import { World, botMove, botPick, WEAPONS } from '../sim.js';
import assert from 'node:assert';
const sig = w => JSON.stringify([w.turn, w.over, w.winner, w.wind, w.pots, Array.from(w.h)]);
// живая партия = повтор по списку ходов (на этом держится сеть и переподключение)
let games = 0, left = [], shots = 0, dmg = {}, cnt = {};
for (let s = 1; s <= 90; s++) {
  const n = 2 + s % 3, w = new World(s * 7919, n, s % n), log = [];
  while (w.draft) { const a = Math.random() < .03 ? { d: -1 } : botPick(w, s % 3); log.push(a); w.play(a); }
  assert(w.pots.every(p => p.bag.length === 8)); const d0 = log.length;
  while (!w.over) {
    let mv = ''; // ходы шажками делаются вручную до выстрела, как в интерфейсе
    if (Math.random() < .3 && w.hop(-1)) { mv = 'L'; w.finish(); }
    const a = { ...botMove(w, s % 3), m: mv }; log.push(a);
    const before = w.pots.reduce((q, p) => q + p.hp, 0), me = w.turn; 
    w.play({ ...a, m: '' }); w.finish(); assert(!w.busy(), 'зависла');
    const id = WEAPONS[a.w].id; dmg[id] = (dmg[id] || 0) + before - w.pots.reduce((q, p) => q + p.hp, 0); cnt[id] = (cnt[id] || 0) + 1; shots++;
    assert(log.length - d0 <= n * 8);
  }
  const r = new World(s * 7919, n, s % n); for (const a of log) { r.play(JSON.parse(JSON.stringify(a))); r.finish(); }
  assert(sig(r) === sig(w), 'повтор разошёлся, seed ' + s);
  for (const v of w.h) assert(v >= 13.9 && v < 530, 'рельеф ' + v);
  games++; left.push((log.length - d0) / n);
}
// мусор от чужого клиента не ломает партию
const w = new World(5, 2); w.play({ d: 'x' }); w.play({}); assert(!w.draft); for (const a of [{}, { w: 99, a: 'x', p: 1e9 }, { w: -1, a: -50, p: null, m: 'LLLLLLLL' }, { skip: 1 }]) { w.play(a); w.finish(); } assert(!w.busy());
// каждое оружие отрабатывает
WEAPONS.forEach((x, i) => { const w = new World(9, 2); w.draft = false; w.pots.forEach(p => { p.bag = [i, i]; }); w.play({ w: i, a: 60, p: 60 }); w.finish(); assert(!w.busy() , x.id); });
console.log('ок:', games, 'партий, ходов на игрока в среднем', (left.reduce((a, b) => a + b) / games).toFixed(1));
console.log('средний урон:', Object.fromEntries(Object.keys(dmg).map(k => [k, +(dmg[k] / cnt[k]).toFixed(1)])));
