// Ядро «Залпа»: чистая детерминированная симуляция. Партия = seed + список ходов, поэтому
// по сети ходят только ходы, а повтор списка на любом телефоне даёт ту же картину.
// Здесь нельзя Math.random / Math.sin / Math.pow: их результат может отличаться между браузерами.
export const W = 1600, ROUNDS = 8, HP = 200, HOPS = 4, DT = 1 / 60, G = 320, R = 32, V0 = 7.2;

export const WEAPONS = [
  ['shell', 'b1', 'Снаряд', 'Простой и надёжный выстрел'],
  ['swarm', 's2', 'Рой', 'В верхней точке распадается на пять ракеток'],
  ['ball', 'b2', 'Мячик', 'Трижды отскакивает, взрываясь на каждом прыжке'],
  ['wheel', 'b2', 'Колесо', 'Приземляется и катится под горку до врага'],
  ['lava', 'f2', 'Лава', 'Разливается и стекает в низину. Хороша против тех, кто в яме'],
  ['weight', 'b3', 'Гиря', 'Тяжёлая, летит недалеко, взрыв огромный'],
  ['hill', 'g1', 'Холм', 'Удар, после которого на месте вырастает гора'],
  ['mole', 'g2', 'Крот', 'Прокапывается вглубь и взрывается под землёй'],
  ['gale', 't1', 'Ураган', 'Урона мало, зато отбрасывает далеко'],
  ['frog', 's2', 'Лягушка', 'Скачет вперёд цепочкой из четырёх взрывов'],
  ['raid', 's2', 'Налёт', 'Метка на земле, а потом шесть бомб с неба'],
  ['trio', 's2', 'Тройка', 'Три снаряда веером'],
  ['boomer', 't2', 'Бумеранг', 'Разворачивается в воздухе и летит обратно'],
  ['needle', 'b2', 'Игла', 'Очень быстрая и точная, взрыв крошечный'],
  ['laser', 'f2', 'Луч', 'Летит строго по прямой, ветер и тяжесть не действуют'],
  ['falcon', 't2', 'Сокол', 'После верхней точки сам доворачивает на ближайшего врага'],
  ['timer', 'b2', 'Тикалка', 'Скачет по земле и взрывается через две с половиной секунды'],
  ['quake', 'g2', 'Толчок', 'Трясёт землю далеко вокруг, достаёт всех, кто рядом'],
  ['geyser', 'f2', 'Гейзер', 'От удара вверх бьёт фонтан из семи осколков'],
  ['press', 'g1', 'Каток', 'Удар и ровная площадка на месте холма или ямы'],
  ['magnet', 't1', 'Магнит', 'Притягивает танки к месту удара'],
  ['portal', 't1', 'Портал', 'Переносит твой танк туда, куда попал'],
  ['repair', 't1', 'Сборщик', 'Половина нанесённого урона чинит твой танк'],
  ['buck', 's1', 'Картечь', 'Шесть быстрых дробин, сильна только вблизи'],
  ['comet', 'f3', 'Комета', 'Отмечает место, и туда падает огромный камень'],
  // усиленные версии: k — чьё поведение, pw — множитель силы, c — счётчик
  ['fugas', 'b3', 'Фугас', 'Снаряд вдвое мощнее обычного', { k: 'shell', pw: 1.7 }],
  ['sun', 'b3', 'Солнце', 'Самый большой взрыв в игре. Не стреляй рядом с собой', { k: 'weight', pw: 1.5 }],
  ['hornet', 's3', 'Шершни', 'Рой из девяти ракеток', { k: 'swarm', c: 4 }],
  ['storm', 's3', 'Шквал', 'Налёт из двенадцати бомб', { k: 'raid', c: 12 }],
  ['volcano', 'f3', 'Вулкан', 'Вдвое больше лавы', { k: 'lava', c: 32 }],
  ['hopper', 's3', 'Кузнечик', 'Шесть прыжков вместо четырёх', { k: 'frog', c: 5 }],
  ['shaft', 'g3', 'Шахта', 'Крот, который роет вдвое глубже и бьёт сильнее', { k: 'mole', c: 11, pw: 1.35 }],
  ['burst', 's2', 'Очередь', 'Восемь пуль подряд одна за другой'],
  ['jumper', 'b3', 'Попрыгун', 'Мячик на шесть отскоков', { k: 'ball', c: 6, pw: 1.15 }],
  ['scoop', 'g1', 'Ковш', 'Вырывает огромную яму, но почти не ранит'],
  ['wall', 'g1', 'Стена', 'Поднимает высокую узкую стену: прикрыться или замуровать'],
  ['mill', 'b3', 'Жернов', 'Тяжёлое колесо с большим взрывом', { k: 'wheel', pw: 1.45 }],
  ['flock', 't3', 'Стая', 'Три сокола сразу', { k: 'falcon', c: 3, pw: .8 }],
  ['nest', 's3', 'Матрёшка', 'Распадается, а осколки распадаются ещё раз'],
  ['beam', 'f3', 'Прожектор', 'Три луча веером', { k: 'laser', c: 3 }],
].map(([id, t, n, d, o]) => Object.assign({ id, t: t[0], p: +t[1], n, d, k: id, pw: 1, c: 0 }, o));
export const TYPES = { b: 'Взрыв', s: 'Россыпь', f: 'Огонь', g: 'Земля', t: 'Хитрость' };
const HIT = { // радиус взрыва, урон
  shell: [50, 38], bit: [32, 16], ball: [52, 28], wheel: [52, 42], weight: [112, 56], mole: [68, 44], frog: [42, 18], bomb: [38, 17],
  trio: [38, 21], boomer: [56, 48], needle: [24, 50], laser: [32, 40], falcon: [40, 32], timer: [84, 46], magnet: [170, 20], repair: [48, 34], buck: [20, 12], rock: [88, 48], burst: [24, 11], scoop: [125, 12], wall: [40, 22], nest: [40, 24],
};
export const speed = k => k === 'needle' ? 1.5 : k === 'weight' ? .95 : k === 'buck' ? 1.6 : k === 'burst' ? 1.15 : 1;

function sin(x) { const y = x * x; return x * (1 - y / 6 * (1 - y / 20 * (1 - y / 42 * (1 - y / 72 * (1 - y / 110))))); }
export function dir(deg) { // единичный вектор для 0..180°
  const a = (deg > 90 ? 180 - deg : deg) * 0.017453292519943295;
  const s = sin(a), c = sin(1.5707963267948966 - a);
  return [deg > 90 ? -c : c, s];
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export class World {
  constructor(seed, n, first = 0) {
    this.seed = seed; this.n = n; this.rnd = rng(seed);
    this.level = Math.floor(this.rnd() * 4);
    this.ev = []; this.projs = []; this.queue = []; this.time = 0; this.quiet = 0;
    this.makeLand();
    const slot = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [slot[i], slot[j]] = [slot[j], slot[i]]; }
    this.pots = slot.map(s => {
      const x = Math.round(230 + (W - 460) * (s / (n - 1)) + (this.rnd() - .5) * 60);
      return { x, y: 0, vx: 0, vy: 0, hp: HP, hops: HOPS, bag: [], auto: 0, hop: 0, hd: 0 };
    });
    this.pots.forEach(p => { p.y = this.ground(p.x); });
    // Запас орудий на столе: выбирают по очереди «змейкой». Каждое орудие встречается не больше двух раз.
    const deckA = this.mix(WEAPONS.map((_, i) => i)), deckB = this.mix(WEAPONS.map((_, i) => i));
    this.pool = deckA.concat(deckB).slice(0, ROUNDS * n); this.pw = 1; this.mix(this.pool); this.first = first % n; this.picks = 0; this.draft = true;
    this.turn = this.first; this.firing = false; this.over = false; this.winner = -1; this.newWind();
  }
  mix(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  pick(slot) {
    const p = this.pots[this.turn], open = this.pool.map((v, i) => i).filter(i => this.pool[i] >= 0);
    if (!open.includes(slot)) { p.auto = 1; slot = open[Math.floor(this.rnd() * open.length)]; }
    p.bag.push(this.pool[slot]); this.pool[slot] = -1; this.picks++;
    if (this.picks === ROUNDS * this.n) { this.draft = false; this.turn = this.first; this.pots.forEach(q => q.bag.sort((a, b) => a - b)); this.newWind(); this.ev.push({ t: 'turn', i: this.turn }); return; }
    const row = Math.floor(this.picks / this.n), k = this.picks % this.n; this.turn = (this.first + (row % 2 ? this.n - 1 - k : k)) % this.n;
    if (this.pots[this.turn].auto) this.pick(-1);
  }
  spend(i, w) { const b = this.pots[i].bag; b.splice(b.indexOf(w), 1); }
  newWind() { this.wind = Math.floor(this.rnd() * 7) - 3; }
  makeLand() {
    const h = this.h = new Float64Array(W), r = this.rnd;
    this.top = new Uint8Array(W); // 1 крем, 0 срез, 2 варенье
    const K = 15, pts = Array.from({ length: K + 3 }, () => 70 + r() * 300);
    for (let x = 0; x < W; x++) {
      const t = x / (W / K), i = Math.floor(t), f = t - i, a = pts[i], b = pts[i + 1], c = pts[i + 2];
      h[x] = .5 * ((a + b) + 2 * f * (b - a) + f * f * (a - 2 * b + c)); // квадратичный сплайн
      this.top[x] = 1;
    }
  }
  at(x) { return this.h[clamp(Math.round(x), 0, W - 1)]; }
  ground(x) { return (this.at(x - 16) + this.at(x - 8) + this.at(x) + this.at(x + 8) + this.at(x + 16)) / 5; }
  dig(cx, cy, r) {
    for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(W - 1, cx + r); x++) {
      const d = Math.sqrt(r * r - (x - cx) * (x - cx)), lo = Math.max(14, cy - d), hi = Math.min(this.h[x], cy + d);
      if (hi > lo) { this.h[x] -= hi - lo; this.top[x] = 0; }
    }
  }
  boom(x, y, r, dmg, by, o = {}) {
    r *= 1 + (this.pw - 1) * .6; dmg *= this.pw; if (!o.nodig) this.dig(x, y, r * 1.12);
    this.ev.push({ t: 'boom', x, y, r, k: o.k || '' });
    let sum = 0;
    this.pots.forEach((p, i) => {
      if (p.hp <= 0) return;
      const dx = p.x - x, dy = p.y + R - y, d = Math.sqrt(dx * dx + dy * dy), e = Math.max(0, d - R);
      if (e >= r) return;
      const q = 1 - e / r, kick = (o.push || 1) * q * (70 + r);
      const hp = p.hp; this.hurt(i, Math.round(dmg * (.3 + .7 * q)), by); if (i !== by) sum += hp - p.hp;
      p.vx += (d > 1 ? dx / d : 0) * kick; p.vy += (.5 + (dy > 0 ? dy / (d || 1) : 0) * .5) * (kick > 0 ? kick : -kick * .6); p.y += 1;
    });
    return sum;
  }
  hurt(i, d, by) {
    const p = this.pots[i]; if (p.hp <= 0 || d <= 0) return;
    p.hp = Math.max(0, p.hp - d); this.ev.push({ t: 'hurt', i, d, by, dead: p.hp <= 0 });
  }
  hop(d, own) { const p = this.pots[this.turn]; if ((!own && this.busy()) || p.hops <= 0) return false; p.hops--; p.hop = 24; p.hd = d; this.ev.push({ t: 'hop' }); return true; }
  left(i) { return [...new Set(this.pots[i].bag)]; }
  muzzle(i, ang) { const p = this.pots[i], [c, s] = dir(ang); return [p.x + c * 52, p.y + 36 + s * 52]; }
  add(k, x, y, vx, vy, by, o) { const q = Object.assign({ k, x, y, vx, vy, by, age: 0, n: 0, pw: this.pw, c: 0 }, o); this.projs.push(q); return q; }
  fire(w, ang, pow) {
    const i = this.turn, p = this.pots[i], wp = WEAPONS[w], k = wp.k, n = wp.c; this.pw = wp.pw;
    this.spend(i, w); this.firing = true; this.quiet = 0;
    const [x, y] = this.muzzle(i, ang), v = V0 * pow, shot = (kk, a, m = 1, o) => { const [c, s] = dir(clamp(a, 0, 180)); this.add(kk, x, y, c * v * m, s * v * m, i, Object.assign({ c: n }, o)); };
    if (k === 'trio') { shot(k, ang - 6); shot(k, ang); shot(k, ang + 6); }
    else if (k === 'buck') for (let j = 0; j < 6; j++) shot(k, ang + (j - 2.5) * 3, 1.6);
    else if (k === 'laser') for (let j = 0; j < (n || 1); j++) { const [c, s] = dir(clamp(ang + (n ? (j - 1) * 4 : 0), 0, 180)); this.add(k, x, y, c * 950, s * 950, i); }
    else if (k === 'falcon' && n) for (let j = -1; j <= 1; j++) shot(k, ang + j * 7);
    else if (k === 'burst') { const [c, s] = dir(ang); this.add('gun', x, y, c * v * 1.15, s * v * 1.15, i); }
    else shot(k, ang, speed(k));
    this.ev.push({ t: 'fire', i, k, x, y });
  }
  // Ход целиком: { w, a, p, m: 'LLR' } или { skip: 1 }. Чужие данные проверяем.
  play(act) {
    if (this.draft) { this.pick(Number.isInteger(act.d) ? act.d : -1); return; }
    const i = this.turn, left = this.left(i);
    const w = left.includes(act.w) ? act.w : left[0];
    if (act.skip) { this.spend(i, w); this.firing = true; this.quiet = 0; this.ev.push({ t: 'skip', i }); return; }
    this.queue = String(act.m || '').slice(0, HOPS).split('').map(c => () => this.hop(c === 'L' ? -1 : 1, true));
    const a = clamp(Math.round(+act.a) || 0, 0, 180), p = clamp(Math.round(+act.p) || 5, 5, 100);
    this.aim = { i, a };
    this.queue.push(() => this.fire(w, a, p));
  }
  moving() { return this.pots.some(p => p.hop || p.vx || p.vy); }
  busy() { return this.firing || this.queue.length > 0 || this.projs.length > 0 || this.moving(); }
  finish() { let g = 0; while (this.busy() && g++ < 6000) this.step(); this.ev.length = 0; }
  step() {
    this.time++;
    for (const p of this.pots) {
      if (p.hop) { p.x = clamp(p.x + p.hd * 2, 32, W - 32); p.hop--; p.y = this.ground(p.x); continue; }
      const g = this.ground(p.x);
      if (p.vx || p.vy || p.y > g + .01) {
        p.vy -= 420 * DT; p.y += p.vy * DT; p.x += p.vx * DT;
        if (p.x < 32 || p.x > W - 32) { p.x = clamp(p.x, 32, W - 32); p.vx = -p.vx * .4; }
        const g2 = this.ground(p.x);
        if (p.y <= g2) { p.y = g2; p.vy = 0; p.vx *= .82; if (p.vx < 4 && p.vx > -4) p.vx = 0; }
      } else if (p.y < g) p.y = g;
    }
    const list = this.projs; this.projs = [];
    for (const q of list) if (this.move(q)) this.projs.push(q);
    if (this.queue.length && !this.firing && !this.moving() && !this.projs.length) this.queue.shift()();
    if (this.firing && !this.projs.length && !this.moving()) { if (++this.quiet > 40) this.next(); } else this.quiet = 0;
  }
  next() {
    this.firing = false;
    const alive = this.pots.map((p, i) => i).filter(i => this.pots[i].hp > 0);
    const can = i => this.pots[i].hp > 0 && this.pots[i].bag.length > 0;
    let t = -1; for (let k = 1; k <= this.n; k++) { const j = (this.turn + k) % this.n; if (can(j)) { t = j; break; } }
    if (alive.length <= 1 || t < 0) {
      this.over = true;
      const best = Math.max(...this.pots.map(p => p.hp)), top = this.pots.map((p, i) => i).filter(i => this.pots[i].hp === best);
      this.winner = best > 0 && top.length === 1 ? top[0] : -1; this.ev.push({ t: 'over' }); return;
    }
    this.turn = t; this.newWind(); this.ev.push({ t: 'turn', i: t });
  }
  touch(q) { // задетый чайник
    return this.pots.findIndex((p, i) => { if (p.hp <= 0 || (i === q.by && q.age < 25 && !q.child)) return false; const dx = p.x - q.x, dy = p.y + R - q.y; return dx * dx + dy * dy < (R + 5) * (R + 5); });
  }
  move(q) {
    q.age++; this.pw = q.pw;
    if (q.k === 'drop') return this.flow(q);
    if (q.k === 'gun') { if (q.age % 7 === 0) { this.add('burst', q.x, q.y, q.vx * (.97 + q.n * .009), q.vy * (.97 + q.n * .009), q.by); this.ev.push({ t: 'shot', i: q.by, x: q.x, y: q.y }); q.n++; } return q.n < 8; }
    if (q.k === 'star') { if (q.age > 40) { this.add('rock', q.x - 120, 900, 95, -520, q.by, { child: 1 }); return false; } return true; }
    if (q.k === 'mark') {
      if (q.age % 14 === 0) { const j = q.age / 14 - 1; this.add('bomb', q.x + [0, -44, 44, -84, 84, 14, -120, 120, -62, 62, -20, 28][j], 900, 0, -260, q.by, { child: 1 }); if (j === (q.c || 6) - 1) return false; }
      return true;
    }
    if (q.k === 'drill') {
      if (q.age % 4 === 0) { q.y -= 16; q.n++; this.dig(q.x, q.y, 12); this.ev.push({ t: 'crumb', x: q.x, y: this.at(q.x) }); }
      if (q.n >= (q.c || 5) || q.y < 26 || this.touch(q) >= 0) { this.boom(q.x, q.y, ...HIT.mole, q.by, { k: 'mole' }); return false; }
      return true;
    }
    if (q.k === 'wheel' && q.roll) {
      const s = this.at(q.x + 6) - this.at(q.x - 6); q.vx = (q.vx - s * 26 * DT) * .996; q.x += q.vx * DT; q.y = this.at(q.x) + 10;
      if (q.x < 0 || q.x > W) return false;
      if (this.touch(q) >= 0 || ++q.n > 190 || (q.n > 30 && q.vx < 7 && q.vx > -7)) { this.boom(q.x, q.y, ...HIT.wheel, q.by, { k: 'wheel' }); return false; }
      return true;
    }
    if (q.k === 'boomer' && q.age > 24) q.vx += q.back * 330 * DT;
    else if (q.k === 'boomer') q.back = q.vx > 0 ? -1 : 1;
    if (q.k === 'laser') { if (q.age > 90) return false; }
    else if (q.k === 'falcon' && (q.lock || q.vy < 0)) { // доворот на ближайшего врага
      q.lock = 1; let t = null, best = 1e12;
      this.pots.forEach((p, i) => { if (i === q.by || p.hp <= 0) return; const dx = p.x - q.x, dy = p.y + R - q.y, d = dx * dx + dy * dy; if (d < best) { best = d; t = [dx, dy]; } });
      if (t) { const d = Math.sqrt(best) || 1; q.vx += (t[0] / d * 330 - q.vx) * .05; q.vy += (t[1] / d * 330 - q.vy) * .05; }
      if (q.age > 600) return false;
    } else { q.vx += this.wind * 9 * DT; q.vy -= G * (q.k === 'weight' ? 1.25 : 1) * DT; }
    if (q.k === 'timer' && q.age > 150) { this.boom(q.x, q.y, ...HIT.timer, q.by, { k: 'timer' }); return false; }
    if (q.k === 'buck' && q.age > 34) return false;
    for (let s = 0; s < 3; s++) { // мелкие шаги, чтобы быстрые снаряды не проскакивали
      q.x += q.vx * DT / 3; q.y += q.vy * DT / 3;
      if (q.x < -150 || q.x > W + 150 || q.y < -40) { this.ev.push({ t: 'miss' }); return false; }
      const hit = this.touch(q);
      if (hit >= 0 || (q.x >= 0 && q.x < W && q.y <= this.at(q.x))) return this.land(q, hit);
    }
    if (q.k === 'nest' && q.vy < (q.n ? -130 : 0) && q.n < 2) {
      for (let j = -1; j <= 1; j++) this.add('nest', q.x, q.y, q.vx + j * (q.n ? 34 : 75), q.n ? q.vy : 60, q.by, { child: 1, n: q.n + 1, pw: q.n ? .6 : .8 });
      this.ev.push({ t: 'pop', x: q.x, y: q.y }); return false;
    }
    if (q.k === 'swarm' && q.vy < 0) {
      const m = q.c || 2; for (let j = -m; j <= m; j++) this.add('bit', q.x, q.y, q.vx + j * 30, 20, q.by, { child: 1 });
      this.ev.push({ t: 'pop', x: q.x, y: q.y }); return false;
    }
    return true;
  }
  land(q, hit) {
    const { x, y, by, k } = q;
    if (k === 'timer' && hit < 0) {
      const s = (this.at(x + 6) - this.at(x - 6)) / 12, dot = (-s * q.vx + q.vy) / (1 + s * s);
      q.vx = (q.vx + 2 * dot * s) * .6; q.vy = (q.vy - 2 * dot) * .6; q.y = this.at(x) + 3; if (q.vy < 0) q.vy = 0; if (q.vy > 40) this.ev.push({ t: 'hop' }); return true;
    }
    if (k === 'comet') { this.ev.push({ t: 'mark', x, y }); this.add('star', x, y, 0, 0, by, { child: 1 }); return false; }
    if (k === 'portal') {
      const p = this.pots[by], x0 = p.x, y0 = p.y; p.x = clamp(x, 34, W - 34); p.y = this.ground(p.x) + 26; p.vx = 0; p.vy = 0;
      this.ev.push({ t: 'warp', x: x0, y: y0 }, { t: 'warp', x: p.x, y: p.y }); return false;
    }
    if (k === 'quake') {
      this.ev.push({ t: 'quake', x, y });
      this.pots.forEach((p, i) => { const d = p.x > x ? p.x - x : x - p.x; if (p.hp <= 0 || d > 260) return; const u = 1 - d / 260; this.hurt(i, Math.round(12 + 26 * u), by); p.vy += 60 + 130 * u; p.y += 1; });
      for (let i = 0; i < W; i++) { const d = i > x ? i - x : x - i; if (d < 260) this.h[i] = clamp(this.h[i] + (Math.floor(d / 22) % 2 ? 9 : -9) * (1 - d / 260), 14, 520); }
      return false;
    }
    if (k === 'geyser') {
      this.boom(x, y, 34, 14, by, { k }); for (let j = -3; j <= 3; j++) this.add('bit', x, this.at(x) + 6, j * 52, 225 - (j < 0 ? -j : j) * 14, by, { child: 1 }); return false;
    }
    if (k === 'press') {
      this.boom(x, y, 60, 34, by, { k, nodig: 1 }); const c = Math.round(clamp(x, 0, W - 1)), lvl = this.at(c);
      for (let i = Math.max(0, c - 95); i <= Math.min(W - 1, c + 95); i++) { const d = i > c ? i - c : c - i, u = d < 65 ? 1 : (95 - d) / 30; if (this.h[i] - lvl > 2 || lvl - this.h[i] > 2) this.top[i] = 0; this.h[i] += (lvl - this.h[i]) * u; } return false;
    }
    if (k === 'wall') {
      this.boom(x, y, ...HIT.wall, by, { k: 'hill', nodig: 1, push: .3 }); const c = Math.round(x);
      for (let i = Math.max(0, c - 30); i <= Math.min(W - 1, c + 30); i++) { const d = i > c ? i - c : c - i; this.h[i] = Math.min(520, this.h[i] + 150 * (d < 16 ? 1 : (30 - d) / 14)); this.top[i] = 2; } return false;
    }
    if (k === 'magnet') { this.boom(x, y, ...HIT.magnet, by, { k, nodig: 1, push: -1.5 }); return false; }
    if (k === 'repair') { const got = this.boom(x, y, ...HIT.repair, by, { k }), p = this.pots[by]; if (got && p.hp > 0) { const g = Math.min(HP - p.hp, Math.round(got / 2)); if (g > 0) { p.hp += g; this.ev.push({ t: 'fix', i: by, d: g }); } } return false; }
    if (k === 'swarm') { this.boom(x, y, 46, 38, by, { k }); return false; }
    if (k === 'ball' && q.n < (q.c || 3) && hit < 0) {
      q.n++; const s = (this.at(x + 6) - this.at(x - 6)) / 12, n2 = 1 + s * s, dot = (-s * q.vx + q.vy) / n2; // отражение от склона
      q.vx = (q.vx + 2 * dot * s) * .72; q.vy = (q.vy - 2 * dot) * .72; if (q.vy < 90) q.vy = 90;
      this.boom(x, y, 24, 9, by, { k }); q.y = this.at(x) + 4; return true;
    }
    if (k === 'wheel' && hit < 0) { q.roll = 1; q.n = 0; q.vx *= .6; q.y = this.at(x) + 10; this.ev.push({ t: 'hop' }); return true; }
    if (k === 'lava') {
      this.ev.push({ t: 'splash', x, y });
      if (hit >= 0) this.hurt(hit, 12, by);
      for (let j = 0; j < (q.c || 16); j++) this.add('drop', clamp(x + (j - (q.c || 16) / 2 + .5) * 2, 0, W - 1), y, (j - (q.c || 16) / 2 + .5) * 9, 0, by, { child: 1 });
      return false;
    }
    if (k === 'hill') {
      this.boom(x, y, 58, 30, by, { k, nodig: 1, push: .3 });
      for (let i = Math.max(0, Math.round(x) - 62); i <= Math.min(W - 1, Math.round(x) + 62); i++) { const u = (i - Math.round(x)) / 62; this.h[i] = Math.min(520, this.h[i] + 62 * (1 - u * u) * (1 - u * u)); this.top[i] = 2; }
      return false;
    }
    if (k === 'mole' && hit < 0) { this.add('drill', x, y, 0, 0, by, { child: 1, c: q.c }); return false; }
    if (k === 'gale') { this.boom(x, y, 95, 14, by, { k, nodig: 1, push: 3 }); return false; }
    if (k === 'frog') {
      this.boom(x, y, ...HIT.frog, by, { k, push: .5 });
      if (q.n < (q.c || 3)) this.add('frog', x, this.at(x) + 8, q.n ? q.vx : clamp(q.vx * .5, -95, 95), 175, by, { child: 1, n: q.n + 1, c: q.c });
      return false;
    }
    if (k === 'raid') { this.ev.push({ t: 'mark', x, y }); this.add('mark', x, y, 0, 0, by, { child: 1, c: q.c }); return false; }
    this.boom(x, y, ...HIT[k], by, { k }); return false;
  }
  flow(q) {
    const s = this.at(q.x + 4) - this.at(q.x - 4); q.vx = (q.vx - s * 60 * DT) * .97; q.x = clamp(q.x + q.vx * DT, 0, W - 1);
    q.y = Math.max(this.at(q.x) + 2, q.y - 5);
    const i = this.pots.findIndex(p => p.hp > 0 && p.x - q.x < 26 && q.x - p.x < 26 && q.y < p.y + 50);
    if (i >= 0 && q.age > 6) { this.hurt(i, 3, q.by); return false; }
    return q.age < 170 + (q.x % 1) * 30;
  }
  // Куда упадёт простой снаряд: для пунктира и для бота
  trace(i, ang, pow, m, steps, target, g = G) {
    const [c, s] = dir(ang), v = g ? V0 * pow * m : 950; let [x, y] = this.muzzle(i, ang), vx = c * v, vy = s * v; const pts = []; let best = 1e9;
    for (let k = 0; k < steps; k++) {
      if (g) { vx += this.wind * 9 * DT; vy -= g * DT; } x += vx * DT; y += vy * DT; if (k % 5 === 4) pts.push([x, y]);
      if (target) { const dx = target.x - x, dy = target.y + R - y, d = dx * dx + dy * dy; if (d < best) best = d; if (d < R * R) return { pts, best: 0 }; }
      if (x < 0 || x >= W || y <= this.at(x)) break;
    }
    return { pts, best };
  }
}

// Бот: перебирает выстрелы, берёт лучший и «дрожит рукой» в зависимости от уровня (0..2)
const HARD = ['boomer', 'gale', 'weight', 'laser', 'buck', 'portal', 'magnet', 'scoop', 'wall'];
export function botPick(w, lvl) {
  const open = w.pool.map((v, i) => i).filter(i => w.pool[i] >= 0);
  const val = i => { const q = WEAPONS[w.pool[i]]; return (HARD.includes(q.k) ? -3 : 0) + q.p * lvl * .6 + Math.random(); };
  return { d: open.map(i => [val(i), i]).sort((a, b) => b[0] - a[0])[0][1] };
}
export function botMove(w, lvl) {
  const i = w.turn, me = w.pots[i], foes = w.pots.filter((p, j) => j !== i && p.hp > 0).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x));
  const t = foes[lvl === 2 ? 0 : Math.floor(Math.random() * foes.length)], left = w.left(i), easy = left.filter(k => !HARD.includes(WEAPONS[k].k));
  const pool = easy.length ? easy : left, wp = pool[Math.floor(Math.random() * pool.length)], id = WEAPONS[wp].k, g = id === 'laser' ? 0 : G;
  let best = { s: 1e12, a: 90, p: 60 };
  for (let a = 4; a <= 176; a += g ? 4 : 1) { if ((a < 90) !== (t.x > me.x)) continue; for (let p = g ? 25 : 60; p <= (g ? 100 : 60); p += 3) { const s = w.trace(i, a, p, speed(id), 560, t, g).best + Math.random() * 60; if (s < best.s) best = { s, a, p }; } }
  const j = [9, 4, 1.2][lvl], z = () => (Math.random() + Math.random() - 1) * j;
  return { w: wp, a: clamp(Math.round(best.a + z() * .7), 0, 180), p: clamp(Math.round(best.p + z()), 5, 100), m: '' };
}
