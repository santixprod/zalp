// Звуки синтезируются на месте, файлов нет
let ac = null, on = true; try { on = localStorage.zalp_mute !== '1'; } catch {}
export const isOn = () => on;
export function toggle() { on = !on; try { localStorage.zalp_mute = on ? '0' : '1'; } catch {} return on; }
export function wake() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch {} }
function tone(f1, f2, d, v = .15, type = 'sine', w = 0) { if (!on || !ac) return; const t = ac.currentTime + w, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d); }
let nb = null; function noise(f1, f2, d, v = .3) { if (!on || !ac) return; if (!nb) { nb = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nb.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; } const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nb; f.type = 'lowpass'; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0008, t + d); s.connect(f).connect(g).connect(ac.destination); s.start(t, Math.random() * .3); s.stop(t + d); }
export const S = {
  tick: () => tone(700, 600, .04, .05, 'triangle'), fire: () => { tone(180, 520, .13, .22, 'triangle'); noise(2400, 500, .15, .14); },
  boom: r => { noise(1600 + r * 6, 90, .25 + r / 180, .3 + r / 300); tone(150, 38, .3 + r / 250, .3); }, hurt: () => tone(1250, 1130, .3, .09), pop: () => tone(500, 950, .07, .15),
  splash: () => noise(5200, 700, .7, .26), hop: () => tone(260, 390, .09, .13, 'triangle'), steam: () => { tone(1500, 2350, .5, .08); noise(8000, 3000, .5, .15); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, .32, .14, 'triangle', i * .12)), turn: () => tone(660, 880, .12, .09, 'triangle'),
};
