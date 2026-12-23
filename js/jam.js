// Tu personaje toca contigo: cada vez que rasgueas, él da un rasgueo. Si vas rápido, va rápido. Si cantas, canta.
// Funciona en cualquier pantalla donde se vea el personaje, si ya diste permiso al micrófono.
import { onMic, startMic, stopMic, strumWatcher, toneWatcher, micLevel, leakFloor } from './audio.js';

const calm = matchMedia('(prefers-reduced-motion: reduce)'), root = document.documentElement;
const hands = () => [...document.querySelectorAll('.me-hand')].filter(h => !h.closest('.tuyo, .me-parts') && h.getClientRects().length);

/* ---------- la mano: un resorte que siempre sigue desde donde está, nunca salta ---------- */
const READY = -13, DOWN = 21;       // grados: mano arriba, lista, y al terminar el golpe
let who = [], looked = 0, ang = 0, vel = 0, goal = 0, pull = 9, back = 0, gap = 1000, last = 0, down = false, note = 0, freed = [0, 0];
let sung = [], singing = false, mouth = 0, high = .02, sang = 0, sway = 0;

function stroke(now, power) {
  gap = last ? Math.min(1000, now - last) : 1000; last = now;
  const big = .85 + .3 * power;
  if (gap < 330) { down = !down; goal = (down ? DOWN : READY) * big; pull = Math.min(40, 5200 / gap); back = 0; } // rápido: abajo, arriba, abajo…
  else { down = true; goal = DOWN * big; pull = 26; back = now + Math.min(190, gap * .4); }                        // con calma: baja, y sube lista para el próximo
  fly(now);
}
function fly(now) {
  const k = note % 2; if (now < freed[k]) return; // esa nota todavía va volando
  freed[k] = now + 950; note++;
  for (const h of who) h.closest('svg').querySelectorAll('.me-notes path')[k]?.animate([{ opacity: 0, transform: 'translate(0, 10px) scale(.6)' }, { opacity: 1, transform: `translate(${k ? 8 : 3}px, -8px) scale(1)`, offset: .22 }, { opacity: 0, transform: `translate(${k ? 24 : 6}px, -46px) rotate(${k ? 18 : -14}deg)` }], { duration: 900, easing: 'ease-out' });
}
function move(now, dt) {
  if (back && now > back) { back = 0; goal = READY; pull = Math.max(9, Math.min(20, 5200 / gap)); }
  if (now - last > 1100) { goal = 0; pull = 7; }
  for (let n = Math.max(1, Math.ceil(dt / 4)), s = dt / n / 1000; n--;) { vel += (pull * pull * (goal - ang) - 1.7 * pull * vel) * s; ang += vel * s; }
  if (now - looked > 400) { looked = now; who = hands(); }
  sway += ((singing ? Math.sin(now / 330) * 2.6 : 0) - sway) * Math.min(1, dt / 160); // al cantar se mece
  for (const h of who) { h.style.rotate = ang.toFixed(2) + 'deg'; const b = h.parentNode; b.style.rotate = (ang * .1 + sway).toFixed(2) + 'deg'; b.style.translate = `0 ${(Math.max(0, ang) * .07).toFixed(2)}px`; }
}

/* ---------- el oído: golpe + notas quietas = ukulele; una voz nunca deja las notas quietas ---------- */
let raf = 0, hit = null, tone = null, floor = .002, sure = 0, waiting = 0, asked = 0, still = 0, pairs = [], then = 0;

// la voz: cinco de las últimas ocho lecturas con notas que se deslizan; para dejar de cantar, menos de dos
function voice(now, v, glide) {
  if (now - last < 120) return; // el golpe de un rasgueo también mueve las notas
  sung.push(v > Math.max(.004, floor * 1.5, leakFloor()) && glide > .3); if (sung.length > 8) sung.shift();
  const n = sung.filter(Boolean).length, was = singing; singing = n >= (was ? 2 : 5);
  if (singing !== was) { root.toggleAttribute('data-canta', singing); sang = now; }
}
function lips(now, v, dt) {
  if (!singing) { mouth = 0; return; }
  high = Math.max(.02, v, high * (1 - dt / 4000)); // la boca se abre según lo más fuerte que has cantado hace poco
  const open = Math.min(1, .22 + .9 * v / high); mouth += (open - mouth) * Math.min(1, dt / (open > mouth ? 45 : 90));
  root.style.setProperty('--boca', mouth.toFixed(2));
  if (now - last > 900 && now - sang > 650) { sang = now; fly(now); }
}

function loop() {
  raf = requestAnimationFrame(loop);
  const v = micLevel(); if (v == null) return;
  const now = performance.now(), dt = Math.min(50, now - then || 16); then = now;
  floor = Math.min(v || floor, floor * 1.003 + 1e-7); // el ruido de tu cuarto
  if (calm.matches) return;
  const h = hit(Math.max(.004, floor * 3, leakFloor())), power = Math.min(1, v * 8);
  if (now - asked >= 48) {
    const { same, glide } = tone(); voice(now, v, glide);
    asked = now; still = v > Math.max(.003, floor * 2.5, leakFloor()) && same > .7 ? still + 1 : 0;
    if (still === 2) pairs = [...pairs.filter(p => now - p < 700), now];
    // para empezar: tres lecturas quietas seguidas, o tres pares si rasgueas muy rápido. Para seguir basta con dos
    if (still >= 3 || (still === 2 && (now - sure < 900 || pairs.length > 2))) sure = now;
  }
  if (h) { if (now - sure < 700) { waiting = 0; stroke(now, power); } else waiting = now; }
  else if (waiting) { if (sure > waiting) { waiting = 0; stroke(now, power); } else if (now - waiting > 330) waiting = 0; }
  root.toggleAttribute('data-toca', now - last < 1200);
  lips(now, v, dt); move(now, dt);
}

onMic(on => {
  cancelAnimationFrame(raf); waiting = sure = last = still = vel = ang = goal = back = sway = mouth = 0; pairs = []; sung = []; singing = false; floor = .002;
  root.toggleAttribute('data-oye', on); root.removeAttribute('data-toca'); root.removeAttribute('data-canta'); // con el micrófono encendido no toca por su cuenta
  who.forEach(h => { h.style.rotate = h.parentNode.style.rotate = h.parentNode.style.translate = ''; });
  if (on) { looked = 0; hit = strumWatcher(); tone = toneWatcher(); loop(); }
});

/* ---------- el micrófono se enciende solo donde se ve el personaje; nunca pide permiso por esto ---------- */
let allowed = false, held = false, busy = false;
async function tend() {
  if (busy) return;
  // las lecciones con micrófono encienden y apagan el suyo
  const want = allowed && !calm.matches && !document.hidden && hands().length > 0 && !document.querySelector('.les-mic');
  if (want === held) return;
  if (!want) { held = false; stopMic(); return; }
  busy = true; try { await startMic(); held = true; } catch { allowed = false; } busy = false;
}
navigator.permissions?.query({ name: 'microphone' }).then(p => {
  const see = () => { allowed = p.state === 'granted'; tend(); };
  p.addEventListener('change', see); see();
  setInterval(tend, 700); document.addEventListener('visibilitychange', tend);
}, () => { });
