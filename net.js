// Комнаты по сети: анонимный вход + Realtime Database. Состояние комнаты:
// { game:'zalp2', v, n, seed, first, started, map, draft, players:[{id,name,col,hull}], shots:[ход] }
import { firebaseConfig } from './firebase-config.js';
const V = 'https://www.gstatic.com/firebasejs/10.14.1/';
const [{ initializeApp }, A, D] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map(f => import(V + f)));
const app = initializeApp(firebaseConfig), auth = A.getAuth(app), db = D.getDatabase(app);
const at = p => D.ref(db, 'rooms/' + p), CH = 'ABCDEFGHJKLMNPQRSTUVWXYZ', DAY = 864e5;
const fail = c => Object.assign(new Error(c), { code: c }), denied = e => /permission/i.test(String(e.code || e.message));
const limit = (p, ms = 12000) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(fail('offline')), ms))]);
let uid = null;
async function ready() {
  if (uid) return uid;
  if (new URLSearchParams(location.search).has('sep')) await A.setPersistence(auth, A.browserSessionPersistence); // ?sep: у каждой вкладки свой игрок
  await auth.authStateReady();
  if (!auth.currentUser) await limit(A.signInAnonymously(auth));
  return uid = auth.currentUser.uid;
}
const seed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export async function create(me, n, opt) {
  const { name } = me;
  await ready();
  for (let i = 0; i < 8; i++) {
    const code = Array.from({ length: 4 }, () => CH[Math.floor(Math.random() * CH.length)]).join('');
    const state = { game: 'zalp2', v: 1, n, seed: seed(), first: 0, started: false, map: opt.map, draft: opt.draft, players: [{ ...me, id: uid }] };
    try {
      await limit(D.set(at(code), { hostUid: uid, max: n, members: { [uid]: true }, names: { [uid]: name }, state, createdAt: D.serverTimestamp(), updatedAt: D.serverTimestamp() }));
      return { code, uid };
    } catch (e) { if (!denied(e)) throw e; } // код занят, берём другой
  }
  throw fail('nocode');
}
export async function join(code, me) {
  const { name } = me;
  await ready();
  const room = (await limit(D.get(at(code)))).val();
  if (!room || !room.state || room.state.game !== 'zalp2' || Date.now() - room.createdAt > DAY) throw fail('notfound');
  if (Object.values(room.state.players || {}).some(p => p && p.id === uid)) return { code, uid };
  if (room.state.started) throw fail('started');
  try { await limit(D.set(at(code + '/members/' + uid), true)); } catch (e) { throw denied(e) ? fail('started') : e; }
  await D.set(at(code + '/names/' + uid), name);
  const r = await limit(D.runTransaction(at(code + '/state'), s => {
    if (!s) return s; // первый вызов идёт с пустым кэшем
    const pl = Object.values(s.players || {}).filter(Boolean);
    if (pl.some(p => p.id === uid)) return s;
    if (s.started || pl.length >= s.n) return;
    pl.push({ ...me, id: uid }); s.players = pl; s.started = pl.length === s.n; s.v++; return s;
  }));
  if (!r.committed) { D.remove(at(code + '/members/' + uid)).catch(() => {}); throw fail('full'); }
  return { code, uid };
}
// Изменить состояние, только если оно всё ещё версии v
async function commit(code, v, fn) {
  const r = await D.runTransaction(at(code + '/state'), s => { if (!s) return s; if (s.v !== v) return; fn(s); s.v++; return s; }, { applyLocally: false });
  if (r.committed) D.set(at(code + '/updatedAt'), D.serverTimestamp()).catch(() => {});
  return r.committed;
}
export const shoot = (code, v, k, act) => commit(code, v, s => { const a = Object.values(s.shots || {}); if (a.length === k) { a.push(act); s.shots = a; } });
export const begin = (code, v) => commit(code, v, s => { const p = Object.values(s.players).filter(Boolean); s.players = p; s.n = p.length; s.started = true; });
export const again = (code, v) => commit(code, v, s => { s.seed = seed(); s.first = ((s.first | 0) + 1) % s.n; s.shots = null; });
export const react = (code, e) => D.set(at(code + '/react'), { e, k: 'e', by: uid, t: D.serverTimestamp() });
export function watch(code, h) {
  const me = at(code + '/presence/' + uid); let skip = true;
  const offs = [
    D.onValue(at(code + '/state'), s => s.val() && h.state(s.val()), () => h.conn(false)),
    D.onValue(at(code + '/presence'), s => h.presence(s.val() || {}), () => {}),
    D.onValue(at(code + '/react'), s => { if (skip) skip = false; else if (s.val()) h.react(s.val()); }, () => {}),
    D.onValue(D.ref(db, '.info/connected'), s => { const on = s.val() === true; h.conn(on); if (on) D.onDisconnect(me).remove().then(() => D.set(me, true)).catch(() => {}); }),
  ];
  return () => { offs.forEach(f => f()); D.onDisconnect(me).cancel().catch(() => {}); D.remove(me).catch(() => {}); };
}
