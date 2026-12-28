import { World, WEAPONS, rng, W, H, HP, BAG, FUEL, VMAX, MAPS, dir, botMove, botPick } from './sim.js';
import { TYPES } from './weapons.js';
import { Scene, COL, HULLS, BIOMES, drawTank, icon } from './scene.js';
import { S, quiet, wake, toggle, isOn } from './snd.js';
const $ = id => document.getElementById(id), show = (id, v) => { $(id).hidden = !v; }, cl = (v, a, b) => v < a ? a : v > b ? b : v, esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LS = { get(k) { try { return JSON.parse(localStorage['zalp3_' + k] || 'null'); } catch { return null; } }, set(k, v) { try { localStorage['zalp3_' + k] = JSON.stringify(v); } catch {} } };
const SAY = ['Есть попадание!', 'Мимо!', 'Отличный выстрел', 'Сейчас отвечу', 'Ой-ой', 'Спасибо за бой'];
const me = Object.assign({ name: '', col: 0, hull: 0 }, LS.get('me')), crew = LS.get('crew') || [0, 1, 2, 3].map(i => ({ name: '', col: i, hull: i }));

/* ---------- экран: всегда горизонтальный ---------- */
const A = { w: 844, h: 390, rot: false, d: 1 }, app = $('app'), cv = $('cv'), c = cv.getContext('2d');
function size() {
  const iw = innerWidth, ih = innerHeight; if (!(document.activeElement && document.activeElement.tagName === 'INPUT')) A.rot = ih > iw; // клавиатура не должна переворачивать экран
  A.w = A.rot ? ih : iw; A.h = A.rot ? iw : ih; app.className = A.rot ? 'rot' : ''; app.style.width = A.w + 'px'; app.style.height = A.h + 'px'; document.documentElement.style.fontSize = cl(Math.min(A.h / 24.4, A.w / 46), 10.5, 24) + 'px';
  A.d = Math.min(devicePixelRatio || 1, A.w > 1100 ? 1.5 : 2, A.cap || 9); cv.width = Math.round(A.w * A.d); cv.height = Math.round(A.h * A.d); A.bar = parseFloat(document.documentElement.style.fontSize) * 5;
}
addEventListener('resize', size); const pt = e => A.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];

/* ---------- партия ---------- */
let w, G = null, Net = null, sel = -1, slot = -1, moves = [], seg = 0, going = 0, botT = 0, was = null; const aims = [], sc = new Scene(), cam = { x: W / 2, y: 330, s: .4, hold: 0, man: false, t: -1 };
const looks = i => G ? G.looks[i] : { col: [0, 1, 2][i], hull: i };
const mine = () => G && !w.over && (G.mode === 'hot' || (G.mode === 'bot' ? w.turn === 0 : w.turn === G.me && G.applied === w.done && G.conn));
const ready = () => mine() && !w.busy() && !G.queue.length && !G.sent, free = () => ready() && !w.draft && !going, own = () => G.mode === 'hot' ? w.turn : G.mode === 'bot' ? 0 : G.me;
const unique = l => { const u = []; return l.map(q => { let col = cl(q.col | 0, 0, 7); while (u.includes(col)) col = (col + 1) % 8; u.push(col); return { col, hull: cl(q.hull | 0, 0, 3) }; }); };
function aimInit() { aims.length = 0; w.tanks.forEach((t, i) => { const f = foe(i); aims[i] = { a: f && f.x < t.x ? 130 : 50, p: 60, w: -1, ghost: null }; }); }
const foe = i => w.tanks.reduce((a, t, j) => j !== i && t.hp > 0 && (!a || Math.abs(t.x - w.tanks[i].x) < Math.abs(a.x - w.tanks[i].x)) ? t : a, null);
function setup(g) { quiet(false); slow = stop = 0; // { mode, seed, n, first, map, draft, names, looks, lvl, shots }
  show('load', true); ['menu', 'end', 'pause', 'says', 'ars', 'toast'].forEach(i => show(i, false));
  g.looks = unique(g.looks); G = Object.assign({ queue: [], log: [], sent: false, conn: true, on: {}, srv: 0 }, g); const mineG = G;
  w = new World(g.seed, g.n, g.first || 0, { map: g.map, draft: g.draft }); for (const a of g.shots || []) { w.play(a); w.finish(); G.log.push(a); } G.applied = w.done = G.log.length; w.ev.length = 0; aimInit(); moves = []; going = 0; slot = -1; cam.t = -1; cam.man = false;
  if (mineG !== G) return; sc.load(w); show('top', true); show('bSay', g.mode === 'net'); show('load', false); hud(); if (w.over) finish(); else if (!w.draft) { S.turn(); herald(); }
}
function act(a) { const { m, ...r } = a; aims[w.turn].rec = !w.draft; w.play(r); w.done++; G.log.push(a); G.applied++; moves = []; cam.man = false; if (G.mode === 'net') send(a); else LS.set('save', { mode: G.mode, seed: G.seed, n: G.n, first: G.first, map: G.map, draft: G.draft, names: G.names, looks: G.looks, lvl: G.lvl, shots: G.log }); hud(); }
async function send(a) { const g = G, k = g.log.length - 1; g.sent = true; for (let t = 0; g === G; t++) { try { if (await Net.shoot(g.code, g.v, k, a) || g.srv > k) break; } catch (e) { console.warn(e); } g.warn = 'Отправляю ход…'; hud(); await new Promise(r => setTimeout(r, Math.min(5000, 500 * (t + 1)))); } g.sent = false; g.warn = ''; if (g === G) hud(); }

/* ---------- панели ---------- */
let banT; const ban = s => { const b = $('ban'); b.textContent = s; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(banT); banT = setTimeout(() => { b.hidden = true; }, 1500); };
const herald = () => { if (!G || w.draft || w.over) return; const c = COL[looks(w.turn).col][0]; $('ban').style.setProperty('--c', c); ban(G.mode !== 'hot' && w.turn === own() ? 'Твой ход' : 'Ходит ' + G.names[w.turn]); };
let toastT; const toast = s => { $('toast').textContent = s; show('toast', true); clearTimeout(toastT); toastT = setTimeout(() => show('toast', false), 2600); };
function hud() {
  if (!G) return; $('ppl').innerHTML = w.tanks.map((t, i) => `<div class="pl ${i === w.turn && !w.over ? 'on' : ''} ${G.mode === 'net' && i !== G.me && !G.on[G.ids[i]] ? 'off' : ''}" style="--c:${COL[looks(i).col][0]}"><div><span>${esc(G.names[i])}</span><b>${t.hp}${t.sh ? '+' + t.sh : ''}</b></div><i><b style="width:${t.hp / HP * 100}%"></b></i></div>`).join('');
  const away = G.mode === 'net' && !w.over && w.turn !== G.me && !G.on[G.ids[w.turn]]; if (!away) G.awayT = 0; else if (!G.awayT) { G.awayT = Date.now(); setTimeout(hud, 30500); }
  const v = w.wind, ar = v ? `<svg width="${20 + Math.abs(v) * 4}" height="14" viewBox="0 0 ${20 + Math.abs(v) * 4} 14" style="transform:scaleX(${v > 0 ? 1 : -1})"><path d="M0 5h${8 + Math.abs(v) * 4}V0l12 7-12 7V9H0z" fill="${Math.abs(v) > 8 ? '#ff7a5a' : '#8fd4ff'}"/></svg> ${Math.abs(v).toFixed(1).replace('.', ',')} м/с` : 'штиль';
  const line = !G.conn ? 'Нет связи, переподключаюсь' : G.warn || (away ? `${G.names[w.turn]} не в сети` : ''); show('wind', !w.over);
  $('wind').innerHTML = (w.draft ? '' : `<div>Ветер ${ar}</div>`) + (line ? `<div>${esc(line)}</div>` : '') + (away && Date.now() - G.awayT > 3e4 && !w.busy() && G.conn ? '<button id="skip">Пропустить его ход</button>' : ''); if ($('skip')) $('skip').onclick = () => { if (!w.busy() && !G.sent && G.applied === w.done) act({ skip: 1 }); };
  show('draft', w.draft && !w.over); show('bar', !w.draft && !w.over); w.draft ? table() : bar();
}
function tiles(el, ids, on, cb, k) { el.style.setProperty('--k', k); el.style.setProperty('--gh', Math.floor((A.h - parseFloat(document.documentElement.style.fontSize) * 9.6) / Math.ceil(ids.length / k) - 6) + 'px'); el.innerHTML = ids.map((v, i) => `<button data-i="${i}" style="--c:${v >= 0 ? TYPES[WEAPONS[v].t][1] : '#0000'};${v >= 0 ? '' : 'visibility:hidden'}"><canvas></canvas>${v >= 0 ? WEAPONS[v].n : ''}</button>`).join(''); [...el.children].forEach((b, i) => { if (ids[i] >= 0) icon(b.firstChild, WEAPONS[ids[i]]); b.className = i === on ? 'sel' : ''; b.onclick = () => cb(i); }); }
const about = v => { const q = WEAPONS[v], s = q.s, m = s.sky ? s.kid : s; return `${TYPES[q.t][0]}. ${q.d}.` + (s.beam ? ` Урон ${s.beam[1]}.` : m.d ? ` Урон ${m.d}${s.sky ? ' × ' + s.sky[0] : ''}, радиус ${(m.r / 10).toFixed(1).replace('.', ',')} м.` : ''); };
function table() {
  const ok = ready(), my = own(); if (!(w.pool[slot] >= 0)) slot = -1; $('dT').textContent = ok ? (G.mode === 'hot' ? G.names[w.turn] + ', выбирай орудие' : 'Выбирай орудие') : 'Выбирает ' + G.names[w.turn]; $('dN').textContent = `${w.tanks[my].bag.length} из ${BAG}`;
  const key = w.seed + ':' + A.h, el = $('dG'); if (el.dataset.k !== key) { el.dataset.k = key; tiles(el, w.pool, slot, i => { if (!ready()) return; if (slot === i) take(i); else { slot = i; S.tick(); table(); } }, 10); }
  [...el.children].forEach((b, i) => { b.className = i === slot ? 'sel' : ''; if (w.pool[i] < 0) b.style.visibility = 'hidden'; }); $('dD').textContent = slot >= 0 ? about(w.pool[slot]) : 'Нажми на орудие, чтобы узнать, что оно делает. Цвет полоски показывает тип.'; $('dGo').disabled = !ok || slot < 0; $('dA').disabled = !ok;
}
const take = i => { if (ready() && w.draft) { S.pick(); slot = -1; act({ d: i }); } };
function bar() {
  const i = own(), t = w.tanks[i], q = aims[i], ok = free() || !!going; $('bar').classList.toggle('wait', !ok); if (!t.bag.includes(q.w)) q.w = t.bag[0] ?? -1; sel = q.w;
  if (sel >= 0 && $('wp').dataset.k !== sel + '') { $('wp').dataset.k = sel; icon($('wp').firstChild, WEAPONS[sel]); $('wn').textContent = WEAPONS[sel].n; $('wt').textContent = TYPES[WEAPONS[sel].t][0]; $('wp').style.setProperty('--c', TYPES[WEAPONS[sel].t][1]); }
  $('vp').style.setProperty('--v', q.p + '%'); const e = q.a > 90 ? 180 - q.a : q.a; $('oa').textContent = e.toFixed(1).replace('.', ',') + '°'; $('op').textContent = q.p.toFixed(1).replace('.', ',') + '%'; $('ov').textContent = `сила ${Math.round(q.p / 1000 * VMAX * (sel >= 0 ? WEAPONS[sel].s.v ?? 1 : 1))} м/с`; $('fu').textContent = t.fuel;
}
function arsenal() { const i = own(), b = w.tanks[i].bag; let on = b.indexOf(aims[i].w); const draw = () => { tiles($('aG'), b, on, k => { if (k === on) return done(); on = k; S.tick(); draw(); }, 5); $('aD').textContent = about(b[on]); }, done = () => { aims[i].w = b[on]; show('ars', false); S.pick(); bar(); }; $('aGo').onclick = done; $('aX').onclick = () => show('ars', false); draw(); show('ars', true); }
$('wp').onclick = () => { if (free()) arsenal(); };
const aim = (a, p) => { if (!free()) return; const q = aims[w.turn], r = v => Math.round(v * 2) / 2; q.a = r(cl(a, -30, 210)); q.p = r(cl(p, 3, 100)); bar(); };
document.querySelectorAll('[data-d]').forEach(b => { let t, n; const f = () => { const q = aims[w.turn], [k, s] = b.dataset.d, d = (s === '+' ? 1 : -1) * (++n > 14 ? 1.5 : .5); k === 'a' ? aim(q.a + d, q.p) : aim(q.a, q.p + d); S.tick(); }; b.onpointerdown = () => { if (!free()) return; n = 0; f(); t = setTimeout(function r() { f(); t = setTimeout(r, 55); }, 330); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, () => clearTimeout(t))); b.onclick = e => { if (!e.detail && free()) { n = 0; f(); } }; });
for (const [id, k] of [['va', 'a'], ['vp', 'p']]) { let x0 = null, v0; $(id).onpointerdown = e => { if (!free()) return; $(id).setPointerCapture(e.pointerId); x0 = pt(e)[0]; v0 = aims[w.turn][k]; }; $(id).onpointermove = e => { if (x0 === null) return; const d = (pt(e)[0] - x0) * .2; k === 'a' ? aim(v0 - d, aims[w.turn].p) : aim(aims[w.turn].a, v0 + d); }; $(id).onpointerup = $(id).onpointercancel = () => { x0 = null; }; }
const fire = () => { if (!free() || sel < 0) return; const q = aims[w.turn]; q.ghost = null; act({ w: sel, a: q.a, p: q.p, m: moves }); };
const goOn = d => { if (free() && w.canGo()) { going = d; seg = 0; w.goStart(); cam.man = false; } }, goOff = () => { if (going) { w.drive = 0; if (seg) moves.push(going * seg); going = 0; hud(); } };
$('fire').onclick = fire; for (const [id, d] of [['gl', -1], ['gr', 1]]) { $(id).onpointerdown = () => goOn(d); ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => $(id).addEventListener(k, goOff)); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || !G || !$('pause').hidden || !$('ars').hidden || w.draft) return; const q = aims[w.turn], s = e.shiftKey ? 3 : .5, f = { ArrowLeft: () => aim(q.a + s, q.p), ArrowRight: () => aim(q.a - s, q.p), ArrowUp: () => aim(q.a, q.p + s), ArrowDown: () => aim(q.a, q.p - s), a: () => going || goOn(-1), d: () => going || goOn(1), ' ': () => e.repeat || fire(), Tab: () => free() && arsenal() }[e.key]; if (f) { e.preventDefault(); wake(); f(); } }); addEventListener('keyup', e => { if (e.key === 'a' || e.key === 'd') goOff(); });
addEventListener('pointerdown', wake); addEventListener('contextmenu', e => e.preventDefault());

/* ---------- палец на поле ---------- */
const V = { x: 0, y: 0, s: 1, w: 1, h: 1 }, ptr = new Map(); let mode = '', pin = 0;
const wx = x => x / cam.s + cam.l, wy = y => cam.tp - y / cam.s;
const pull = ([x, y]) => { const [px, py] = w.pivot(w.turn), sx = (px - cam.l) * cam.s, sy = (cam.tp - py) * cam.s, dx = x - sx, dy = sy - y, d = Math.sqrt(dx * dx + dy * dy); if (d < 16) return; let a = Math.atan2(dy, dx) * 57.29578; if (a < -90) a += 360; aim(a, (d - 14) / Math.min(240, A.w * .27) * 100); };
cv.onpointerdown = e => { show('says', false); if (!G || w.draft) return; const p = pt(e); try { cv.setPointerCapture(e.pointerId); } catch {} ptr.set(e.pointerId, p); if (ptr.size === 2) { const [a, b] = [...ptr.values()]; mode = 'pinch'; pin = Math.hypot(a[0] - b[0], a[1] - b[1]) / cam.s; return; } if (free()) { const [px, py] = w.pivot(w.turn); if (Math.hypot(p[0] - (px - cam.l) * cam.s, p[1] - (cam.tp - py) * cam.s) < 85) { mode = 'aim'; pull(p); return; } } mode = 'pan'; };
cv.onpointermove = e => { const o = ptr.get(e.pointerId); if (!o) return; const p = pt(e); ptr.set(e.pointerId, p); if (mode === 'aim') pull(p); else if (mode === 'pan') { cam.man = true; cam.x -= (p[0] - o[0]) / cam.s; cam.y += (p[1] - o[1]) / cam.s; } else if (mode === 'pinch' && ptr.size === 2) { const [a, b] = [...ptr.values()]; cam.man = true; cam.s = Math.hypot(a[0] - b[0], a[1] - b[1]) / pin; } };
cv.onpointerup = cv.onpointercancel = e => { ptr.delete(e.pointerId); mode = ptr.size === 1 && mode === 'pinch' ? 'pan' : ptr.size ? mode : ''; };
cv.onwheel = e => { if (G) { cam.man = true; cam.s *= Math.exp(-e.deltaY * .0012); } };

/* ---------- камера ---------- */
function camera(dt, t) {
  const smin = A.w / W, smax = Math.max(1.5, smin * 2), box = (x0, x1, y0, y1, k = 5) => { const s = cl(Math.min(A.w / (x1 - x0), (A.h - A.bar) / (y1 - y0)), smin, A.h / 470), e = 1 - Math.exp(-dt * k); cam.s += (s - cam.s) * e; cam.x += ((x0 + x1) / 2 - cam.x) * e; cam.y += ((y0 + y1) / 2 - A.bar / 2 / cam.s - cam.y) * e; };
  if (!G) { const e = 1 - Math.exp(-dt * 1.4), q = w.projs[0], m = w.tanks[w.turn], z = Math.max(smin, A.h / 620); cam.s += (z - cam.s) * e; cam.x += ((q ? q.x : m.x) + A.w * .2 / z - cam.x) * e; cam.y += ((q ? Math.max(q.y, m.y) * .5 + m.y * .5 : m.y) + 40 - cam.y) * e; }
  else {
    const q = w.projs.filter(p => p.age > 3), live = w.firing && (q.length || w.chunks.length || w.emit.length); if (live || w.grains.length > 5) cam.hold = .8; else cam.hold -= dt;
    if (cam.t !== w.turn) { cam.t = w.turn; cam.man = false; }
    if (!cam.man) {
      if (q.length) { let a = 1e9, b = -1e9, d = 1e9, f = -1e9; for (const p of q.slice(0, 24)) { a = Math.min(a, p.x + Math.min(0, p.vx * .5)); b = Math.max(b, p.x + Math.max(0, p.vx * .5)); d = Math.min(d, p.y + Math.min(0, p.vy * .5)); f = Math.max(f, p.y); } box(a - 330, b + 330, Math.max(0, d - 170), f + 190, 6); }
      else if (cam.hold > 0) { /* смотрим на место взрыва */ }
      else { const m = w.tanks[w.over && w.winner >= 0 ? w.winner : w.turn], f = w.over ? null : foe(w.turn), x0 = f ? Math.min(m.x, f.x) : m.x - 260, x1 = f ? Math.max(m.x, f.x) : m.x + 260, y0 = f ? Math.min(m.y, f.y) : m.y, y1 = f ? Math.max(m.y, f.y) : m.y; box(x0 - 130, x1 + 130, Math.max(0, y0 - 90), y1 + 330, 3); }
    }
  }
  cam.s = cl(cam.s, smin, smax); const vw = A.w / cam.s, vh = A.h / cam.s; cam.x = cl(cam.x, vw / 2, W - vw / 2); cam.y = Math.max(cam.y, vh / 2 - (G ? A.bar / cam.s : 0)); cam.l = cam.x - vw / 2; cam.tp = cam.y + vh / 2; V.x = cam.l; V.y = cam.tp; V.s = cam.s * A.d; V.w = cv.width; V.h = cv.height;
}
function overlay(c) { // прицел, след прошлого выстрела, имена, фразы
  if (!G) return; const u = 1 / cam.s; c.textAlign = 'center'; c.lineJoin = 'round';
  w.tanks.forEach((t, i) => { if (t.hp <= 0) return; const y = -t.y + 17 * u, n = G.names[i]; c.font = `800 ${14 * u}px 'Sofia Sans Condensed',sans-serif`; c.lineWidth = 3.5 * u; c.strokeStyle = '#0b0f14cc'; c.fillStyle = i === w.turn && !w.over ? '#fff' : '#d5dde4'; c.strokeText(n, t.x, y); c.fillText(n, t.x, y); c.fillStyle = '#0b0f14cc'; c.fillRect(t.x - 25 * u, y + 4 * u, 50 * u, 5 * u); c.fillStyle = COL[looks(i).col][0]; c.fillRect(t.x - 24 * u, y + 5 * u, 48 * u * t.hp / HP, 3 * u); });
  if (free() && sel >= 0) {
    const i = w.turn, q = aims[i], s = WEAPONS[sel].s, [px, py] = w.pivot(i), [dx, dy] = dir(q.a), R = 92 * u;
    if (q.ghost) { c.strokeStyle = '#ffffff70'; c.lineWidth = 2 * u; c.setLineDash([7 * u, 7 * u]); c.beginPath(); for (const [x, y] of q.ghost) c.lineTo(x, -y); c.stroke(); c.setLineDash([]); const e = q.ghost[q.ghost.length - 1]; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(e[0] - 6 * u, -e[1] - 6 * u); c.lineTo(e[0] + 6 * u, -e[1] + 6 * u); c.moveTo(e[0] + 6 * u, -e[1] - 6 * u); c.lineTo(e[0] - 6 * u, -e[1] + 6 * u); c.stroke(); }
    if (!s.self) {
      c.strokeStyle = '#0b0f1490'; c.lineWidth = 13 * u; c.beginPath(); c.arc(px, -py, R, Math.PI * 1.17, -Math.PI * .17 + Math.PI * 2); c.stroke(); // транспортир
      for (let a = -30; a <= 210; a += 5) { const [x, y] = dir(a), big = a % 30 === 0, r0 = R - (big ? 6 : 3) * u, r1 = R + (big ? 6 : 3) * u; c.strokeStyle = big ? '#fff' : '#ffffff80'; c.lineWidth = (big ? 1.8 : 1) * u; c.beginPath(); c.moveTo(px + x * r0, -py - y * r0); c.lineTo(px + x * r1, -py - y * r1); c.stroke(); }
      const L = R * (.2 + q.p / 100 * 1.35), g = c.createLinearGradient(px, -py, px + dx * R * 1.55, -py - dy * R * 1.55); g.addColorStop(0, '#ffe08a'); g.addColorStop(.6, '#ff9d2e'); g.addColorStop(1, '#ff3a1f'); c.lineCap = 'round'; c.strokeStyle = '#0b0f14b0'; c.lineWidth = 9 * u; c.beginPath(); c.moveTo(px + dx * 62, -py - dy * 62); c.lineTo(px + dx * (L + 62), -py - dy * (L + 62)); c.stroke(); c.strokeStyle = g; c.lineWidth = 5.5 * u; c.stroke();
      const hx = px + dx * (L + 62), hy = -py - dy * (L + 62); c.fillStyle = '#ff5a2d'; c.beginPath(); c.moveTo(hx + dx * 13 * u, hy - dy * 13 * u); c.lineTo(hx + dy * 9 * u, hy + dx * 9 * u); c.lineTo(hx - dy * 9 * u, hy - dx * 9 * u); c.fill(); c.lineCap = 'butt';
      if (s.beam) { c.strokeStyle = s.c + 'a0'; c.lineWidth = 1.6 * u; c.setLineDash([5 * u, 6 * u]); c.beginPath(); c.moveTo(hx, hy); c.lineTo(px + dx * 900, -py - dy * 900); c.stroke(); c.setLineDash([]); } else w.trace(i, q.a, q.p, s, 34).pts.forEach(([x, y], k) => { if (k % 2 || k < 3) return; c.globalAlpha = 1 - k / 40; c.fillStyle = '#fff'; c.strokeStyle = '#0b0f14a0'; c.lineWidth = u; c.beginPath(); c.arc(x, -y, (3.4 - k * .04) * u, 0, 7); c.fill(); c.stroke(); }); c.globalAlpha = 1;
      if (mode === 'aim') { const tx = `${(q.a > 90 ? 180 - q.a : q.a).toFixed(1).replace('.', ',')}°   ${q.p.toFixed(0)}%`; c.font = `900 ${23 * u}px 'Sofia Sans Condensed',sans-serif`; c.lineWidth = 5 * u; c.strokeStyle = '#0b0f14e0'; c.fillStyle = '#fff'; const y = -py + 40 * u + 33; c.strokeText(tx, px, y + 26 * u); c.fillText(tx, px, y + 26 * u); }
    }
  }
  for (const f of sc.fx) if (f.k === 'say') { const t = w.tanks[f.i]; c.font = `800 ${16 * u}px 'Sofia Sans Condensed',sans-serif`; const m = c.measureText(f.s).width / 2 + 10 * u, y = -t.y - 108; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(t.x - m, y - 26 * u, m * 2, 26 * u, 6 * u); c.moveTo(t.x - 6 * u, y - u); c.lineTo(t.x + 6 * u, y - u); c.lineTo(t.x, y + 8 * u); c.fill(); c.fillStyle = '#10161d'; c.fillText(f.s, t.x, y - 8 * u); }
}

/* ---------- события ядра → картинка и звук ---------- */
let rec = null;
function events() {
  for (const e of w.ev.splice(0)) switch (e.t) {
    case 'fire': { sc.vis[e.i].kick = 1; S[e.s.beam ? 'beam' : 'fire'](e.s.r || 40); const [x, y] = w.muzzle(e.i, e.a), [dx, dy] = dir(e.a); sc.light(x, y, 210, '#ffc26a', .18); for (let k = 0; k < 9; k++) { const v = 60 + Math.random() * 260; sc.add({ k: 'glow', c: k % 2 ? '#ffb02e' : '#ff6a1f', x, y, vx: dx * v, vy: dy * v, drag: 7, r: 15 - k * .8, life: .22 }); sc.add({ k: 'puff', c: '#b8b2aa', x, y, vx: dx * v * .8 + (Math.random() - .5) * 40, vy: dy * v * .8 + (Math.random() - .5) * 40, drag: 4, r: 7, dr: 22, life: .9, a: .5, v: k % 3, rot: k }); } if (e.i === w.turn && G && aims[e.i].rec) { rec = { i: e.i, q: w.projs[w.projs.length - 1], p: [[x, y]] }; aims[e.i].rec = false; } break; }
    case 'boom': S.boom(e.r); sc.blast(e.x, e.y, e.r, e.s); break; case 'split': S.split(); sc.spray(10, e.x, e.y, 110, { k: 'spark', c: '#ffd257', r: 1.6, life: .4 }); break; case 'knock': S.knock(); sc.spray(5, e.x, e.y, 60, { k: 'clod', c: sc.B.soil[0], r: 1.8, life: .6, g: 280 }, 70); break;
    case 'hurt': { const t = w.tanks[e.i], o = sc.fx.find(f => f.k === 'num' && f.i === e.i && f.t < .5); S.hurt(); if (o) { o.n += e.d; o.s = '−' + o.n; o.t = Math.min(o.t, .1); o.r = Math.min(46, 27 + o.n / 5); } else sc.add({ k: 'num', i: e.i, n: e.d, s: '−' + e.d, x: t.x, y: t.y + 88, vy: 38, drag: 1, r: 27 + Math.min(18, e.d / 5), life: 1.7, c: '#ffd257' }); sc.spray(7, t.x, t.y + 24, 200, { k: 'spark', c: '#ffd9a0', r: 1.8, life: .4, g: 200 }); if (e.d >= 40) stop = .06; if (e.dead) { slow = 1.1; sc.flash = Math.max(sc.flash, .5); setTimeout(() => { sc.blast(t.x, t.y + 26, 105, { c: '#ff8a3c' }); S.boom(120); }, 260); } if (G) hud(); break; }
    case 'heal': { const t = w.tanks[e.i]; S.heal(); sc.add({ k: 'num', i: -1, s: '+' + e.d, x: t.x, y: t.y + 88, vy: 38, drag: 1, r: 30, life: 1.7, c: '#7ff0a8' }); sc.spray(16, t.x, t.y + 20, 90, { k: 'glow', c: '#4cf08b', r: 8, life: .8, g: -60 }); hud(); break; }
    case 'shield': S.heal(); sc.light(w.tanks[e.i].x, w.tanks[e.i].y + 20, 200, '#5fb8ff', .6); hud(); break; case 'block': { const t = w.tanks[e.i]; S.knock(); sc.add({ k: 'num', i: -1, s: 'щит', x: t.x, y: t.y + 66, vy: 30, r: 22, life: 1, c: '#8fd4ff' }); hud(); break; }
    case 'chunk': sc.sprite(e.c); break; case 'thud': S.thud(e.m); sc.spr.delete(e.c); sc.shake = Math.max(sc.shake, Math.min(16, e.m / 900)); sc.spray(Math.min(26, 6 + e.w / 9), e.x, e.y + 5, e.w * .8 + 50, { k: 'puff', c: sc.B.soil[0], r: 14, dr: 22, life: 1.2, a: .6, drag: 2 }, 30); break;
    case 'land': { const t = w.tanks[e.i]; S.thud(0); sc.spray(10, t.x, t.y + 4, 90, { k: 'puff', c: sc.B.soil[0], r: 9, dr: 18, life: .8, a: .6, drag: 2 }); break; }
    case 'quake': S.thud(1); S.boom(120); sc.shake = 24; for (let x = e.x - e.r; x < e.x + e.r; x += 26) if (x > 0 && x < W) sc.spray(3, x, w.top(x), 60, { k: 'clod', c: sc.B.soil[0], r: 3, life: 1, g: 320 }, 210); break;
    case 'beam': sc.add({ k: 'beam', x: e.x, y: e.y, x2: e.x2, y2: e.y2, r: e.w, c: e.c, life: .55 }); sc.light(e.x2, e.y2, 260, e.c, .5); sc.spray(16, e.x2, e.y2, 230, { k: 'spark', c: e.c, r: 1.8, life: .6, g: 200 }); break;
    case 'orbit': S.beam(); S.boom(90); sc.shake = 15; sc.add({ k: 'beam', x: e.x, y: 1700, x2: e.x, y2: e.y, r: e.w * .8, c: '#5fd4ff', life: .9 }); sc.light(e.x, e.y + 260, 420, '#5fd4ff', .8); sc.spray(30, e.x, e.y + 262, 260, { k: 'spark', c: '#bff0ff', r: 2, life: .9, g: 220 }, 160); break;
    case 'zap': S.zap(); sc.add({ k: 'zap', x: e.x, y: e.y, x2: e.x2, y2: e.y2, c: '#5fd4ff', life: .5 }); sc.light(e.x2, e.y2, 200, '#8fe3ff', .4); break; case 'warp': S.warp(); sc.light(e.x, e.y, 240, '#a86bff', .6); sc.add({ k: 'ring', x: e.x, y: e.y, r: 8, dr: 190, life: .45, c: '#c99bff' }); sc.spray(20, e.x, e.y, 170, { k: 'glow', c: '#a86bff', r: 9, life: .6, drag: 2 }); break;
    case 'mark': S.tick(); sc.add({ k: 'mark', x: e.x, y: e.y + 2, life: 1.5 }); break; case 'turn': rec = null; dT = 0; if (G) { if (mine()) S.turn(); hud(); herald(); } break; case 'over': if (G) finish(); break;
  }
  if (rec && rec.q) { if (w.projs.includes(rec.q) && !(rec.q.dl > 0) && !rec.q.b) rec.p.push([rec.q.x, rec.q.y]); else { rec.p.push([rec.q.x, rec.q.y]); aims[rec.i].ghost = rec.p; rec = null; } }
}
let last = 0, acc = 0, slow = 0, stop = 0, ft = 16, fn = 0; const DBG = new URLSearchParams(location.search).has('dbg');
function frame(ms) {
  requestAnimationFrame(frame); if (!w || !sc.w) return; const dt = Math.min(.1, (ms - last) / 1000 || 0), fast = window.dbg?.speed || 1, sp = fast > 1 ? fast : stop > 0 ? .02 : slow > 0 ? .32 : 1; last = ms; stop -= dt; slow -= dt;
  if (!DBG && dt < .1) { ft += (dt * 1000 - ft) * .04; if (++fn > 150 && ft > 26 && A.d > 1) { A.d = Math.max(1, A.d - .35); A.cap = A.d; fn = 0; ft = 16; size(); } } acc = Math.min(acc + dt * sp, .1 * sp);
  while (acc >= 1 / 60) { acc -= 1 / 60; if (going) { const t = w.tanks[w.turn]; if (t.fuel > 0) { w.drive = going; t.fuel--; seg++; if (seg % 6 === 0) S.drive(); $('fu').textContent = t.fuel; } else goOff(); } w.step(); events(); }
  if (G) {
    if (!w.busy() && G.queue.length && !w.over) { const a = G.queue.shift(); cam.man = false; w.play(a); w.done++; G.log.push(a); hud(); }
    if (G.mode === 'bot' && w.turn !== 0 && !w.busy() && !w.over) { botT += dt * sp; if (w.draft) { if (botT > .3) { botT = 0; act(botPick(w, G.lvl)); } } else { if (!G.plan && botT > .5) { G.plan = botMove(w, G.lvl); } if (G.plan) { const q = aims[w.turn]; q.a += (G.plan.a - q.a) * Math.min(1, dt * sp * 5); if (botT > 1.7) { const a = G.plan; G.plan = null; botT = 0; aims[w.turn].a = a.a; act(a); } } } }
    if (w.aim && w.busy() && aims[w.aim.i]) aims[w.aim.i].a = w.aim.a;
    const f = ready(); if (f !== was) { was = f; hud(); }
  }
  if (!G) demo(dt);
  sc.sync(); sc.tick(dt * Math.min(sp, 2)); camera(dt * Math.min(sp, 3), ms / 1000); sc.draw(c, V, w.tanks.map((t, i) => ({ ...looks(i), a: aims[i].a })), ms / 1000, overlay);
}

/* ---------- меню ---------- */
const PG = ['home', 'setup', 'net', 'room', 'help'], page = id => { show('menu', true); PG.forEach(k => show(k, k === id)); show('brand', id === 'home'); show('mCont', !!LS.get('save')); };
let dT = 0, dPlan = null;
function stage() { let z; do { z = Math.floor(Math.random() * 1e9); const q = rng(z); q(); dPlan = Math.floor(q() * 6); } while (![0, 1, 4].includes(dPlan)); dPlan = null; dT = 0; w = new World(z, 3, 0, { map: [0, 3, 4, 5][z % 4] }); w.done = 0; w.ev.length = 0; aimInit(); sc.load(w); cam.x = W / 2; }
function demo(dt) { // за меню сами воюют боты
  dT += dt; if (w.over) { if (dT > 5) stage(); return; } if (w.busy()) { dT = 0; if (w.aim && aims[w.aim.i]) aims[w.aim.i].a = w.aim.a; return; }
  if (!dPlan) { if (dT > .7) dPlan = botMove(w, 1); return; } const q = aims[w.turn]; q.a += (dPlan.a - q.a) * Math.min(1, dt * 4); if (dT > 2) { q.a = dPlan.a; const p = dPlan; dPlan = null; dT = 0; w.play(p); }
}
function home() { if (G && G.off) G.off(); G = null; quiet(true); ['top', 'bar', 'draft', 'end', 'pause', 'says', 'ars', 'wind', 'toast', 'ban'].forEach(i => show(i, false)); url(null); stage(); size(); page('home'); show('load', false); }
const opts = (el, list, v, cb) => { el.innerHTML = list.map(([k, n]) => `<button data-k="${k}" class="${k === v ? 'on' : ''}" aria-pressed="${k === v}">${n}</button>`).join(''); [...el.children].forEach(b => { b.onclick = () => { S.tick(); cb(+b.dataset.k); }; }); };
function editor(el, list, save) {
  const sm = list.length > 1; el.innerHTML = list.map((q, i) => `<div class="ed ${list.length > 2 ? 'sm' : ''}"><button class="hl" aria-label="Сменить корпус"><canvas width="240" height="160"></canvas></button><div><input maxlength="14" placeholder="${sm ? 'Игрок ' + (i + 1) : 'Твой ник'}" aria-label="Ник" autocomplete="off"><div class="dots">${COL.map((k, j) => `<button data-j="${j}" aria-label="${k[1]}" style="--c:${k[0]}"></button>`).join('')}</div></div></div>`).join('') + (sm ? '' : '<span class="lb">Нажми на танк, чтобы сменить корпус</span>');
  el.querySelectorAll('.ed').forEach((row, i) => { const q = list[i], x = row.querySelector('canvas').getContext('2d'), inp = row.querySelector('input'), up = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 240, 160); x.setTransform(1.9, 0, 0, 1.9, 104, 142); drawTank(x, { x: 0, y: 0, slope: 0, a: 32, col: q.col, hull: q.hull }); row.querySelectorAll('[data-j]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.j === q.col)); save(); }; inp.value = q.name; inp.oninput = () => { q.name = inp.value; save(); }; inp.onblur = () => setTimeout(size, 200); row.querySelector('.hl').onclick = () => { q.hull = (q.hull + 1) % 4; up(); }; row.querySelectorAll('[data-j]').forEach(b => { b.onclick = () => { const o = list.find(z => z !== q && z.col === +b.dataset.j); if (o) o.col = q.col; q.col = +b.dataset.j; o ? editor(el, list, save) : up(); }; }); up(); });
}
const O = Object.assign({ map: -1, draft: 1, lvl: 1, n: 2 }, LS.get('opt')), saveO = () => LS.set('opt', O), PL = [[2, '2'], [3, '3'], [4, '4']], DR = [[1, 'По очереди'], [0, 'Случайно']], rnd = () => Math.floor(Math.random() * 4294967296); let kind = 'bot';
const drOpt = el => opts(el, DR, O.draft, v => { O.draft = v; saveO(); drOpt(el); }), mapOpt = () => { const m = [[-1, 'Любая'], ...MAPS.map((n, i) => [i, n])], f = v => { O.map = v; saveO(); mapOpt(); }; opts($('sM'), m.slice(0, 4), O.map, f); opts($('sM2'), m.slice(4), O.map, f); };
function setupPage() { const bot = kind === 'bot'; $('sT').textContent = bot ? 'Бой с ботом' : 'Бой на одном телефоне'; $('sL').textContent = bot ? 'Насколько меткий бот' : 'Сколько игроков'; opts($('sO'), bot ? [[0, 'Рядовой'], [1, 'Наводчик'], [2, 'Генерал']] : PL, bot ? O.lvl : O.n, v => { bot ? O.lvl = v : O.n = v; saveO(); setupPage(); }); mapOpt(); drOpt($('sD')); editor($('sE'), bot ? [me] : crew.slice(0, O.n), () => { LS.set('me', me); LS.set('crew', crew); }); page('setup'); }
const go = g => { show('load', true); setTimeout(() => setup(g), 30); }, local = () => go(kind === 'bot' ? { mode: 'bot', seed: rnd(), n: 2, first: rnd() % 2, map: O.map, draft: !!O.draft, lvl: O.lvl, names: [me.name.trim() || 'Ты', ['Рядовой', 'Наводчик', 'Генерал'][O.lvl]], looks: [me, { col: me.col === 1 ? 0 : 1, hull: rnd() % 4 }] } : { mode: 'hot', seed: rnd(), n: O.n, first: rnd() % O.n, map: O.map, draft: !!O.draft, names: crew.slice(0, O.n).map((q, i) => q.name.trim() || 'Игрок ' + (i + 1)), looks: crew.slice(0, O.n) });
$('mBot').onclick = () => { kind = 'bot'; setupPage(); }; $('mHot').onclick = () => { kind = 'hot'; setupPage(); }; $('sGo').onclick = local; $('mHelp').onclick = () => page('help'); $('mCont').onclick = () => { const s = LS.get('save'); if (s) { kind = s.mode; go(s); } }; document.querySelectorAll('.back').forEach(b => { b.onclick = () => page('home'); });
const netPage = () => { opts($('nO'), PL, O.n, v => { O.n = v; saveO(); netPage(); }); drOpt($('nD')); editor($('nE'), [me], () => LS.set('me', me)); page('net'); }; $('mNet').onclick = () => { $('err').textContent = ''; netPage(); };
$('dGo').onclick = () => slot >= 0 && take(slot); $('dA').onclick = () => take(-1); $('dX').onclick = $('pOut').onclick = $('eOut').onclick = () => home();
const sndL = () => { $('pSnd').textContent = isOn() ? 'Выключить звук' : 'Включить звук'; }; $('bMenu').onclick = () => { sndL(); show('pause', true); }; $('pGo').onclick = () => show('pause', false); $('pSnd').onclick = () => { toggle(); sndL(); }; if (!document.documentElement.requestFullscreen) show('pFs', false); $('pFs').onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } catch {} show('pause', false); };
function finish() { if (G.mode !== 'net') LS.set('save', null); hud(); show('ars', false); const i = w.winner, my = G.mode === 'bot' ? 0 : G.me, g = G; $('eT').textContent = i < 0 ? 'Ничья' : i === my && G.mode !== 'hot' ? 'Победа!' : 'Победил ' + G.names[i]; $('eD').textContent = 'Осталось прочности: ' + w.tanks.map((t, k) => `${G.names[k]} ${t.hp}`).join(', '); $('eAgain').disabled = false; $('eAgain').textContent = 'Ещё бой'; setTimeout(() => { if (g === G && w.over) { show('end', true); if (i >= 0) { S.win(); const t = w.tanks[i]; for (const q of ['#ffd257', '#ff5a2d', '#5fd4ff', '#ffffff']) sc.spray(16, t.x, t.y + 60, 260, { k: 'spark', c: q, r: 2.4, life: 1.6, g: 160 }, 220); } } }, 1300); }
$('eAgain').onclick = async () => { if (G.mode !== 'net') return local(); const g = G; $('eAgain').disabled = true; $('eAgain').textContent = 'Готовлю поле…'; try { await Net.again(g.code, g.v); } catch { if (g === G) { $('eAgain').disabled = false; $('eAgain').textContent = 'Не вышло, ещё раз'; } } };

/* ---------- сеть ---------- */
const ERR = { notfound: 'Комнаты с таким кодом нет.', started: 'В этой комнате уже играют.', full: 'В комнате нет мест.', offline: 'Нет связи с сервером. Проверь интернет.', nocode: 'Не получилось создать комнату, попробуй ещё раз.', nonet: 'Здесь сеть недоступна. По сети играют на сайте игры.' };
async function enter(fn) { const q = { name: me.name.trim() || 'Танкист', col: me.col, hull: me.hull }; $('err').textContent = 'Подключаюсь…'; $('nNew').disabled = $('nJoin').disabled = true; try { if (!Net) { try { Net = await import('./net.js'); } catch { throw { code: 'nonet' }; } } const r = await fn(q); $('err').textContent = ''; online(r); } catch (e) { console.warn(e); $('err').textContent = ERR[e.code] || 'Не получилось подключиться, попробуй ещё раз.'; } finally { $('nNew').disabled = $('nJoin').disabled = false; } }
$('nNew').onclick = () => enter(q => Net.create(q, O.n, { map: -1, draft: !!O.draft })); $('nJoin').onclick = () => { const k = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(k)) { $('err').textContent = 'Код состоит из четырёх латинских букв.'; return; } $('code').blur(); enter(q => Net.join(k, q)); }; $('code').onkeydown = e => { if (e.key === 'Enter') $('nJoin').click(); };
const url = code => { try { const u = new URL(location.href); code ? u.searchParams.set('room', code) : u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {} }, link = code => location.origin + location.pathname + '?room=' + code;
function online({ code, uid }) {
  let pres = {}, conn = true, st = null, off = null; url(code); page('room'); $('rc').textContent = code; show('rGo', false); const leave = () => { off && off(); off = null; }, inG = () => G && G.code === code; $('rOut').onclick = () => { leave(); home(); }; $('rGo').onclick = () => Net.begin(code, st.v).catch(() => {}); $('rShare').textContent = 'Отправить ссылку';
  $('rShare').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Залп', text: 'Бой в «Залпе», код ' + code, url: link(code) }); else { await navigator.clipboard.writeText(link(code)); $('rShare').textContent = 'Ссылка скопирована'; } } catch (e) { if (e.name !== 'AbortError') $('rShare').textContent = 'Не вышло, скажи код'; } };
  off = Net.watch(code, {
    state(s) {
      st = s; const pl = Object.values(s.players || {}).filter(Boolean), shots = Object.values(s.shots || {});
      if (!s.started) { $('seats').innerHTML = Array.from({ length: s.n }, (_, i) => `<div>${pl[i] ? esc(pl[i].name) : 'Ждём игрока…'}</div>`).join(''); show('rGo', pl[0].id === uid && pl.length > 1); return; }
      if (!inG() || G.seed !== s.seed || shots.length < G.srv) { setup({ mode: 'net', code, seed: s.seed, n: s.n, first: s.first, map: s.map, draft: s.draft, names: pl.map(p => String(p.name).slice(0, 14)), ids: pl.map(p => p.id), looks: pl, me: pl.findIndex(p => p.id === uid), shots, off: leave }); G.v = s.v; G.srv = shots.length; G.on = pres; G.conn = conn; hud(); return; }
      G.v = s.v; G.srv = shots.length; if (shots.length > G.applied) { G.queue.push(...shots.slice(G.applied)); G.applied = shots.length; } hud();
    },
    presence(p) { pres = p; if (inG()) { G.on = p; hud(); } }, conn(on) { conn = on; if (inG()) { G.conn = on; hud(); } }, react(r) { if (inG()) { const i = G.ids.indexOf(r.by); if (i >= 0 && SAY[r.e]) { sc.add({ k: 'say', i, s: SAY[r.e], life: 3 }); S.pick(); } } },
  });
}
$('says').innerHTML = SAY.map((s, i) => `<button data-i="${i}">${s}</button>`).join(''); $('says').onclick = e => { if (e.target.dataset.i) { Net.react(G.code, +e.target.dataset.i).catch(() => {}); show('says', false); } }; $('bSay').onclick = () => show('says', $('says').hidden);
size(); setTimeout(() => { home(); const inv = room0; if (inv && /^[A-Z]{4}$/i.test(inv)) { netPage(); $('code').value = inv.toUpperCase(); if (me.name) $('nJoin').click(); } requestAnimationFrame(frame); }, 40); const room0 = new URLSearchParams(location.search).get('room');
if (new URLSearchParams(location.search).has('dbg')) window.dbg = { get w() { return w; }, get G() { return G; }, aims, botMove, sc, cam, setup };
