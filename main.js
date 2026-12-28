import { World, WEAPONS, rng, W, H, FUEL, VMAX, MAPS, dir, botMove, botPick, think, might } from './sim.js';
import { TYPES } from './weapons.js';
import { Scene, COL, HULLS, BIOMES, drawTank, icon } from './scene.js';
import { S, quiet, wake, toggle, isOn } from './snd.js';
const $ = id => document.getElementById(id), show = (id, v) => { $(id).hidden = !v; }, cl = (v, a, b) => v < a ? a : v > b ? b : v, esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const LS = { get(k) { try { return JSON.parse(localStorage['zalp4_' + k] || 'null'); } catch { return null; } }, set(k, v) { try { localStorage['zalp4_' + k] = JSON.stringify(v); } catch {} } };
const SAY = ['Есть попадание!', 'Мимо!', 'Отличный выстрел', 'Сейчас отвечу', 'Ой-ой', 'Спасибо за бой'];
const PREF = Object.assign({ q: 0, vib: 1 }, LS.get('pref'));
const me = Object.assign({ name: '', col: 0, hull: 0 }, LS.get('me')), crew = LS.get('crew') || [0, 1, 2, 3].map(i => ({ name: '', col: i, hull: i }));

/* ---------- экран: всегда горизонтальный ---------- */
const A = { w: 844, h: 390, rot: false, d: 1 }, app = $('app'), cv = $('cv'), c = cv.getContext('2d');
function size() {
  const iw = innerWidth, ih = innerHeight; if (!(document.activeElement && document.activeElement.tagName === 'INPUT')) A.rot = ih > iw; // клавиатура не должна переворачивать экран
  A.w = A.rot ? ih : iw; A.h = A.rot ? iw : ih; app.className = A.rot ? 'rot' : ''; app.style.width = A.w + 'px'; app.style.height = A.h + 'px'; document.documentElement.style.fontSize = cl(Math.min(A.h / 24.4, A.w / 46), 10.5, 24) + 'px';
  A.d = Math.min(devicePixelRatio || 1, PREF.q === 2 ? 1 : A.w > 1100 ? 1.5 : 2, PREF.q ? 9 : A.cap || 9); sc.eco = PREF.q === 2 || (!PREF.q && A.cap === 1); cv.width = Math.round(A.w * A.d); cv.height = Math.round(A.h * A.d); A.bar = parseFloat(document.documentElement.style.fontSize) * 5;
}
addEventListener('resize', size); const pt = e => A.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY];

/* ---------- партия ---------- */
let w, G = null, Net = null, sel = -1, slot = -1, moves = [], seg = 0, going = 0, botT = 0, was = null; const aims = [], sc = new Scene(), cam = { x: W / 2, y: 330, s: .4, hold: 0, man: false, t: -1 };
const looks = i => G ? G.looks[i] : { col: [0, 1, 2][i], hull: i };
const solo = () => G.mode === 'bot' || G.mode === 'range';
const mine = () => G && !w.over && (G.mode === 'hot' || (solo() ? w.turn === 0 : w.turn === G.me && G.applied === w.done && G.conn));
const ready = () => mine() && !w.busy() && !G.queue.length && !G.sent, free = () => ready() && !w.draft && !going, own = () => G.mode === 'hot' ? w.turn : solo() ? 0 : G.me;
const unique = l => { const u = []; return l.map(q => { let col = cl(q.col | 0, 0, 7); while (u.includes(col)) col = (col + 1) % 8; u.push(col); return { col, hull: cl(q.hull | 0, 0, 3) }; }); };
function aimInit() { aims.length = 0; w.tanks.forEach((t, i) => { const f = foe(i); aims[i] = { a: f && f.x < t.x ? 130 : 50, p: 60, w: -1, ghost: null }; }); }
const foe = i => w.tanks.reduce((a, t, j) => w.side(j) !== w.side(i) && t.hp > 0 && (!a || Math.abs(t.x - w.tanks[i].x) < Math.abs(a.x - w.tanks[i].x)) ? t : a, null);
function setup(g) { // { mode, seed, n, first, opt, names, looks, lvl, shots }
  quiet(false); slow = stop = 0; show('load', true); ['menu', 'end', 'pause', 'says', 'ars', 'toast'].forEach(i => show(i, false));
  g.looks = unique(g.looks); G = Object.assign({ queue: [], log: [], sent: false, conn: true, on: {}, srv: 0, left: g.opt.time || 0 }, g);
  w = new World(g.seed, g.n, g.first || 0, g.opt); for (const a of g.shots || []) { w.play(a); w.finish(); G.log.push(a); } G.applied = w.done = G.log.length; w.ev.length = 0; aimInit(); moves = []; going = 0; slot = -1; cam.t = -1; cam.man = false; board = '';
  sc.load(w); show('top', true); show('bSay', g.mode === 'net'); show('pNew', g.mode === 'range'); show('load', false); hud(); if (w.over) finish(); else if (!w.draft) { S.turn(); herald(); }
}
function act(a) { const { m, ...r } = a; aims[w.turn].rec = !w.draft; w.play(r); w.done++; G.log.push(a); G.applied++; moves = []; cam.man = false; if (G.mode === 'net') send(a); else if (G.mode === 'bot' || G.mode === 'hot') LS.set('save', { mode: G.mode, seed: G.seed, n: G.n, first: G.first, opt: G.opt, names: G.names, looks: G.looks, lvl: G.lvl, shots: G.log }); hud(); }
async function send(a) { const g = G, k = g.log.length - 1; g.sent = true; for (let t = 0; g === G; t++) { try { if (await Net.shoot(g.code, g.v, k, a) || g.srv > k) break; } catch (e) { console.warn(e); } g.warn = 'Отправляю ход…'; hud(); await new Promise(r => setTimeout(r, Math.min(5000, 500 * (t + 1)))); } g.sent = false; g.warn = ''; if (g === G) hud(); }

/* ---------- панели ---------- */
let banT; const ban = s => { const b = $('ban'); b.textContent = s; b.hidden = false; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; clearTimeout(banT); banT = setTimeout(() => { b.hidden = true; }, 1500); };
const herald = () => { if (!G || w.draft || w.over) return; const c = COL[looks(w.turn).col][0]; $('ban').style.setProperty('--c', c); ban(G.mode !== 'hot' && w.turn === own() ? 'Твой ход' : 'Ходит ' + G.names[w.turn]); };
let toastT; const toast = s => { $('toast').textContent = s; show('toast', true); clearTimeout(toastT); toastT = setTimeout(() => show('toast', false), 2600); };
const num = v => v.toFixed(1).replace('.', ',');
function hud() {
  if (!G) return; $('ppl').innerHTML = (w.teams ? [0, 2, 1, 3] : w.tanks.map((t, i) => i)).map(i => { const t = w.tanks[i]; return `<div class="pl ${i === w.turn && !w.over ? 'on' : ''} ${G.mode === 'net' && i !== G.me && !G.on[G.ids[i]] ? 'off' : ''}" style="--c:${COL[looks(i).col][0]}"><div><span>${w.teams ? 'AB'[i % 2] + '. ' : ''}${esc(G.names[i])}</span><b>${t.hp}${t.sh ? '+' + t.sh : ''}</b></div><i><b style="width:${t.hp / w.hp0 * 100}%"></b></i></div>`; }).join('');
  const away = G.mode === 'net' && !w.over && w.turn !== G.me && !G.on[G.ids[w.turn]]; if (!away) G.awayT = 0; else if (!G.awayT) { G.awayT = Date.now(); setTimeout(hud, 30500); }
  const v = w.wind, l = 14 + Math.abs(v) * 2.4, ar = v ? `<svg width="${l}" height="12" viewBox="0 0 ${l} 12" style="transform:scaleX(${Math.sign(v)})"><path d="M0 4.5h${l - 10}V0l10 6-10 6V7.5H0z"/></svg>${num(Math.abs(v))} м/с` : 'Без ветра';
  const line = !G.conn ? 'Нет связи, переподключаюсь' : G.warn || (away ? `${G.names[w.turn]} не в сети` : ''); show('wind', !w.over); G.tick = -1;
  $('wind').innerHTML = (w.draft ? '' : `<div><span class="${Math.abs(v) > 9 ? 'low' : ''}">${ar}</span>${G.mode === 'range' ? '<span>Полигон</span>' : `<span>Раунд ${Math.floor(w.rounds / w.n) + 1}</span>`}${G.opt.time ? '<span id="tm"></span>' : ''}</div>`) + (line ? `<div><span>${esc(line)}</span></div>` : '') + (away && Date.now() - G.awayT > 3e4 && !w.busy() && G.conn ? '<button id="skip">Пропустить его ход</button>' : ''); if ($('skip')) $('skip').onclick = () => { if (!w.busy() && !G.sent && G.applied === w.done) act({ skip: 1 }); };
  show('bar', !w.draft && !w.over); if (w.draft) { board = 'draft'; show('ars', true); arsenal(); } else { if (board === 'draft') { board = ''; show('ars', false); } bar(); }
}
/* одно окно для выбора по очереди, своих орудий и полигона */
let board = '', tab = 'b';
function arsenal() {
  const i = own(), draft = board === 'draft', all = board === 'range', ids = draft ? w.pool : all ? WEAPONS.filter(q => q.t === tab).map(q => q.i) : w.tanks[i].bag, ok = ready(); if (draft && !(ids[slot] >= 0)) slot = -1; if (!draft && !(slot >= 0 && slot < ids.length)) slot = 0;
  $('aT').textContent = draft ? (!ok ? 'Выбирает ' + G.names[w.turn] : G.mode === 'hot' ? G.names[w.turn] + ', выбирай' : 'Выбирай орудие') : all ? 'Все орудия' : 'Твои орудия'; $('aN').textContent = draft ? `${w.tanks[i].bag.length} из ${w.bag0}` : ''; $('aX').textContent = draft ? 'Выйти' : 'Закрыть'; show('aTabs', all); show('aA', draft); $('aGo').textContent = draft ? 'Взять' : 'Выбрать';
  if (all) { $('aTabs').innerHTML = Object.entries(TYPES).map(([k, t]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}">${t[0]}</button>`).join(''); [...$('aTabs').children].forEach(b => { b.onclick = () => { tab = b.dataset.t; slot = 0; S.tick(); arsenal(); }; }); }
  const el = $('aG'), key = draft ? 'd' + w.seed : ids.join(), n = ids.length; if (el.dataset.k !== key) { el.dataset.k = key; el.style.setProperty('--k0', n > 32 ? 8 : n > 20 ? 6 : 5); el.innerHTML = ids.map(v => v < 0 ? '<button style="visibility:hidden"></button>' : `<button style="--c:${TYPES[WEAPONS[v].t][1]}"><canvas></canvas>${WEAPONS[v].n}</button>`).join(''); [...el.children].forEach((b, k) => { if (ids[k] >= 0) icon(b.firstChild, WEAPONS[ids[k]]); b.onclick = () => { if (slot === k) return choose(k); slot = k; S.tick(); arsenal(); }; }); }
  [...el.children].forEach((b, k) => { b.classList.toggle('on', k === slot); if (ids[k] < 0) b.style.visibility = 'hidden'; }); card(slot >= 0 ? ids[slot] : -1); $('aGo').disabled = slot < 0 || (draft && !ok); $('aA').disabled = !ok;
}
function card(v) {
  const on = v >= 0, q = on && WEAPONS[v], cvs = $('aC').querySelector('canvas'); cvs.style.visibility = on ? '' : 'hidden'; $('aW').textContent = on ? q.n : 'Орудие'; $('aK').textContent = on ? TYPES[q.t][0] : ''; $('aD').textContent = on ? q.d + '.' : 'Нажми на орудие слева, чтобы узнать, что оно делает.'; $('aS').innerHTML = ''; if (!on) return; icon(cvs, q);
  const s = q.s, k = s.kid || {}, r = s.quake ? s.quake[0] : s.zap ? s.zap[0] : Math.max(s.r || 0, k.r || 0), d = might(s), f = s.beam || s.self || s.orbit ? 0 : (s.w ?? 1), rowS = (n, u, t) => `<span>${n}</span><i><b style="width:${Math.min(100, u)}%"></b></i><em>${t}</em>`;
  $('aS').innerHTML = s.self ? '' : rowS('Урон', d / 1.3, 'до ' + d) + (r ? rowS('Радиус', r / 1.7, num(r / 10) + ' м') : '') + rowS('Снос', f * 66, f ? f < .5 ? 'слабый' : f > 1.2 ? 'сильный' : 'средний' : 'нет');
}
function choose(k) { const i = own(); if (board === 'draft') { if (ready() && w.draft) { S.pick(); slot = -1; act({ d: k }); } return; } aims[i].w = board === 'range' ? WEAPONS.filter(q => q.t === tab)[k].i : w.tanks[i].bag[k]; board = ''; show('ars', false); S.pick(); bar(); }
$('aGo').onclick = () => slot >= 0 && choose(slot); $('aA').onclick = () => choose(-1); $('aX').onclick = () => { if (board === 'draft') home(); else { board = ''; show('ars', false); } };
function openBag() { const i = own(); if (G.mode === 'range') { board = 'range'; tab = WEAPONS[aims[i].w].t; slot = WEAPONS.filter(q => q.t === tab).findIndex(q => q.i === aims[i].w); } else { board = 'bag'; slot = w.tanks[i].bag.indexOf(aims[i].w); } show('ars', true); arsenal(); }
function bar() {
  const i = own(), t = w.tanks[i], q = aims[i], ok = free() || !!going; $('bar').classList.toggle('wait', !ok); if (!t.bag.includes(q.w)) q.w = t.bag[0] ?? -1; sel = q.w;
  if (sel >= 0 && $('wp').dataset.k !== sel + '') { $('wp').dataset.k = sel; icon($('wp').firstChild, WEAPONS[sel]); $('wn').textContent = WEAPONS[sel].n; } if (sel >= 0) $('wt').textContent = G.mode === 'range' ? 'все 60' : 'осталось ' + t.bag.length;
  $('gP').style.setProperty('--v', q.p + '%'); $('oa').textContent = num(q.a > 90 ? 180 - q.a : q.a) + '°'; $('op').textContent = num(q.p) + '%'; $('ov').textContent = `${Math.round(q.p / 1000 * VMAX * (sel >= 0 ? WEAPONS[sel].s.v ?? 1 : 1))} м/с`; $('fu').textContent = t.fuel;
}
$('wp').onclick = () => { if (free()) openBag(); };
const aim = (a, p) => { if (!free()) return; const q = aims[w.turn], r = v => Math.round(v * 2) / 2; q.a = r(cl(a, -30, 210)); q.p = r(cl(p, 3, 100)); bar(); };
document.querySelectorAll('[data-d]').forEach(b => { let t, n; const f = () => { const q = aims[w.turn], [k, s] = b.dataset.d, d = (s === '+' ? 1 : -1) * (++n > 14 ? 1.5 : .5); k === 'a' ? aim(q.a + d, q.p) : aim(q.a, q.p + d); S.tick(); }; b.onpointerdown = () => { if (!free()) return; n = 0; f(); t = setTimeout(function r() { f(); t = setTimeout(r, 55); }, 330); }; ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => b.addEventListener(k, () => clearTimeout(t))); b.onclick = e => { if (!e.detail && free()) { n = 0; f(); } }; });
for (const [id, k] of [['va', 'a'], ['vp', 'p']]) { let x0 = null, v0; $(id).onpointerdown = e => { if (!free()) return; $(id).setPointerCapture(e.pointerId); x0 = pt(e)[0]; v0 = aims[w.turn][k]; }; $(id).onpointermove = e => { if (x0 === null) return; const d = (pt(e)[0] - x0) * .2; k === 'a' ? aim(v0 - d, aims[w.turn].p) : aim(aims[w.turn].a, v0 + d); }; $(id).onpointerup = $(id).onpointercancel = () => { x0 = null; }; }
const buzz = p => { try { if (PREF.vib) navigator.vibrate?.(p); } catch {} };
const fire = () => { if (!free() || sel < 0) return; const q = aims[w.turn]; q.ghost = null; act({ w: sel, a: q.a, p: q.p, m: moves }); };
const goOn = d => { if (free() && w.canGo()) { going = d; seg = 0; w.goStart(); cam.man = false; } }, goOff = () => { if (going) { w.drive = 0; if (seg) moves.push(going * seg); going = 0; hud(); } };
$('fire').onclick = fire; for (const [id, d] of [['gl', -1], ['gr', 1]]) { $(id).onpointerdown = () => goOn(d); ['pointerup', 'pointerleave', 'pointercancel'].forEach(k => $(id).addEventListener(k, goOff)); }
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || !G || !$('pause').hidden || !$('ars').hidden || w.draft || w.over) return; const q = aims[w.turn], s = e.shiftKey ? 3 : .5, f = { ArrowLeft: () => aim(q.a + s, q.p), ArrowRight: () => aim(q.a - s, q.p), ArrowUp: () => aim(q.a, q.p + s), ArrowDown: () => aim(q.a, q.p - s), a: () => going || goOn(-1), d: () => going || goOn(1), ' ': () => e.repeat || fire(), Tab: () => free() && openBag() }[e.key]; if (f) { e.preventDefault(); wake(); f(); } }); addEventListener('keyup', e => { if (e.key === 'a' || e.key === 'd') goOff(); });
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
      else { const m = w.tanks[w.over ? Math.max(0, w.tanks.findIndex((t, i) => w.side(i) === w.winner && t.hp > 0)) : w.turn], f = w.over ? null : foe(w.turn), x0 = f ? Math.min(m.x, f.x) : m.x - 260, x1 = f ? Math.max(m.x, f.x) : m.x + 260, y0 = f ? Math.min(m.y, f.y) : m.y, y1 = f ? Math.max(m.y, f.y) : m.y; box(x0 - 130, x1 + 130, Math.max(0, y0 - 90), y1 + 330, 3); }
    }
  }
  cam.s = cl(cam.s, smin, smax); const vw = A.w / cam.s, vh = A.h / cam.s; cam.x = cl(cam.x, vw / 2, W - vw / 2); cam.y = Math.max(cam.y, vh / 2 - (G ? A.bar / cam.s : 0)); cam.l = cam.x - vw / 2; cam.tp = cam.y + vh / 2; V.x = cam.l; V.y = cam.tp; V.s = cam.s * A.d; V.w = cv.width; V.h = cv.height;
}
function overlay(c) { // прицел, след прошлого выстрела, имена, фразы
  if (!G) return; const u = 1 / cam.s; c.textAlign = 'center'; c.lineJoin = 'round';
  w.tanks.forEach((t, i) => { if (t.hp <= 0) return; const y = -t.y + 17 * u, n = G.names[i]; c.font = `800 ${14 * u}px 'Sofia Sans Condensed',sans-serif`; c.lineWidth = 3.5 * u; c.strokeStyle = '#0b0f14cc'; c.fillStyle = w.teams ? w.side(i) === w.side(own()) ? '#b8f0c4' : '#ffb8a3' : i === w.turn && !w.over ? '#fff' : '#d5dde4'; c.strokeText(n, t.x, y); c.fillText(n, t.x, y); c.fillStyle = '#0b0f14cc'; c.fillRect(t.x - 25 * u, y + 4 * u, 50 * u, 5 * u); c.fillStyle = COL[looks(i).col][0]; c.fillRect(t.x - 24 * u, y + 5 * u, 48 * u * t.hp / w.hp0, 3 * u); });
  if (free() && sel >= 0) {
    const i = w.turn, q = aims[i], s = WEAPONS[sel].s, [px, py] = w.pivot(i), [dx, dy] = dir(q.a), R = 92 * u;
    if (q.ghost) { c.strokeStyle = '#ffffff70'; c.lineWidth = 2 * u; c.setLineDash([7 * u, 7 * u]); c.beginPath(); for (const [x, y] of q.ghost) c.lineTo(x, -y); c.stroke(); c.setLineDash([]); const e = q.ghost[q.ghost.length - 1]; c.strokeStyle = '#fff'; c.beginPath(); c.moveTo(e[0] - 6 * u, -e[1] - 6 * u); c.lineTo(e[0] + 6 * u, -e[1] + 6 * u); c.moveTo(e[0] + 6 * u, -e[1] - 6 * u); c.lineTo(e[0] - 6 * u, -e[1] + 6 * u); c.stroke(); }
    if (!s.self) {
      c.strokeStyle = '#0b0f1490'; c.lineWidth = 13 * u; c.beginPath(); c.arc(px, -py, R, Math.PI * 1.17, -Math.PI * .17 + Math.PI * 2); c.stroke(); // транспортир
      for (let a = -30; a <= 210; a += 5) { const [x, y] = dir(a), big = a % 30 === 0, r0 = R - (big ? 6 : 3) * u, r1 = R + (big ? 6 : 3) * u; c.strokeStyle = big ? '#fff' : '#ffffff80'; c.lineWidth = (big ? 1.8 : 1) * u; c.beginPath(); c.moveTo(px + x * r0, -py - y * r0); c.lineTo(px + x * r1, -py - y * r1); c.stroke(); }
      const L = R * (.2 + q.p / 100 * 1.35), g = c.createLinearGradient(px, -py, px + dx * R * 1.55, -py - dy * R * 1.55); g.addColorStop(0, '#ffe08a'); g.addColorStop(.6, '#ff9d2e'); g.addColorStop(1, '#ff3a1f'); c.lineCap = 'round'; c.strokeStyle = '#0b0f14b0'; c.lineWidth = 9 * u; c.beginPath(); c.moveTo(px + dx * 62, -py - dy * 62); c.lineTo(px + dx * (L + 62), -py - dy * (L + 62)); c.stroke(); c.strokeStyle = g; c.lineWidth = 5.5 * u; c.stroke();
      const hx = px + dx * (L + 62), hy = -py - dy * (L + 62); c.fillStyle = '#ff5a2d'; c.beginPath(); c.moveTo(hx + dx * 13 * u, hy - dy * 13 * u); c.lineTo(hx + dy * 9 * u, hy + dx * 9 * u); c.lineTo(hx - dy * 9 * u, hy - dx * 9 * u); c.fill(); c.lineCap = 'butt';
      if (s.beam) { c.strokeStyle = s.c + 'a0'; c.lineWidth = 1.6 * u; c.setLineDash([5 * u, 6 * u]); c.beginPath(); c.moveTo(hx, hy); c.lineTo(px + dx * 900, -py - dy * 900); c.stroke(); c.setLineDash([]); } else if (G.opt.aim) w.trace(i, q.a, q.p, s, HINT[G.opt.aim]).pts.forEach(([x, y], k) => { if (k % 2 || k < 3) return; c.globalAlpha = 1 - k / HINT[G.opt.aim] * .85; c.fillStyle = '#fff'; c.strokeStyle = '#0b0f14a0'; c.lineWidth = u; c.beginPath(); c.arc(x, -y, Math.max(1.6, 3.4 - k * .04) * u, 0, 7); c.fill(); c.stroke(); }); c.globalAlpha = 1;
      if (mode === 'aim') { const tx = `${(q.a > 90 ? 180 - q.a : q.a).toFixed(1).replace('.', ',')}°   ${q.p.toFixed(0)}%`; c.font = `900 ${23 * u}px 'Sofia Sans Condensed',sans-serif`; c.lineWidth = 5 * u; c.strokeStyle = '#0b0f14e0'; c.fillStyle = '#fff'; const y = -py + 40 * u + 33; c.strokeText(tx, px, y + 26 * u); c.fillText(tx, px, y + 26 * u); }
    }
  }
  for (const f of sc.fx) if (f.k === 'say') { const t = w.tanks[f.i]; c.font = `800 ${16 * u}px 'Sofia Sans Condensed',sans-serif`; const m = c.measureText(f.s).width / 2 + 10 * u, y = -t.y - 108; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(t.x - m, y - 26 * u, m * 2, 26 * u, 6 * u); c.moveTo(t.x - 6 * u, y - u); c.lineTo(t.x + 6 * u, y - u); c.lineTo(t.x, y + 8 * u); c.fill(); c.fillStyle = '#10161d'; c.fillText(f.s, t.x, y - 8 * u); }
}

/* ---------- события ядра → картинка и звук ---------- */
const HINT = [0, 34, 120]; let rec = null;
function events() {
  for (const e of w.ev.splice(0)) switch (e.t) {
    case 'fire': { sc.vis[e.i].kick = 1; S[e.s.beam ? 'beam' : 'fire'](e.s.r || 40); const [x, y] = w.muzzle(e.i, e.a), [dx, dy] = dir(e.a); sc.light(x, y, 210, '#ffc26a', .18); for (let k = 0; k < 9; k++) { const v = 60 + Math.random() * 260; sc.add({ k: 'glow', c: k % 2 ? '#ffb02e' : '#ff6a1f', x, y, vx: dx * v, vy: dy * v, drag: 7, r: 15 - k * .8, life: .22 }); sc.add({ k: 'puff', c: '#b8b2aa', x, y, vx: dx * v * .8 + (Math.random() - .5) * 40, vy: dy * v * .8 + (Math.random() - .5) * 40, drag: 4, r: 7, dr: 22, life: .9, a: .5, v: k % 3, rot: k }); } if (e.i === w.turn && G && aims[e.i].rec) { rec = { i: e.i, q: w.projs[w.projs.length - 1], p: [[x, y]] }; aims[e.i].rec = false; } break; }
    case 'boom': S.boom(e.r); sc.blast(e.x, e.y, e.r, e.s); break; case 'split': S.split(); sc.spray(10, e.x, e.y, 110, { k: 'spark', c: '#ffd257', r: 1.6, life: .4 }); break; case 'knock': S.knock(); sc.spray(5, e.x, e.y, 60, { k: 'clod', c: sc.B.soil[0], r: 1.8, life: .6, g: 280 }, 70); break;
    case 'hurt': { const t = w.tanks[e.i], o = sc.fx.find(f => f.k === 'num' && f.i === e.i && f.t < .5); S.hurt(); if (G && G.mode !== 'hot' && e.i === own()) buzz(Math.min(120, 20 + e.d)); if (o) { o.n += e.d; o.s = '−' + o.n; o.t = Math.min(o.t, .1); o.r = Math.min(46, 27 + o.n / 5); } else sc.add({ k: 'num', i: e.i, n: e.d, s: '−' + e.d, x: t.x, y: t.y + 88, vy: 38, drag: 1, r: 27 + Math.min(18, e.d / 5), life: 1.7, c: '#ffd257' }); sc.spray(7, t.x, t.y + 24, 200, { k: 'spark', c: '#ffd9a0', r: 1.8, life: .4, g: 200 }); if (e.d >= 40) stop = .06; if (e.dead) { slow = 1.1; sc.flash = Math.max(sc.flash, .5); setTimeout(() => { sc.blast(t.x, t.y + 26, 105, { c: '#ff8a3c' }); S.boom(120); }, 260); } if (G) hud(); break; }
    case 'heal': { const t = w.tanks[e.i]; S.heal(); sc.add({ k: 'num', i: -1, s: '+' + e.d, x: t.x, y: t.y + 88, vy: 38, drag: 1, r: 30, life: 1.7, c: '#7ff0a8' }); sc.spray(16, t.x, t.y + 20, 90, { k: 'glow', c: '#4cf08b', r: 8, life: .8, g: -60 }); hud(); break; }
    case 'shield': S.heal(); sc.light(w.tanks[e.i].x, w.tanks[e.i].y + 20, 200, '#5fb8ff', .6); hud(); break; case 'block': { const t = w.tanks[e.i]; S.knock(); sc.add({ k: 'num', i: -1, s: 'щит', x: t.x, y: t.y + 66, vy: 30, r: 22, life: 1, c: '#8fd4ff' }); hud(); break; }
    case 'supply': if (G) toast('Летят припасы'); break; case 'crack': sc.spray(14, e.x, e.y + 14, 160, { k: 'clod', c: '#8a7350', r: 3.4, life: 1, g: 300 }, 130); break;
    case 'got': { S.heal(); sc.add({ k: 'num', i: -1, s: e.k === 'hp' ? '+60' : e.k === 'fuel' ? 'Топливо' : WEAPONS[e.w].n, x: e.x, y: e.y + 80, vy: 34, drag: 1, r: 26, life: 2, c: e.k === 'hp' ? '#7ff0a8' : '#ffd257' }); sc.spray(14, e.x, e.y + 20, 110, { k: 'glow', c: '#ffd257', r: 8, life: .7 }); hud(); break; }
    case 'chunk': sc.sprite(e.c); break; case 'thud': S.thud(e.m); sc.spr.delete(e.c); sc.shake = Math.max(sc.shake, Math.min(16, e.m / 900)); sc.spray(Math.min(26, 6 + e.w / 9), e.x, e.y + 5, e.w * .8 + 50, { k: 'puff', c: sc.B.soil[0], r: 14, dr: 22, life: 1.2, a: .6, drag: 2 }, 30); break;
    case 'land': { const t = w.tanks[e.i]; S.thud(0); sc.spray(10, t.x, t.y + 4, 90, { k: 'puff', c: sc.B.soil[0], r: 9, dr: 18, life: .8, a: .6, drag: 2 }); break; }
    case 'quake': S.thud(1); S.boom(120); sc.shake = 24; for (let x = e.x - e.r; x < e.x + e.r; x += 26) if (x > 0 && x < W) sc.spray(3, x, w.top(x), 60, { k: 'clod', c: sc.B.soil[0], r: 3, life: 1, g: 320 }, 210); break;
    case 'beam': sc.add({ k: 'beam', x: e.x, y: e.y, x2: e.x2, y2: e.y2, r: e.w, c: e.c, life: .55 }); sc.light(e.x2, e.y2, 260, e.c, .5); sc.spray(16, e.x2, e.y2, 230, { k: 'spark', c: e.c, r: 1.8, life: .6, g: 200 }); break;
    case 'orbit': S.beam(); S.boom(90); sc.shake = 15; sc.add({ k: 'beam', x: e.x, y: 1700, x2: e.x, y2: e.y, r: e.w * .8, c: '#5fd4ff', life: .9 }); sc.light(e.x, e.y + 260, 420, '#5fd4ff', .8); sc.spray(30, e.x, e.y + 262, 260, { k: 'spark', c: '#bff0ff', r: 2, life: .9, g: 220 }, 160); break;
    case 'zap': S.zap(); sc.add({ k: 'zap', x: e.x, y: e.y, x2: e.x2, y2: e.y2, c: '#5fd4ff', life: .5 }); sc.light(e.x2, e.y2, 200, '#8fe3ff', .4); break; case 'warp': S.warp(); sc.light(e.x, e.y, 240, '#a86bff', .6); sc.add({ k: 'ring', x: e.x, y: e.y, r: 8, dr: 190, life: .45, c: '#c99bff' }); sc.spray(20, e.x, e.y, 170, { k: 'glow', c: '#a86bff', r: 9, life: .6, drag: 2 }); break;
    case 'mark': S.tick(); sc.add({ k: 'mark', x: e.x, y: e.y + 2, life: 1.5 }); break; case 'turn': rec = null; dT = 0; if (G) { G.left = G.opt.time || 0; if (mine()) S.turn(); hud(); if (G.mode !== 'range') herald(); } break; case 'over': if (G) finish(); break;
  }
  if (rec && rec.q) { if (w.projs.includes(rec.q) && !(rec.q.dl > 0) && !rec.q.b) rec.p.push([rec.q.x, rec.q.y]); else { rec.p.push([rec.q.x, rec.q.y]); aims[rec.i].ghost = rec.p; rec = null; } }
}
let last = 0, acc = 0, slow = 0, stop = 0, ft = 16, fn = 0; const DBG = new URLSearchParams(location.search).has('dbg');
const ponder = g => { const t = performance.now(); for (;;) { const q = g.next(); if (q.done) return q.value; if (performance.now() - t > 5) return null; } };
function frame(ms) {
  requestAnimationFrame(frame); if (!w || !sc.w) return; const dt = Math.min(.1, (ms - last) / 1000 || 0), fast = window.dbg?.speed || 1, sp = fast > 1 ? fast : stop > 0 ? .02 : slow > 0 ? .32 : 1; last = ms; stop -= dt; slow -= dt;
  if (!DBG && !PREF.q && dt < .1) { ft += (dt * 1000 - ft) * .04; if (++fn > 150 && ft > 26 && A.d > 1) { A.d = Math.max(1, A.d - .35); A.cap = A.d; fn = 0; ft = 16; size(); } } acc = Math.min(acc + dt * sp, .1 * sp);
  while (acc >= 1 / 60) { acc -= 1 / 60; if (going) { const t = w.tanks[w.turn]; if (t.fuel > 0) { w.drive = going; t.fuel--; seg++; if (seg % 6 === 0) S.drive(); $('fu').textContent = t.fuel; } else goOff(); } w.step(); events(); }
  if (G) {
    if (!w.busy() && G.queue.length && !w.over) { const a = G.queue.shift(); cam.man = false; w.play(a); w.done++; G.log.push(a); hud(); }
    if (G.mode === 'bot' && w.turn !== 0 && !w.busy() && !w.over && $('pause').hidden) { botT += dt * sp; if (w.draft) { if (botT > .25) { botT = 0; act(botPick(w, G.lvl)); } } else { if (!G.plan) { G.think ||= think(w, G.lvl); G.plan = ponder(G.think); } else { const q = aims[w.turn]; q.a += (G.plan.a - q.a) * Math.min(1, dt * sp * 5); if (botT > 1.5) { const a = G.plan; G.plan = G.think = null; botT = 0; aims[w.turn].a = a.a; act(a); } } } }
    if (G.opt.time && !w.draft && ready() && ($('pause').hidden || G.mode === 'net')) { G.left -= dt; const k = Math.max(0, Math.ceil(G.left)); if (k !== G.tick && $('tm')) { G.tick = k; $('tm').textContent = k + ' с'; $('tm').className = k <= 10 ? 'low' : ''; if (k <= 5) S.tick(); } if (G.left <= 0) { goOff(); if (board) { board = ''; show('ars', false); } if (free()) sel >= 0 ? fire() : act({ skip: 1 }); G.left = G.opt.time; } }
    if (w.aim && w.busy() && aims[w.aim.i]) aims[w.aim.i].a = w.aim.a;
    const f = ready(); if (f !== was) { was = f; hud(); }
  }
  if (!G) demo(dt);
  sc.sync(); sc.tick(dt * Math.min(sp, 2)); camera(dt * Math.min(sp, 3), ms / 1000); sc.draw(c, V, w.tanks.map((t, i) => ({ ...looks(i), a: aims[i].a })), ms / 1000, overlay);
}

/* ---------- меню ---------- */
const PG = ['home', 'setup', 'net', 'room', 'help', 'prefs', 'stat'], page = id => { show('menu', true); $('menu').className = id === 'home' ? '' : 'in'; PG.forEach(k => show(k, k === id)); show('brand', id === 'home'); show('mCont', !!LS.get('save')); };
let dT = 0, dPlan = null, dGen = null;
function stage() { let z; do { z = Math.floor(Math.random() * 1e9); const q = rng(z); q(); dPlan = Math.floor(q() * 6); } while (![0, 1, 4].includes(dPlan)); dPlan = dGen = null; dT = 0; w = new World(z, 3, 0, { crates: true, map: [0, 3, 4, 5][z % 4] }); w.done = 0; w.ev.length = 0; aimInit(); sc.load(w); cam.x = W / 2; }
function demo(dt) { // за меню сами воюют боты
  dT += dt; if (w.over) { if (dT > 5) stage(); return; } if (w.busy()) { dT = 0; if (w.aim && aims[w.aim.i]) aims[w.aim.i].a = w.aim.a; return; }
  if (!dPlan) { if (dT > .4) { dGen ||= think(w, 1); dPlan = ponder(dGen); if (dPlan) dGen = null; } return; } const q = aims[w.turn]; q.a += (dPlan.a - q.a) * Math.min(1, dt * 4); if (dT > 2) { q.a = dPlan.a; const p = dPlan; dPlan = null; dT = 0; w.play(p); }
}
function home() { if (G && G.off) G.off(); G = null; quiet(true); board = ''; ['top', 'bar', 'end', 'pause', 'says', 'ars', 'wind', 'toast', 'ban'].forEach(i => show(i, false)); url(null); stage(); size(); page('home'); show('load', false); }
const yes = [[1, 'Да'], [0, 'Нет']], DEF = { map: ['Карта', [[-1, 'Любая'], ...MAPS.map((n, i) => [i, n])]], draft: ['Орудия', [[1, 'По очереди'], [0, 'Случайные']]], bag: ['Боекомплект', [[10, '10 орудий'], [5, '5 орудий']]], hp: ['Прочность', [[250, '250'], [400, '400'], [150, '150']]], wind: ['Ветер', [[1, 'Обычный'], [2, 'Сильный'], [0, 'Нет']]], crates: ['Ящики с припасами', yes], aim: ['Подсказка прицела', [[1, 'Короткая'], [2, 'Длинная'], [0, 'Нет']]], time: ['Время на ход', [[0, 'Без лимита'], [60, '60 секунд'], [30, '30 секунд']]], n: ['Игроков', [[2, '2'], [3, '3'], [4, '4']]], bots: ['Соперников', [[1, '1'], [2, '2'], [3, '3']]], lvl: ['Боты', [[0, 'Новички'], [1, 'Наводчики'], [2, 'Снайперы']]], teams: ['Команды', [[0, 'Нет'], [1, 'Двое на двое']]], q: ['Графика', [[0, 'Сама решит'], [1, 'Высокая'], [2, 'Экономная']]], vib: ['Вибрация', yes], snd: ['Звук', yes] };
function rows(el, keys, st, save) { // строка «название, назад, значение, вперёд»
  el.innerHTML = keys.map(k => { const [n, v] = DEF[k], c = v.find(q => q[0] === st[k]) || v[0], a = (d, p, l) => `<button data-k="${k}" data-s="${d}" aria-label="${n}: ${l}"><svg width="14" height="14" viewBox="0 0 14 14"><path d="${p}"/></svg></button>`; return `<div class="sp"><span>${n}</span>${a(-1, 'M9 2 4 7l5 5', 'предыдущее')}<b>${c[1]}</b>${a(1, 'm5 2 5 5-5 5', 'следующее')}</div>`; }).join('');
  el.querySelectorAll('button').forEach(b => { b.onclick = () => { const k = b.dataset.k, v = DEF[k][1], i = Math.max(0, v.findIndex(q => q[0] === st[k])); st[k] = v[(i + +b.dataset.s + v.length) % v.length][0]; wake(); S.tick(); save(k); }; });
}
const prefRows = el => { PREF.snd = isOn() ? 1 : 0; rows(el, navigator.vibrate ? ['snd', 'q', 'vib'] : ['snd', 'q'], PREF, k => { if (k === 'snd' && !!PREF.snd !== isOn()) toggle(); LS.set('pref', PREF); size(); prefRows(el); }); };
function editor(el, list, save) {
  const sm = list.length > 1; el.innerHTML = list.map((q, i) => `<div class="ed ${list.length > 2 ? 'sm' : ''}"><button class="hl" aria-label="Сменить корпус"><canvas width="240" height="160"></canvas></button><div><input maxlength="14" placeholder="${sm ? 'Игрок ' + (i + 1) : 'Твой ник'}" aria-label="Ник" autocomplete="off"><div class="dots">${COL.map((k, j) => `<button data-j="${j}" aria-label="${k[1]}" style="--c:${k[0]}"></button>`).join('')}</div></div></div>`).join('') + (sm ? '' : '<span class="lb">Нажми на танк, чтобы сменить корпус</span>');
  el.querySelectorAll('.ed').forEach((row, i) => { const q = list[i], x = row.querySelector('canvas').getContext('2d'), inp = row.querySelector('input'), up = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 240, 160); x.setTransform(1.9, 0, 0, 1.9, 104, 142); drawTank(x, { x: 0, y: 0, slope: 0, a: 32, col: q.col, hull: q.hull }); row.querySelectorAll('[data-j]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.j === q.col)); save(); }; inp.value = q.name; inp.oninput = () => { q.name = inp.value; save(); }; inp.onblur = () => setTimeout(size, 200); row.querySelector('.hl').onclick = () => { q.hull = (q.hull + 1) % 4; up(); }; row.querySelectorAll('[data-j]').forEach(b => { b.onclick = () => { const o = list.find(z => z !== q && z.col === +b.dataset.j); if (o) o.col = q.col; q.col = +b.dataset.j; o ? editor(el, list, save) : up(); }; }); up(); });
}
const O = Object.assign({ map: -1, draft: 1, lvl: 1, n: 2, bots: 1, bag: 10, hp: 250, wind: 1, crates: 1, aim: 1, time: 0, teams: 0 }, LS.get('opt')), saveO = () => LS.set('opt', O), rnd = () => Math.floor(Math.random() * 4294967296), OPT = () => ({ map: O.map, draft: !!O.draft, bag: O.bag, hp: O.hp, wind: O.wind, crates: !!O.crates, aim: O.aim, time: O.time, teams: !!O.teams }); let kind = 'bot';
const RULES = ['map', 'draft', 'bag', 'hp', 'wind', 'crates', 'aim', 'time'], CALL = ['Беркут', 'Кедр', 'Сапфир'];
function setupPage() { const bot = kind === 'bot', n = bot ? O.bots + 1 : O.n, re = () => { saveO(); setupPage(); }, tm = n === 4 ? ['teams'] : []; $('sT').textContent = bot ? 'Бой с ботами' : 'Бой на одном телефоне'; editor($('sE'), bot ? [me] : crew.slice(0, O.n), () => { LS.set('me', me); LS.set('crew', crew); }); rows($('sA'), bot ? ['bots', 'lvl', ...tm] : [], O, re); rows($('sB'), bot ? RULES : ['n', ...tm, ...RULES.filter(k => !tm.length || k !== 'bag')], O, re); page('setup'); }
const go = g => { show('load', true); setTimeout(() => setup(g), 30); }, local = () => { if (kind === 'range') return range(); if (kind === 'bot') { const n = O.bots + 1, cs = [0, 1, 2, 3, 4, 5, 6, 7].filter(q => q !== me.col), k = rnd() % 5; go({ mode: 'bot', seed: rnd(), n, first: rnd() % n, opt: OPT(), lvl: O.lvl, names: [me.name.trim() || 'Ты', ...CALL.slice(0, n - 1)], looks: [me, ...CALL.slice(0, n - 1).map((q, i) => ({ col: cs[k + i], hull: rnd() % 4 }))] }); } else go({ mode: 'hot', seed: rnd(), n: O.n, first: rnd() % O.n, opt: OPT(), names: crew.slice(0, O.n).map((q, i) => q.name.trim() || 'Игрок ' + (i + 1)), looks: crew.slice(0, O.n) }); };
const range = () => { kind = 'range'; go({ mode: 'range', seed: rnd(), n: 2, first: 0, opt: { range: true, map: -1, hp: 400, wind: 1, aim: 2, time: 0 }, names: [me.name.trim() || 'Ты', 'Мишень'], looks: [me, { col: me.col === 6 ? 7 : 6, hull: 1 }] }); };
const statPage = () => { const t = LS.get('stat') || {}, d = (a, b) => b ? Math.round(a / b * 100) + '%' : 'нет данных'; $('tR').innerHTML = [['Боёв сыграно', t.games || 0], ['Побед', t.games ? `${t.wins} (${d(t.wins, t.games)})` : 0], ['Точность', d(t.hits, t.shots)], ['Уничтожено танков', t.kills || 0], ['Всего урона', t.dmg || 0], ['Лучший выстрел', t.best || 0]].map(q => `<dt>${q[0]}</dt><dd>${q[1]}</dd>`).join(''); page('stat'); };
$('mBot').onclick = () => { kind = 'bot'; setupPage(); }; $('mHot').onclick = () => { kind = 'hot'; setupPage(); }; $('sGo').onclick = local; $('mRange').onclick = range; $('mStat').onclick = statPage; $('mPref').onclick = () => { prefRows($('fR')); page('prefs'); }; $('pNew').onclick = range; $('mHelp').onclick = () => page('help'); $('mCont').onclick = () => { const s = LS.get('save'); if (s) { kind = s.mode; go(s); } }; document.querySelectorAll('.back').forEach(b => { b.onclick = () => page('home'); });
const netPage = () => { rows($('nR'), ['n', ...(O.n === 4 ? ['teams'] : []), ...RULES.filter(k => O.n !== 4 || k !== 'bag')], O, () => { saveO(); netPage(); }); editor($('nE'), [me], () => LS.set('me', me)); page('net'); }; $('mNet').onclick = () => { $('err').textContent = ''; netPage(); };
$('pOut').onclick = $('eOut').onclick = () => home();
$('bMenu').onclick = () => { prefRows($('pR')); show('pause', true); }; $('pGo').onclick = () => show('pause', false); if (!document.documentElement.requestFullscreen) show('pFs', false); $('pFs').onclick = async () => { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); await screen.orientation?.lock?.('landscape'); } catch {} show('pause', false); };
function finish() {
  if (G.mode !== 'net') LS.set('save', null); hud(); board = ''; show('ars', false); const i = w.winner, my = own(), g = G, won = i >= 0 && w.side(my) === i, hot = G.mode === 'hot', T = w.tanks;
  $('eT').textContent = i < 0 ? 'Ничья' : won && !hot ? 'Победа' : w.teams ? 'Победила команда ' + 'AB'[i] : 'Победил ' + G.names[i];
  $('eD').innerHTML = '<tr><th>Игрок</th><th>Прочность</th><th>Урон</th><th>Точность</th><th>Лучший выстрел</th><th>Лучшее орудие</th></tr>' + T.map((t, k) => { const s = t.st, b = Object.entries(s.by).sort((a, b) => b[1] - a[1])[0]; return `<tr><td style="--c:${COL[looks(k).col][0]}">${esc(G.names[k])}</td><td>${t.hp}</td><td>${s.dmg}</td><td>${s.shots ? Math.round(s.hits / s.shots * 100) + '%' : 'не стрелял'}</td><td>${s.best}</td><td>${b ? WEAPONS[b[0]].n : 'нет'}</td></tr>`; }).join('');
  if (!hot) { const t = Object.assign({ games: 0, wins: 0, shots: 0, hits: 0, dmg: 0, best: 0, kills: 0 }, LS.get('stat')), s = T[my].st; if (t.last !== G.seed) { t.last = G.seed; t.games++; if (won) t.wins++; for (const k of ['shots', 'hits', 'dmg', 'kills']) t[k] += s[k]; t.best = Math.max(t.best, s.best); LS.set('stat', t); } }
  $('eAgain').disabled = false; $('eAgain').textContent = 'Ещё бой'; setTimeout(() => { if (g !== G || !w.over) return; show('end', true); if (i < 0) return; S.win(); T.forEach((t, k) => { if (w.side(k) === i && t.hp > 0) for (const q of ['#ffd257', '#ff5a2d', '#5fd4ff', '#ffffff']) sc.spray(14, t.x, t.y + 60, 260, { k: 'spark', c: q, r: 2.4, life: 1.6, g: 160 }, 220); }); }, 1300);
}
$('eAgain').onclick = async () => { if (G.mode !== 'net') return local(); const g = G; $('eAgain').disabled = true; $('eAgain').textContent = 'Готовлю поле…'; try { await Net.again(g.code, g.v); } catch { if (g === G) { $('eAgain').disabled = false; $('eAgain').textContent = 'Не вышло, ещё раз'; } } };

/* ---------- сеть ---------- */
const ERR = { notfound: 'Комнаты с таким кодом нет.', started: 'В этой комнате уже играют.', full: 'В комнате нет мест.', offline: 'Нет связи с сервером. Проверь интернет.', nocode: 'Не получилось создать комнату, попробуй ещё раз.', nonet: 'Здесь сеть недоступна. По сети играют на сайте игры.' };
async function enter(fn) { const q = { name: me.name.trim() || 'Танкист', col: me.col, hull: me.hull }; $('err').textContent = 'Подключаюсь…'; $('nNew').disabled = $('nJoin').disabled = true; try { if (!Net) { try { Net = await import('./net.js'); } catch { throw { code: 'nonet' }; } } const r = await fn(q); $('err').textContent = ''; online(r); } catch (e) { console.warn(e); $('err').textContent = ERR[e.code] || 'Не получилось подключиться, попробуй ещё раз.'; } finally { $('nNew').disabled = $('nJoin').disabled = false; } }
$('nNew').onclick = () => enter(q => Net.create(q, O.n, OPT())); $('nJoin').onclick = () => { const k = $('code').value.trim().toUpperCase(); if (!/^[A-Z]{4}$/.test(k)) { $('err').textContent = 'Код состоит из четырёх латинских букв.'; return; } $('code').blur(); enter(q => Net.join(k, q)); }; $('code').onkeydown = e => { if (e.key === 'Enter') $('nJoin').click(); };
const url = code => { try { const u = new URL(location.href); code ? u.searchParams.set('room', code) : u.searchParams.delete('room'); history.replaceState(null, '', u); } catch {} }, link = code => location.origin + location.pathname + '?room=' + code;
function online({ code, uid }) {
  let pres = {}, conn = true, st = null, off = null; url(code); page('room'); $('rc').textContent = code; show('rGo', false); const leave = () => { off && off(); off = null; }, inG = () => G && G.code === code; $('rOut').onclick = () => { leave(); home(); }; $('rGo').onclick = () => Net.begin(code, st.v).catch(() => {}); $('rShare').textContent = 'Отправить ссылку';
  $('rShare').onclick = async () => { try { if (navigator.share) await navigator.share({ title: 'Залп', text: 'Бой в «Залпе», код ' + code, url: link(code) }); else { await navigator.clipboard.writeText(link(code)); $('rShare').textContent = 'Ссылка скопирована'; } } catch (e) { if (e.name !== 'AbortError') $('rShare').textContent = 'Не вышло, скажи код'; } };
  off = Net.watch(code, {
    state(s) {
      st = s; const pl = Object.values(s.players || {}).filter(Boolean), shots = Object.values(s.shots || {});
      if (!s.started) { const o = s.opt || {}; $('rI').textContent = [o.teams && s.n === 4 ? 'двое на двое' : '', 'прочность ' + (o.hp || 250), (o.bag || 10) + ' орудий', o.time ? o.time + ' секунд на ход' : 'без лимита времени'].filter(Boolean).join(', '); $('seats').innerHTML = Array.from({ length: s.n }, (_, i) => `<div>${pl[i] ? esc(pl[i].name) : 'Ждём игрока…'}</div>`).join(''); show('rGo', pl[0].id === uid && pl.length > 1); return; }
      if (!inG() || G.seed !== s.seed || shots.length < G.srv) { setup({ mode: 'net', code, seed: s.seed, n: s.n, first: s.first, opt: s.opt || {}, names: pl.map(p => String(p.name).slice(0, 14)), ids: pl.map(p => p.id), looks: pl, me: pl.findIndex(p => p.id === uid), shots, off: leave }); G.v = s.v; G.srv = shots.length; G.on = pres; G.conn = conn; hud(); return; }
      G.v = s.v; G.srv = shots.length; if (shots.length > G.applied) { G.queue.push(...shots.slice(G.applied)); G.applied = shots.length; } hud();
    },
    presence(p) { pres = p; if (inG()) { G.on = p; hud(); } }, conn(on) { conn = on; if (inG()) { G.conn = on; hud(); } }, react(r) { if (inG()) { const i = G.ids.indexOf(r.by); if (i >= 0 && SAY[r.e]) { sc.add({ k: 'say', i, s: SAY[r.e], life: 3 }); S.pick(); } } },
  });
}
$('says').innerHTML = SAY.map((s, i) => `<button data-i="${i}">${s}</button>`).join(''); $('says').onclick = e => { if (e.target.dataset.i) { Net.react(G.code, +e.target.dataset.i).catch(() => {}); show('says', false); } }; $('bSay').onclick = () => show('says', $('says').hidden);
size(); setTimeout(() => { home(); const inv = room0; if (inv && /^[A-Z]{4}$/i.test(inv)) { netPage(); $('code').value = inv.toUpperCase(); if (me.name) $('nJoin').click(); } requestAnimationFrame(frame); }, 40); const room0 = new URLSearchParams(location.search).get('room');
if (new URLSearchParams(location.search).has('dbg')) window.dbg = { get w() { return w; }, get G() { return G; }, aims, botMove, sc, cam, setup };
