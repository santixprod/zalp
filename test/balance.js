// Средний урон каждого орудия при метком боте: node test/balance.js [часть] [частей] [партий]
import { World, WEAPONS, botMove, might } from '../sim.js';
const part = +process.argv[2] || 0, of = +process.argv[3] || 1, N = +process.argv[4] || 14;
for (const q of WEAPONS) { if (q.i % of !== part || q.s.self || q.s.tp) continue; let d = 0, me = 0, hit = 0; for (let k = 0; k < N; k++) { const w = new World(k * 911 + 5, 2, k, { map: k % 6, hp: 400 }), i = w.turn; w.tanks[i].bag = [q.i]; w.play(botMove(w, 2, q.i)); w.finish(); const o = 400 - w.tanks[1 - i].hp; d += o; me += 400 - w.tanks[i].hp; hit += o > 0; } console.log([q.i, q.n, 'p' + q.p, 'урон', Math.round(d / N), 'себе', Math.round(me / N), 'попал', Math.round(hit / N * 100) + '%', 'оценка', might(q.s)].join(' ')); }
