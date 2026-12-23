// Los sonidos de la app: toques de botón, pasos, remo y cosas que pasan en la isla. La música va en music.js.
// Todo se calcula aquí (sin grabaciones). Son golpes cortos o ruido, nunca acordes, para que el micrófono no
// los confunda con tu ukulele. Donde se te escucha para evaluarte no hay música.
import { toneClock, own, micLevel, leakFloor } from './audio.js';
import { band as musicians } from './music.js';

const KEY = 'mi-ukulele-sonidos', SR = 22050, TAU = 2 * Math.PI;
export const LEVELS = ['todo', 'toques', 'nada'];
export const getSound = () => LEVELS.includes(localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : 'todo';
export function setSound(k) { localStorage.setItem(KEY, k); if (k !== 'nada') play('tick'); tend(); dispatchEvent(new Event('uke-sonido')); }

/* ---------- las piezas ---------- */
const rnd = () => Math.random() * 2 - 1;
const make = (secs, f) => { const d = new Float32Array(Math.round(SR * secs)); let i = 0; for (; i < d.length; i++) d[i] = f(i / SR, i); return finish(d); };
function finish(d, top = 1) { // sin chasquidos al empezar ni al terminar, y todos igual de fuertes
  const a = SR * .002, b = Math.min(d.length / 3, SR * .02); let m = 1e-9;
  for (let i = 0; i < d.length; i++) { if (i < a) d[i] *= i / a; if (d.length - i < b) d[i] *= (d.length - i) / b; m = Math.max(m, Math.abs(d[i])); }
  for (let i = 0; i < d.length; i++) d[i] *= top / m;
  return d;
}
const low = k => { let y = 0; return x => y += k * (x - y); };               // deja pasar los graves
const band = (lo, hi) => { const a = low(hi), b = low(lo); return x => { const y = a(x); return y - b(y); }; };
const wood = (f, t = .022) => make(t * 6, s => (Math.sin(TAU * f * s) + .35 * Math.sin(TAU * f * 2.76 * s) * Math.exp(-s / .006)) * Math.exp(-s / t));
const glide = (f0, f1, secs, t = secs / 3) => { let p = 0; return make(secs, s => { p += TAU * (f0 + (f1 - f0) * Math.min(1, s / secs)) / SR; return Math.sin(p) * Math.exp(-s / t); }); };
const join = (...parts) => { const n = Math.max(...parts.map(([d, at]) => d.length + Math.round(at * SR))), o = new Float32Array(n); for (const [d, at, v = 1] of parts) { const k = Math.round(at * SR); for (let i = 0; i < d.length; i++) o[k + i] += d[i] * v; } return finish(o); };
const splash = (big = 1) => { const b = band(.06, .5), n = make(.32 * big, s => b(rnd()) * Math.exp(-s / (.07 * big)) * Math.min(1, s / .012)); return join([n, 0], [glide(320, 760, .09), .05, .3], [glide(420, 980, .07), .13, .2]); };
const chirp = (f, n, gap) => join(...Array.from({ length: n }, (_, i) => [glide(f * (1 + i * .04), f * 1.28, .07, .05), i * gap, 1 - i * .12]));

// nombre: [cómo se hace, volumen, cuántas versiones distintas]. Con varias versiones no suena a máquina
export const SOUNDS = {
  tap: [i => wood([560, 610, 660][i]), .11, 3],
  tick: [i => wood([1150, 1250][i], .009), .07, 2],
  go: [() => join([wood(523, .03), 0], [wood(784, .045), .07]), .15, 1],
  back: [() => join([wood(620, .02), 0], [wood(440, .028), .06, .9]), .11, 1],
  open: [() => glide(300, 640, .1), .09, 1],
  close: [() => glide(560, 280, .1), .08, 1],
  tab0: [() => wood(523, .04), .13, 1], tab1: [() => wood(587, .04), .13, 1], tab2: [() => wood(659, .04), .13, 1], tab3: [() => wood(784, .04), .13, 1], tab4: [() => wood(880, .04), .13, 1],
  toast: [() => join([glide(420, 720, .07), 0], [glide(620, 1040, .08), .075, .8]), .09, 1],
  step: [i => { const b = band(.05, .3 + i * .03); return make(.09, s => (b(rnd()) + (Math.random() < .03 ? rnd() * .3 : 0)) * Math.exp(-s / .022) * Math.min(1, s / .008)); }, .075, 5],
  paddle: [i => { const b = band(.03, .2 + i * .03); return join([make(.42, s => b(rnd()) * Math.sin(Math.PI * Math.min(1, s / .42)) ** 2), 0], [glide(300 + i * 40, 620, .08), .26, .22]); }, .09, 3],
  whoosh: [() => { const b = band(.02, .16); return make(.55, s => b(rnd()) * Math.sin(Math.PI * Math.min(1, s / .55)) ** 2); }, .06, 1],
  splash: [i => splash(1 + i * .25), .07, 3],
  spray: [() => { const b = band(.1, .6); return make(.9, s => b(rnd()) * Math.min(1, s / .05) * Math.exp(-s / .28)); }, .045, 1],
  coco: [() => join([wood(190, .035), 0], [wood(150, .03), .13, .45], [wood(210, .02), .22, .2]), .13, 1],
  gull: [i => { const cry = k => { let p = 0; return make(.26, s => { p += TAU * ((980 + i * 90) * k + 420 * Math.sin(Math.PI * Math.min(1, s / .2))) / SR; return (Math.sin(p) + .3 * Math.sin(2 * p)) * Math.sin(Math.PI * s / .26); }); }; return join([cry(1), 0], [cry(.95), .34, .8], [cry(.9), .62, .55]); }, .03, 2],
  bird: [i => chirp([2300, 2700, 2050][i], [3, 2, 4][i], [.12, .16, .1][i]), .03, 3],
  boom: [() => { const l = low(.06), h = band(.3, .9); return make(.8, s => l(rnd()) * 3 * Math.exp(-s / .12) + (s > .12 && Math.random() < .08 ? h(rnd()) * 1.6 * Math.exp(-(s - .12) / .22) : 0)); }, .06, 1],
  plane: [() => { let p = 0; const l = low(.12); return make(3.4, s => { p += (96 - 14 * s / 3.4) / SR; return l((p % 1) * 2 - 1) * Math.sin(Math.PI * s / 3.4) ** 2; }); }, .035, 1],
  part: [() => join(...[[1047, 0, .7], [1568, .09, .8], [2093, .18, 1]].map(([f, at, v]) => [make(.7, s => (Math.sin(TAU * f * s) + .18 * Math.sin(TAU * f * 3 * s) * Math.exp(-s / .04)) * Math.exp(-s / .17)), at, v])), .13, 1], // terminaste un paso
  party: [() => join(...[1568, 1760, 2093, 2349, 2637, 3136].map((f, i) => [make(.32, s => Math.sin(TAU * f * s) * Math.exp(-s / .07)), i * .09 + Math.random() * .04, .5 + Math.random() * .4])), .045, 1],
};

/* ---------- la música según dónde estás ---------- */
const ISLE = { 1: 'playa', 2: 'playa', 3: 'tarde', 4: 'selva', 5: 'selva', 6: 'tarde', map: 'playa' };
const PLACE = { canciones: 'tarde', juego: 'playa' }; // en Acordes no: ahí la app toca ejemplos
const MUSIC = .07;

/* ---------- sonar ---------- */
let ready = false, bus = null; const made = new Map(), root = document.documentElement;
const buffer = (key, f) => { if (!made.has(key)) { const d = f(), b = toneClock().createBuffer(1, d.length, SR); b.copyToChannel(d, 0); made.set(key, b); } return made.get(key); };
const line = () => { const c = toneClock(); if (!bus) {
  bus = c.createAnalyser(); bus.connect(c.destination); const b = new Float32Array(bus.fftSize = 4096);
  own.level = () => { bus.getFloatTimeDomainData(b); let s = 0; for (const x of b) s += x * x; return Math.sqrt(s / b.length); }; // cuánto está sonando la app
} return bus; };
export function play(name, { after = 0, vol = 1 } = {}) {
  if (!ready || document.hidden || getSound() === 'nada') return;
  try {
    const [f, v, n] = SOUNDS[name], i = Math.floor(Math.random() * n), c = toneClock(), s = c.createBufferSource(), g = c.createGain();
    s.buffer = buffer(name + i, () => f(i)); s.playbackRate.value = n > 1 ? .95 + Math.random() * .1 : 1; g.gain.value = v * .7 * vol * (.9 + Math.random() * .1);
    s.connect(g).connect(line()); s.start(c.currentTime + after);
  } catch { /* sin audio: no pasa nada */ }
}

/* ---------- botones ---------- */
const QUIET = '.afina, .sd, .jugando, .stage, .les-mic, .les-toca, .chord-play, #demo, #hear'; // ahí suena música, o se te está oyendo
function pressed(e) {
  if (!e.isTrusted) return; // solo lo que toca la persona
  const el = e.target.closest?.('button, a[href], .spot, summary, label.btn, [role="button"], input[type="checkbox"], input[type="radio"], select, .song-row');
  if (!el || el.disabled || (el.closest(QUIET) && !el.closest('.tabbar, .topbar')) || document.querySelector('.jugando')) return;
  const tab = el.closest('.tabbar') && [...el.parentNode.children].indexOf(el);
  if (tab !== false && tab !== null && tab >= 0) return play('tab' + tab);
  if (el.matches('summary')) return play(el.parentNode.open ? 'close' : 'open');
  if (el.id === 'gear') return play(document.getElementById('settingsPop') ? 'open' : 'close');
  if (el.matches('.les-ic, .prog-back, [data-close], [data-pick=""], .welcome-skip')) return play('back');
  if (el.matches('.spot.cerrada')) return play('tap');
  if (el.matches('.go-btn, .btn.primary, .spot')) return play('go');
  if (el.matches('[role="radio"], [role="tab"], input, select, .segctl *')) return el.dataset.sound ? 0 : play('tick');
  play('tap');
}

/* ---------- lo que se mueve ---------- */
const seen = el => { const r = el.getBoundingClientRect(); return r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight; };
let stepAt = 0, rowAt = 0;
function feet(now) {
  const who = [...document.querySelectorAll('.walking, .sailing')].find(x => x.getClientRects().length && !x.closest('.saliendo, .mar'));
  if (!who) return;
  if (who.classList.contains('walking')) { if (now - stepAt > 195) { stepAt = now; play('step'); } }
  else if (now - rowAt > 1000) { rowAt = now; play('paddle'); }
}
// las animaciones de fondo avisan cada vez que empiezan otra vuelta: [sonido, en qué parte de la vuelta, segundos de descanso]
const HAPPENS = { plop: ['splash', .02, 11], spray: ['spray', .56, 14], nut: ['coco', .0248, 9], boom: ['boom', 0, 4], fly: ['gull', .22, 20], sing: ['bird', .1, 13], plane: ['plane', .13, 20] };
const heard = {}; let busyTill = 0;
function happens(e) {
  const h = HAPPENS[e.animationName]; if (!h || !ready || !ambient()) return;
  const now = performance.now(), [name, part, rest] = h, last = heard[name] || -1e9;
  const falls = name === 'splash' && now - last < 2500 && !heard.fell; // el pez salpica al salir y al caer; después, un rato de calma
  if (!falls && (now - last < rest * 1000 || now < busyTill) || !seen(e.target)) return;
  const d = parseFloat(getComputedStyle(e.target).animationDuration) || 0; if (name === 'splash') heard.fell = falls; if (!falls) heard[name] = now; busyTill = now + 1500;
  play(name === 'gull' && e.target.matches('.v-k') ? 'bird' : name, { after: d * part });
}

/* ---------- la música ---------- */
// en las lecciones, el afinador, las partidas y las canciones se te escucha o suena otra cosa: ahí no hay
const ambient = () => ready && !document.hidden && getSound() === 'todo' && !('leccion' in root.dataset) && !document.querySelector('.jugando, .sd') && (root.dataset.tab === 'inicio' || root.dataset.tab in PLACE);
let players = null, level = 0, quietAt = 0, hush = 0, limit = .012;
// apenas te oye (más fuerte que su propia música) se calla, y vuelve un rato después de que terminas
function polite(now) {
  const v = players && micLevel(); if (v == null || !players) return;
  const f = leakFloor(); if (f > .008) limit = f; if (v > Math.max(f, limit)) { hush = now + 4500; if (level) tend(); }
}
export function mixNow() {
  if (!ambient()) return {};
  const map = document.querySelector('.island-map'), tune = root.dataset.tab === 'inicio' ? map && ISLE[map.classList.contains('is-map') ? 'map' : map.dataset.isle || 1] : PLACE[root.dataset.tab];
  const you = 'toca' in root.dataset || 'canta' in root.dataset || performance.now() < hush; // tocas o cantas: la música se calla y te deja oírte
  return tune ? { [tune]: you ? 0 : MUSIC } : {};
}
function tend() {
  if (!ready) return;
  const [tune, v] = Object.entries(mixNow())[0] || [null, 0], c = toneClock(), t = c.currentTime;
  if (tune && c.state === 'running') { players = players || musicians(c, line()); players.write(tune, t + 1.2, root.dataset.modo === 'oscuro'); }
  if (!players) return;
  if (v !== level) { const g = players.bus.gain; g.cancelScheduledValues(t); g.setTargetAtTime(v, t, v > level ? 1.4 : .05); level = v; own.music = v > 0; }
  if (tune) quietAt = 0; else if (!quietAt) quietAt = t; else if (quietAt > 0 && t - quietAt > 1.5) { players.stop(); quietAt = -1; }
}

// el navegador no deja sonar nada hasta el primer toque
function wake() { if (!ready) { ready = true; toneClock(); setTimeout(tend, 250); } }
export function startSounds() {
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  document.addEventListener('click', pressed);
  document.addEventListener('animationiteration', happens); document.addEventListener('animationstart', happens);
  setInterval(() => { if (ready && !document.hidden) { feet(performance.now()); polite(performance.now()); } }, 65);
  setInterval(tend, 400); document.addEventListener('visibilitychange', tend); addEventListener('hashchange', () => setTimeout(tend, 60));
  const msg = document.getElementById('toast'); if (msg) new MutationObserver(() => { if (!msg.hidden) play('toast'); }).observe(msg, { attributes: true, attributeFilter: ['hidden'] });
}
