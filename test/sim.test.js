import { World, botMove, botPick, WEAPONS, FUEL } from '../sim.js'; import assert from 'node:assert';
const from = +process.argv[2] || 1, to = +process.argv[3] || 12, D = {}, C = {}; let turns = 0, worst = 0;
const sig = w => { let h = 7; for (const v of w.M) h = Math.imul(h, 31) + v | 0; return JSON.stringify([h, w.turn, w.over, w.winner, w.wind, w.time * 0, w.crates, w.tanks]); };
for (let s = from; s <= to; s++) {
  const n = 2 + s % 3, o = { map: s % 7 - 1, draft: s % 2 === 0, hp: [150, 250, 400][s % 3], bag: s % 5 ? 10 : 5, wind: s % 3, teams: s % 4 > 1, crates: s % 3 !== 1 }, w = new World(s * 7919, n, s, o), log = [];
  while (w.draft) { const a = Math.random() < .1 ? {} : botPick(w, s % 3); log.push(a); w.play(a); }
  while (!w.over) {
    const m = []; // езда вживую: как кнопка в интерфейсе
    if (Math.random() < .5 && w.canGo()) { const d = Math.random() < .5 ? -1 : 1, k = 5 + Math.floor(Math.random() * 40), t = w.tanks[w.turn]; let c = 0; w.goStart(); while (c < k && t.fuel > 0) { w.drive = d; t.fuel--; c++; w.step(); } w.drive = 0; m.push(d * c); let g = 0; while (w.moving() && g++ < 2000) w.step(); assert(g < 2000, 'танк не остановился'); for (let q = 0; q < Math.random() * 50; q++) w.step(); }
    const a = { ...botMove(w, 2), w: w.tanks[w.turn].bag[Math.floor(Math.random() * w.tanks[w.turn].bag.length)] }, b = w.tanks.reduce((q, t) => q + t.hp, 0); log.push({ ...a, m }); w.play({ ...a, m: [] });
    const t0 = w.time; w.finish(); assert(!w.busy(), 'зависло: ' + WEAPONS[a.w].n); worst = Math.max(worst, w.time - t0); if (w.time - t0 > 900) console.log('долго', WEAPONS[a.w].n, ((w.time - t0) / 60).toFixed(0) + ' с, партия', s); const k = WEAPONS[a.w].n; D[k] = (D[k] || 0) + b - w.tanks.reduce((q, t) => q + t.hp, 0); C[k] = (C[k] || 0) + 1; turns++;
  }
  const r = new World(s * 7919, n, s, o); for (const a of JSON.parse(JSON.stringify(log))) { r.play(a); r.finish(); }
  assert(sig(r) === sig(w), 'повтор разошёлся ' + s);
}
if (from === 1) { const w = new World(5, 2, 0, { draft: true }); w.play({ d: 'x' }); w.play({}); assert(!w.draft); for (const a of [{}, { w: 999, a: 'x', p: 1e9, m: 'zz' }, { a: null, p: NaN, m: [1e9, -5.5, 'a'] }, { skip: 1 }]) { w.play(a); w.finish(); assert(!w.busy()); } }
if (from === 1) { // подобрал орудие из ящика по дороге и выстрелил им; много коротких подъездов
  let done = 0; for (let s = 1; s < 60 && done < 8; s++) {
    const mk = () => { const w = new World(s * 31, 2, 0, { crates: true, hp: 400 }); w.finish(); const t = w.tanks[0]; w.crates.push({ x: t.x + 80, y: t.y, vy: 0, k: 'ammo', w: 3, on: false }); t.bag = t.bag.map(v => v === 3 ? 1 : v); w.finish(); return w; }, w = mk(), t = w.tanks[0], m = [];
    for (let q = 0; q < 60 && t.fuel > 0; q++) { w.goStart(); w.drive = 1; t.fuel--; w.step(); w.drive = 0; m.push(1); while (w.moving()) w.step(); } if (!t.bag.includes(3)) continue; done++;
    const a = { w: 3, a: 50, p: 60 }; w.play({ ...a, m: [] }); w.finish(); const r = mk(); r.play({ ...a, m }); r.finish(); assert(!w.tanks[0].bag.includes(3)); assert(sig(r) === sig(w), 'ящик с орудием: повтор разошёлся ' + s);
  } assert(done > 2, 'ящик ни разу не подобран');
}
console.log('ок', from + '-' + to, 'ходов', turns, 'самый долгий ход, с', (worst / 60).toFixed(1)); if (process.argv[4]) console.log(Object.keys(D).map(k => k + ' ' + Math.round(D[k] / C[k])).join(', '));
