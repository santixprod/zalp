// Вся картинка рисуется кодом: пейзажи, земля, заводные танки, снаряды.
import { W, dir } from './sim.js';
export const COL = [
  { b: '#ee5a36', s: '#a93119', l: '#ffa283', n: 'Рыжик' }, { b: '#2f9fc4', s: '#17617e', l: '#8ddcf0', n: 'Штиль' },
  { b: '#f2bd35', s: '#ad7a10', l: '#ffe59a', n: 'Шмель' }, { b: '#b35fc0', s: '#743782', l: '#e6abf0', n: 'Слива' },
  { b: '#6fb544', s: '#3f7424', l: '#b9e893', n: 'Кактус' }, { b: '#f08bb0', s: '#b04c75', l: '#ffd0e0', n: 'Зефир' }, { b: '#e9e4da', s: '#968f86', l: '#ffffff', n: 'Снежок' }, { b: '#586174', s: '#2f3646', l: '#a3aec2', n: 'Уголь' }];
export const LEVELS = [
  { n: 'Каньон', sky: ['#f4774f', '#ffd98c'], sun: '#fff0be', ridge: ['#e88a5c', '#c95f45', '#96403a'], shape: 'mesa', soil: ['#a24b31', '#c96a3f', '#7d3527'], top: '#efae5b', topS: '#c37a38', prop: 'cactus' },
  { n: 'Лес', sky: ['#4fb8d8', '#dff3d2'], sun: '#fffbe0', ridge: ['#8ac8bb', '#4f9d8c', '#2b6d62'], shape: 'hill', soil: ['#7a5236', '#966a45', '#5a3a28'], top: '#8ccb4a', topS: '#5a9433', prop: 'pine' },
  { n: 'Снега', sky: ['#5b6fc0', '#f7c9cf'], sun: '#ffe9e0', ridge: ['#aab4e2', '#7f8dcb', '#5563a5'], shape: 'peak', soil: ['#5c6c98', '#7f92bd', '#445179'], top: '#ffffff', topS: '#c5d6f2', prop: 'pine' },
  { n: 'Ночной порт', sky: ['#13294b', '#3c7288'], sun: '#fdf3cd', ridge: ['#2c5a74', '#1f4560', '#14314a'], shape: 'city', soil: ['#2d3f55', '#45617a', '#1e2c40'], top: '#4fc2a0', topS: '#2c8576', prop: 'lamp', night: 1 }];
const T = Math.PI * 2;
const oval = (c, x, y, a, b, f) => { c.beginPath(); c.ellipse(x, y, a, b, 0, 0, T); if (f) { c.fillStyle = f; c.fill(); } };
const rr = (c, x, y, w, h, r, f) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill(); };
const poly = (c, f, ...p) => { c.fillStyle = f; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.fill(); };
const line = (c, col, w, ...p) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
const nz = i => { const s = Math.sin(i * 127.1) * 43758.5; return s - Math.floor(s); };

// Небо и дали. y вниз от верха вида; base — где лежит земля
export function backdrop(c, x0, vw, vh, base, L) {
  let g = c.createLinearGradient(0, 0, 0, base); g.addColorStop(0, L.sky[0]); g.addColorStop(1, L.sky[1]); c.fillStyle = g; c.fillRect(x0, 0, vw, vh);
  const sx = x0 + vw * .62, sy = Math.max(150, base - 560); if (L.night) for (let i = 0; i < 110; i++) oval(c, x0 + nz(i) * vw, nz(i + 300) * base * .75, 1 + nz(i + 9), 1 + nz(i + 9), '#ffffffb0');
  for (const [r, a] of [[150, '18'], [105, '28'], [72, '44']]) oval(c, sx, sy, r, r, L.sun + a); oval(c, sx, sy, 50, 50, L.sun);
  if (L.night) { oval(c, sx - 14, sy - 10, 9, 8, '#e4d6a0'); oval(c, sx + 17, sy + 12, 12, 10, '#e4d6a0'); oval(c, sx + 12, sy - 24, 5, 4, '#e4d6a0'); }
  for (let i = 0; i < Math.ceil(vh / 150); i++) { const x = x0 + nz(i + 40) * vw, y = 70 + i * 135, s = .7 + nz(i + 5) * .7; if (y > base - 380) break; const f = L.night ? '#ffffff14' : '#ffffff8c'; c.fillStyle = f; c.beginPath(); c.ellipse(x, y, 62 * s, 17 * s, 0, 0, T); c.ellipse(x - 20 * s, y - 14 * s, 26 * s, 22 * s, 0, 0, T); c.ellipse(x + 15 * s, y - 20 * s, 32 * s, 28 * s, 0, 0, T); c.fill(); }
  L.ridge.forEach((col, k) => {
    const y = base - 330 + k * 62; c.fillStyle = col; c.beginPath(); c.moveTo(x0, vh);
    if (L.shape === 'hill') for (let x = x0; x <= x0 + vw + 8; x += 8) c.lineTo(x, y - Math.sin(x / (120 - k * 22) + k * 2) * 34 - Math.sin(x / 53 + k) * 10);
    if (L.shape === 'peak') { const st = 95 - k * 14; for (let i = Math.floor(x0 / st) - 1; i * st < x0 + vw + st; i++) c.lineTo(i * st, y + (i & 1 ? 35 : -45 - nz(i + k * 20 + 60) * 85)); }
    if (L.shape === 'mesa') { const st = 150 - k * 18; for (let i = Math.floor(x0 / st) - 1; i * st < x0 + vw + st; i++) { const h = nz(i + k * 31 + 70) > .4 ? 60 + nz(i + k) * 85 : 6; c.lineTo(i * st, y + 25); c.lineTo(i * st + 18, y - h * .4); c.lineTo(i * st + 26, y - h); c.lineTo(i * st + st - 34, y - h); c.lineTo(i * st + st - 22, y - h * .4); } }
    if (L.shape === 'city') { const st = 52 - k * 5; for (let i = Math.floor(x0 / st) - 1; i * st < x0 + vw + st; i++) { const h = nz(i + k * 40 + 11) * (130 - k * 25); c.lineTo(i * st, y - h); c.lineTo(i * st + st, y - h); } }
    c.lineTo(x0 + vw, vh); c.fill();
    if (L.shape === 'peak') { const st = 95 - k * 14; for (let i = Math.floor(x0 / st) - 1; i * st < x0 + vw + st; i++) if (!(i & 1)) { const t = y - 45 - nz(i + k * 20 + 60) * 85, X = i * st, q = 26, sl = st / 105; poly(c, '#ffffffa0', X, t, X + q * sl * 1.0, t + q * 1.3, X + 5, t + q * .9, X - 6, t + q * 1.35, X - q * sl, t + q * 1.2); } }
    if (L.shape === 'city') { const st = 52 - k * 5; for (let i = Math.floor(x0 / st) - 1; i * st < x0 + vw; i++) { const h = nz(i + k * 40 + 11) * (130 - k * 25); for (let a = 0; a < 3; a++) for (let b = 0; b * 17 < h; b++) if (nz(i * 9 + a * 3 + b * 7 + k) > .6) { c.fillStyle = '#ffd98a' + ['50', '80', 'b0'][k]; c.fillRect(i * st + 8 + a * 13, y - h + 9 + b * 17, 6, 8); } } }
    g = c.createLinearGradient(0, y - 20, 0, y + 80); g.addColorStop(0, L.sky[1] + '00'); g.addColorStop(1, L.sky[1] + '38'); c.fillStyle = g; c.fillRect(x0, y - 20, vw, 100);
  });
}
function prop(c, k, x, y, s, L) {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineCap = 'round';
  if (k === 'pine') for (const [w, h] of [[24, -16], [19, -34], [13, -50]]) { if (h === -16) { c.fillStyle = L.soil[2]; c.fillRect(-4, -18, 8, 20); } poly(c, '#27705c', -w, h, w, h, 0, h - 30); poly(c, L.top === '#ffffff' ? '#f4f8ff' : '#3f9170', -w * .75, h - 5, 0, h - 5, 0, h - 30); }
  if (k === 'cactus') { line(c, '#2f7a5b', 13, 0, 0, 0, -48); line(c, '#2f7a5b', 9, 0, -20, 17, -20, 17, -36); line(c, '#2f7a5b', 9, 0, -28, -16, -28, -16, -42); line(c, '#5cab7d', 3, -3, -4, -3, -46); }
  if (k === 'lamp') { line(c, '#0f2136', 5, 0, 0, 0, -62, 16, -66); oval(c, 18, -62, 34, 34, '#ffe28a20'); oval(c, 18, -62, 15, 15, '#ffe28a40'); oval(c, 18, -62, 7, 6, '#fff0b5'); }
  c.restore();
}

// Земля: слои, камни, трава сверху; там, где копнули, травы нет
export function land(c, w, h, x0, vw, L) {
  const at = x => h[Math.max(0, Math.min(W - 1, x | 0))], x1 = x0 + vw, a0 = Math.floor(x0 / 3) * 3;
  for (let i = 0; i < 16; i++) { const x = Math.round(30 + i * 98 + nz(w.seed % 97 + i) * 50); if (x > x0 - 40 && x < x1 + 40 && x < W && w.top[x] === 1) prop(c, L.prop, x, -at(x) + 4, .8 + nz(i + 3) * .5, L); }
  c.save(); c.beginPath(); c.moveTo(x0, 60); for (let x = a0; x <= x1 + 3; x += 3) c.lineTo(x, -at(x)); c.lineTo(x1 + 4, 60); c.closePath(); c.clip();
  const g = c.createLinearGradient(0, -400, 0, 40); g.addColorStop(0, L.soil[1]); g.addColorStop(1, L.soil[2]); c.fillStyle = g; c.fillRect(x0, -900, vw + 4, 960);
  for (let k = 0; k < 9; k++) { const y = 20 + k * 62; c.fillStyle = k & 1 ? L.soil[0] : L.soil[2] + '70'; c.beginPath(); const u0 = Math.floor(x0 / 20) * 20; for (let x = u0; x <= x1 + 20; x += 20) c.lineTo(x, -y - Math.sin(x / 90 + k * 2) * 12); for (let x = Math.ceil(x1 / 20) * 20 + 20; x >= u0 - 20; x -= 20) c.lineTo(x, -y - 24 - Math.sin(x / 70 + k * 3) * 9); c.fill(); }
  for (let i = 0; i < 120; i++) { const x = -200 + nz(i + 80) * (W + 400), y = -nz(i + 140) * 380; if (x < x0 - 20 || x > x1 + 20) continue; const r = 5 + nz(i) * 9; oval(c, x, y + 2, r, r * .65, L.soil[2]); oval(c, x - 1, y, r * .85, r * .5, L.soil[1]); }
  c.lineJoin = c.lineCap = 'round'; for (const [q, f] of [[26, '#0000002b'], [9, '#1c141855']]) { c.strokeStyle = f; c.lineWidth = q; let on = 0; c.beginPath(); for (let x = a0; x <= x1 + 3; x += 3) { const b = w.top[Math.max(0, Math.min(W - 1, x))] === 0; if (b) c[on ? 'lineTo' : 'moveTo'](x, -at(x)); on = b; } c.stroke(); } c.restore();
  for (const [kind, col, sh] of [[1, L.top, L.topS], [2, L.soil[1], L.soil[0]]]) {
    const seg = []; let a = null; for (let x = a0; x <= x1 + 3; x += 3) { const on = w.top[Math.max(0, Math.min(W - 1, x))] === kind; if (on && a === null) a = x; if ((!on || x + 3 > x1 + 3) && a !== null) { if (x - a > 3) seg.push([a, x]); a = null; } }
    for (const [p, q] of seg) for (const [dy, cc] of [[6, sh], [0, col]]) { c.fillStyle = cc; c.beginPath(); for (let x = p; x <= q; x += 3) c.lineTo(x, -at(x) - 4); for (let x = q; x >= p; x -= 3) { const e = Math.min(1, (x - p) / 10, (q - x) / 10); c.lineTo(x, -at(x) + dy + (6 + (Math.floor(x / 3) & 1 ? 5 : 0) + nz(Math.floor(x / 9)) * 6) * e); } c.fill(); }
  }
}

// Заводной танк. o.slope — наклон земли, o.a — угол ствола
export function tank(c, i, o) {
  const k = COL[o.col ?? i % 4], [dx, dy] = dir(o.a), s = o.a > 90 ? -1 : 1, t = o.t || 0, dead = o.hp <= 0, D = '#26222c'; i = o.hull ?? i % 4;
  c.save(); c.translate(o.x, o.y); c.lineCap = c.lineJoin = 'round'; oval(c, 0, 2, 42, 5, '#0004');
  if (!dead) { const r = (o.kick || 0) * 12, bx = 26 - r, ex = 54 - r; // ствол за башней
    line(c, D, 15, dx * 12, -36 - dy * 12, dx * ex, -36 - dy * ex); line(c, k.s, 10, dx * 12, -36 - dy * 12, dx * ex, -36 - dy * ex); line(c, k.l, 3, dx * bx - dy * 2.4, -36 - dy * bx - Math.abs(dx) * 2.4, dx * (ex - 3) - dy * 2.4, -36 - dy * (ex - 3) - Math.abs(dx) * 2.4);
    line(c, D, 19, dx * (ex - 3), -36 - dy * (ex - 3), dx * ex, -36 - dy * ex); line(c, k.b, 13, dx * (ex - 3), -36 - dy * (ex - 3), dx * ex, -36 - dy * ex); }
  c.rotate(-(o.slope || 0) + (dead ? .22 * s : 0)); c.scale(1, 1 + (dead ? 0 : Math.sin(t * 3 + i) * .01) - (o.squash || 0) * .12);
  { const kx = -s * 41, w = Math.cos(o.key || t * .8 + i) * 11; line(c, D, 6, -s * 28, -23, kx, -23); c.strokeStyle = D; c.lineWidth = 7; for (const q of [-1, 1]) { oval(c, kx, -23 + q * 8, Math.max(2, Math.abs(w) * .7), 7); c.stroke(); } c.strokeStyle = '#ffdf7e'; c.lineWidth = 3; for (const q of [-1, 1]) { oval(c, kx, -23 + q * 8, Math.max(2, Math.abs(w) * .7), 7); c.stroke(); } } // заводной ключ
  if (!dead) { // башни четырёх характеров
    if (i === 0) { oval(c, 0, -36, 21, 18, D); oval(c, 0, -36, 18, 15, k.s); oval(c, -2, -38, 16, 13, k.b); }
    if (i === 1) { poly(c, D, -21, -23, -16, -53, 15, -53, 21, -23); poly(c, k.s, -18, -25, -14, -50, 13, -50, 18, -25); poly(c, k.b, -18, -25, -14, -50, 6, -50, 10, -25); }
    if (i === 2) { oval(c, 0, -33, 28, 15, D); oval(c, 0, -33, 25, 12, k.s); oval(c, -2, -35, 23, 10, k.b); line(c, D, 3, -s * 14, -44, -s * 20, -62); oval(c, -s * 20, -63, 4, 4, '#ee5a36'); }
    if (i === 3) { oval(c, 0, -37, 20, 20, D); oval(c, 0, -37, 17, 17, k.s); oval(c, -2, -39, 15, 15, k.b); oval(c, -6, -53, 5, 4, D); oval(c, 6, -53, 5, 4, D); }
    c.strokeStyle = '#ffffff90'; c.lineWidth = 3; c.beginPath(); c.arc(-1, -36, 13, -2.6, -1.9); c.stroke();
    rr(c, s * 5 - 13, -42, 26, 13, 6.5, D); const bl = Math.sin(t * 1.4 + i * 2) > .985, h = o.sad ? 3 : 4.6; for (const e of [-6, 6]) { oval(c, s * 5 + e, -35.5, 4.6, bl ? .8 : h, '#fff6d8'); if (!bl) oval(c, s * 5 + e + dx * 1.8, -35.5 - dy * 1.6, 2.1, 2.5, D); } // глаза в смотровой щели
  } else { c.fillStyle = D; oval(c, 0, -25, 17, 7, D); }
  poly(c, D, -38, -9, -34, -27, 32, -27, 41, -9); poly(c, dead ? '#55505a' : k.s, -35, -11, -32, -24, 30, -24, 37, -11); poly(c, dead ? '#6d6772' : k.b, -33, -17, -32, -24, 30, -24, 33.5, -17);
  for (const x of [-24, 0, 24]) oval(c, x, -20.5, 1.7, 1.7, dead ? D : k.l); if (i === 2 && !dead) for (const x of [-12, 12]) poly(c, D, x - 4, -11, x - 1, -24, x + 5, -24, x + 2, -11); if (i === 1 && !dead) rr(c, -33, -14.5, 68, 3, 1, '#fff6d8');
  rr(c, -43, -15, 86, 17, 8.5, D); rr(c, -40, -12.5, 80, 12, 6, '#4b4553'); for (let q = 0; q < 5; q++) { const x = -31 + q * 15.5; oval(c, x, -6.5, 6, 6, D); oval(c, x, -6.5, 4.4, 4.4, dead ? '#6d6772' : k.l); const a = o.x / 7 + q; line(c, D, 1.5, x - Math.cos(a) * 3.4, -6.5 - Math.sin(a) * 3.4, x + Math.cos(a) * 3.4, -6.5 + Math.sin(a) * 3.4); }
  c.restore();
}

// Снаряд; эти же рисунки стоят на кнопках
export function proj(c, k, x, y, a = 0, s = 1, L = LEVELS[0]) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); c.lineCap = c.lineJoin = 'round'; const D = '#26222c';
  const shell = (z, col) => { c.save(); c.scale(z, z); c.fillStyle = D; c.beginPath(); c.moveTo(-13, -7); c.lineTo(2, -7); c.quadraticCurveTo(13, -6, 16, 0); c.quadraticCurveTo(13, 6, 2, 7); c.lineTo(-13, 7); c.fill(); c.fillStyle = col; c.beginPath(); c.moveTo(-5, -4.6); c.lineTo(2, -4.6); c.quadraticCurveTo(10, -4, 13, 0); c.quadraticCurveTo(10, 4, 2, 4.6); c.lineTo(-5, 4.6); c.fill(); c.fillStyle = '#ffd35a'; c.fillRect(-11, -4.6, 4.5, 9.2); line(c, '#ffffffa0', 1.6, -3, -2.4, 4, -2.4); c.restore(); };
  const ball = (r, col, hi) => { oval(c, 0, 0, r, r, D); oval(c, 0, 0, r - 2.4, r - 2.4, col); oval(c, -r * .32, -r * .36, r * .26, r * .2, hi || '#fff9'); };
  const bomb = z => { c.save(); c.scale(z, z); poly(c, D, -8, -17, 8, -17, 4, -6, -4, -6); oval(c, 0, 3, 9, 12, D); oval(c, 0, 3, 6.6, 9.4, '#6f8f4e'); oval(c, -2, 0, 1.8, 4, '#b8d488'); poly(c, '#ffd35a', -4, -14.5, 4, -14.5, 2, -9, -2, -9); c.restore(); };
  switch (k) {
    case 'shell': shell(1, '#ee5a36'); break; case 'bit': shell(.65, '#ffb13d'); break;
    case 'swarm': for (const [u, v] of [[-3, -9], [3, 0], [-3, 9]]) { c.save(); c.translate(u, v); shell(.65, '#ffb13d'); c.restore(); } break;
    case 'trio': for (const q of [-.5, 0, .5]) { c.save(); c.translate(-9, 0); c.rotate(q); c.translate(14, 0); shell(.6, '#2f9fc4'); c.restore(); } break; case 'ball': ball(12, '#e8465c'); line(c, '#fff', 2.4, -8, 3, 0, 6, 8, 3); break;
    case 'wheel': ball(13, '#4b4553'); oval(c, 0, 0, 7, 7, '#ffd35a'); for (let i = 0; i < 6; i++) line(c, D, 1.6, 0, 0, Math.cos(i * 1.047) * 7, Math.sin(i * 1.047) * 7); oval(c, 0, 0, 2.3, 2.3, D); break;
    case 'lava': ball(12, '#ff6a1f'); oval(c, 2, 3, 6, 5, '#ffc23d'); oval(c, 3, 4, 2.8, 2.4, '#fff1a8'); break; case 'drop': oval(c, 0, 0, 6, 5.4, '#ff5a1c'); oval(c, 0, -.6, 3.4, 3, '#ffd047'); break;
    case 'weight': c.strokeStyle = D; c.lineWidth = 5; c.beginPath(); c.arc(0, -11, 5.5, Math.PI, 0); c.stroke(); poly(c, D, -10, -11, 10, -11, 15, 13, -15, 13); poly(c, '#7b8798', -7.6, -8.4, 7.6, -8.4, 11.6, 10.4, -11.6, 10.4); poly(c, '#b9c4d2', -7.6, -8.4, -3, -8.4, -6, 10.4, -11.6, 10.4); break;
    case 'hill': poly(c, D, -16, 11, -6, -10, 0, -4, 5, -14, 17, 11); poly(c, '#a5683f', -12, 8.6, -5.4, -6, 0, 0, 5, -9, 13, 8.6); poly(c, '#8ccb4a', 1.4, -2, 5, -9.6, 8.6, -2, 5, 0); break;
    case 'mole': poly(c, D, 17, 0, -4, -11, -4, 11); poly(c, '#b9c4d2', 12, 0, -2, -7.4, -2, 7.4); line(c, D, 1.8, 2, -5, 5, 3); line(c, D, 1.8, 7, -2.6, 9, 1.6); rr(c, -14, -8, 11, 16, 3, D); rr(c, -11.6, -5.6, 7, 11.2, 1.6, '#ffb13d'); break;
    case 'gale': for (const [y, r] of [[-9, 14], [-3, 11], [3, 7.5], [9, 4]]) { oval(c, y * .15, y, r, 3.6, D); oval(c, y * .15, y - .6, r - 2, 1.9, '#c9f0f2'); } break;
    case 'frog': oval(c, 0, 3, 13, 9.6, D); oval(c, 0, 3, 10.6, 7.2, '#63b84a'); for (const e of [-6.5, 6.5]) { oval(c, e, -6, 5.4, 5.4, D); oval(c, e, -6, 3.4, 3.4, '#fff'); oval(c, e + .6, -6, 1.7, 1.7, D); } line(c, D, 1.8, -5, 4, 0, 6, 5, 4); break;
    case 'raid': c.translate(0, 3); bomb(1); break; case 'bomb': bomb(.95); break;
    case 'boomer': line(c, D, 11, -10, 10, -5, -7, 12, -9); line(c, '#e0a052', 6.4, -10, 10, -5, -7, 12, -9); line(c, '#ee5a36', 6.4, 9, -8.6, 12, -9); line(c, '#ee5a36', 6.4, -9.4, 8, -10, 10); break;
    case 'needle': poly(c, D, 19, 0, -8, -5, -8, 5); poly(c, '#e8eef4', 14, 0, -7, -2.4, -7, 2.4); poly(c, D, -5, 0, -15, -8, -11, 0, -15, 8); poly(c, '#ee5a36', -7.6, 0, -11.6, -3.6, -9.6, 0, -11.6, 3.6); break;
    case 'laser': line(c, '#ff3d6e60', 15, -12, 0, 12, 0); line(c, '#ff3d6e', 8, -13, 0, 13, 0); line(c, '#fff', 3, -13, 0, 13, 0); break;
    case 'falcon': poly(c, D, 16, 0, 3, -6, -8, -15, -6, -4, -15, 0, -6, 4, -8, 15, 3, 6); poly(c, '#2f9fc4', 12, 0, 1, -3.8, -5, -9.6, -3.6, -2.4, -10, 0, -3.6, 2.4, -5, 9.6, 1, 3.8); oval(c, 6, 0, 1.8, 1.8, '#fff'); break;
    case 'timer': for (const e of [-7, 7]) oval(c, e, -10, 5, 4.4, D); ball(13, '#fff6d8', '#fff0'); line(c, D, 2.4, 0, -6, 0, 0, 5, 3); oval(c, 0, 0, 1.8, 1.8, '#ee5a36'); break;
    case 'quake': poly(c, D, -14, -12, 14, -12, 8, 3, 0, 13, -8, 3); poly(c, '#c98f52', -10.4, -9.6, 10.4, -9.6, 6, 1.6, 0, 9, -6, 1.6); line(c, D, 2.6, 2, -9, -2.4, -4, 2.6, 0, 0, 6); break;
    case 'geyser': line(c, D, 6, 0, 12, 0, -9); for (const [u, v] of [[-11, -5], [11, -5], [-6, -12], [6, -12]]) { line(c, D, 6, 0, 0, u, v); } for (const [u, v] of [[-11, -5], [11, -5], [-6, -12], [6, -12], [0, -9]]) line(c, '#ffb13d', 2.6, 0, u ? 0 : 12, u, v); break;
    case 'press': rr(c, -15, -10, 30, 20, 7, D); rr(c, -12.4, -7.4, 24.8, 14.8, 5, '#ffd35a'); for (const x of [-7, 1, 9]) line(c, D, 3, x - 3, 6, x + 1, -6); break;
    case 'magnet': c.strokeStyle = D; c.lineWidth = 12; c.beginPath(); c.moveTo(-8, -11); c.lineTo(-8, 1); c.arc(0, 1, 8, Math.PI, 0, true); c.lineTo(8, -11); c.stroke(); c.strokeStyle = '#ee5a36'; c.lineWidth = 7; c.stroke(); for (const e of [-8, 8]) line(c, '#e8eef4', 7, e, -11, e, -9); break;
    case 'portal': oval(c, 0, 0, 11, 15, D); oval(c, 0, 0, 8.6, 12.6, '#8e4fd0'); oval(c, 0, 0, 5.4, 9, '#c99bff'); oval(c, 0, 0, 2.4, 5, '#fff'); break;
    case 'repair': ball(13, '#4cbf8b', '#fff0'); line(c, '#fff', 5, -6, 0, 6, 0); line(c, '#fff', 5, 0, -6, 0, 6); break;
    case 'buck': if (s > 1.6) for (const [u, v] of [[-9, 3], [-2, -6], [0, 7], [7, 0], [9, -9], [11, 9]]) { oval(c, u, v, 4.4, 4.4, D); oval(c, u, v, 2.6, 2.6, '#ffd35a'); } else { oval(c, 0, 0, 4.4, 4.4, D); oval(c, 0, 0, 2.6, 2.6, '#ffd35a'); } break;
    case 'comet': poly(c, '#ff8a2b', 4, -9, -16, -15, -8, -5, -19, 0, -8, 5, -14, 13, 5, 9); poly(c, '#ffd35a', 4, -6, -9, -8, -4, 0, -9, 7, 5, 6); c.translate(5, 0); ball(10, '#86707c'); oval(c, 3, 3, 2.4, 2, D); break;
    case 'burst': shell(.42, '#ffd35a'); break; case 'nest': ball(11, '#b35fc0'); oval(c, 0, 1, 6, 6, D); oval(c, 0, 1, 4, 4, '#ffd35a'); break;
    case 'scoop': line(c, D, 6, 0, -16, 0, -4); poly(c, D, -14, -6, 14, -6, 11, 8, 6, 15, 2, 9, -2, 9, -6, 15, -11, 8); poly(c, '#ffb13d', -11, -3.4, 11, -3.4, 8.6, 6, -8.6, 6); break;
    case 'wall': rr(c, -11, -15, 22, 30, 2, D); for (let q = 0; q < 4; q++) for (const u of q & 1 ? [-8.6, .8] : [-8.6, -2.6, 3.8]) rr(c, u, -12.6 + q * 6.6, q & 1 ? 7.8 : 4.8, 5, 1, '#cf7a4d'); break;
    case 'rock': ball(27, '#86707c'); for (const [u, v, r] of [[8, 6, 6], [-9, 10, 4], [11, -9, 4]]) oval(c, u, v, r, r * .85, '#5b4a56'); break;
  }
  c.restore();
}
export function icon(cv, wp) { const c = cv.getContext('2d'), k = wp.k, up = wp.id !== k; cv.width = cv.height = 96; c.translate(48, 48); if (up) for (let i = 0; i < 12; i++) { c.save(); c.rotate(i * .5236); poly(c, '#ffb13d70', -5, -46, 5, -46, 9, -14, -9, -14); c.restore(); } proj(c, k, 0, 0, ['shell', 'needle', 'mole', 'laser', 'falcon'].includes(k) ? -.6 : 0, 2.35); }
