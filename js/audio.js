// Micrófono, detección de nota (afinador) y de acorde (práctica y juego).
// Todo corre en el navegador: no se manda audio a ningún servidor.
import { CHORDS, pitchClasses } from './chords.js';
import { t } from './i18n.js';

let ctx = null, stream = null, analyser = null, quick = null, timeBuf = null, freqBuf = null;
let users = 0;

// Varias pantallas pueden pedir el micrófono a la vez: se abre una sola vez y se comparte.
// Si dos piden a la vez mientras el navegador pregunta el permiso, esperan la misma apertura.
let opening = null;
const micSubs = new Set(); // quién quiere saber cuándo se enciende y se apaga
export const onMic = f => { micSubs.add(f); return () => micSubs.delete(f); };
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
  quick = ctx.createAnalyser(); quick.fftSize = 4096; quick.smoothingTimeConstant = 0; src.connect(quick);
  timeBuf = new Float32Array(analyser.fftSize);
  freqBuf = new Float32Array(analyser.frequencyBinCount);
  micSubs.forEach(f => f(true));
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

// Nombre del micrófono abierto, para decir cuál es cuando no llega sonido
export const micName = () => stream?.getAudioTracks?.()[0]?.label || '';

// Volumen de este instante (los últimos 40 ms), para mostrar que el micrófono sí te oye. null = apagado
let lvBuf = null;
export function micLevel() {
  if (!analyser) return null;
  lvBuf = lvBuf || new Float32Array(2048); analyser.getFloatTimeDomainData(lvBuf);
  return rms(lvBuf);
}

// La música de la app también entra por el micrófono. Como se sabe cuánto suena (level, lo pone sfx.js), se
// aprende qué parte llega: la más baja de los últimos segundos que sonó, porque lo que tú tocas solo suma. Lo que no
// pase de ahí con holgura no cuenta como tuyo. Sin música devuelve 0 y todo se oye como siempre.
export const own = { level: null, music: false };
let outs = [], ins = [], ratios = [], leakAt = 0, leakNow = 0;
export function leakFloor() {
  const now = performance.now(); if (now - leakAt < 45 || !analyser) return leakNow;
  leakAt = now; const peak = (l, v) => { l.push([now, v]); while (now - l[0][0] > 700) l.shift(); return Math.max(...l.map(o => o[1])); };
  const top = peak(outs, own.level?.() || 0), got = peak(ins, micLevel()); if (top < 2e-4 || !own.music) return leakNow = 0;
  if (top > .002) { ratios.push(got / top); if (ratios.length > 180) ratios.shift(); }
  const l = [...ratios].sort((a, b) => a - b), part = l.length > 25 ? Math.min(3, l[Math.floor(l.length * .35)]) : 1;
  return leakNow = Math.min(.06, part * top * 2.4 + .001);
}

export function stopMic() {
  users = Math.max(0, users - 1);
  if (users > 0) return;
  stream?.getTracks().forEach(t => t.stop());
  ctx?.close();
  tapNode = null; taps = new Set(); outs = []; ins = []; ratios = []; leakNow = 0;
  ctx = stream = analyser = quick = null;
  micSubs.forEach(f => f(false));
}

function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / buf.length);
}

// ---------- Nota (YIN simplificado) ----------
let pitchD = null, pitchC = null; // se reusan en cada cuadro (no crear memoria 60 veces por segundo)
export function readPitch(minHz = 180) {
  if (!analyser) return null;
  analyser.getFloatTimeDomainData(timeBuf);
  const level = rms(timeBuf);
  if (level < 0.0018) return { level, freq: null };
  const sr = ctx.sampleRate;
  const N = 2048; // ventana corta = respuesta rápida
  const buf = timeBuf.subarray(timeBuf.length - N * 2);
  const minLag = Math.floor(sr / 1000), maxLag = Math.floor(sr / minHz); // minHz – 1 kHz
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

// ---------- Notas sueltas y golpes (para las lecciones) ----------
// Con las cuerdas al aire todavía sonando, el tono más fuerte no siempre es el último que tocaste. Por
// eso no se pregunta «qué nota suena» sino «¿acaba de sonar esta, y no otra?»: se mira cuánto subió cada
// nota en el último cuarto de segundo, y la pedida tiene que ser la que más subió. Así una cuerda vecina,
// un rasgueo completo o una voz no cuentan. El instante del golpe ensucia todas las notas a la vez, así
// que debe mantenerse unos cuadros. Medido con cuerdas reales grabadas y con el sonido de la app.
const loud = (f, w = 1.4) => { const hz = ctx.sampleRate / analyser.fftSize, k = f / hz; let v = -200; for (let i = Math.floor(k - w); i <= Math.ceil(k + w); i++) v = Math.max(v, freqBuf[i]); return v; };
const LOW = 55, HIGH = 85, HARM = [12, 19, 24, 28]; // de qué nota a cuál se compara; armónicos de una cuerda
export function noteWatcher() {
  let key = '', past = [], since = 0, ok = 0, until = 0;
  return midis => {
    if (!analyser) return false;
    const now = performance.now(), k = midis.join();
    analyser.getFloatTimeDomainData(timeBuf); analyser.getFloatFrequencyData(freqBuf);
    const v = new Float32Array(HIGH - LOW + 1); for (let i = 0; i < v.length; i++) v[i] = loud(midiToFreq(LOW + i));
    past.push([now, v]); while (now - past[0][0] > 300) past.shift();
    if (k !== key) { key = k; since = now; ok = 0; }
    const old = past.findLast(p => now - p[0] >= 210); // cómo sonaba todo hace un momento
    if (!old || now < until || now - since < 60 || rms(timeBuf) < Math.max(.003, leakFloor())) { ok = 0; return false; }
    const amp = x => 10 ** (x / 20), rise = i => Math.max(1e-9, amp(v[i]) - amp(old[1][i])), db = x => 20 * Math.log10(x);
    const mine = midis.map(m => m - LOW), up = mine.map(rise), weak = Math.min(...up); let other = 1e-9;
    for (let i = 0; i < v.length; i++) if (!midis.some(m => Math.abs(m - LOW - i) < 2 || HARM.includes(LOW + i - m))) other = Math.max(other, rise(i));
    const good = db(weak / other) > (midis.length > 1 ? 3 : 9) && db(Math.max(...up) / weak) < 15
      && mine.every((i, j) => v[i] > old[1][i] + 1.8 && v[i] > loud(midiToFreq(midis[j] - 1), .6) && v[i] > loud(midiToFreq(midis[j] + 1), .6));
    ok = good ? ok || now : 0;
    if (!ok || now - ok < 45) return false;
    ok = 0; until = now + 240; return true;
  };
}
// Cuenta rasgueos uno por uno para que tu personaje los repita. Mira 24 ms seguidos: con menos, las cuerdas
// que laten entre sí parecen dos golpes. Medido con grabaciones reales, de 60 a 300 golpes por minuto.
export function strumWatcher() {
  let past = [], last = 0;
  return min => {
    if (!analyser) return false;
    analyser.getFloatTimeDomainData(timeBuf);
    const now = performance.now(), v = rms(timeBuf.subarray(timeBuf.length - Math.round(ctx.sampleRate * .024)));
    past = past.filter(p => now - p[0] < 95);
    const hit = past.length > 2 && now - last > 130 && v > min && v > Math.min(...past.map(p => p[1])) * 2;
    if (hit) last = now;
    past.push([now, v]);
    return hit;
  };
}
// ¿Suenan cuerdas o una voz? Una cuerda deja sus notas quietas; una voz las desliza todo el tiempo. Compara con
// la lectura anterior, unos 50 ms antes, y devuelve qué parte del sonido (0 a 1) sigue igual (same) y qué parte
// se deslizó menos de un semitono (glide). Medido con grabaciones: ukulele, same cerca de 1; voces, cerca de 0.
export function toneWatcher() {
  let before = [], buf = null;
  return () => {
    if (!quick) return { same: 0, glide: 0 };
    buf = buf || new Float32Array(quick.frequencyBinCount); quick.getFloatFrequencyData(buf);
    const hz = ctx.sampleRate / quick.fftSize, found = [];
    for (let k = Math.ceil(180 / hz), end = Math.floor(1600 / hz); k < end; k++) {
      const l = buf[k - 1], c = buf[k], r = buf[k + 1];
      if (c > l && c >= r && c > -110) found.push([(k + .5 * (l - r) / (l - 2 * c + r || -1)) * hz, 10 ** (c / 10)]);
    }
    const total = found.reduce((s, p) => s + p[1], 0);
    found.sort((a, b) => b[1] - a[1]); found.length = Math.min(6, found.length);
    let all = 0, same = 0, glide = 0;
    for (const [f, e] of found) { all += e; const d = Math.min(...before.map(([g]) => Math.abs(1200 * Math.log2(f / g)))); if (d < 9) same += e; else if (d < 110) glide += e; }
    before = found;
    // un ruido (ventilador, lluvia) reparte su sonido en muchos picos: eso no es una voz
    return all ? { same: same / all, glide: all > total * .8 ? glide / all : 0 } : { same: 0, glide: 0 };
  };
}
// ¿Acabas de rasguear? El volumen de los últimos 11 ms salta sobre el de hace un momento.
// min(volumen): por debajo de lo que devuelva no cuenta (lo que suena por el parlante de la app)
export function hitWatcher(min = () => .005) {
  let past = [], last = 0;
  return () => {
    if (!analyser) return 0;
    analyser.getFloatTimeDomainData(timeBuf);
    const now = performance.now(), v = rms(timeBuf.subarray(timeBuf.length - 512));
    past = past.filter(p => now - p[0] < 110);
    const base = past.length ? Math.min(...past.map(p => p[1])) : v, low = min(v), hit = now - last > 110 && v > low && past.length > 2 && v > base * 1.55 + .002;
    past.push([now, v]); if (hit) { last = now; past = []; }
    return hit ? now : 0;
  };
}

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

// capo: con el capo puesto, un C suena esos semitonos más arriba. Se prueba con y sin él, así
// reconoce lo que tocas lo tengas puesto o no.
export function detectChord(candidates = CHORDS, minLevel = sens().minLevel, capo = 0) {
  const S = sens();
  const r = readChroma();
  if (!r) return null;
  if (r.level < minLevel) return { level: r.level, chord: null };
  const clear = byStrings(candidates, capo);
  if (clear) return { level: r.level, chord: clear, score: 1, margin: 1, mono: r.mono };
  // Un puntaje por cada conjunto distinto de notas (C alto y C suenan igual).
  const bySet = new Map();
  const up = capo ? r.chroma.map((_, pc) => r.chroma[(pc + capo) % 12]) : null;
  for (const chroma of up ? [r.chroma, up] : [r.chroma]) for (const c of candidates) {
    const { key, pcs } = cinfo(c);
    // penaliza si falta alguna nota del acorde (separa Am de Am7, F de Fmaj7…)
    let missing = 0;
    for (const pc of pcs) if (chroma[pc] < S.miss) missing++;
    const s = cosine(chroma, template(c)) - S.missPen * missing;
    if (!bySet.has(key) || bySet.get(key).s < s) bySet.set(key, { c, s });
  }
  const ranked = [...bySet.values()].sort((a, b) => b.s - a.s);
  const best = ranked[0]?.c, bestS = ranked[0]?.s ?? 0, second = ranked[1]?.s ?? 0;
  // una sola nota (voz cantando, una cuerda sola) no es un acorde. Pero un Do bien tocado se le parece
  // mucho (do-sol-do son armónicos de lo mismo): si suenan las notas de sus cuerdas, sí lo es.
  if (r.mono > S.mono && !(best && (hearsChord(best, minLevel)?.ok || (capo && hearsChord(best, minLevel, capo)?.ok)))) return { level: r.level, chord: null, mono: r.mono, single: true };
  const confident = bestS > S.score && bestS - second > S.margin;
  return { level: r.level, chord: confident ? best : null, score: bestS, margin: bestS - second, mono: r.mono };
}

// ---------- ¿Suena ESTE acorde? (lecciones) ----------
// En una lección ya se sabe qué acorde toca, así que no hace falta adivinar entre todos: se mide cada pico
// del sonido y se busca el de cada cuerda. Aguanta un micrófono bajito, cuerdas desiguales y algo
// desafinadas; una sola nota (tu voz, una cuerda) no pasa, porque le faltan las demás.
// strings: por cuerda, { cents } si suena (y cuánto se pasa o le falta) o { cents: null } si no se oye.
const OFF = 58; // centésimas de semitono que se le perdonan a cada cuerda
// Los picos del sonido de este instante y el ruido de fondo, en decibelios.
function readPeaks() {
  const hz = ctx.sampleRate / analyser.fftSize, peaks = [], floor = [];
  for (let k = Math.floor(midiToFreq(57) / hz); k * hz < midiToFreq(77.5); k++) {
    const v = freqBuf[k], a = freqBuf[k - 1], c = freqBuf[k + 1]; floor.push(v);
    if (v < a || v <= c) continue;
    peaks.push({ m: 69 + 12 * Math.log2((k + (a - c) / (2 * (a - 2 * v + c) || 1)) * hz / 440), v });
  }
  return { peaks, floor: floor.sort((x, y) => x - y)[floor.length >> 1] };
}
// En un ukulele de verdad, una cuerda puede llegar 30 dB más bajita que otra en el mismo rasgueo. Por eso
// «suena» no es sonar parecido a las demás, sino asomarse con claridad sobre el ruido de fondo.
function match(chord, up, { peaks, floor }, reach = 40) {
  const notes = chord.frets.map((f, i) => [67, 60, 64, 69][i] + f + up), mine = [...new Set(notes)].filter(m => m <= 76);
  const pick = (m, cents) => peaks.reduce((b, p) => Math.abs(p.m - m) * 100 <= cents && (!b || p.v > b.v) ? p : b, null);
  const own = m => pick(m, OFF) || (mine.includes(m - 1) || mine.includes(m + 1) ? { m, v: loud(midiToFreq(m), .6) } : null); // dos cuerdas a un semitono se funden en un solo pico
  const got = new Map(mine.map(m => [m, own(m)])), top = Math.max(...[...got.values()].map(p => p?.v ?? -200));
  const heard = m => got.get(m) && got.get(m).v > Math.max(top - reach, floor + 14);
  const pcs = mine.map(m => m % 12), dist = m => Math.min(...pcs.map(pc => { const d = ((m - pc) % 12 + 12) % 12; return Math.min(d, 12 - d); }));
  // una nota de otro acorde que suene fuerte: es otro acorde
  let odd = -200; for (const p of peaks) if (dist(p.m) * 100 > OFF) odd = Math.max(odd, p.v);
  const strings = () => notes.map(m => { if (m > 76) return { cents: 0 }; if (heard(m)) return { cents: Math.round((got.get(m).m - m) * 100) }; const p = pick(m, 130); return { cents: p && p.v > Math.max(top - 20, floor + 14) && !mine.some(o => Math.abs(p.m - o) < .58) ? Math.round((p.m - m) * 100) : null, bad: true }; });
  return { ok: mine.every(heard) && odd < top - ODD, strings };
}
const ODD = 16;
export function hearsChord(chord, minLevel = .003, up = 0) {
  if (!analyser) return null;
  analyser.getFloatTimeDomainData(timeBuf);
  const level = rms(timeBuf);
  if (level < minLevel) return { level, ok: false };
  analyser.getFloatFrequencyData(freqBuf);
  const r = match(chord, up, readPeaks());
  return { level, ok: r.ok, strings: r.strings() };
}
// Sin saber qué acorde se pide: el que explica todos los picos. Si caben dos (Do y Do7), el de más notas.
function byStrings(candidates, capo) {
  const P = readPeaks(); let best = null, n = 0;
  for (const up of capo ? [0, capo] : [0]) for (const c of candidates) { const k = cinfo(c).pcs.length; if (k > n && match(c, up, P, 34).ok) { best = c; n = k; } }
  return best;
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
// Cuerda de nailon calculada (sin grabaciones): la suma de los armónicos de una cuerda pulsada con el
// dedo, donde los agudos se apagan primero, más el golpecito de la caja de madera y un poco de cuarto.
// El tono es exacto, así que sirve de referencia para afinar.
export function stringWave(freq, secs = 2.4, sr = 22050) {
  const n = Math.round(sr * secs), d = new Float32Array(n), TAU = 2 * Math.PI;
  const long = .62 * Math.pow(330 / freq, .4); // cuánto dura la nota (las graves duran más)
  const wood = f => 1 + .7 * Math.exp(-(((f - 420) / 170) ** 2)) + .45 * Math.exp(-(((f - 980) / 300) ** 2));
  for (let h = 1; h < 24; h++) {
    const f = freq * h * Math.sqrt(1 + .00008 * (h * h - 1)); if (f > 7500) break;
    const amp = Math.abs(Math.sin(Math.PI * h * .27)) / Math.pow(h, 1.25) * wood(f) / (1 + (f / 2400) ** 2);
    const tau = long / (1 + .32 * (h - 1) + .012 * h * h), k = Math.exp(-1 / (tau * sr)), c = 2 * Math.cos(TAU * f / sr) * k, k2 = k * k;
    let y1 = 0, y2 = -amp * Math.sin(TAU * f / sr) / k; // seno que se apaga, por recurrencia: casi no gasta
    for (let i = 0; i < n; i++) { const y = c * y1 - k2 * y2; d[i] += y; y2 = y1; y1 = y; }
  }
  for (const [f, v, t] of [[215, .16, .03], [405, .13, .022], [690, .06, .012]]) for (let i = 0; i < sr * .16; i++) d[i] += v * Math.sin(TAU * f * i / sr) * Math.exp(-i / sr / t);
  let lp = 0; for (let i = 0; i < sr * .02; i++) { lp += .35 * (Math.random() * 2 - 1 - lp); d[i] += lp * .16 * Math.exp(-i / sr / .004); } // la yema del dedo
  for (const [ms, v] of [[17, .1], [29, .07], [43, .05]]) { const w = Math.round(sr * ms / 1000); let q = 0; const dry = d.slice(0, n - w); for (let i = w; i < n; i++) { q += .3 * (dry[i - w] - q); d[i] += q * v; } }
  const up = sr * .003, end = sr * .08; let top = 0;
  for (let i = 0; i < n; i++) { if (i < up) d[i] *= .5 - .5 * Math.cos(Math.PI * i / up); if (n - i < end) d[i] *= (n - i) / end; top = Math.max(top, Math.abs(d[i])); }
  for (let i = 0; i < n; i++) d[i] /= top;
  return d;
}
const waves = new Map();
let mix = null, out = null;
function sound(key, make) {
  const ctx = toneClock();
  if (!mix) { mix = ctx.createDynamicsCompressor(); mix.threshold.value = -10; mix.ratio.value = 4; out = ctx.createGain(); mix.connect(out); out.connect(ctx.destination); } // varias cuerdas juntas no se distorsionan
  if (!waves.has(key)) { const d = make(), b = ctx.createBuffer(1, d.length, 22050); b.copyToChannel(d, 0); waves.set(key, b); }
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = waves.get(key); src.connect(g).connect(mix);
  return { src, g: g.gain };
}
// apaga de una vez todo lo que la app está tocando (botón «Parar»)
export function hush() {
  if (!mix) return;
  const m = mix, g = out; mix = out = null; g.gain.setTargetAtTime(0, toneCtx.currentTime, .02); setTimeout(() => { m.disconnect(); g.disconnect(); }, 250);
}
const string = freq => sound('c' + freq.toFixed(1), () => stringWave(freq));
// toquecito de madera para contar el tiempo
const block = freq => sound('m' + freq, () => { const d = new Float32Array(2646); for (let i = 0; i < d.length; i++) { const t = i / 22050; d[i] = (Math.sin(2 * Math.PI * freq * t) + .5 * Math.sin(2 * Math.PI * freq * 1.51 * t)) * .6 * Math.exp(-t / .018) * Math.min(1, i / 12); } return d; });
// at: en qué momento del reloj del audio debe sonar (0 = ya)
export function playTone(freq, secs = 1.6, vol = 0.25, at = 0) {
  const { src, g } = secs <= .1 && freq >= 800 ? block(freq) : string(freq), t0 = Math.max(toneCtx.currentTime, at);
  g.setValueAtTime(Math.min(1, vol * 1.9), t0); g.setTargetAtTime(0, t0 + secs, secs < .1 ? .015 : .07); // se apaga como al posar la mano
  src.start(t0); src.stop(t0 + secs + .5);
}

// ---------- Acorde tocado por la app ----------
const OPEN_MIDI = [67, 60, 64, 69]; // G C E A
export function playChord(chord, { down = true, gap = 0.035, vol = 0.32, secs = 2.2 } = {}) {
  const notes = (down ? [0, 1, 2, 3] : [3, 2, 1, 0]).map((i, k) => [chord.frets[i], i, k]).filter(([f]) => f != null && f >= 0).map(([f, i, k]) => [string(midiToFreq(OPEN_MIDI[i] + f)), k]);
  const t0 = toneCtx.currentTime + 0.03;
  notes.forEach(([{ src, g }, k]) => { const t = t0 + k * gap; g.setValueAtTime(vol * 1.2, t); g.setTargetAtTime(0, t0 + secs, .09); src.start(t); src.stop(t0 + secs + .6); });
  return secs;
}

// Festejo para logros y estrellas: un arpegio de ukulele que sube (do-mi-sol-do) y un acorde al final.
export function playFanfare() {
  try {
    const run = [60, 64, 67, 72, 76].map((m, i) => [m, i * .085, .2]).concat([60, 67, 72, 76, 84].map((m, i) => [m, .56 + i * .022, .24])).map(([m, at, v]) => [string(midiToFreq(m)), at, v]);
    const t0 = toneCtx.currentTime + .03;
    run.forEach(([{ src, g }, at, v]) => { g.value = v; src.start(t0 + at); });
  } catch { /* sin audio: no pasa nada */ }
}
