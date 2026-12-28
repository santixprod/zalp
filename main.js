import { World, WEAPONS, TYPES, W, HP, ROUNDS, speed, botMove, botPick } from './sim.js';
import { COL, LEVELS, backdrop, land, tank, proj, icon } from './draw.js';
import { S, wake, toggle, isOn } from './snd.js';
const $ = id => document.getElementById(id), show = (id, v) => { $(id).hidden = !v; };
const LS = { get(k) { try { return JSON.parse(localStorage['zalp_' + k] || 'null'); } catch { return null; } }, set(k, v) { try { localStorage['zalp_' + k] = JSON.stringify(v); } catch {} } };
const SAY = ['Есть попадание!', 'Мимо!', 'Отличный выстрел', 'Сейчас отвечу', 'Ой-ой', 'Спасибо за игру'];

/* ---------- состояние ---------- */
const DEMO = 4; let w = new World(DEMO, 3), G = null, Net = null;  // G — текущая партия, w — её мир
const looks = i => G ? G.looks[i] : { col: i, hull: i };
const me = Object.assign({ name: '', col: 0, hull: 0 }, LS.get('me'));
const unique = list => { const used = []; return list.map(l => { let col = Math.max(0, Math.min(7, l.col | 0)); while (used.includes(col)) col = (col + 1) % 8; used.push(col); return { col, hull: Math.max(0, Math.min(3, l.hull | 0)) }; }); };
const aims = []; let sel = -1, mv = '', cur = -1, botT = 0, h = Float64Array.from(w.h);
const mine = () => G && !w.over && !G.wait && (G.mode === 'hot' || (G.mode === 'bot' ? w.turn === 0 : w.turn === G.me && G.applied === w.shotsDone && G.conn));
const free = () => !w.draft && ready();
const ready = () => mine() && !w.busy() && !G.queue.length && !G.sent;

function setup(g) { // g: { mode, seed, n, first, names, lvl, shots }
  g.looks = unique(g.looks); G = Object.assign({ queue: [], log: [], sent: false, conn: true, on: {} }, g); w = new World(g.seed, g.n, g.first || 0);
  for (const a of g.shots || []) { w.play(a); w.finish(); G.log.push(a); }
  G.applied = w.shotsDone = G.log.length; h = Float64Array.from(w.h); fx.length = 0; bgKey = ''; cur = -1; mv = ''; aims.length = 0;
  w.pots.forEach((p, i) => { const t = w.pots.reduce((a, q, j) => j !== i && (a === null || Math.abs(q.x - p.x) < Math.abs(a.x - p.x)) ? q : a, null); aims[i] = { a: t.x > p.x ? 50 : 130, p: 60, sel: -1 }; });
  ['menu', 'end', 'pause', 'says', 'logo'].forEach(i => show(i, false)); show('hud', true); cam.z = 1; cam.hold = 0; cam.pan = false; cam.t = -1; slot = -1; show('bSay', g.mode === 'net');
  $('ppl').style.setProperty('--n', g.n); size(); hud(); if (w.over) finish();
}
function act(a) { // ход своего игрока или бота
  const { m, ...r } = a; w.play(r); w.shotsDone++; G.log.push(a); G.applied++; mv = '';
  if (G.mode !== 'net') LS.set('save', { mode: G.mode, seed: G.seed, n: G.n, first: G.first, names: G.names, looks: G.looks, lvl: G.lvl, shots: G.log }); else send(a);
  hud();
}
async function send(a) {
  const g = G, k = g.log.length - 1; g.sent = true;
  for (let t = 0; g === G; t++) {
    try { if (await Net.shoot(g.code, g.v, k, a) || g.srv > k) break; } catch (e) { console.warn(e); }
    g.warn = 'Отправляю ход…'; hud(); await new Promise(r => setTimeout(r, Math.min(5000, 500 * (t + 1))));
  }
  g.sent = false; g.warn = ''; if (g === G) hud();
}

/* ---------- интерфейс ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function hud() {
  if (!G) return;
  $('ppl').innerHTML = w.pots.map((p, i) => `<div class="pl ${G.n > 2 ? "sm" : ""} ${i === w.turn && !w.over ? 'on' : ''} ${G.mode === 'net' && i !== G.me && !G.on[G.ids[i]] ? 'off' : ''}"><div><span>${esc(G.names[i])}</span>${p.hp}</div><i><b style="width:${p.hp / HP * 100}%;background:${COL[looks(i).col].b}"></b></i></div>`).join('');
  const wd = w.wind, away = G.mode === 'net' && !w.over && w.turn !== G.me && !G.on[G.ids[w.turn]];
  if (!away) G.awayT = 0; else if (!G.awayT) { G.awayT = Date.now(); setTimeout(hud, 30500); }
  const line = !G.conn ? 'Нет связи, переподключаюсь' : G.warn || (away ? `${G.names[w.turn]} не в сети` : mine() ? (G.mode === 'hot' ? 'Ходит ' + G.names[w.turn] : 'Твой ход') : 'Ходит ' + G.names[w.turn]);
  $('msg').innerHTML = w.over || (w.draft && !away && G.conn && !G.warn) ? '' : `<div>${esc(line)}. ${w.draft ? '' : wd ? 'Ветер ' + (wd > 0 ? '→' : '←').repeat(Math.abs(wd)) : 'Без ветра'}</div>` + (away && Date.now() - G.awayT > 3e4 && !w.busy() && G.conn ? '<button id="skip">Пропустить его ход</button>' : '');
  if ($('skip')) $('skip').onclick = () => { if (!w.busy() && !G.sent && G.applied === w.shotsDone) act({ skip: 1 }); };
  show('deck', !w.draft && $('end').hidden); show('draft', w.draft); w.draft ? table() : deck();
}
let slot = -1; // выбранное на столе орудие
function table() {
  const ok = ready(), my = G.mode === 'hot' ? w.turn : G.mode === 'bot' ? 0 : G.me, el = $('pool');
  if (!(w.pool[slot] >= 0)) slot = -1;
  $('dT').textContent = ok ? (G.mode === 'hot' ? `${G.names[w.turn]}, выбирай орудие` : 'Выбирай орудие') : `Выбирает ${G.names[w.turn]}`;
  $('dN').textContent = `Взято ${w.pots[my].bag.length} из ${ROUNDS}`;
  if (el.dataset.k !== w.seed + ':' + w.n) { el.dataset.k = w.seed + ':' + w.n; el.innerHTML = w.pool.map((k, i) => `<button data-s="${i}"><canvas></canvas><span></span></button>`).join(''); el.querySelectorAll('button').forEach(b => { const k = w.pool[b.dataset.s]; if (k >= 0) { icon(b.firstChild, WEAPONS[k]); b.lastChild.textContent = WEAPONS[k].n; b.dataset.t = WEAPONS[k].t; b.style.setProperty('--p', WEAPONS[k].p); } b.onclick = () => { if (!ready()) return; if (slot === +b.dataset.s) return take(slot); slot = +b.dataset.s; S.tick(); table(); }; }); }
  el.querySelectorAll('button').forEach(b => { const i = +b.dataset.s; b.className = i === slot ? 'sel' : ''; b.style.visibility = w.pool[i] >= 0 ? '' : 'hidden'; b.setAttribute('aria-pressed', i === slot); });
  $('dD').textContent = slot >= 0 ? `${TYPES[WEAPONS[w.pool[slot]].t]}. ${WEAPONS[w.pool[slot]].d}` : 'Нажми на орудие, чтобы узнать, что оно делает. Точки показывают силу'; $('dGo').disabled = !ok || slot < 0; $('dAuto').disabled = !ok; $('draft').classList.toggle('wait', !ok);
  $('mine').innerHTML = w.pots[my].bag.map(k => `<canvas data-w="${k}"></canvas>`).join(''); $('mine').querySelectorAll('canvas').forEach(q => icon(q, WEAPONS[q.dataset.w]));
}
const take = s => { if (ready() && w.draft) { S.hop(); slot = -1; act({ d: s }); } };
function deck() {
  const ok = free(), i = G.mode === 'hot' ? w.turn : G.mode === 'bot' ? 0 : G.me; $('deck').classList.toggle('wait', !ok);
  if (cur !== i || $('tray').dataset.k !== w.pots[i].bag.length + ':' + w.seed) {
    cur = i; const left = w.left(i); $('tray').dataset.k = w.pots[i].bag.length + ':' + w.seed; sel = left.includes(aims[i].sel) ? aims[i].sel : left[0] ?? -1;
    $('tray').innerHTML = left.map(k => `<button data-w="${k}" data-t="${WEAPONS[k].t}" style="--p:${WEAPONS[k].p}"><canvas></canvas>${WEAPONS[k].n}${w.pots[i].bag.filter(q => q === k).length > 1 ? '<em>2</em>' : ''}</button>`).join('');
    $('tray').querySelectorAll('button').forEach(b => { icon(b.firstChild, WEAPONS[b.dataset.w]); b.onclick = () => { sel = aims[cur].sel = +b.dataset.w; S.tick(); deck(); }; });
  }
  $('tray').querySelectorAll('button').forEach(b => { const on = +b.dataset.w === sel; b.className = on ? 'sel' : ''; b.setAttribute('aria-pressed', on); });
  $('desc').textContent = sel >= 0 ? WEAPONS[sel].d : 'Орудия кончились'; $('ang').value = aims[i].a; $('pow').value = aims[i].p;
  $('oa').textContent = (aims[i].a > 90 ? 180 - aims[i].a : aims[i].a) + '°'; $('op').textContent = aims[i].p; $('hn').textContent = w.pots[i].hops;
}
function aim(a, p) { if (!free()) return; const q = aims[w.turn]; q.a = Math.max(0, Math.min(180, Math.round(a))); q.p = Math.max(5, Math.min(100, Math.round(p))); deck(); }
$('ang').oninput = e => aim(+e.target.value, aims[w.turn].p); $('pow').oninput = e => aim(aims[w.turn].a, +e.target.value);
document.querySelectorAll('[data-d]').forEach(b => { let t; const go = () => { if (!free()) return; const q = aims[w.turn], d = +b.dataset.d.slice(1); b.dataset.d[0] === 'a' ? aim(q.a + d, q.p) : aim(q.a, q.p + d); S.tick(); };
  b.onclick = e => { if (!e.detail) go(); }; b.onpointerdown = () => { go(); t = setTimeout(function r() { go(); t = setTimeout(r, 60); }, 350); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, () => clearTimeout(t))); });
const fire = () => { if (free() && sel >= 0) act({ w: sel, a: aims[w.turn].a, p: aims[w.turn].p, m: mv }); };
const hop = d => { if (free() && w.hop(d)) { mv += d < 0 ? 'L' : 'R'; deck(); } };
$('fire').onclick = fire; $('dGo').onclick = () => slot >= 0 && take(slot); $('dAuto').onclick = () => take(-1); $('hl').onclick = () => hop(-1); $('hr').onclick = () => hop(1);
addEventListener('keydown', e => { if (/INPUT/.test(e.target.tagName) && e.target.type !== 'range' || !G || !$('pause').hidden) return; const q = aims[w.turn], s = e.shiftKey ? 5 : 1, f = { ArrowLeft: () => aim(q.a + s, q.p), ArrowRight: () => aim(q.a - s, q.p), ArrowUp: () => aim(q.a, q.p + s), ArrowDown: () => aim(q.a, q.p - s), a: () => hop(-1), d: () => hop(1), ' ': fire }[e.key]; if (f) { e.preventDefault(); wake(); f(); } });
addEventListener('pointerdown', wake);
// Палец рядом со своим танком целится, в другом месте двигает карту; мини-карта внизу прокручивает сразу
let drag = '', px = 0; const cv = $('cv'), c = cv.getContext('2d');
const spot = e => { const r = cv.getBoundingClientRect(), q = V.s * cam.z; return [(e.clientX - r.left) / q + cam.ox, cam.top - (e.clientY - r.top) / q, e.clientX - r.left, e.clientY - r.top]; };
const pull = e => { const p = w.pots[w.turn], [x, y] = spot(e), dx = x - p.x, dy = y - p.y - 36, d = Math.sqrt(dx * dx + dy * dy); if (d > 30) aim(Math.atan2(Math.max(0, dy), dx) * 57.29578, (d - 20) / 3); };
const jump = sx => { cam.pan = true; cam.x = (sx - MM.x) / MM.w * W; };
cv.onpointerdown = e => {
  show('says', false); if (!G) return; const [x, y, sx, sy] = spot(e); cv.setPointerCapture(e.pointerId);
  if (MM.w && sy > MM.y - 8 && sx > MM.x - 8 && sx < MM.x + MM.w + 8) { drag = 'mini'; jump(sx); return; }
  const p = w.pots[w.turn]; if (free() && (x - p.x) ** 2 + (y - p.y - 36) ** 2 < Math.max(120, 60 / V.s) ** 2) { drag = 'aim'; pull(e); } else { drag = 'pan'; px = e.clientX; }
};
cv.onpointermove = e => { if (drag === 'aim') pull(e); else if (drag === 'mini') jump(spot(e)[2]); else if (drag === 'pan') { cam.pan = true; cam.x -= (e.clientX - px) / V.s; px = e.clientX; } };
cv.onpointerup = cv.onpointercancel = () => { drag = ''; };

/* ---------- картинка ---------- */
const MM = { x: 0, y: 0, w: 0 }, cam = { x: W / 2, y: 250, z: 1, hold: 0, ox: 0, top: 600, pan: false, t: -1 }, V = { s: 1, d: 1, w: 860, h: 640, b: 0 }, fx = []; let bg = document.createElement('canvas'), bgKey = '', shake = 0; const slope = [], kick = [0, 0, 0, 0], lid = [0, 0, 0, 0], calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
function size() {
  const r = $('stage').getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; cv.width = r.width * d; cv.height = r.height * d;
  V.d = d; V.s = Math.min(r.width / 860, r.height / 640); V.w = r.width / V.s; V.h = r.height / V.s; V.b = G && $('end').hidden ? Math.max(46 / V.s, Math.min(190, (V.h - 640) * .28)) : Math.max(0, Math.min(330 / V.s, V.h * .42)); bgKey = '';
}
new ResizeObserver(size).observe($('stage'));
const spark = (x, y, n, col, v, o = {}) => { for (let i = 0; i < (calm ? n / 3 : n); i++) { const a = Math.random() * 6.3, q = v * (.3 + Math.random()); fx.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q + (o.up || 0), g: o.g ?? 300, r: (o.r || 4) * (.5 + Math.random()), col: Array.isArray(col) ? col[i % col.length] : col, t: 0, life: (o.life || .7) * (.6 + Math.random() * .6), grow: o.grow || 0 }); } };
function events() {
  const L = LEVELS[w.level];
  for (const e of w.ev.splice(0)) switch (e.t) {
    case 'fire': kick[e.i] = 1; S.fire(); spark(e.x, e.y, 9, '#ffffffc0', 60, { g: -40, r: 9, grow: 10 }); break;
    case 'boom': { S[e.k === 'gale' ? 'steam' : 'boom'](e.r); if (!calm) shake = Math.max(shake, e.r / 9); const st = e.k === 'gale' || e.k === 'magnet', j = e.k === 'hill';
      if (!st) fx.push({ ring: 1, x: e.x, y: e.y, r: e.r, t: 0, life: .32, col: j ? '#e0a066' : '#fff1b8' });
      spark(e.x, e.y, 12 + e.r / 5, st ? '#ffffffd0' : j ? L.soil : [L.soil[1], L.soil[2], L.topS], st ? 190 : 90 + e.r * 2, { up: st ? 30 : 90, r: st ? 15 : 3 + e.r / 18, g: st ? -20 : 420, grow: st ? 20 : 0 }); if (!j) { spark(e.x, e.y, 10, '#4a3f46b0', e.r * .9, { g: -60, r: e.r / 4.5, grow: 18, life: 1.1 }); if (!st) spark(e.x, e.y, 14, ['#ffb13d', '#ff6a1f', '#ffe08a'], e.r * 1.9, { g: 30, r: e.r / 6, grow: -8, life: .5 }); } break; }
    case 'splash': S.splash(); spark(e.x, e.y, 22, ['#ff5a1c', '#ffd047'], 150, { up: 90 }); spark(e.x, e.y, 9, '#ffffff90', 50, { g: -60, r: 14, grow: 14, life: 1.2 }); break;
    case 'hurt': { const p = w.pots[e.i]; lid[e.i] = 1; S.hurt(); const o = fx.find(f => f.num && f.i === e.i && f.t < .45); if (o) { o.v += e.d; o.t = Math.min(o.t, .1); } else fx.push({ num: 1, i: e.i, v: e.d, x: p.x, y: p.y + 78, vy: 38, t: 0, life: 1.4 }); spark(p.x, p.y + 50, 6, '#ffd35a', 90, { up: 90, r: 3 }); if (e.dead) spark(p.x, p.y + 40, 26, [COL[looks(e.i).col].b, COL[looks(e.i).col].l, '#4b4553'], 190, { up: 100, r: 5, life: 1.2 }); hud(); break; }
    case 'warp': S.steam(); fx.push({ ring: 1, x: e.x, y: e.y + 30, r: 58, t: 0, life: .5, col: '#c99bff' }); spark(e.x, e.y + 30, 18, ['#8e4fd0', '#c99bff', '#fff'], 160, { g: 0 }); break;
    case 'quake': S.boom(120); if (!calm) shake = 26; for (let x = Math.max(8, e.x - 250); x < Math.min(W, e.x + 250); x += 22) spark(x, w.at(x), 2, L.soil, 60, { up: 150, r: 5 }); break;
    case 'fix': { const p = w.pots[e.i]; fx.push({ num: 1, i: -1, v: e.d, plus: 1, x: p.x, y: p.y + 78, vy: 38, t: 0, life: 1.4 }); hud(); break; }
    case 'shot': kick[e.i] = .7; S.pop(); break;
    case 'pop': S.pop(); break; case 'hop': S.hop(); break; case 'crumb': spark(e.x, e.y, 5, L.soil, 80, { up: 120, r: 3 }); break;
    case 'mark': fx.push({ mark: 1, x: e.x, y: e.y, t: 0, life: 1.6 }); S.pop(); break;
    case 'turn': if (G) { if (mine()) S.turn(); aims[w.turn].a = aims[w.turn].a; hud(); } break; case 'over': if (G) finish(); break; case 'skip': case 'miss': break;
  }
}
function render(dt, t) {
  const L = LEVELS[w.level], k = V.s * V.d; c.setTransform(1, 0, 0, 1, 0, 0);
  if (bgKey !== cv.width + 'x' + cv.height + w.level + V.b) { bgKey = cv.width + 'x' + cv.height + w.level + V.b; bg.width = cv.width * 1.4; bg.height = cv.height; const b = bg.getContext('2d'); b.setTransform(k, 0, 0, k, 0, 0); backdrop(b, 0, V.w * 1.4, V.h, V.h - V.b, L); }
  // камера: подлетает к снаряду и взрыву, при прицеливании показывает всё поле
  const act1 = G && w.firing && !calm && w.projs.length ? w.projs.reduce((a, q) => q.y < a.y ? q : a) : null, tall = V.h > V.w * 1.1;
  if (act1 && act1.age > 12) { cam.hold = .55; cam.tx = act1.x; cam.ty = act1.y; } else cam.hold -= dt;
  const go = cam.hold > 0 && G, z = go ? (tall ? 1.3 : 1.12) : 1, e = 1 - Math.exp(-dt * (go ? 7 : 3.5)); cam.z += (z - cam.z) * e;
  if (!G) cam.x = W / 2 + (calm ? 0 : Math.sin(t * .14) * 330);
  else if (go) { cam.pan = false; cam.x += (cam.tx - cam.x) * e; cam.y += (cam.ty - cam.y) * e; }
  else { if (cam.t !== w.turn) { cam.t = w.turn; cam.pan = false; } if (!cam.pan) { const p = w.pots[w.over && w.winner >= 0 ? w.winner : w.turn], foe = w.over ? 0 : w.pots.reduce((a, q) => q !== p && q.hp > 0 && (a === null || Math.abs(q.x - p.x) < Math.abs(a)) ? q.x - p.x : a, null) || 0; cam.x += (p.x + Math.sign(foe) * V.w * .26 - cam.x) * e; } cam.y += (250 - cam.y) * e; }
  const Z = cam.z, vw = V.w / Z, vh = V.h / Z; if (vw < W) cam.x = Math.max(vw / 2, Math.min(W - vw / 2, cam.x)); else cam.x = W / 2;
  const ox = cam.ox = cam.x - vw / 2, top = cam.top = Math.min(V.h - V.b + 260, Math.max(vh - V.b, cam.y + vh * .5)), f = vw < W ? ox / (W - vw) : .5;
  c.drawImage(bg, -f * (bg.width - cv.width), 0);
  shake *= .88; const sx = (Math.random() - .5) * shake, sy = (Math.random() - .5) * shake, K = k * Z;
  c.setTransform(K, 0, 0, K, (-ox + sx) * K, (top + sy) * K);
  for (let x = 0; x < W; x++) h[x] += (w.h[x] - h[x]) * .3;
  land(c, w, h, ox - 12, vw + 24, L); if (V.b) { c.fillStyle = L.soil[2]; c.fillRect(ox - 12, 8, vw + 24, V.b + 60); }
  w.pots.forEach((p, i) => {
    kick[i] *= .85; lid[i] *= .93; const a = w.aim && w.aim.i === i && w.busy() && i !== (G && G.me) ? w.aim.a : (aims[i] || { a: p.x < W / 2 ? 55 : 125 }).a; if (w.aim && w.aim.i === i && aims[i]) aims[i].a = w.aim.a, w.busy() || (w.aim = null);
    const sl = Math.max(-.5, Math.min(.5, Math.atan2(w.at(p.x + 26) - w.at(p.x - 26), 52))); slope[i] = (slope[i] || 0) + (sl - (slope[i] || 0)) * .2;
    if (p.hp <= 0 && Math.random() < .12) fx.push({ x: p.x, y: p.y + 26, vx: 5, vy: 34, g: 0, r: 6, col: '#3a3440a0', t: 0, life: 1.5, grow: 9 });
    tank(c, i, { ...looks(i), x: p.x, y: -p.y, a, hp: p.hp, t, slope: slope[i], kick: kick[i], squash: lid[i], key: p.hop ? t * 22 : 0, sad: lid[i] > .15 || p.hp < 50 });
    if (G && p.hp > 0) { c.font = `800 ${Math.max(17, 13 / V.s)}px Nunito,sans-serif`; c.textAlign = 'center'; c.lineWidth = 5; c.lineJoin = 'round'; c.strokeStyle = '#26222cd0'; c.fillStyle = '#fff'; const y = -p.y + Math.max(24, 18 / V.s); c.strokeText(G.names[i], p.x, y); c.fillText(G.names[i], p.x, y); }
    if (G && i === w.turn && !w.over && !w.draft && !w.busy()) { const y = -p.y - 92 + Math.sin(t * 5) * 4; c.fillStyle = COL[looks(i).col].b; c.strokeStyle = '#fff'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); c.moveTo(p.x - 10, y - 12); c.lineTo(p.x + 10, y - 12); c.lineTo(p.x, y); c.closePath(); c.stroke(); c.fill(); }
  });
  if (G && free() && sel >= 0) { const q = aims[w.turn], id = WEAPONS[sel].k, tr = w.trace(w.turn, q.a, q.p, speed(id), 60, null, id === 'laser' ? 0 : undefined); tr.pts.forEach(([x, y], i) => { c.globalAlpha = 1 - i / 14; c.beginPath(); c.arc(x, -y, 5.5 - i * .25, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = '#26222c90'; c.lineWidth = 1.5; c.stroke(); }); c.globalAlpha = 1; }
  for (const q of w.projs) if (!['mark', 'star', 'gun'].includes(q.k)) {
    const fly = -Math.atan2(q.vy, q.vx), a = q.k === 'drill' ? 1.57 : ['drop', 'bomb', 'rock', 'gale', 'portal', 'raid', 'wall', 'scoop'].includes(q.k) ? 0 : ['shell', 'bit', 'trio', 'swarm', 'mole', 'needle', 'laser', 'falcon', 'buck', 'comet', 'burst'].includes(q.k) ? fly : q.roll ? q.x / 13 : q.age * .12 * (q.vx < 0 ? -1 : 1);
    if (q.k === 'laser') { c.globalAlpha = .5; c.strokeStyle = '#ff3d6e'; c.lineWidth = 9; c.beginPath(); c.moveTo(q.x - q.vx * .14, -q.y + q.vy * .14); c.lineTo(q.x, -q.y); c.stroke(); c.globalAlpha = 1; }
    else if (!calm && fx.length < 500) fx.unshift(q.k === 'drop' ? { x: q.x, y: q.y + 4, vx: 0, vy: 25, g: -30, r: 3, col: '#ffb13d90', t: 0, life: .35, grow: -4 } : { x: q.x, y: q.y, vx: 0, vy: 6, g: 0, r: q.k === 'rock' ? 20 : q.child ? 4 : 5.5, col: q.k === 'rock' || q.k === 'comet' ? '#ff9a3da0' : '#ffffff8c', t: 0, life: .5, grow: 7 });
    proj(c, q.k === 'drill' ? 'mole' : q.k, q.x, -q.y, a, (q.k === 'drop' || q.k === 'rock' ? 1 : 1.25) * (.7 + .3 * q.pw));
    if (q.y > top + 10) { c.fillStyle = '#fff'; c.strokeStyle = '#26222c'; c.lineWidth = 3; const y = -top + 78; c.beginPath(); c.moveTo(q.x, y); c.lineTo(q.x + 10, y + 15); c.lineTo(q.x - 10, y + 15); c.closePath(); c.stroke(); c.fill(); }
  }
  for (let i = fx.length; i--;) {
    const f = fx[i]; f.t += dt; const u = f.t / f.life; if (u >= 1) { fx.splice(i, 1); continue; }
    if (f.ring) { c.globalAlpha = 1 - u; c.fillStyle = f.col; c.beginPath(); c.arc(f.x, -f.y, f.r * (.4 + .6 * Math.sqrt(u)), 0, 7); c.fill(); }
    else if (f.mark) { c.strokeStyle = '#e0442e'; c.lineWidth = 4; c.beginPath(); c.arc(f.x, -f.y, 20 + Math.sin(f.t * 12) * 5, 0, 7); c.stroke(); }
    else if (f.num) { f.y += f.vy * dt; c.globalAlpha = Math.min(1, (1 - u) * 3); c.font = "400 34px 'Russo One',Nunito,sans-serif"; c.textAlign = 'center'; c.lineWidth = 7; c.lineJoin = 'round'; c.strokeStyle = '#26222c'; c.fillStyle = f.plus ? '#7fe0a8' : '#ffd35a'; const m = (f.plus ? '+' : '−') + f.v; c.strokeText(m, f.x, -f.y); c.fillText(m, f.x, -f.y); }
    else if (f.say) { const p = w.pots[f.i]; c.font = '800 22px Nunito,sans-serif'; c.textAlign = 'center'; const m = c.measureText(f.say).width / 2 + 14, x = p.x; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(x - m, -p.y - 138, m * 2, 38, 14); c.moveTo(p.x - 7, -p.y - 101); c.lineTo(p.x + 7, -p.y - 101); c.lineTo(p.x, -p.y - 90); c.fill(); c.fillStyle = '#26222c'; c.fillText(f.say, x, -p.y - 112); }
    else { f.vy -= f.g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.r += f.grow * dt; c.globalAlpha = Math.min(1, (1 - u) * 1.6); c.fillStyle = f.col; c.beginPath(); c.arc(f.x, -f.y, Math.max(.1, f.r), 0, 7); c.fill(); }
    c.globalAlpha = 1;
  }
  if (!G || w.draft || w.over) { MM.w = 0; return; }
  c.setTransform(V.d, 0, 0, V.d, 0, 0); const mw = MM.w = Math.min(420, V.w * V.s * .72), mh = 30, mx = MM.x = (V.w * V.s - mw) / 2, my = MM.y = V.h * V.s - mh - 7, u = mw / W;
  c.fillStyle = '#12232ccc'; c.beginPath(); c.roundRect(mx - 5, my - 4, mw + 10, mh + 8, 9); c.fill(); c.fillStyle = L.topS; c.beginPath(); c.moveTo(mx, my + mh); for (let x = 0; x < W; x += 10) c.lineTo(mx + x * u, my + mh - h[x] * .05); c.lineTo(mx + mw, my + mh); c.fill();
  w.pots.forEach((p, i) => { if (p.hp <= 0) return; c.fillStyle = COL[looks(i).col].b; c.strokeStyle = '#fff'; c.lineWidth = i === w.turn ? 2.5 : 1; c.beginPath(); c.arc(mx + p.x * u, my + mh - p.y * .05 - 5, 5, 0, 7); c.fill(); c.stroke(); });
  for (const q of w.projs) if (q.k !== 'drop') { c.fillStyle = '#fff'; c.beginPath(); c.arc(mx + q.x * u, Math.max(my, my + mh - q.y * .05), 2, 0, 7); c.fill(); }
  c.strokeStyle = '#ffffffc0'; c.lineWidth = 2; c.beginPath(); c.roundRect(mx + Math.max(0, ox) * u, my - 2, Math.min(W, vw) * u, mh + 4, 5); c.stroke();
}
let last = 0, acc = 0, was = false;
function frame(ms) {
  requestAnimationFrame(frame); const dt = Math.min(.1, (ms - last) / 1000 || 0); last = ms; acc = Math.min(acc + dt * (window.dbg?.speed || 1), .2 * (window.dbg?.speed || 1));
  while (acc >= 1 / 60) { acc -= 1 / 60; w.step(); events(); }
  if (G) {
    if (!w.busy() && G.queue.length && !w.over) { const a = G.queue.shift(); w.play(a); w.shotsDone++; G.log.push(a); hud(); }
    if (G.mode === 'bot' && w.draft && w.turn !== 0) { botT += dt; if (botT > .35) { botT = 0; act(botPick(w, G.lvl)); } }
    else if (G.mode === 'bot' && w.turn !== 0 && !w.busy() && !w.over) { botT += dt; if (!G.plan) G.plan = botMove(w, G.lvl); const q = aims[w.turn]; q.a += (G.plan.a - q.a) * Math.min(1, dt * 5); if (botT > 1.1) { const a = G.plan; G.plan = null; botT = 0; act(a); } }
    const f = ready(); if (f !== was) { was = f; hud(); }
  }
  render(dt, ms / 1000);
}

/* ---------- меню ---------- */
const CARDS = ['home', 'setup', 'net', 'room', 'help'];
function page(id) { show('menu', true); CARDS.forEach(k => show(k, k === id)); show('logo', id !== 'help' || innerHeight > 700); show('mCont', !!LS.get('save')); }
function home() { if (G && G.off) G.off(); G = null; w = new World(DEMO, 3); w.shotsDone = 0; h = Float64Array.from(w.h); aims.length = 0; fx.length = 0; ['hud', 'deck', 'draft', 'end', 'pause', 'says'].forEach(i => show(i, false)); $('msg').innerHTML = ''; url(null); size(); page('home'); }
const opts = (el, list, v, cb) => { el.innerHTML = list.map(([k, n]) => `<button class="alt ${k === v ? 'on' : ''}" data-k="${k}" aria-pressed="${k === v}">${n}</button>`).join(''); el.querySelectorAll('button').forEach(b => { b.onclick = () => { cb(+b.dataset.k); opts(el, list, +b.dataset.k, cb); }; }); };
let pick = 1, mode = 'bot', seats = 2; const rnd = () => Math.floor(Math.random() * 4294967296), PL = [[2, '2'], [3, '3'], [4, '4']];
// Редактор танка: ник, цвет, корпус. Нажатие на танк меняет корпус, на кружок — цвет
const crew = LS.get('crew') || [0, 1, 2, 3].map(i => ({ name: '', col: i, hull: i }));
function editor(el, list, save) {
  el.innerHTML = list.map((q, i) => `<div class="ed"><button class="hull" aria-label="Сменить корпус"><canvas width="168" height="136"></canvas></button><div><input maxlength="14" placeholder="${list.length > 1 ? 'Игрок ' + (i + 1) : 'Твой ник'}" aria-label="Ник" autocomplete="off"><div class="dots">${COL.map((k, j) => `<button data-j="${j}" aria-label="${k.n}" style="--c:${k.b}"></button>`).join('')}</div></div></div>`).join('');
  [...el.children].forEach((row, i) => {
    const q = list[i], cx = row.querySelector('canvas').getContext('2d'), inp = row.querySelector('input'), up = () => { cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, 168, 136); cx.setTransform(1.5, 0, 0, 1.5, 84, 122); tank(cx, 0, { x: 0, y: 0, a: 50, hp: 200, t: .5, ...q }); row.querySelectorAll('[data-j]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.j === q.col)); save(); };
    inp.value = q.name; inp.oninput = () => { q.name = inp.value; save(); }; row.querySelector('.hull').onclick = () => { q.hull = (q.hull + 1) % 4; up(); }; row.querySelectorAll('[data-j]').forEach(b => { b.onclick = () => { const o = list.find(x => x !== q && x.col === +b.dataset.j); if (o) o.col = q.col; q.col = +b.dataset.j; o ? editor(el, list, save) : up(); }; }); up();
  });
}
const crewUI = () => editor($('sE'), crew.slice(0, pick), () => LS.set('crew', crew)), meUI = el => editor(el, [me], () => LS.set('me', me));
const local = () => setup(mode === 'bot' ? { mode, seed: rnd(), n: 2, first: rnd() % 2, names: [me.name || 'Ты', ['Рядовой', 'Наводчик', 'Генерал'][pick]], lvl: pick, looks: [me, { col: me.col === 1 ? 0 : 1, hull: 1 + Math.floor(Math.random() * 3) }] } : { mode, seed: rnd(), n: pick, first: rnd() % pick, names: crew.slice(0, pick).map((q, i) => q.name.trim() || 'Игрок ' + (i + 1)), looks: crew.slice(0, pick) });
$('mBot').onclick = () => { mode = 'bot'; pick = 1; $('sT').textContent = 'Насколько меткий бот'; opts($('sO'), [[0, 'Новичок'], [1, 'Меткий'], [2, 'Мастер']], 1, v => { pick = v; }); meUI($('sE')); page('setup'); };
$('mHot').onclick = () => { mode = 'hot'; pick = 2; $('sT').textContent = 'Сколько игроков'; opts($('sO'), PL, 2, v => { pick = v; crewUI(); }); crewUI(); page('setup'); };
$('sGo').onclick = local; $('mHelp').onclick = () => page('help'); $('mCont').onclick = () => { const s = LS.get('save'); if (s) { mode = s.mode; pick = s.mode === 'bot' ? s.lvl : s.n; setup(s); } };
document.querySelectorAll('.back').forEach(b => { b.onclick = () => page('home'); });
opts($('nO'), PL, 2, v => { seats = v; }); $('mNet').onclick = () => { meUI($('nE')); $('err').textContent = ''; page('net'); };
$('bMenu').onclick = () => { $('pSnd').textContent = isOn() ? 'Выключить звук' : 'Включить звук'; show('pause', true); }; $('pGo').onclick = () => show('pause', false); $('pOut').onclick = home; $('eOut').onclick = home; $('pSnd').onclick = () => { $('pSnd').textContent = toggle() ? 'Выключить звук' : 'Включить звук'; };
function finish() {
  hud(); if (G.mode !== 'net') LS.set('save', null); const i = w.winner, me = G.mode === 'bot' ? 0 : G.me, g = G;
  $('eT').textContent = i < 0 ? 'Ничья' : G.mode === 'hot' ? `Победил ${G.names[i]}` : i === me ? 'Победа!' : `Победил ${G.names[i]}`;
  $('eD').textContent = 'Осталось прочности: ' + w.pots.map((p, k) => `${G.names[k]} ${p.hp}`).join(', ') + '.'; $('eAgain').disabled = false; $('eAgain').textContent = 'Ещё партию';
  setTimeout(() => { if (g === G && w.over) { show('deck', false); show('end', true); size(); if (i >= 0) { S.win(); const p = w.pots[i]; spark(p.x, p.y + 60, 50, ['#ffc83d', '#e0442e', '#fff', '#7cc3ea'], 260, { up: 200, life: 1.8, r: 6 }); } } }, 1100);
}
$('eAgain').onclick = async () => { if (G.mode !== 'net') return local(); const g = G; $('eAgain').disabled = true; $('eAgain').textContent = 'Готовлю поле…'; try { await Net.again(g.code, g.v); } catch { if (g === G) { $('eAgain').disabled = false; $('eAgain').textContent = 'Не вышло, ещё раз'; } } };

/* ---------- сеть ---------- */
const ERR = { notfound: 'Комнаты с таким кодом нет.', started: 'В этой комнате уже играют.', full: 'В комнате нет мест.', offline: 'Нет связи с сервером. Проверь интернет.', nocode: 'Не получилось создать комнату, попробуй ещё раз.', nonet: 'Здесь сеть недоступна: страница не может подключиться к серверу. По сети играют на сайте игры.' };
async function enter(fn) {
  const name = { name: me.name.trim() || 'Танкист', col: me.col, hull: me.hull }; $('err').textContent = 'Подключаюсь…'; $('nNew').disabled = $('nJoin').disabled = true;
  try { if (!Net) { try { Net = await import('./net.js'); } catch { throw { code: 'nonet' }; } } const r = await fn(name); $('err').textContent = ''; online(r); }
  catch (e) { console.warn(e); $('err').textContent = ERR[e.code] || 'Не получилось подключиться, попробуй ещё раз.'; } finally { $('nNew').disabled = $('nJoin').disabled = false; }
}
$('nNew').onclick = () => enter(n => Net.create(n, seats)); $('nJoin').onclick = () => { const k = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(k)) { $('err').textContent = 'Код состоит из четырёх латинских букв.'; return; } enter(n => Net.join(k, n)); };
$('code').onkeydown = e => { if (e.key === 'Enter') $('nJoin').click(); };
const url = code => { try { const u = new URL(location.href); code ? u.searchParams.set('room', code) : u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {} };
const link = code => location.origin + location.pathname + '?room=' + code;
function online({ code, uid }) {
  let pres = {}, conn = true, st = null; url(code); page('room'); $('rc').textContent = code; $('rGo').hidden = true;
  let off = null; const leave = () => { off && off(); off = null; }; $('rOut').onclick = () => { leave(); home(); };
  $('rGo').onclick = () => Net.begin(code, st.v).catch(() => {}); $('rShare').textContent = 'Отправить ссылку';
  $('rShare').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Залп', text: 'Играем в «Залп», код ' + code, url: link(code) }); else { await navigator.clipboard.writeText(link(code)); $('rShare').textContent = 'Ссылка скопирована'; } } catch (e) { if (e.name !== 'AbortError') $('rShare').textContent = 'Не вышло, скажи код'; } };
  const inGame = () => G && G.code === code;
  off = Net.watch(code, {
    state(s) {
      st = s; const pl = Object.values(s.players || {}).filter(Boolean), shots = Object.values(s.shots || {});
      if (!s.started) { $('seats').innerHTML = Array.from({ length: s.n }, (_, i) => `<li>${pl[i] ? esc(pl[i].name) : 'Ждём игрока…'}</li>`).join(''); $('rGo').hidden = !(pl[0].id === uid && pl.length > 1); return; }
      if (!inGame() || G.seed !== s.seed || shots.length < G.srv) { // новая партия или вход посреди игры
        setup({ mode: 'net', code, seed: s.seed, n: s.n, first: s.first, names: pl.map(p => String(p.name).slice(0, 30)), ids: pl.map(p => p.id), looks: pl, me: pl.findIndex(p => p.id === uid), shots, off: leave });
        G.v = s.v; G.srv = shots.length; G.on = pres; G.conn = conn; hud(); return;
      }
      G.v = s.v; G.srv = shots.length; if (shots.length > G.applied) { G.queue.push(...shots.slice(G.applied)); G.applied = shots.length; } hud();
    },
    presence(p) { pres = p; if (inGame()) { G.on = p; hud(); } }, conn(on) { conn = on; if (inGame()) { G.conn = on; hud(); } },
    react(r) { if (inGame()) { const i = G.ids.indexOf(r.by); if (i >= 0 && SAY[r.e]) { fx.push({ say: SAY[r.e], i, t: 0, life: 3 }); S.pop(); } } },
  });
}
$('says').innerHTML = SAY.map((s, i) => `<button data-i="${i}">${s}</button>`).join(''); $('says').onclick = e => { if (e.target.dataset.i) { Net.react(G.code, +e.target.dataset.i).catch(() => {}); show('says', false); } }; $('bSay').onclick = () => show('says', $('says').hidden);

w.shotsDone = 0; size(); page('home'); requestAnimationFrame(frame);
const inv = new URLSearchParams(location.search).get('room'); if (inv && /^[A-Z]{4}$/i.test(inv)) { page('net'); meUI($('nE')); $('code').value = inv.toUpperCase(); if (me.name) $('nJoin').click(); }
if (new URLSearchParams(location.search).has('dbg')) window.dbg = { botPick, get w() { return w; }, get G() { return G; }, aims, botMove };
