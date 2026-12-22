// Rasgueo: patrón tipo "D-DU-UDU" → flechas, conteo y sonido.
// D o B = abajo · U o A = arriba · X o G = golpe (chuck) · - o . = silencio
import { findChord, STRINGS } from './chords.js';
import { playTone, midiToFreq, toneClock } from './audio.js';
import { t } from './i18n.js';

export const PRESETS = [
  { name: t('strum.preset.down'), p: 'D-D-D-D-' },
  { name: t('strum.preset.island'), p: 'D-DU-UDU' },
  { name: t('strum.preset.calypso'), p: 'D-DUDUDU' },
  { name: t('strum.preset.ballad'), p: 'D-D-DUDU' },
  { name: t('strum.preset.five'), p: 'D-D--UDU' },
  { name: t('strum.preset.pop'), p: 'DDUUDU' },
  { name: t('strum.preset.chuck'), p: 'D-XU-UXU' },
  { name: t('strum.preset.reggae'), p: '-U-U-U-U' },
  { name: t('strum.preset.ranchera'), p: 'D-DUDU' },
];

export function parseStrum(text = '') {
  const out = [];
  for (const ch of text.toUpperCase()) {
    if ('DB↓V'.includes(ch)) out.push('D');
    else if ('UA↑^'.includes(ch)) out.push('U');
    else if ('XG*'.includes(ch)) out.push('X');
    else if ('-._'.includes(ch)) out.push('-');
  }
  return out;
}

// Conteo para 8 (4/4 en corcheas), 6 (3/4) o 16 golpes; si no, solo números.
function counts(n) {
  const y = t('strum.and');
  if (n === 8) return ['1', y, '2', y, '3', y, '4', y];
  if (n === 6) return ['1', y, '2', y, '3', y];
  if (n === 16) return Array.from({ length: 16 }, (_, i) => i % 2 ? y : String((i / 2 % 4) + 1));
  return Array.from({ length: n }, (_, i) => String(i + 1));
}

const ARROW = {
  D: '<svg viewBox="0 0 24 40"><path d="M12 3v30M4 25l8 9 8-9"/></svg>',
  U: '<svg viewBox="0 0 24 40"><path d="M12 37V7M4 15l8-9 8 9"/></svg>',
  X: '<svg viewBox="0 0 24 40"><path d="M5 13l14 14M19 13L5 27"/></svg>',
  '-': '<svg viewBox="0 0 24 40"><circle cx="12" cy="20" r="2"/></svg>',
};
const NAME = { D: t('strum.down'), U: t('strum.up'), X: t('strum.chuck'), '-': t('strum.rest') };

// six: en 6/8 se cuenta de 1 a 6
export function strumHTML(text, big = false, six = false) {
  const s = parseStrum(text);
  if (!s.length) return '';
  const c = six ? s.map((_, i) => String(i + 1)) : counts(s.length);
  return `<div class="strum ${big ? 'big' : ''}" role="img" aria-label="${t('strum.aria', { list: s.map(k => NAME[k]).join(', ') })}">
    ${s.map((k, i) => `<div class="st st-${k}" data-i="${i}">${ARROW[k]}<span>${c[i]}</span></div>`).join('')}</div>`;
}

// Toca el patrón en bucle. onStep(i) marca el golpe actual. Devuelve stop().
export function playStrum(text, bpm = 90, chordName = 'C', onStep = () => { }) {
  const s = parseStrum(text);
  if (!s.length) return () => { };
  const chord = findChord(chordName) || findChord('C');
  const freqs = chord.frets.map((f, i) => midiToFreq(STRINGS[i].midi + f));
  const step = 60 / bpm / 2; // cada símbolo es una corchea (en segundos)
  // Se programa cada golpe con el reloj del audio, un poquito antes de que toque:
  // así el ritmo queda parejo aunque el celular atrase los temporizadores.
  const ctx = toneClock();
  let i = 0, next = ctx.currentTime + 0.06;
  const lights = new Set();
  const plan = () => {
    while (next < ctx.currentTime + 0.15) {
      const n = i % s.length, k = s[n], at = next;
      if (k === 'D' || k === 'U') {
        const order = k === 'D' ? freqs : [...freqs].reverse();
        order.forEach((f, j) => playTone(f, k === 'D' ? 0.7 : 0.45, k === 'D' ? 0.2 : 0.13, at + j * 0.014));
      } else if (k === 'X') {
        freqs.forEach(f => playTone(f * 0.5, 0.06, 0.15, at));
      }
      const lt = setTimeout(() => { lights.delete(lt); onStep(n); }, Math.max(0, (at - ctx.currentTime) * 1000));
      lights.add(lt);
      i++; next += step;
    }
  };
  plan();
  const t = setInterval(plan, 25);
  return () => { clearInterval(t); lights.forEach(clearTimeout); onStep(-1); };
}
