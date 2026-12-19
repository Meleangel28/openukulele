// Sigue tu voz: reconoce lo que cantas y busca en qué línea de la letra vas.
// Primero usa el reconocedor de Chrome (rápido, casi instantáneo). Si Chrome falla o no te
// entiende, cambia solo a Whisper, que corre dentro del navegador (más lento, pero no depende de Chrome).
import { startMic, stopMic, tapAudio } from './audio.js';

const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ' ]+/g, ' ');
const toks = s => norm(s).split(/\s+/).filter(w => w.length > 1);
const same = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && (a.startsWith(b.slice(0, 4)) && b.startsWith(a.slice(0, 4))));

const ES = /\b(que|de|el|la|los|las|y|en|me|mi|tu|te|no|por|con|para|como|una|un|yo|se|lo)\b/g;
const EN = /\b(the|and|you|i|to|me|my|of|in|it|is|that|on|your|be|with|for|but|so|im)\b/g;
export function guessLang(text) {
  const t = norm(text);
  return (t.match(ES) || []).length >= (t.match(EN) || []).length ? 'es-ES' : 'en-US';
}

export const voiceSupported = () => typeof Worker !== 'undefined' && typeof AudioWorkletNode !== 'undefined' && typeof WebAssembly !== 'undefined';

// ---------- Whisper: un solo "cerebro" por página, se descarga una vez ----------
const TINY = 'onnx-community/whisper-tiny', BASE = 'onnx-community/whisper-base';
// si tu computadora resultó lenta con el modelo mediano, se recuerda y se usa el pequeño
let MODEL = matchMedia('(pointer: coarse)').matches || localStorage.getItem('mi-ukulele-voz-modelo') === 'tiny' ? TINY : BASE;
let worker = null, ready = false, readyWaiters = [], progressCb = () => { };
function getWorker() {
  if (worker) return worker;
  worker = new Worker(new URL('./whisper-worker.js', import.meta.url), { type: 'module' });
  worker.postMessage({ type: 'load', model: MODEL });
  worker.addEventListener('message', e => {
    const m = e.data;
    if (m.type === 'progress') progressCb(m);
    if (m.type === 'ready') { ready = true; localStorage.setItem(GOT, MODEL); readyWaiters.forEach(f => f()); readyWaiters = []; }
  });
  return worker;
}
// Suelta el reconocedor (unos 100 MB de memoria) al salir de la canción. Queda guardado en el
// navegador, así que la próxima vez se vuelve a cargar sin bajarlo.
export function releaseVoice() {
  if (!worker) return;
  worker.terminate(); worker = null; ready = false; readyWaiters = [];
}
// ¿Ya se bajó alguna vez? Si no, hay que preguntar antes (son decenas de MB).
const GOT = 'mi-ukulele-voz-bajado';
function okToDownload() {
  if (ready || localStorage.getItem(GOT) === MODEL) return true;
  const mb = MODEL === TINY ? 40 : 80;
  const saver = navigator.connection?.saveData ? '\n\nTienes activado el ahorro de datos: mejor hazlo con wifi.' : '';
  return confirm(`Para seguir tu voz necesito bajar un reconocedor de unos ${mb} MB (una sola vez; después funciona sin internet).${saver}\n\n¿Lo bajo ahora?`);
}
const whenReady = () => ready ? Promise.resolve() : new Promise(r => readyWaiters.push(r));

// Frases que Whisper "inventa" cuando hay música o silencio
const FAKE = /gracias por ver|subt[ií]tul|suscr[ií]b|amara\.org|thanks for watching|thank you for watching|^\W*$/i;

export function createVoiceFollower({ lines, lang, onLine, onState = () => { }, onHeard = () => { }, onLevel = () => { }, onSpeed = () => { } }) {
  const L = lines.map(l => toks(l.lyric));
  const language = lang.startsWith('es') ? 'spanish' : 'english';
  let on = false, pos = -1, misses = 0, untap = null, busy = false, fresh = 0, timer = 0, lastHeard = 0;
  const floors = []; let lastAudio = null, lastLoud = 0, engine = '', rec = null;
  const RING = 16000 * 6; const ring = new Float32Array(RING); let filled = 0;

  // puntaje: cuántas de tus últimas palabras aparecen en la línea (las más recientes valen más)
  const score = (heard, k) => {
    const lw = L[k] || [];
    if (!lw.length) return 0;
    let s = 0;
    heard.forEach((w, i) => { if (lw.some(x => same(w, x))) s += 0.6 + 0.4 * (i / heard.length); });
    return s / Math.min(heard.length, Math.max(lw.length, 3));
  };
  function locate(text) {
    const heard = toks(text).slice(-8);
    if (heard.length < 2) return;
    const from = pos < 0 ? 0 : Math.max(0, pos - 1), to = pos < 0 ? L.length : Math.min(L.length, pos + 7);
    let best = -1, bs = 0;
    for (let k = from; k < to; k++) {
      const s = score(heard, k) - (pos >= 0 ? Math.abs(k - pos - 1) * 0.03 : 0); // preferir avanzar
      if (s > bs) { bs = s; best = k; }
    }
    if (best >= 0 && bs >= 0.45) { misses = 0; if (best !== pos) { pos = best; onLine(lines[best].idx, bs); } return; }
    if (++misses >= 3) { // perdido: busca en toda la canción
      misses = 0;
      for (let k = 0; k < L.length; k++) { const s = score(heard, k); if (s > bs) { bs = s; best = k; } }
      if (best >= 0 && bs >= 0.6 && best !== pos) { pos = best; onLine(lines[best].idx, bs); }
    }
  }

  function onChunk(c) {
    let e = 0; for (let i = 0; i < c.length; i++) e += c[i] * c[i];
    const lv = Math.sqrt(e / c.length);
    onLevel(lv); // para la barrita de volumen
    // ruido de fondo de tu cuarto: el nivel más bajo de los últimos segundos
    floors.push(lv); if (floors.length > 80) floors.shift();
    if (lv > 0.0005 && lv > Math.min(...floors) * 2.5) lastLoud = Date.now();
    if (c.length >= RING) { ring.set(c.subarray(c.length - RING)); filled = RING; }
    else { ring.copyWithin(0, c.length); ring.set(c, RING - c.length); filled = Math.min(RING, filled + c.length); }
    fresh += c.length;
  }
  const rms = (a, from) => { let s = 0; for (let i = from; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length - from)); };
  const times = [];
  const onText = e => {
    const m = e.data;
    if (m.type === 'text' && m.ms) {
      times.push(m.ms); if (times.length > 4) times.shift();
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      onSpeed(avg);
      // demasiado lento (> 2,5 s por pasada): cambiar al modelo pequeño (~40 MB, mucho más rápido)
      if (times.length >= 3 && avg > 2500 && MODEL === BASE) {
        MODEL = TINY; localStorage.setItem('mi-ukulele-voz-modelo', 'tiny');
        worker.terminate(); worker = null; ready = false; busy = false; times.length = 0;
        onState('Tu computadora va lenta con este reconocedor: cambio a uno más ligero…', 'on');
        getWorker().addEventListener('message', onText);
        whenReady().then(() => on && onState('Te escucho (reconocedor ligero). Canta…', 'on'));
        return;
      }
    }
    if (m.type === 'error') { busy = false; onState('El reconocedor de voz falló: ' + m.message, 'on'); return; }
    if (m.type !== 'text') return;
    busy = false;
    if (!on) return;
    if (FAKE.test(m.text)) { onHeard('…'); return; } // lo intentó pero no entendió nada
    lastHeard = Date.now();
    onHeard(m.text.split(/\s+/).slice(-6).join(' '));
    locate(m.text);
  };
  function tick() {
    if (!on || engine !== 'whisper' || !ready || busy) return;
    if (fresh < 16000 * 1.2 || filled < 16000 * 2) return;  // espera ~1,2 s de audio nuevo
    const win = ring.slice(RING - Math.min(filled, 16000 * 4)); // últimos 4 s
    // ¿hay voz? se compara con el ruido de fondo de tu cuarto, no con un número fijo
    // (tu micrófono puede llegar muy bajito: va sin control automático de volumen)
    const floor = floors.length ? Math.min(...floors) : 0;
    if (rms(win, win.length - 16000 * 2) < Math.max(0.0002, floor * 1.6)) { fresh = 0; return; }
    // subir el volumen para Whisper
    let peak = 0; for (let i = 0; i < win.length; i++) { const a = Math.abs(win[i]); if (a > peak) peak = a; }
    const gain = Math.min(300, 0.9 / (peak || 1));
    for (let i = 0; i < win.length; i++) win[i] *= gain;
    lastAudio = win.slice(); // para «Oír lo que me llegó»
    fresh = 0; busy = true;
    worker.postMessage({ type: 'run', audio: win, language }, [win.buffer]);
  }

  // ---------- 1) reconocedor de Chrome: responde mientras cantas ----------
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ANDROID = /Android/i.test(navigator.userAgent);
  // el micrófono propio de la app (para Whisper y la barrita de volumen)
  let micOpen = false;
  async function openTap() {
    try { await startMic(); micOpen = true; untap = await tapAudio(onChunk); return true; }
    catch { closeTap(); return false; }
  }
  function closeTap() { untap?.(); untap = null; if (micOpen) stopMic(); micOpen = false; }
  function startChrome() {
    engine = 'chrome';
    const r = rec = new SR();
    r.lang = lang; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = e => {
      if (rec !== r) return;
      const t = e.results[e.results.length - 1][0].transcript;
      lastHeard = Date.now();
      onHeard(t.trim().split(/\s+/).slice(-6).join(' '));
      locate(t);
    };
    r.onerror = e => {
      if (rec !== r || e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed') { on = false; onState('El navegador no deja usar el micrófono: revisa el permiso.', 'off'); return; }
      startWhisper(); // red, idioma no disponible, etc.
    };
    r.onend = () => { if (on && rec === r) try { r.start(); } catch { } };
    try { r.start(); } catch { startWhisper(); }
  }
  // ---------- 2) Whisper, si Chrome no funciona ----------
  async function startWhisper() {
    if (engine === 'whisper' || engine === 'none') return;
    if (rec) { const r = rec; rec = null; try { r.abort(); } catch { } }
    if (!micOpen && !(await openTap())) { engine = 'none'; onState('No pude usar el micrófono: revisa el permiso del navegador.', 'off'); return; }
    if (!okToDownload()) { engine = 'none'; onState('Sin reconocedor de voz: toca la línea donde vas y la letra sigue con el video.', 'off'); return; }
    engine = 'whisper';
    const w = getWorker();
    w.addEventListener('message', onText);
    progressCb = m => on && onState(`Chrome no me deja reconocer tu voz: uso mi propio reconocedor (se descarga una sola vez, ${m.mb} MB): ${m.pct}%`, 'on');
    if (!ready) onState('Chrome no me deja reconocer tu voz: preparo mi propio reconocedor…', 'on');
    await whenReady();
    if (on && engine === 'whisper') { lastHeard = Date.now(); onState('Te escucho (reconocedor propio, va con 1–2 s de retraso). Canta…', 'on'); }
  }

  return {
    async start() {
      if (on) return;
      on = true; lastHeard = Date.now(); engine = '';
      const chrome = SR && localStorage.getItem('mi-ukulele-voz-motor') !== 'whisper';
      // En Android, si la app abre su propio micrófono a la vez que el reconocedor de Chrome,
      // los dos chocan: Chrome entiende tarde o falla. Ahí se le deja el micrófono entero a Chrome.
      if (!(chrome && ANDROID)) {
        if (!(await openTap())) { on = false; onState('No pude usar el micrófono: revisa el permiso del navegador.', 'off'); return; }
      }
      if (!on) { closeTap(); return; }
      if (chrome) {
        startChrome();
        onState('Te escucho. Canta… (si se pierde, toca la línea donde vas)', 'on');
      } else startWhisper();
      timer = setInterval(() => {
        tick();
        const quiet = Date.now() - lastHeard;
        // Chrome no devuelve nada aunque la barrita muestra que cantas: pasar a Whisper
        if (on && engine === 'chrome' && quiet > 12000 && Date.now() - lastLoud < 3000) startWhisper();
        if (on && engine === 'whisper' && ready && quiet > 20000) onState('Te oigo pero no te entiendo. Toca ▶ para oír lo que me está llegando.', 'on');
      }, 250);
    },
    stop() {
      if (!on) return;
      on = false; clearInterval(timer);
      if (rec) { const r = rec; rec = null; try { r.abort(); } catch { } }
      worker?.removeEventListener('message', onText);
      closeTap();
      onState('', '');
    },
    setPos(idx) { const k = lines.findIndex(l => l.idx === idx); if (k >= 0) pos = k; },
    get on() { return on; },
    lastAudio: () => lastAudio,
  };
}
