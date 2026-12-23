// El oído del afinador, para el Afinador y la primera lección. Pide una cuerda a la vez: con el ukulele muy flojo
// una G suena como E, y adivinar la cuerda por su nota daba la instrucción al revés. Usa la mediana de lo último
// que sonó, porque la nota sube un poco al pulsar y tiembla al apagarse.
import { STRINGS } from './chords.js';

export const GOOD = 7, LOOSE = 10; // centésimas de semitono: para entrar en «afinada» y para salirse
const HOLD = 420;                  // cuánto tiene que sonar bien, sumado (una lectura mala no borra lo que llevas)
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];

const TUNING_KEY = 'mi-ukulele-tuning';
export const lowG = () => localStorage.getItem(TUNING_KEY) === 'low-g';
export const saveLowG = enabled => localStorage.setItem(TUNING_KEY, enabled ? 'low-g' : 'high-g');
// Chord shapes keep their standard pitch classes; only tuning targets change.
export const tuningStrings = (low = lowG()) => low
  ? [{ ...STRINGS[0], octave: 3, midi: 55 }, ...STRINGS.slice(1)]
  : STRINGS;

export function createEar(strings = STRINGS) {
  const done = new Set(); let at = 0, win = [], held = 0, last = 0, loud = 0, hit = -1e9, ok = false;
  const clear = () => { win = []; held = 0; ok = false; };
  const next = () => { for (let k = 0; k < 4; k++) { const i = (at + k) % 4; if (!done.has(i)) return at = i; } return at; };
  return {
    done, get at() { return at; },
    // elegir otra cuerda; si ya estaba lista, se vuelve a revisar
    pick(i) { at = i; done.delete(i); clear(); },
    // una lectura { freq, level }. Devuelve null si todavía no hay nada claro que decir
    feed(p, now) {
      const dt = Math.min(50, now - last); last = now;
      if (p && p.level > loud * 1.7 + .002) { hit = now; win = []; } // la pulsaste otra vez
      loud = p ? (p.level > loud ? p.level : loud * .97) : 0;
      if (!p?.freq || now - hit < 260) return null;
      const m = 69 + 12 * Math.log2(p.freq / 440); let off = (m - strings[at].midi) * 100;
      if (Math.abs(off - 1200) < 150) off -= 1200; // a veces se oye el armónico
      if (Math.abs(off) > 900) return null;
      win.push([now, off]); while (now - win[0][0] > 320) win.shift();
      if (win.length < 5) return null;
      const v = win.map(w => w[1]), c = mid(v), wide = [...v].sort((a, b) => a - b), spread = wide[Math.floor(v.length * .85)] - wide[Math.floor(v.length * .15)];
      if (spread > 45) return null; // una voz o un ruido, o la clavija girando
      ok = Math.abs(c) <= (ok ? LOOSE : GOOD);
      held = ok && spread < 9 ? held + dt : Math.max(0, held - dt * 2);
      const other = strings.findIndex((s, k) => k !== at && Math.abs((m - s.midi) * 100) < 60), i = at;
      const r = { i, cents: c, ok, far: Math.abs(c) > 70, near: Math.abs(c) < 22, other: other >= 0 && (c > 150 || c < -250) ? other : -1, ready: false };
      if (held >= HOLD && Math.abs(c) <= GOOD) { done.add(i); r.ready = true; clear(); next(); }
      return r;
    },
  };
}
// qué decir: [clave del texto, valores]
export const advice = r => r.ok ? ['tuner.inTune'] : r.other >= 0 ? [r.cents < 0 ? 'tuner.maybeUp' : 'tuner.maybeDown', { o: STRINGS[r.other].name, s: STRINGS[r.i].name }]
  : [`tuner.${r.cents < 0 ? 'up' : 'down'}${r.far ? 'Far' : r.near ? 'Near' : ''}`];
// de centésimas a la posición en pantalla (-1 a 1): cerca de la meta se nota cada pasito, y lejos todavía se mueve
export const place = c => Math.sign(c) * Math.min(1, (Math.abs(c) / 250) ** .6);
