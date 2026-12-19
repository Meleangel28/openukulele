// Micrófono, detección de nota (afinador) y de acorde (práctica y juego).
// Todo corre en el navegador: no se manda audio a ningún servidor.
import { CHORDS, pitchClasses } from './chords.js';
import { t } from './i18n.js';

let ctx = null, stream = null, analyser = null, timeBuf = null, freqBuf = null;
let users = 0;

// Varias pantallas pueden pedir el micrófono a la vez: se abre una sola vez y se comparte.
// Si dos piden a la vez mientras el navegador pregunta el permiso, esperan la misma apertura.
let opening = null;
export async function startMic() {
  users++;
  try {
    if (!analyser) { opening = opening || openMic(); await opening; }
    else if (ctx.state === 'suspended') await ctx.resume().catch(() => { });
  } catch (e) { users = Math.max(0, users - 1); throw e; }
}
async function openMic() {
  const c = new (window.AudioContext || window.webkitAudioContext)();
  let s;
  try {
    s = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
  } catch (e) { c.close(); opening = null; throw e; }
  opening = null;
  if (users === 0) { s.getTracks().forEach(t => t.stop()); c.close(); return; } // ya nadie lo quería
  if (c.state === 'suspended') await c.resume().catch(() => { });
  ctx = c; stream = s;
  const src = ctx.createMediaStreamSource(stream);
  analyser = ctx.createAnalyser();
  analyser.fftSize = 8192;
  analyser.smoothingTimeConstant = 0.5;
  src.connect(analyser);
  timeBuf = new Float32Array(analyser.fftSize);
  freqBuf = new Float32Array(analyser.frequencyBinCount);
}

// Copia del sonido del micrófono para reconocer la voz (Whisper), ya bajado a 16 kHz.
let taps = new Set(), tapNode = null;
const WORKLET = `class Tap extends AudioWorkletProcessor { process(i) { const c = i[0] && i[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; } } registerProcessor('tap', Tap);`;
export async function tapAudio(onChunk) {
  if (!analyser) throw new Error('mic');
  taps.add(onChunk);
  if (!tapNode) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await ctx.audioWorklet.addModule(url);
    tapNode = new AudioWorkletNode(ctx, 'tap');
    const ratio = ctx.sampleRate / 16000; let acc = 0, sum = 0, n = 0, out = [];
    tapNode.port.onmessage = e => {
      const x = e.data;
      for (let i = 0; i < x.length; i++) { // promedio simple = filtro + bajar a 16 kHz
        sum += x[i]; n++; acc += 1;
        if (acc >= ratio) { out.push(sum / n); acc -= ratio; sum = 0; n = 0; }
      }
      if (out.length >= 1600) { const chunk = Float32Array.from(out); out = []; taps.forEach(f => f(chunk)); }
    };
    ctx.createMediaStreamSource(stream).connect(tapNode);
    const mute = ctx.createGain(); mute.gain.value = 0; tapNode.connect(mute).connect(ctx.destination); // para que Chrome lo procese
  }
  return () => taps.delete(onChunk);
}

export function stopMic() {
  users = Math.max(0, users - 1);
  if (users > 0) return;
  stream?.getTracks().forEach(t => t.stop());
  ctx?.close();
  tapNode = null; taps = new Set();
  ctx = stream = analyser = null;
}

function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

// ---------- Nota (YIN simplificado) ----------
let pitchD = null, pitchC = null; // se reusan en cada cuadro (no crear memoria 60 veces por segundo)
export function readPitch() {
  if (!analyser) return null;
  analyser.getFloatTimeDomainData(timeBuf);
  const level = rms(timeBuf);
  if (level < 0.008) return { level, freq: null };
  const sr = ctx.sampleRate;
  const N = 2048; // ventana corta = respuesta rápida
  const buf = timeBuf.subarray(timeBuf.length - N * 2);
  const minLag = Math.floor(sr / 1000), maxLag = Math.floor(sr / 180); // 180 Hz – 1 kHz
  if (!pitchD || pitchD.length !== maxLag + 1) { pitchD = new Float32Array(maxLag + 1); pitchC = new Float32Array(maxLag + 1); }
  const d = pitchD;
  for (let lag = 1; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i < N; i++) { const x = buf[i] - buf[i + lag]; s += x * x; }
    d[lag] = s;
  }
  // diferencia normalizada acumulada
  let run = 0;
  const cmnd = pitchC;
  cmnd[0] = 1;
  for (let lag = 1; lag <= maxLag; lag++) { run += d[lag]; cmnd[lag] = d[lag] * lag / (run || 1); }
  let tau = -1;
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (cmnd[lag] < 0.15) {
      while (lag + 1 <= maxLag && cmnd[lag + 1] < cmnd[lag]) lag++;
      tau = lag; break;
    }
  }
  if (tau < 0) return { level, freq: null };
  // interpolación parabólica
  const a = cmnd[tau - 1] ?? cmnd[tau], b = cmnd[tau], c = cmnd[tau + 1] ?? cmnd[tau];
  const shift = (a - c) / (2 * (a - 2 * b + c) || 1);
  const freq = sr / (tau + (Math.abs(shift) < 1 ? shift : 0));
  return { level, freq, clarity: 1 - b };
}

const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export function freqToNote(freq) {
  const midiF = 69 + 12 * Math.log2(freq / 440);
  const midi = Math.round(midiF);
  return { midi, name: NOTES[(midi % 12 + 12) % 12], octave: Math.floor(midi / 12) - 1, cents: (midiF - midi) * 100 };
}
export const midiToFreq = m => 440 * Math.pow(2, (m - 69) / 12);

// ---------- Acorde (cromagrama) ----------
const templates = new Map();
function template(chord) {
  if (templates.has(chord.name)) return templates.get(chord.name);
  const t = new Float32Array(12);
  for (const pc of pitchClasses(chord)) {
    t[pc] += 1;
    t[(pc + 7) % 12] += 0.25; // 3er armónico (quinta)
    t[(pc + 4) % 12] += 0.1;  // 5º armónico (tercera)
  }
  templates.set(chord.name, t);
  return t;
}
function cosine(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < 12; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / (Math.sqrt(aa * bb) || 1);
}

export function readChroma() {
  if (!analyser) return null;
  analyser.getFloatTimeDomainData(timeBuf);
  const level = rms(timeBuf);
  analyser.getFloatFrequencyData(freqBuf);
  const sr = ctx.sampleRate, binHz = sr / analyser.fftSize;
  const chroma = new Float32Array(12);
  const lo = Math.floor(240 / binHz), hi = Math.ceil(1400 / binHz);
  for (let k = lo; k <= hi; k++) {
    const mag = Math.pow(10, freqBuf[k] / 20);
    const f = k * binHz;
    const pc = ((Math.round(12 * Math.log2(f / 440)) + 9) % 12 + 12) % 12;
    chroma[pc] += mag * mag;
  }
  let max = 0;
  for (let i = 0; i < 12; i++) max = Math.max(max, chroma[i]);
  if (max > 0) for (let i = 0; i < 12; i++) chroma[i] /= max;
  return { level, chroma, mono: monoScore(freqBuf, binHz, lo, hi) };
}

// ¿Suena UNA sola nota (tu voz, o una cuerda sola) o varias a la vez (un acorde)?
// Una nota sola trae armónicos que son múltiplos exactos de ella (f, 2f, 3f…) y esos
// armónicos imitan un acorde mayor. Devuelve qué parte de la energía se explica con una
// sola nota y sus armónicos: cerca de 1 = una nota; bajo = acorde de verdad.
function monoScore(db, binHz, lo, hi) {
  let top = -Infinity;
  for (let k = lo; k <= hi; k++) top = Math.max(top, db[k]);
  const peaks = [];
  for (let k = lo + 1; k < hi; k++) {
    const v = db[k];
    if (v < top - 30 || v < db[k - 1] || v < db[k + 1]) continue;
    const a = db[k - 1], c = db[k + 1], d = (a - c) / (2 * (a - 2 * v + c) || 1); // afinar la frecuencia del pico
    const f = (k + Math.max(-0.5, Math.min(0.5, d))) * binHz, e = Math.pow(10, v / 10);
    const near = peaks.find(p => Math.abs(p.f - f) / f < 0.02);
    if (near) { if (e > near.e) { near.f = f; near.e = e; } } else peaks.push({ f, e });
  }
  if (peaks.length < 2) return 1;
  peaks.sort((x, y) => y.e - x.e);
  const P = peaks.slice(0, 10), total = P.reduce((t, p) => t + p.e, 0);
  const strong = P.filter(p => p.e > P[0].e * 0.1).map(p => p.f);
  const low = Math.min(...strong);
  let best = 0;
  for (const div of [1, 2, 3]) {
    const f0 = low / div;
    if (f0 < 105) continue; // más grave que esto no es una voz cantando
    let ex = 0;
    for (const p of P) { const n = Math.round(p.f / f0); if (n >= 1 && Math.abs(p.f - n * f0) / p.f < 0.025) ex += p.e; }
    best = Math.max(best, ex / total);
  }
  return best;
}

// Devuelve el acorde que mejor coincide entre los candidatos.
// ---------- Sensibilidad del reconocimiento de acordes ----------
// estricta: casi nunca se equivoca, pero hay que tocar muy limpio.
// fácil: acepta acordes con alguna cuerda apagada o sucia; puede confundir acordes parecidos.
export const SENS = {
  estricta: { label: t('audio.sens.estricta'), score: 0.78, margin: 0.05, miss: 0.15, missPen: 0.14, minLevel: 0.014, hold: 12, mono: 0.8 },
  normal:   { label: t('audio.sens.normal'), score: 0.72, margin: 0.03, miss: 0.15, missPen: 0.12, minLevel: 0.012, hold: 9, mono: 0.85 },
  facil:    { label: t('audio.sens.facil'), score: 0.6,  margin: 0.015, miss: 0.1, missPen: 0.06, minLevel: 0.007, hold: 5, mono: 0.9 },
};
const SENS_KEY = 'mi-ukulele-sensibilidad';
export const getSens = () => SENS[localStorage.getItem(SENS_KEY)] ? localStorage.getItem(SENS_KEY) : 'normal';
export const setSens = k => localStorage.setItem(SENS_KEY, k);
export const sens = () => SENS[getSens()];

// Notas de cada acorde, calculadas una sola vez.
const chordInfoCache = new WeakMap();
function cinfo(c) {
  let i = chordInfoCache.get(c);
  if (!i) { const pcs = [...new Set(pitchClasses(c))]; i = { pcs, key: [...pcs].sort().join(',') }; chordInfoCache.set(c, i); }
  return i;
}

export function detectChord(candidates = CHORDS, minLevel = sens().minLevel) {
  const S = sens();
  const r = readChroma();
  if (!r) return null;
  if (r.level < minLevel) return { level: r.level, chord: null };
  // una sola nota (voz cantando, una cuerda sola): no es un acorde
  if (r.mono > S.mono) return { level: r.level, chord: null, mono: r.mono, single: true };
  // Un puntaje por cada conjunto distinto de notas (C alto y C suenan igual).
  const bySet = new Map();
  for (const c of candidates) {
    const { key, pcs } = cinfo(c);
    // penaliza si falta alguna nota del acorde (separa Am de Am7, F de Fmaj7…)
    let missing = 0;
    for (const pc of pcs) if (r.chroma[pc] < S.miss) missing++;
    const s = cosine(r.chroma, template(c)) - S.missPen * missing;
    if (!bySet.has(key) || bySet.get(key).s < s) bySet.set(key, { c, s });
  }
  const ranked = [...bySet.values()].sort((a, b) => b.s - a.s);
  const best = ranked[0]?.c, bestS = ranked[0]?.s ?? 0, second = ranked[1]?.s ?? 0;
  const confident = bestS > S.score && bestS - second > S.margin;
  return { level: r.level, chord: confident ? best : null, score: bestS, margin: bestS - second, mono: r.mono };
}

export function sameSound(a, b) {
  if (!a || !b) return false;
  return cinfo(a).key === cinfo(b).key;
}

// ---------- Tono de referencia ----------
let toneCtx = null;
// Reloj del audio: para programar sonidos justo a tiempo (setTimeout se atrasa en el celular).
export function toneClock() {
  toneCtx = toneCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (toneCtx.state === 'suspended') toneCtx.resume().catch(() => { });
  return toneCtx;
}
// at: en qué momento del reloj del audio debe sonar (0 = ya)
export function playTone(freq, secs = 1.6, vol = 0.25, at = 0) {
  toneCtx = toneCtx || new (window.AudioContext || window.webkitAudioContext)();
  const t0 = Math.max(toneCtx.currentTime, at);
  const g = toneCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + secs);
  g.connect(toneCtx.destination);
  [1, 2, 3].forEach((h, i) => {
    const o = toneCtx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq * h;
    const hg = toneCtx.createGain();
    hg.gain.value = [1, 0.35, 0.15][i];
    o.connect(hg).connect(g);
    o.start(t0); o.stop(t0 + secs);
  });
}

// ---------- Acorde tocado por la app (juego de oído) ----------
// Cuerda pulsada (Karplus-Strong): suena parecido a una cuerda de verdad, no a un pitido.
const OPEN_MIDI = [67, 60, 64, 69]; // G C E A
function pluck(ctx, freq, secs) {
  const sr = ctx.sampleRate, N = Math.max(2, Math.round(sr / freq));
  const buf = ctx.createBuffer(1, Math.round(sr * secs), sr), d = buf.getChannelData(0);
  const ring = new Float32Array(N);
  for (let i = 0; i < N; i++) ring[i] = Math.random() * 2 - 1;
  let p = 0;
  for (let i = 0; i < d.length; i++) {
    const nx = (p + 1) % N;
    d[i] = ring[p];
    ring[p] = 0.5 * (ring[p] + ring[nx]) * 0.9965;
    p = nx;
  }
  return buf;
}
const pluckCache = new Map();
export function playChord(chord, { down = true, gap = 0.035, vol = 0.32, secs = 2.2 } = {}) {
  toneCtx = toneCtx || new (window.AudioContext || window.webkitAudioContext)();
  toneCtx.resume?.();
  const t0 = toneCtx.currentTime + 0.03;
  const order = down ? [0, 1, 2, 3] : [3, 2, 1, 0];
  order.forEach((i, k) => {
    const f = chord.frets[i];
    if (f == null || f < 0) return;
    const midi = OPEN_MIDI[i] + f, key = midi + ':' + secs;
    if (!pluckCache.has(key)) pluckCache.set(key, pluck(toneCtx, 440 * Math.pow(2, (midi - 69) / 12), secs));
    const src = toneCtx.createBufferSource(); src.buffer = pluckCache.get(key);
    const g = toneCtx.createGain(); g.gain.value = vol;
    src.connect(g).connect(toneCtx.destination);
    src.start(t0 + k * gap);
  });
  return secs;
}

// «Ta-da» suave para logros y estrellas: campanitas que suben (do-mi-sol-do) con un brillo arriba.
let fanCtx = null;
export function playFanfare() {
  try {
    fanCtx = fanCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (fanCtx.state === 'suspended') fanCtx.resume();
    const t0 = fanCtx.currentTime + 0.02;
    const out = fanCtx.createGain(); out.gain.value = 0.16; out.connect(fanCtx.destination);
    const bell = (midi, at, dur, vol) => {
      const f = 440 * 2 ** ((midi - 69) / 12);
      for (const [mult, v] of [[1, 1], [2, 0.32], [3.01, 0.12]]) { // fundamental + armónicos = timbre de campanita
        const o = fanCtx.createOscillator(), g = fanCtx.createGain();
        o.type = 'sine'; o.frequency.value = f * mult;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * v, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, at + dur);
        o.connect(g).connect(out); o.start(at); o.stop(at + dur + 0.05);
      }
    };
    [72, 76, 79].forEach((m, i) => bell(m, t0 + i * 0.09, 0.55, 0.7));
    bell(84, t0 + 0.3, 1.3, 0.9);
    bell(91, t0 + 0.42, 0.9, 0.25);
  } catch { /* sin audio: no pasa nada */ }
}
