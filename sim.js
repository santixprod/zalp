// Ядро «Залпа»: детерминированная симуляция. Партия = seed + список ходов; по сети ходят только ходы.
// Нельзя Math.random/sin/pow: результат может отличаться между браузерами. Допустимы + - * / и sqrt.
// Единицы: 10 точек = 1 метр, скорость в точках/с, тяжесть 9,81 м/с². Кадр показывает 1/24 с, то есть время идёт в 2,5 раза быстрее.
import { WEAPONS } from './weapons.js';
export { WEAPONS };
export const W = 2000, H = 900, FUEL = 110, DT = 1 / 24, G = 98.1, VMAX = 520, MAPS = ['Холмы', 'Каньон', 'Пик', 'Арки', 'Грибы', 'Террасы'];
const CY = 27, RT = 37, clamp = (v, a, b) => v < a ? a : v > b ? b : v, abs = v => v < 0 ? -v : v;
function sin(x) { const y = x * x; return x * (1 - y / 6 * (1 - y / 20 * (1 - y / 42 * (1 - y / 72 * (1 - y / 110))))); }
export function dir(deg) { deg = ((deg % 360) + 360) % 360; const up = deg <= 180, d = up ? deg : 360 - deg, a = (d > 90 ? 180 - d : d) * 0.017453292519943295, s = sin(a), c = sin(1.5707963267948966 - a); return [d > 90 ? -c : c, up ? s : -s]; }
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y, s) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = hash(i, j, s), q = hash(i + 1, j, s), r = hash(i, j + 1, s), t = hash(i + 1, j + 1, s); return (p + (q - p) * a) * (1 - b) + (r + (t - r) * a) * b; }
const fbm = (x, s) => noise(x, 0, s) * .55 + noise(x * 2.1, 5, s) * .27 + noise(x * 4.3, 9, s) * .13 + noise(x * 9, 13, s) * .05;

export class World {
  // o: { map: 0..5 | -1, draft, hp, bag, wind: 0..2, teams, crates, range } — правила партии, одинаковые у всех игроков
  constructor(seed, n, first = 0, o = {}) {
    this.hp0 = [150, 250, 400].includes(o.hp) ? o.hp : 250; this.bag0 = o.bag === 5 ? 5 : 10; this.gust = [0, 1, 2].includes(o.wind) ? o.wind : 1; this.teams = !!o.teams && n === 4; this.supply = !!o.crates; this.range = !!o.range; this.crates = []; this.cur = 0; this.rounds = 0;
    this.seed = seed; this.n = n; this.rnd = rng(seed); const m = Math.floor(this.rnd() * MAPS.length); this.map = o.map >= 0 && o.map < MAPS.length ? o.map | 0 : m; this.biome = Math.floor(this.rnd() * 6);
    this.M = new Uint8Array(W * H); // столбцами, y вверх: 0 пусто, 1 грунт, 2 порода, 3 скала-дно, 4 насыпь, 5 дёрн
    this.ev = []; this.rects = []; this.projs = []; this.grains = []; this.chunks = []; this.emit = []; this.queue = []; this.dug = false; this.time = 0; this.quiet = 0;
    this.make();
    const slot = this.mix(Array.from({ length: n }, (_, i) => i)); if (this.teams) { const f = this.rnd() < .5 ? 0 : 2, g = this.rnd() < .5 ? 0 : 1; slot[0] = f + g; slot[2] = f + 1 - g; slot[1] = 2 - f + g; slot[3] = 3 - f - g; }
    this.tanks = slot.map(s => { const e = n === 2 ? 430 : n === 3 ? 260 : 170, x = Math.round(e + (W - 2 * e) * s / (n - 1) + (this.rnd() - .5) * 140); this.plate(x); const y = this.top(x); return { x, y, vx: 0, vy: 0, slope: 0, air: true, hp: this.hp0, sh: 0, st: { shots: 0, hits: 0, dmg: 0, best: 0, kills: 0, by: {} }, fuel: FUEL, slid: 0, awake: 0, sx: x, sy: y, rest: false, bag: [], auto: 0 }; });
    let g = 0; while (this.moving() && g++ < 900) this.tanks.forEach((t, i) => this.tank(t, i)); this.tanks.forEach(t => { t.hp = this.hp0; }); this.ev.length = 0;
    this.pool = this.mix(WEAPONS.map((_, i) => i)).slice(0, this.bag0 * n); this.first = first % n; this.picks = 0; this.draft = true; this.turn = this.first; this.firing = false; this.over = false; this.winner = -1; this.wind = 0; this.drive = 0;
    if (this.range) { this.draft = false; this.refill(); this.newWind(); } else if (!o.draft) { this.tanks.forEach(t => { t.auto = 1; }); this.pick(-1); }
  }
  side(i) { return this.teams ? i % 2 : i; }
  refill() { const all = WEAPONS.map(q => q.i); this.turn = 0; this.tanks.forEach(t => { t.bag = all.slice(); t.hp = this.hp0; t.sh = 0; t.fuel = FUEL; }); }
  mix(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  /* ---------- земля ---------- */
  make() {
    const s = this.seed & 65535, t = this.map, M = this.M; this.back = new Uint8Array(W * H); // где была земля: в глубоких пустотах видна тёмная стенка, а не небо
    for (let x = 0; x < W; x++) {
      const u = x / W, f = fbm(x / 330, s); let h = 130 + f * 400, c = u - .5; c = c < 0 ? -c : c;
      if (t === 1) { const e = clamp((c - .13 + (f - .5) * .1) / .09, 0, 1); h = 95 + e * e * (3 - 2 * e) * 300 + f * 110; }
      if (t === 2) { const e = clamp(1 - c / .3, 0, 1); h = 110 + e * e * 420 + f * 190; }
      if (t === 3) h = 210 + f * 330;
      if (t === 4) h = 90 + f * 150;
      if (t === 5) { const q = (120 + f * 480) / 62, i = Math.floor(q), v = clamp((q - i - .72) / .28, 0, 1); h = (i + v) * 62; }
      h = clamp(h, 60, 660);
      for (let y = 0; y < H; y++) {
        let on = y < h;
        if (t === 4 && !on) { const k = x / 400, i = Math.floor(k), a = (k - i - .5) * 400 + (hash(i, 3, s) - .5) * 60, top = 300 + hash(i, 4, s) * 130, b = abs(a), wob = (noise(x / 40, y / 40, s) - .5) * 26; on = (b < 34 + wob * .6 && y < top) || (y < top + 14 + wob * .3 && y > top - 62 + b * b / 420 + wob && b < 150 + wob); }
        if (on) this.back[x * H + y] = h - y > 18 + noise(x / 23, y / 40, s + 31) * 11 ? 255 : 0;
        if (on && y > 34 && y < h - 30 && t !== 4) { const v = noise(x / 105, y / 62, s + 7) * .7 + noise(x / 40, y / 30, s + 8) * .3; if (v > (t === 3 ? .6 : .76)) on = false; }
        if (t === 3 && on) { const v = noise(x / 150, y / 95, s + 21); if (v > .66 && y > 70 && y < h - 26) on = false; }
        if (!on) continue;
        M[x * H + y] = y < 14 ? 3 : noise(x / 62, y / 46, s + 3) * .75 + noise(x / 19, y / 17, s + 4) * .25 > .66 ? 2 : 1;
      }
    }
    for (const c of this.loose()) for (const [x, y, m] of c) M.fill(0, x * H + y, x * H + y + m.length);
    for (let x = 0; x < W; x++) { let y = H - 1; while (y > 0 && !M[x * H + y]) y--; const d = 9 + Math.floor(noise(x / 9, 1, s) * 9); for (let k = 0; k < d && y - k > 14 && M[x * H + y - k]; k++) M[x * H + y - k] = 5; }
    this.full = true;
  }
  plate(x) { // ровная площадка под танк, по краям плавно сходится с рельефом
    const hs = []; for (let i = x - 36; i <= x + 36; i += 4) hs.push(this.top(i)); const h = hs.sort((a, b) => a - b)[Math.floor(hs.length / 2)];
    for (let i = Math.max(0, x - 120); i <= Math.min(W - 1, x + 120); i++) {
      const o = this.top(i), d = abs(i - x), u = clamp((d - 48) / 72, 0, 1), e = u * u * (3 - 2 * u); if (d > 48 && abs(o - h) > 75) continue; const y1 = Math.round(h + (o - h) * e), b = i * H;
      for (let y = y1; y < Math.max(o, y1) + 1 && y < H; y++) this.M[b + y] = 0;
      for (let y = y1 - 1, n = 0; y > 14 && (y >= o || n < 13); y--, n++) { if (n > 46 - d * .5 && !this.M[b + y] && y >= o) break; if (n < 11) this.M[b + y] = 5; else if (!this.M[b + y]) this.M[b + y] = 1; }
    }
  }
  is(x, y) { x = Math.floor(x); y = Math.floor(y); return y < 0 ? 3 : x < 0 || x >= W || y >= H ? 0 : this.M[x * H + y]; }
  top(x) { x = clamp(Math.round(x), 0, W - 1); let y = H - 1; while (y > 0 && !this.M[x * H + y]) y--; return y + 1; }
  surf(x, y) { // поверхность под точкой; стена выше уровня — «ступенька»
    x = clamp(Math.floor(x), 0, W - 1); let v = clamp(Math.floor(y) + 16, 1, H - 1), q = x * H; if (this.M[q + v]) { let k = 0; while (k < 40 && v < H - 1 && this.M[q + v]) { v++; k++; } return v; }
    while (v > 0 && !this.M[q + v - 1]) v--; return v;
  }
  mark(x0, y0, x1, y1) { this.rects.push([Math.max(0, Math.floor(x0) - 12), Math.max(0, Math.floor(y0) - 14), Math.min(W, Math.ceil(x1) + 13), Math.min(H, Math.ceil(y1) + 14)]); }
  dig(cx, cy, r) {
    if (r < 1) return; const M = this.M, r2 = r * r, k2 = r2 * .46;
    for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(W - 1, cx + r); x++) { const dx = (x - cx) * (x - cx), d = Math.sqrt(r2 - dx); for (let y = Math.max(14, Math.ceil(cy - d)); y <= Math.min(H - 1, cy + d); y++) { const p = x * H + y, m = M[p]; if (m && (m !== 2 || dx + (y - cy) * (y - cy) < k2)) M[p] = 0; } }
    this.dug = true; this.mark(cx - r, cy - r, cx + r, cy + r);
  }
  body(x, y) { return this.tanks && this.tanks.some(t => t.hp > 0 && abs(x - t.x) < 41 && y >= t.y && y < t.y + 60); }
  fill(cx, cy, r, m = 4) { const r2 = r * r; for (let x = Math.max(0, Math.ceil(cx - r)); x <= Math.min(W - 1, cx + r); x++) { const d = Math.sqrt(r2 - (x - cx) * (x - cx)); for (let y = Math.max(0, Math.ceil(cy - d)); y <= Math.min(H - 1, cy + d); y++) { const p = x * H + y; if (!this.M[p] && !this.body(x, y)) this.M[p] = m; } } this.mark(cx - r, cy - r, cx + r, cy + r); }
  // Куски, потерявшие связь с дном: столбцы разбиты на отрезки, соседние отрезки связаны, если пересекаются по высоте
  loose() {
    const M = this.M, cols = [], all = [];
    for (let x = 0; x < W; x++) { const c = [], b = x * H; let y = 0; while (y < H) { while (y < H && !M[b + y]) y++; if (y >= H) break; const a = y; while (y < H && M[b + y]) y++; const r = { x, a, b: y, seen: a === 0 }; c.push(r); all.push(r); } cols.push(c); }
    const spread = st => { while (st.length) { const r = st.pop(); for (const nx of [r.x - 1, r.x + 1]) if (cols[nx]) for (const q of cols[nx]) if (!q.seen && q.a < r.b && r.a < q.b) { q.seen = true; st.push(q); if (cur) cur.push(q); } } };
    let cur = null; spread(all.filter(r => r.seen)); const out = [];
    for (const r of all) if (!r.seen) { r.seen = true; cur = [r]; spread([r]); out.push(cur.map(q => [q.x, q.a, M.slice(q.x * H + q.a, q.x * H + q.b)])); }
    return out;
  }
  collapse() {
    this.dug = false;
    for (const runs of this.loose()) {
      let x0 = W, x1 = 0, y0 = H, y1 = 0, mass = 0; for (const [x, y, m] of runs) { this.M.fill(0, x * H + y, x * H + y + m.length); mass += m.length; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y + m.length > y1) y1 = y + m.length; }
      this.mark(x0, y0, x1, y1); if (mass < 60) continue;
      const c = { runs, x0, x1, y0, y1, mass, dy: 0, vy: 0, hit: [] }; this.chunks.push(c); this.ev.push({ t: 'chunk', c });
    }
    this.tanks.forEach(t => { t.rest = false; t.awake = 0; });
  }
  chunk(c) {
    c.vy += G * 1.3 * DT; let k = Math.max(1, Math.floor(c.vy * DT));
    while (k--) {
      for (const [x, y] of c.runs) { const p = y - c.dy - 1; if (p < 0 || this.M[x * H + p]) { this.stamp(c); return false; } }
      c.dy++;
      this.tanks.forEach((t, i) => { if (t.hp > 0 && !c.hit.includes(i) && c.x0 < t.x + 35 && c.x1 > t.x - 35 && c.runs.some(([x, y]) => abs(x - t.x) < 35 && y - c.dy < t.y + 54 && y - c.dy > t.y + 26)) { c.hit.push(i); this.hurt(i, Math.round(clamp(c.mass / 260, 4, 40) + c.vy / 22), this.turn); } });
    }
    return true;
  }
  stamp(c) { for (const [x, y, m] of c.runs) for (let k = 0; k < m.length; k++) { const p = y - c.dy + k; if (p >= 0 && !this.M[x * H + p] && !this.body(x, p)) this.M[x * H + p] = m[k]; } this.mark(c.x0, c.y0 - c.dy, c.x1, c.y1 - c.dy); this.ev.push({ t: 'thud', x: (c.x0 + c.x1) / 2, y: c.y0 - c.dy, w: c.x1 - c.x0, m: c.mass, c }); }

  /* ---------- танки ---------- */
  base(t) { const a = this.surf(t.x - 28, t.y), b = this.surf(t.x + 28, t.y), c = this.surf(t.x, t.y), m = (a + b) / 2; return [c > m ? c : m, clamp((b - a) / 56, -1.6, 1.6)]; }
  tank(t, i) {
    if (t.rest) return;
    // не даём вечно дёргаться на краю: 50 тиков почти на месте — значит, стоит
    if ((i === this.turn && this.drive) || abs(t.x - t.sx) > 3 || abs(t.y - t.sy) > 12) { t.sx = t.x; t.sy = t.y; t.awake = 0; } else if (++t.awake > 50) { const [g, s] = this.base(t); if (abs(g - t.y) < 14) { t.y = g; t.slope = s; t.vx = t.vy = 0; t.air = false; t.rest = true; return; } t.awake = 0; }
    if (t.air) {
      t.vy -= G * DT; const k = Math.max(1, Math.ceil((abs(t.vx) + abs(t.vy)) * DT / 5));
      for (let j = 0; j < k; j++) {
        const nx = clamp(t.x + t.vx * DT / k, 52, W - 52); if (this.is(nx + (t.vx > 0 ? 33 : -33), t.y + 28)) t.vx *= -.35; else t.x = nx;
        t.y += t.vy * DT / k; if (t.vy > 0) continue; const [g, s] = this.base(t);
        if (t.y <= g) { const v = -t.vy; t.y = g; t.slope = s; t.air = false; t.vy = 0; t.vx *= .55; if (v > 150) { this.ev.push({ t: 'land', i, v }); this.hurt(i, Math.round((v - 150) / 7), i); } break; }
      }
      return;
    }
    const d = i === this.turn ? this.drive : 0, [g, s] = this.base(t);
    if (g < t.y - 9) { t.air = true; return; }
    const same = g === t.y && s === t.slope; t.y = g; t.slope = s;
    if (d) { const up = s * d; t.vx = up > 1.05 ? 0 : d * 34 * (1 - (up > 0 ? up * .6 : up * .15)); }
    else if (abs(s) > .85 && t.slid < 220) { t.slid++; t.vx = clamp(t.vx - s * G * .9 * DT, -190, 190) * .985; }
    else { t.vx *= .72; if (abs(t.vx) < 2) t.vx = 0; }
    if (t.vx) { const nx = clamp(t.x + t.vx * DT, 52, W - 52); if (this.surf(nx + (t.vx > 0 ? 30 : -30), t.y) > t.y + 38) t.vx = 0; else t.x = nx; }
    else if (!d && same) t.rest = true;
  }
  wake(t) { t.rest = false; t.slid = 0; t.awake = 0; }
  moving() { return this.tanks.some(t => !t.rest) || this.crates.some(c => !c.on); }
  hurt(i, d, by) { const t = this.tanks[i]; if (t.hp <= 0 || d <= 0) return 0; const a = Math.min(t.sh, d); t.sh -= a; d -= a; if (a) this.ev.push({ t: 'block', i, d: a }); if (!d) return 0; const q = Math.min(t.hp, d); t.hp -= q; if (this.side(i) !== this.side(by)) { this.cur += q; if (t.hp <= 0) this.tanks[by].st.kills++; } this.ev.push({ t: 'hurt', i, d: q, by, dead: t.hp <= 0 }); return q; }
  kick(t, vx, vy) { t.vx += vx; t.vy = (t.air ? t.vy : 0) + vy; if (vy > 0) { t.air = true; t.y += 1; } this.wake(t); }
  pivot(i) { const t = this.tanks[i], l = Math.sqrt(1 + t.slope * t.slope); return [t.x - t.slope / l * 41, t.y + 41 / l]; }
  muzzle(i, a) { const [x, y] = this.pivot(i), [c, s] = dir(a); return [x + c * 58, y + s * 58]; }

  /* ---------- взрывы и эффекты ---------- */
  boom(x, y, r, d, s, by) {
    this.dig(x, y, r * (s.dig ?? .92)); this.ev.push({ t: 'boom', x, y, r, s }); let sum = 0; this.crates = this.crates.filter(c => { const dx = c.x - x, dy = c.y + 14 - y; if (dx * dx + dy * dy > r * r) return true; this.ev.push({ t: 'crack', x: c.x, y: c.y }); return false; });
    this.tanks.forEach((t, i) => {
      if (t.hp <= 0) return; this.wake(t); const dx = t.x - x, dy = t.y + CY - y, l = Math.sqrt(dx * dx + dy * dy), e = Math.max(0, l - RT); if (e >= r) return;
      const q = 1 - e / r, k = (s.push ?? 1) * q * (45 + r * .75), got = this.hurt(i, Math.round(d * (.25 + .75 * q)), by); if (i !== by) sum += got;
      if (k > 0) this.kick(t, (l > 1 ? dx / l : 0) * k, (.45 + (dy > 0 ? dy / (l || 1) * .55 : 0)) * k); else this.kick(t, (l > 1 ? dx / l : 0) * k, 55 * q);
    });
    return sum;
  }
  effect(q, x, y, ti) { // снаряд сработал
    const s = q.s, by = q.by, me = this.tanks[by];
    if (s.sky) { this.ev.push({ t: 'mark', x, y }); const [n, gap, w] = s.sky; for (let j = 0; j < n; j++) this.emit.push({ t: this.time + 38 + j * gap, s: s.kid, x: x + (n > 1 ? (j / (n - 1) - .5) * w + (this.rnd() - .5) * 34 : 0) - 130, y: 1050, vx: 95, vy: -330, by, sky: 1 }); if (n > 3) this.mix(this.emit.slice(-n).map(e => e.x)).forEach((v, j) => { this.emit[this.emit.length - n + j].x = v; }); return; }
    if (s.orbit) { this.ev.push({ t: 'mark', x, y }); this.emit.push({ t: this.time + 46, orbit: s.orbit, x, y, by }); return; }
    if (s.tp) { if (me.hp > 0) { this.ev.push({ t: 'warp', x: me.x, y: me.y + 20 }); this.place(me, x, y); this.ev.push({ t: 'warp', x: me.x, y: me.y + 20 }); } return; }
    let got = s.r ? this.boom(x, y, s.r, ti >= 0 ? s.d * 1.15 : s.d, s, by) : 0;
    if (s.vamp && got && me.hp > 0) { const g = Math.min(this.hp0 - me.hp, Math.round(got / 2)); if (g > 0) { me.hp += g; this.ev.push({ t: 'heal', i: by, d: g }); } }
    if (s.swap) { let b = -1, m = 1e9; this.tanks.forEach((t, i) => { const d = abs(t.x - x); if (this.side(i) !== this.side(by) && t.hp > 0 && d < m) { m = d; b = i; } }); if (b >= 0 && me.hp > 0) { const o = this.tanks[b]; this.ev.push({ t: 'warp', x: me.x, y: me.y + 20 }, { t: 'warp', x: o.x, y: o.y + 20 }); [me.x, o.x] = [o.x, me.x]; [me.y, o.y] = [o.y, me.y]; [me, o].forEach(t => { t.vx = t.vy = 0; t.air = true; this.wake(t); }); } }
    if (s.grain) { const [k, n, d] = s.grain; for (let j = 0; j < n; j++) { const [c, z] = dir(20 + this.rnd() * 140), v = 20 + this.rnd() * (30 + n); this.grains.push({ k, x: x + c * 4, y: y + 5 + z * 4, vx: c * v, vy: z * v * .9, by, d, age: 0, f: c < 0 ? -1 : 1, on: false, life: k === 'fire' ? 130 + Math.floor(this.rnd() * 60) : k === 'acid' ? 80 : 400 }); } }
    if (s.hk) { const [n, up, sp] = s.hk; for (let j = 0; j < n; j++) this.shot(s.kid, x, y + 10, ((j + .5) / n - .5) * 2 * sp, up * (.8 + .2 * this.rnd()), by, { child: 1 }); }
    if (s.chain && (q.c || 0) < s.chain - 1) this.shot(s, x, y + 9, q.c ? q.vx0 : clamp(q.vx * .4, -85, 85), 105, by, { child: 1, c: (q.c || 0) + 1, vx0: q.c ? q.vx0 : clamp(q.vx * .4, -85, 85) });
    if (s.dirt) this.fill(x, y + s.dirt * .35, s.dirt);
    if (s.wall) { const g = this.surf(x, y), X = Math.round(x); for (let i = Math.max(0, X - 13); i <= Math.min(W - 1, X + 13); i++) for (let v = Math.max(0, g - 30); v < Math.min(H, g + 165 - abs(i - X)); v++) if (!this.M[i * H + v] && !this.body(i, v)) this.M[i * H + v] = 2; this.mark(X - 14, g - 30, X + 14, g + 165); }
    if (s.flat) { const X = Math.round(x), g = Math.round(clamp(y, 20, H - 120)); for (let i = Math.max(0, X - s.flat); i <= Math.min(W - 1, X + s.flat); i++) { for (let v = g; v < Math.min(H, g + 170); v++) this.M[i * H + v] = 0; for (let v = Math.max(14, g - 60); v < g; v++) if (!this.M[i * H + v]) this.M[i * H + v] = 4; } this.dug = true; this.mark(X - s.flat, g - 60, X + s.flat, g + 170); this.tanks.forEach(t => this.wake(t)); }
    if (s.quake) { const [r, d] = s.quake; this.ev.push({ t: 'quake', x, y, r }); this.tanks.forEach((t, i) => { const e = abs(t.x - x); if (t.hp <= 0 || e > r) return; const u = 1 - e / r; this.hurt(i, Math.round(d * (.35 + .65 * u)), by); this.kick(t, (this.rnd() - .5) * 60, 40 + 60 * u); }); for (let j = 0; j < 7; j++) this.dig(x + (this.rnd() - .5) * 1.6 * r, this.top(x) - 40 - this.rnd() * 110, 10 + this.rnd() * 16); }
    if (s.zap) { const [r, d] = s.zap; this.tanks.forEach((t, i) => { const dx = t.x - x, dy = t.y + CY - y; if (t.hp > 0 && this.side(i) !== this.side(by) && dx * dx + dy * dy < r * r) { this.ev.push({ t: 'zap', x, y: y + 6, x2: t.x, y2: t.y + CY }); this.hurt(i, d, by); } }); }
  }
  place(t, x, y) { t.x = clamp(x, 55, W - 55); t.y = y + 6; let k = 0; while (k++ < 300 && (this.is(t.x - 26, t.y + 12) || this.is(t.x + 26, t.y + 12) || this.is(t.x, t.y + 50))) t.y += 4; t.vx = t.vy = 0; t.air = true; this.wake(t); }
  ray(i, a, s) { // луч: летит до врага, прожигая не больше len точек земли
    const [len, d, w] = s.beam, [c, z] = dir(a), [x0, y0] = this.muzzle(i, a); let x = x0, y = y0, left = len; const hit = [];
    for (let k = 0; k < 900 && left > 0; k++) { x += c * 3; y += z * 3; if (x < -100 || x > W + 100 || y > 1600 || y < 14) break; const m = this.is(x, y); if (m) { left -= m === 2 ? 6 : 3; if (k % 2 === 0) this.dig(x, y, w); } this.tanks.forEach((t, j) => { const dx = t.x - x, dy = t.y + CY - y; if (j !== i && t.hp > 0 && !hit.includes(j) && dx * dx + dy * dy < RT * RT) { hit.push(j); this.hurt(j, d, i); this.kick(t, c * 25, 10); left -= 120; } }); }
    this.ev.push({ t: 'beam', x: x0, y: y0, x2: x, y2: y, w, c: s.c }); this.tanks.forEach(t => this.wake(t));
  }
  shot(s, x, y, vx, vy, by, o) { this.projs.push(Object.assign({ s, x, y, vx, vy, by, age: 0, b: 0, c: 0, dl: 0, trail: [] }, o)); }

  /* ---------- полёт ---------- */
  // Один шаг баллистики: тяжесть + сопротивление воздуха относительно ветра. Им же считаются пунктир и бот.
  fly(q, h, s) { const k = .055 * (s.w ?? 1); q.vy -= G * (s.g ?? 1) * h; q.vx += (this.wind * 10 - q.vx) * k * h; q.vy -= q.vy * k * h; q.x += q.vx * h; q.y += q.vy * h; }
  normal(x, y) { let nx = 0, ny = 0; for (let i = -6; i <= 6; i += 2) for (let j = -6; j <= 6; j += 2) if (this.is(x + i, y + j)) { nx -= i; ny -= j; } const l = Math.sqrt(nx * nx + ny * ny); return l < 1 ? [0, 1] : [nx / l, ny / l]; }
  touch(q) { return this.tanks.findIndex((t, i) => { if (t.hp <= 0 || (i === q.by && q.age < 9 && !q.child && !q.b)) return false; const dx = t.x - q.x, dy = t.y + CY - q.y; return dx * dx + dy * dy < RT * RT; }); }
  move(q) {
    const s = q.s; q.age++;
    if (q.stuck) { const t = this.tanks[q.st]; if (t) { q.x = t.x + q.ox; q.y = t.y + q.oy; } if (--q.stuck === 0) { this.effect(q, q.x, q.y, q.st); return false; } return true; }
    if (s.fuse && q.age > s.fuse) { this.effect(q, q.x, q.y, -1); return false; }
    if (s.split === 'apex' ? q.vy < 0 && q.age > 3 : s.split && q.age > s.split) { this.ev.push({ t: 'split', x: q.x, y: q.y }); for (let j = 0; j < s.sn; j++) this.shot(s.kid, q.x, q.y, q.vx + (j - (s.sn - 1) / 2) * s.ss, q.vy + 14 + (j % 2) * 10, q.by, { child: 1 }); return false; }
    if (s.drop && q.age > 14 && q.age % s.drop === 0) this.shot(s.kid, q.x, q.y - 14, q.vx * .5, -10, q.by, { child: 1 });
    if (s.bmr && q.age > 10) { q.bd = q.bd || (q.vx > 0 ? -1 : 1); q.vx += q.bd * s.bmr * DT; }
    if (s.home && q.age > 12 && (s.g === 0 || q.vy < 20 || q.lock)) { q.lock = 1; let b = null, m = 1e12; this.tanks.forEach((t, i) => { if (this.side(i) === this.side(q.by) || t.hp <= 0) return; const dx = t.x - q.x, dy = t.y + CY - q.y, d = dx * dx + dy * dy; if (d < m) { m = d; b = [dx, dy]; } }); if (b) { const l = Math.sqrt(m) || 1, v = s.g === 0 ? 130 : 260, k = s.home * DT; q.vx += (b[0] / l * v - q.vx) * k; q.vy += (b[1] / l * v - q.vy) * k + (s.g === 0 ? 0 : G * DT); } }
    if (s.motor && q.b) q.vx += (q.vx0 * s.motor - q.vx) * .09;
    const sp = Math.sqrt(q.vx * q.vx + q.vy * q.vy), n = clamp(Math.ceil(sp * DT / 4), 1, 12), h = DT / n;
    for (let k = 0; k < n; k++) {
      const ox = q.x, oy = q.y;
      if (q.dl > 0) { q.x += q.dx * 4; q.y += q.dy * 4; q.dl -= 4; if (k % 2 === 0) this.dig(q.x, q.y, 11); if (this.touch(q) >= 0 || q.dl <= 0 || q.y < 20 || q.x < 5 || q.x > W - 5 || (q.dl < s.drill * .75 && !this.is(q.x + q.dx * 16, q.y + q.dy * 16) && !this.is(q.x + q.dx * 34, q.y + q.dy * 34))) { this.effect(q, q.x, q.y, this.touch(q)); return false; } continue; }
      this.fly(q, h, s);
      if (q.x < -300 || q.x > W + 300 || q.y < -30) { this.ev.push({ t: 'miss' }); return false; }
      const ti = this.touch(q);
      if (ti >= 0) { if (s.stick) { q.stuck = s.stick; q.st = ti; q.ox = q.x - this.tanks[ti].x; q.oy = q.y - this.tanks[ti].y; return true; } this.effect(q, q.x, q.y, ti); return false; }
      if (!this.is(q.x, q.y)) continue;
      if (s.stick) { q.x = ox; q.y = oy; q.stuck = s.stick; q.st = -1; return true; }
      if (s.drill) { const l = Math.sqrt(q.vx * q.vx + q.vy * q.vy) || 1; q.dl = s.drill; q.dx = q.vx / l; q.dy = q.vy / l; continue; }
      if (s.e && q.b < s.n) {
        const [nx, ny] = this.normal(q.x, q.y), dn = q.vx * nx + q.vy * ny; if (!q.b) q.vx0 = q.vx < 0 ? -1 : 1; q.b++;
        if (dn < 0) { const tx = q.vx - dn * nx, ty = q.vy - dn * ny, f = s.roll ? .999 : .9; q.vx = tx * f - dn * nx * s.e; q.vy = ty * f - dn * ny * s.e; }
        q.x = ox + nx * 1.2; q.y = oy + ny * 1.2; if (this.is(q.x, q.y)) q.y += 3;
        if (s.bd) { this.boom(q.x, q.y, s.bd[0], s.bd[1], s, q.by); } else if (dn < -35) this.ev.push({ t: 'knock', x: q.x, y: q.y });
        if (s.roll && q.age > 60 && q.vx * q.vx + q.vy * q.vy < 60) { if (++q.c > 26) { this.effect(q, q.x, q.y, -1); return false; } } else q.c = 0;
        continue;
      }
      this.effect(q, q.x, q.y, -1); return false;
    }
    return true;
  }
  grain(g) {
    g.age++; if (g.age > g.life) return false;
    const t = this.tanks.findIndex(t => t.hp > 0 && abs(t.x - g.x) < 39 && g.y > t.y - 3 && g.y < t.y + 52);
    if (t >= 0 && g.d && g.age > 5) { this.hurt(t, g.d, g.by); return false; }
    if (!g.on) { g.vy -= G * DT; const n = clamp(Math.ceil((abs(g.vx) + abs(g.vy)) * DT / 3), 1, 12); for (let k = 0; k < n; k++) { const nx = g.x + g.vx * DT / n, ny = g.y + g.vy * DT / n; if (nx < 1 || nx > W - 2) return false; if (this.is(nx, ny)) { g.on = true; g.x = Math.floor(g.x); g.y = Math.floor(g.y); break; } g.x = nx; g.y = ny; } return true; }
    let moved = false;
    for (let k = 0; k < 5; k++) { // течение: вниз, по диагонали, вбок
      if (g.x < 2 || g.x > W - 3) return false;
      if (!this.is(g.x, g.y - 1)) { g.y--; moved = true; } else if (!this.is(g.x + g.f, g.y - 1) && !this.is(g.x + g.f, g.y)) { g.x += g.f; g.y--; moved = true; } else if (!this.is(g.x - g.f, g.y - 1) && !this.is(g.x - g.f, g.y)) { g.f = -g.f; g.x += g.f; g.y--; moved = true; }
      else if (g.k !== 'sand' && k < 2 && !this.is(g.x + g.f, g.y)) { g.x += g.f; if (g.age % 9 === 0 && this.is(g.x, g.y - 3)) g.f = this.rnd() < .5 ? -1 : 1; } else if (g.k !== 'sand') { if (!this.is(g.x + g.f, g.y + 2)) { g.x += g.f; g.y += 2; } g.f = -g.f; break; } else break;
    }
    if (g.k === 'sand' && !moved) { this.fill(g.x, g.y + 1, 4.5); return false; }
    if (g.k === 'acid' && g.age % 7 === 0) this.dig(g.x, g.y - 2, 5);
    return true;
  }

  /* ---------- ящики с припасами ---------- */
  drop() { const k = ['hp', 'ammo', 'fuel'][Math.floor(this.rnd() * 3)], big = WEAPONS.filter(q => q.p === 3), w = big[Math.floor(this.rnd() * big.length)].i, x = Math.round(150 + this.rnd() * (W - 300)); this.crates.push({ x, y: 1000, vy: 0, k, w, on: false }); this.ev.push({ t: 'supply', x }); }
  crate(c) {
    const g = this.surf(c.x, c.y); if (c.y > g + 1) { c.on = false; c.vy = Math.min(150, c.vy + 60 * DT); c.y = Math.max(g, c.y - c.vy * DT * 2); } else { c.y = g; c.vy = 0; c.on = true; }
    const i = this.tanks.findIndex(t => t.hp > 0 && abs(t.x - c.x) < 66 && c.y < t.y + 62 && c.y > t.y - 40); if (i < 0) return true;
    const t = this.tanks[i]; if (c.k === 'hp') t.hp = Math.min(this.hp0, t.hp + 60); else if (c.k === 'fuel') t.fuel = FUEL; else { t.bag.push(c.w); t.bag.sort((a, b) => a - b); } this.ev.push({ t: 'got', i, k: c.k, w: c.w, x: c.x, y: c.y }); return false;
  }

  /* ---------- ходы ---------- */
  pick(slot) {
    for (;;) {
      const t = this.tanks[this.turn], open = this.pool.map((v, i) => i).filter(i => this.pool[i] >= 0); if (!open.includes(slot)) { t.auto = 1; slot = open[Math.floor(this.rnd() * open.length)]; }
      t.bag.push(this.pool[slot]); this.pool[slot] = -1; this.picks++;
      if (this.picks === this.bag0 * this.n) { this.draft = false; this.turn = this.first; this.tanks.forEach(q => q.bag.sort((a, b) => a - b)); this.newWind(); this.ev.push({ t: 'turn', i: this.turn }); return; }
      const row = Math.floor(this.picks / this.n), k = this.picks % this.n; this.turn = (this.first + (row % 2 ? this.n - 1 - k : k)) % this.n; if (!this.tanks[this.turn].auto) return; slot = -1;
    }
  }
  newWind() { this.wind = Math.round((this.rnd() + this.rnd() - 1) * [0, 140, 280][this.gust]) / 10; } // м/с
  // Ход: { w, a (градусы), p (%), m: [тики езды, минус = влево] }, выбор { d }, пропуск { skip:1 }. Чужие данные проверяем.
  play(act) {
    if (this.draft) { this.pick(Number.isInteger(act.d) ? act.d : -1); return; }
    const i = this.turn, t = this.tanks[i], w = act.w; this.firing = true; this.quiet = 0; this.cur = 0; this.used = -1;
    if (act.skip) { t.bag.shift(); this.ev.push({ t: 'skip', i }); return; }
    for (const m of Object.values(act.m || {}).slice(0, 500)) if (Number.isInteger(m) && m) this.queue.push({ go: m < 0 ? -1 : 1, n: Math.min(abs(m), FUEL * 9) });
    const num = (v, a, b, d) => { v = Math.round(Number(v) * 10) / 10; return v >= a && v <= b ? v : d; };
    this.queue.push({ w, a: num(act.a, -30, 210, 45), p: num(act.p, 1, 100, 50) }); this.aim = { i, a: num(act.a, -30, 210, 45) };
  }
  canGo() { const t = this.tanks[this.turn]; return t.fuel > 0 && t.hp > 0 && !this.firing && t.rest && !this.draft && !this.over; }
  goStart() { this.wake(this.tanks[this.turn]); }
  launch({ w, a, p }) { // орудие проверяем после езды: его могли подобрать из ящика по дороге
    const i = this.turn, t = this.tanks[i]; if (!t.bag.includes(w)) w = t.bag[0]; this.used = w; const s = WEAPONS[w].s; if (!this.range) t.bag.splice(t.bag.indexOf(w), 1); if (!s.self) t.st.shots++; this.tanks.forEach(q => this.wake(q));
    if (s.self) { if (s.self === 'heal') { const g = Math.min(this.hp0 - t.hp, 70); t.hp += g; this.ev.push({ t: 'heal', i, d: g }); } else { t.sh = 90; this.ev.push({ t: 'shield', i }); } return; }
    const [vn, gap, jit] = s.volley || [1, 0, 0], [fn, deg] = s.fan || [1, 0];
    for (let k = 0; k < vn; k++) for (let f = 0; f < fn; f++) this.emit.push({ t: this.time + 1 + k * gap, i, s, a: a + (f - (fn - 1) / 2) * deg + (jit ? (this.rnd() - .5) * 2 * jit : 0), v: p / 100 * VMAX * (s.v ?? 1) * (jit ? 1 + (this.rnd() - .5) * jit * .03 : 1), first: k === 0 && f === 0 });
  }
  release(e) {
    if (e.sky) { this.shot(e.s, e.x, e.y, e.vx, e.vy, e.by, { child: 1 }); return; }
    if (e.orbit) { const [w, d] = e.orbit, x = Math.round(e.x); let y = this.top(x) + 1, left = 260; this.ev.push({ t: 'orbit', x, y: y - 260, w }); while (left > 0 && y > 20) { y -= 8; left -= 8; this.dig(x, y, w); } this.tanks.forEach((t, i) => { if (t.hp > 0 && abs(t.x - x) < w + 30) { this.hurt(i, Math.round(d * (1 - abs(t.x - x) / 110)), e.by); this.wake(t); } }); return; }
    if (e.s.beam) { this.ray(e.i, e.a, e.s); this.ev.push({ t: 'fire', i: e.i, a: e.a, s: e.s }); return; }
    const [x, y] = this.muzzle(e.i, e.a), [c, z] = dir(e.a); this.shot(e.s, x, y, c * e.v, z * e.v, e.i); this.ev.push({ t: 'fire', i: e.i, a: e.a, s: e.s, x, y });
  }
  busy() { return this.firing || this.moving() || this.queue.length > 0; }
  active() { return this.projs.length || this.grains.length || this.chunks.length || this.emit.length || this.queue.length || this.moving(); }
  finish() { let g = 0; while (this.busy() && g++ < 9000) this.step(); this.ev.length = 0; }
  step() {
    this.time++; this.tanks.forEach((t, i) => this.tank(t, i)); if (this.crates.length) this.crates = this.crates.filter(c => this.crate(c));
    if (this.emit.length) { const now = this.emit.filter(e => e.t <= this.time); if (now.length) { this.emit = this.emit.filter(e => e.t > this.time); now.forEach(e => this.release(e)); } }
    const p = this.projs; this.projs = []; for (const q of p) if (this.move(q)) this.projs.push(q);
    if (this.grains.length) { const l = this.grains; this.grains = []; for (const g of l) if (this.grain(g)) this.grains.push(g); }
    if (this.chunks.length) this.chunks = this.chunks.filter(c => this.chunk(c));
    if (this.queue.length) {
      const q = this.queue[0], t = this.tanks[this.turn];
      if (q.go) { if (!q.on) { if (t.rest) { q.on = 1; this.wake(t); } } if (q.on) { if (q.n > 0 && t.fuel > 0) { this.drive = q.go; q.n--; t.fuel--; } else { this.drive = 0; this.queue.shift(); this.wait = 1; } } }
      else if (!this.moving()) { this.queue.shift(); this.launch(q); }
    } else if (this.firing) {
      if (this.projs.length || this.grains.length || this.chunks.length || this.emit.length || this.moving()) this.quiet = 0;
      else if (this.dug) this.collapse(); else if (++this.quiet > 34) this.next();
    }
  }
  next() {
    this.firing = false; const me = this.tanks[this.turn].st; if (this.used >= 0 && this.cur > 0) { me.hits++; me.dmg += this.cur; if (this.cur > me.best) me.best = this.cur; me.by[this.used] = (me.by[this.used] || 0) + this.cur; } this.cur = 0; this.rounds++;
    if (this.range) { this.refill(); this.newWind(); this.ev.push({ t: 'turn', i: 0 }); return; }
    const can = i => this.tanks[i].hp > 0 && this.tanks[i].bag.length > 0, live = new Set(this.tanks.map((t, i) => t.hp > 0 ? this.side(i) : -1)); live.delete(-1);
    let j = -1; for (let k = 1; k <= this.n; k++) { const i = (this.turn + k) % this.n; if (can(i)) { j = i; break; } }
    if (live.size <= 1 || j < 0) { this.over = true; const sum = {}; this.tanks.forEach((t, i) => { const k = this.side(i); sum[k] = (sum[k] || 0) + t.hp; }); const m = Math.max(...Object.values(sum)), b = Object.keys(sum).filter(k => sum[k] === m); this.winner = m > 0 && b.length === 1 ? +b[0] : -1; this.ev.push({ t: 'over' }); return; }
    this.turn = j; this.tanks[j].fuel = Math.min(FUEL, this.tanks[j].fuel + 45); this.newWind(); if (this.supply && this.crates.length < 3 && this.rounds % this.n === 0 && this.rnd() < .7) this.drop(); this.ev.push({ t: 'turn', i: j });
  }
  // Путь простого снаряда. rough — грубый шаг для бота
  trace(i, a, p, s, ticks, target, rough) {
    const [x, y] = this.muzzle(i, a), [c, z] = dir(a), v = p / 100 * VMAX * (s.v ?? 1), q = { x, y, vx: c * v, vy: z * v }, pts = [[x, y]]; let best = 1e9; const n = rough ? 2 : 6;
    for (let k = 0; k < ticks; k++) { for (let j = 0; j < n; j++) { this.fly(q, DT / n, s); if (target) { const dx = target.x - q.x, dy = target.y + CY - q.y, d = dx * dx + dy * dy; if (d < best) best = d; if (d < 1200) return { pts, best: 0 }; } if (q.x < -60 || q.x > W + 60 || q.y < 0 || this.is(q.x, q.y)) return { pts, best, x: q.x, y: q.y }; } pts.push([q.x, q.y]); }
    return { pts, best };
  }
}

/* ---------- бот ---------- */
// Примерная сила орудия: по ней бот выбирает, а карточка в интерфейсе показывает цифры
export function might(s) { let d = s.d || 0; const k = s.kid; if (s.beam) d = s.beam[1]; if (s.orbit) d = s.orbit[1]; if (s.fan) d *= 1 + (s.fan[0] - 1) * .6; if (s.volley) d *= s.volley[0] * .6; if (s.bd) d += s.bd[1] * 1.5; if (s.chain) d *= 1 + s.chain * .3; if (s.quake) d += s.quake[1] * .8; if (s.zap) d += s.zap[1]; if (s.grain && s.grain[2]) d += s.grain[1] * s.grain[2] * .35; if (k) { const n = s.sky ? s.sky[0] : s.sn || (s.hk && s.hk[0]) || 5; d = (s.split || s.sky ? 0 : d) + might(k) * (n > 1 ? 1 + n * .25 : 1); } return Math.round(d); }
export function botPick(w, lvl) { const o = w.pool.map((v, i) => i).filter(i => w.pool[i] >= 0), val = i => { const s = WEAPONS[w.pool[i]].s; return (s.self ? 45 : s.tp || s.swap ? 5 : might(s)) * lvl / 60 + Math.random() * 1.3; }; return { d: o.map(i => [val(i), i]).sort((a, b) => b[0] - a[0])[0][1] }; }
// Думает порциями (yield), чтобы интерфейс не дёргался. lvl 0..2, force — заставить взять конкретное орудие
export function* think(w, lvl, force) {
  const i = w.turn, me = w.tanks[i], foes = w.tanks.filter((t, j) => w.side(j) !== w.side(i) && t.hp > 0), near = foes.slice().sort((a, b) => abs(a.x - me.x) - abs(b.x - me.x)), weak = foes.slice().sort((a, b) => a.hp - b.hp), t = lvl === 2 ? (weak[0].hp < 60 ? weak[0] : near[0]) : foes[Math.floor(Math.random() * foes.length)];
  const gap = abs(t.x - me.x), odd = s => s.tp || s.swap || s.self, bag = me.bag.filter(k => !odd(WEAPONS[k].s)), heal = me.bag.find(k => WEAPONS[k].s.self === 'heal'), shield = me.bag.find(k => WEAPONS[k].s.self === 'shield');
  if (force === undefined) { if (heal !== undefined && me.hp < w.hp0 - 70 && (me.hp < w.hp0 * .55 || !bag.length)) return { w: heal, a: 60, p: 50, m: [] }; if (shield !== undefined && !me.sh && (me.hp < w.hp0 * .5 || !bag.length)) return { w: shield, a: 60, p: 50, m: [] }; if (!bag.length) return { w: me.bag[0], a: t.x > me.x ? 60 : 120, p: 70, m: [] }; }
  const f = t.x > me.x ? 1 : -1, aimOf = function* (s) {
    let best = { v: 1e12, a: 90 - f * 40, p: 60 };
    if (s.beam) { const [x, y] = w.pivot(i), dx = t.x - x, dy = t.y + CY - y, l = Math.sqrt(dx * dx + dy * dy); let g = 0; for (let k = 58; k < l; k += 3) { const m = w.is(x + dx / l * k, y + dy / l * k); g += m === 2 ? 6 : m ? 3 : 0; } let a = Math.atan2(dy, dx) * 57.29578; if (a < -90) a += 360; return { v: g < s.beam[0] * .9 ? 0 : 1e5, a, p: 60 }; }
    const q = s.volley && s.v < 1 ? s : { v: s.v, g: s.g, w: s.w }, sc = (a, p) => { const v = w.trace(i, a, p, q, 260, t, true).best + Math.random() * 120 + (s.beam ? 0 : abs(a - 90) < 12 ? 300 : 0); if (v < best.v) best = { v, a, p }; };
    for (let e = 8; e <= 84; e += 4) { for (let p = 24; p <= 100; p += 3) sc(f > 0 ? e : 180 - e, p); yield; } const b = best; for (let a = -3; a <= 3; a++) { for (let p = -3; p <= 3; p++) sc(b.a + a, clamp(b.p + p * .8, 5, 100)); yield; } return best;
  };
  const cost = k => { const s = WEAPONS[k].s, r = Math.max(s.r || 0, s.kid && !s.split ? s.kid.r || 0 : 0) + (s.sky ? s.sky[2] / 2 : 0); return might(s) * (s.bmr || s.g === 0 || s.volley && s.v < 1 ? .3 : 1) - (gap < r + 70 ? 90 : 0) + Math.random() * [200, 70, 15][lvl]; };
  const list = force !== undefined ? [force] : bag.slice().sort((a, b) => cost(b) - cost(a)).slice(0, lvl === 2 ? 3 : 1); let win = null;
  for (const k of list) { const s = WEAPONS[k].s, b = yield* aimOf(s), val = Math.min(might(s), t.hp + 25) * (b.v < 1500 ? 1 : b.v < 6400 ? .5 : .1); if (!win || val > win.val) win = { ...b, val, w: k }; }
  const j = [6, 2.2, .5][lvl], z = () => (Math.random() + Math.random() - 1) * j; return { w: win.w, a: clamp(Math.round((win.a + z()) * 2) / 2, -30, 210), p: clamp(Math.round((win.p + z()) * 2) / 2, 5, 100), m: [] };
}
export function botMove(w, lvl, force) { const g = think(w, lvl, force); for (;;) { const q = g.next(); if (q.done) return q.value; } }
