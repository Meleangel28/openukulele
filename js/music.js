// La música de fondo: kalimba, cuerdas suaves, bajo, un colchón y una maraca, muy bajito. Está compuesta aquí
// (tres piezas nuestras) y se toca en vivo, sin grabaciones, así que cada vuelta sale un poco distinta.
// Para que el micrófono no la confunda contigo, audio.js mide cuánto de ella entra (leakFloor).
import { stringWave } from './audio.js';

const SR = 22050, TAU = 2 * Math.PI;
const hz = m => 440 * 2 ** ((m - 69) / 12);
const tone = (secs, f) => { const d = new Float32Array(Math.round(SR * secs)); for (let i = 0; i < d.length; i++) d[i] = f(i / SR) * Math.min(1, i / 90) * Math.min(1, (d.length - i) / 900); return d; };
const VOICE = {
  // lámina de metal con caja: casi un tono puro, con un toque agudo que se va enseguida
  kalimba: m => { const w = TAU * hz(m); return tone(1.9, s => (Math.sin(w * s) * Math.exp(-s / .5) + .16 * Math.sin(2 * w * s) * Math.exp(-s / .22) + .05 * Math.sin(5.4 * w * s) * Math.exp(-s / .03)) * Math.min(1, s / .006)); },
  marimba: m => { const w = TAU * hz(m); return tone(1.1, s => (Math.sin(w * s) * Math.exp(-s / .26) + .12 * Math.sin(4 * w * s) * Math.exp(-s / .05)) * Math.min(1, s / .005)); },
  // cuerda de nailon con los agudos muy apagados
  cuerda: m => { const d = stringWave(hz(m), 1.6, SR); let a = 0, b = 0; for (let i = 0; i < d.length; i++) { a += .16 * (d[i] - a); b += .3 * (a - b); d[i] = b * 1.5; } return d; },
  bajo: m => { const w = TAU * hz(m); return tone(1.5, s => (Math.sin(w * s) + .28 * Math.sin(2 * w * s) + .08 * Math.sin(3 * w * s)) * Math.min(1, s / .02) * Math.exp(-s / .75)); },
  // colchón: sube y baja despacio, con dos voces apenas separadas
  aire: m => { const w = TAU * hz(m); return tone(4.6, s => (Math.sin(w * s) + Math.sin(w * 1.0025 * s) + .2 * Math.sin(2 * w * s)) * .5 * Math.sin(Math.PI * Math.min(1, s / 4.6)) ** 1.3); },
  maraca: () => { let a = 0, b = 0; return tone(.09, s => { const x = Math.random() * 2 - 1; a += .75 * (x - a); b += .4 * (a - b); return (a - b) * Math.sin(Math.PI * Math.min(1, s / .085)) ** 1.6; }); },
  tambor: m => { let p = 0; return tone(.3, s => { p += TAU * hz(m) * (1 + .5 * Math.exp(-s / .018)) / SR; return Math.sin(p) * Math.exp(-s / .075); }); },
};

// bpm, un acorde por compás [bajo, notas] y la melodía por compás: [tiempo, nota]
const TUNES = {
  playa: { bpm: 76, lead: 'kalimba', chords: [[48, 60, 64, 67, 71], [45, 60, 64, 67, 69], [41, 60, 65, 69, 76], [43, 59, 62, 67, 69], [40, 59, 62, 67, 71], [45, 60, 64, 67, 69], [50, 60, 62, 65, 69], [43, 60, 62, 65, 67]],
    song: [[[0, 76], [1.5, 79], [2, 81], [3.5, 79]], [[1, 76], [1.5, 74], [2, 72]], [[0, 69], [1.5, 72], [2, 74], [3.5, 76]], [[1, 74]], [[0, 79], [1.5, 76], [2, 74], [3.5, 76]], [[1, 72], [1.5, 74], [2, 76]], [[0, 77], [1.5, 76], [2, 74], [3.5, 72]], [[1, 74], [2.5, 67]]] },
  selva: { bpm: 70, lead: 'marimba', chords: [[50, 60, 65, 69, 72], [43, 59, 62, 64, 67], [50, 60, 65, 69, 72], [43, 59, 62, 64, 67], [46, 62, 65, 69, 74], [48, 60, 64, 67, 69], [45, 60, 64, 67, 69], [50, 60, 62, 65, 69]],
    song: [[[0, 69], [1, 72], [1.5, 74], [2.5, 77]], [[0, 76], [1.5, 74]], [[0, 69], [1, 72], [1.5, 74], [2.5, 81]], [[.5, 79], [2, 76]], [[0, 77], [1.5, 74], [2, 72]], [[0, 76], [1.5, 79], [2.5, 76]], [[0, 72], [1.5, 76], [2, 74]], [[0, 74]]] },
  tarde: { bpm: 80, lead: 'kalimba', chords: [[41, 60, 64, 65, 69], [40, 59, 62, 64, 67], [50, 57, 60, 65, 69], [48, 59, 60, 64, 67], [46, 57, 62, 65, 69], [45, 60, 64, 67, 69], [43, 58, 62, 65, 70], [48, 58, 60, 65, 67]],
    song: [[[0, 72], [1.5, 81], [2, 79]], [[0, 79], [1.5, 76], [2.5, 74]], [[0, 77], [1.5, 74], [2, 72]], [[0, 76]], [[0, 74], [1.5, 77], [2, 81]], [[0, 79], [1.5, 76], [2, 72]], [[0, 74], [1.5, 77], [2, 79]], [[1, 79], [2.5, 77]]] },
};
const PICK = [[0, 1], [1, 3], [1.5, 2], [2.5, 4], [3, 2]]; // el rasgueo punteado: [tiempo, qué nota del acorde]
const LEVEL = { kalimba: .3, marimba: .34, cuerda: .15, bajo: .22, aire: .075, maraca: .13, tambor: .13 };

// Lo que suena en un compás. Cada 8 compases cambia el arreglo: presentación, melodía, melodía con tambor y descanso
export function score(tune, bar, night) {
  const T = TUNES[tune], [bass, ...ch] = T.chords[bar % 8], part = Math.floor(bar / 8) % 4, out = [], add = (v, at, m, vol = 1) => out.push([v, at, m, vol]);
  add('bajo', 0, bass, 1); if (part && !night) add('bajo', 2.5, bass, .55);
  [ch[0], ch[2], ch[3]].forEach(m => add('aire', 0, m));
  PICK.forEach(([at, i], k) => { if (part < 3 || k % 2 === 0) add('cuerda', at, ch[i - 1], k ? .75 : 1); });
  if (part === 1 || part === 2) T.song[bar % 8].forEach(([at, m], k) => add(T.lead, at, m, k ? .8 : 1));
  else if (part === 3 && bar % 2) add(T.lead, 2, ch[3] + 12, .5);
  if (!night && part < 3) for (let q = 0; q < 8; q++) add('maraca', q / 2, 0, [.5, .3, 1, .35, .5, .3, 1, .45][q]);
  if (!night && part === 2) { add('tambor', 0, 50, .7); add('tambor', 1.5, 55, .5); add('tambor', 3, 50, .5); add('tambor', 3.5, 57, .4); }
  return out;
}

// La banda: se le pide seguido que deje escrito lo que viene. Sirve igual para sonar que para grabarla en una prueba
export function band(ctx, out) {
  const made = new Map(), bus = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), room = ctx.createConvolver();
  const n = Math.round(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, n, ctx.sampleRate); // un cuarto grande y suave
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let y = 0; for (let i = 0; i < n; i++) { y += .22 * ((Math.random() * 2 - 1) - y); d[i] = y * Math.exp(-i / ctx.sampleRate / .38); } }
  room.buffer = ir; dry.gain.value = .85; wet.gain.value = .5; bus.gain.value = 0; bus.connect(dry).connect(out); bus.connect(room).connect(wet).connect(out);
  const note = (v, m) => { const k = v + m; if (!made.has(k)) { const d = VOICE[v](m), b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); made.set(k, b); } return made.get(k); };
  let bar = 0, next = 0, live = [];
  return {
    bus,
    // escribe los compases que empiezan antes de «until»
    write(tune, until, night) {
      const now = ctx.currentTime; if (next < now) { next = now + .15; if (live.length) live = []; }
      while (next < until) {
        const b = 60 / (TUNES[tune].bpm * (night ? .92 : 1));
        for (const [v, at, m, vol] of score(tune, bar, night)) {
          const s = ctx.createBufferSource(), g = ctx.createGain(), swing = at % 1 === .5 ? .07 : 0; s.buffer = note(v, m);
          g.gain.value = LEVEL[v] * vol * (.88 + Math.random() * .2); s.connect(g).connect(bus);
          s.start(Math.max(now, next + (at + swing) * b + (v === 'bajo' || v === 'aire' ? 0 : Math.random() * .012))); live.push(s); s.onended = () => { g.disconnect(); live = live.filter(x => x !== s); };
        }
        next += 4 * b; bar++;
      }
    },
    // al volver empieza por el principio
    stop() { live.forEach(s => { try { s.stop(); } catch { } }); live = []; next = 0; bar = 0; },
  };
}
