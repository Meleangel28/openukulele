// Lee un cifrado "acordes encima de la letra" y lo dibuja.

import { t, lang } from './i18n.js';

// «C, G7, F» también cuenta; «Coro» o «Dale» no (solo terminaciones de acorde de verdad)
const CHORDISH = /^\(?[A-G](#|b)?(?:maj|min|m|M|dim|aug|sus|add|\+|°|ø|\d|b5|#5|b9|#9|#11|b13)*(?:\/[A-G](#|b)?)?\)?,?$/;
const FILLER = /^[-|x×\d.]+$/i;

// Notas entre paréntesis que no son acordes: «(x2)», «(hold)», «(strum and hold)»
const NOTE_RE = /\((?![A-G](#|b)?(?:maj|min|m|M|dim|aug|sus|add|\+|\d|\/[A-G]|#|b)*\))[^)]*\)/g;
const blankNotes = l => l.replace(NOTE_RE, x => ' '.repeat(x.length));
function isChordLine(line) {
  const toks = blankNotes(line).trim().split(/\s+/).filter(Boolean);
  return toks.length > 0 && toks.some(t => CHORDISH.test(t)) && toks.every(t => CHORDISH.test(t) || FILLER.test(t));
}
function chordsWithCols(line) {
  const out = [];
  const re = /\S+/g; let m;
  const clean = blankNotes(line);
  while ((m = re.exec(clean))) if (CHORDISH.test(m[0])) out.push({ col: m.index, name: m[0].replace(/[(),]/g, '') });
  NOTE_RE.lastIndex = 0;
  while ((m = NOTE_RE.exec(line))) out.push({ col: m.index, name: m[0], note: true });
  return out.sort((a, b) => a.col - b.col);
}

// Devuelve bloques: {type:'section', text} | {type:'line', lyric, chords:[{col,name}], idx}
// idx numera solo las líneas con letra (para la sincronización con el video).
// Renglón de tablatura (punteo): «A|-5--2---0-|», «e-----3-----». No es letra ni acordes.
export const isTabLine = l => {
  const t = l.trim();
  if (t.length < 8 || !/^[A-Ga-g]?#?\s*[|:]?[-–—0-9hpbrx/\\|~().\s]+$/.test(t)) return false;
  return (t.match(/[-–—]/g) || []).length >= Math.max(4, t.length * 0.35);
};

export function parseSheet(text = '') {
  const lines = text.replace(/\r/g, '').split('\n');
  const out = [];
  let idx = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (isTabLine(l)) {
      const prev = out[out.length - 1];
      if (prev && prev.type === 'tabl') prev.lines.push(l.trimEnd()); else out.push({ type: 'tabl', lines: [l.trimEnd()] });
      continue;
    }
    if (/^\s*\[.*\]\s*$/.test(l)) { out.push({ type: 'section', text: l.trim().slice(1, -1) }); continue; }
    if (!l.trim()) { out.push({ type: 'gap' }); continue; }
    if (isChordLine(l)) {
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !isTabLine(next) && !/^\s*\[.*\]\s*$/.test(next)) {
        out.push({ type: 'line', lyric: next, chords: chordsWithCols(l), idx: idx++ });
        i++;
      } else out.push({ type: 'chords', chords: chordsWithCols(l) });
      continue;
    }
    out.push({ type: 'line', lyric: l, chords: [], idx: idx++ });
  }
  return out;
}

export const lyricLines = blocks => blocks.filter(b => b.type === 'line');

// Antes los renglones de tablatura contaban como letra. Traduce los tiempos guardados
// con esa numbering vieja a la nueva (null si no hace falta).
export function migrateTimes(text = '', times = {}) {
  const raw = text.replace(/\r/g, '').split('\n');
  if (!raw.some(isTabLine) || !Object.keys(times).length) return null;
  const map = {}; let oldIdx = 0, newIdx = 0;
  for (let i = 0; i < raw.length; i++) {
    const l = raw[i];
    if (!l.trim() || /^\s*\[.*\]\s*$/.test(l)) continue;
    if (isChordLine(l)) {
      const next = raw[i + 1];
      if (next !== undefined && next.trim() && !isChordLine(next) && !/^\s*\[.*\]\s*$/.test(next)) {
        if (!isTabLine(next)) map[oldIdx] = newIdx++;
        oldIdx++; i++;
      }
      continue;
    }
    if (isTabLine(l)) oldIdx++; else map[oldIdx++] = newIdx++;
  }
  const out = {};
  for (const [k, v] of Object.entries(times)) if (map[k] != null) out[map[k]] = v;
  return out;
}

const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Parte la letra en segmentos que empiezan donde cae cada acorde.
function lineHTML(b) {
  // las notas («(hold)», «(x2)») no cortan la letra: van pegadas al acorde anterior
  const real = [], notes = new Map();
  for (const c of b.chords) {
    if (!c.note) { real.push({ ...c, extra: '' }); continue; }
    const prev = real[real.length - 1];
    if (prev) prev.extra += ' ' + c.name; else notes.set('start', (notes.get('start') || '') + ' ' + c.name);
  }
  // un acorde que cae en el espacio entre dos palabras va sobre la palabra siguiente
  // (si no, abre un hueco en la letra: «pretty     girls»)
  real.forEach((c, i) => {
    if (!/\s/.test(b.lyric[c.col] || '')) return;
    const m = /\S/.exec(b.lyric.slice(c.col)); if (!m) return;
    const to = c.col + m.index, next = real[i + 1];
    if (!next || next.col > to) c.col = to;
  });
  const lyric = b.lyric.padEnd(Math.max(b.lyric.length, ...real.map(c => c.col + c.name.length)), ' ');
  const cuts = [0, ...real.map(c => c.col), lyric.length].filter((v, i, a) => a.indexOf(v) === i).sort((x, y) => x - y);
  let html = notes.has('start') ? `<span class="seg"><b class="ch note">${esc(notes.get('start').trim())}</b>&nbsp;</span>` : '';
  // Cada palabra va entera (no se parte al bajar de renglón en el teléfono), aunque un acorde
  // caiga a mitad de ella: «den|tists» se dibuja como una palabra con dos trozos.
  const words = []; let cur = null;
  const closeWord = () => { if (cur) words.push(cur); cur = null; };
  for (let k = 0; k < cuts.length - 1; k++) {
    const from = cuts[k], to = cuts[k + 1];
    const ch = real.find(c => c.col === from);
    let piece = lyric.slice(from, to);
    const label = ch ? ch.name.length + (ch.extra ? ch.extra.length * 0.8 : 0) : 0;
    // el acorde necesita espacio si el texto es más corto que su nombre
    const short = ch && piece.trimEnd().length < label + 1 && k < cuts.length - 2;
    const minW = short ? ` style="min-width:${(ch.name.length * 0.62 + (ch.extra ? ch.extra.length * 0.45 : 0) + 0.45).toFixed(2)}em"` : '';
    const chHTML = ch ? `<b class="ch" data-c="${esc(ch.name)}">${esc(ch.name)}${ch.extra ? `<i class="note-x">${esc(ch.extra)}</i>` : ''}</b>` : '';
    const toks = piece.split(/(\s+)/).filter(t => t !== '');
    if (!toks.length) continue;
    toks.forEach((t, i) => {
      const space = /^\s/.test(t);
      const first = i === 0;
      if (space) {
        if (first && ch) {
          // acorde sobre espacios (por ejemplo al final de la línea): va pegado a la palabra de antes
          // ancho: el del acorde (con su nota) o el de los espacios que ocupaba, lo que sea más
          const w = Math.max(ch.name.length * 0.62 + (ch.extra ? ch.extra.length * 0.45 : 0) + 0.45, t.length * 0.5);
          const part = { ch: chHTML, text: '', minW: ` style="min-width:${w.toFixed(2)}em"` };
          const prev = cur || [...words].reverse().find(w => w !== ' ');
          if (prev) { prev.push(part); if (!cur) return; } else { words.push([part]); return; }
        }
        closeWord(); words.push(' ');
        return;
      }
      const part = { ch: first ? chHTML : '', text: t, minW: first ? minW : '' };
      // a mitad de palabra: el trozo se pega a la palabra anterior
      if (first && cur && from > 0 && !/\s/.test(lyric[from - 1])) cur.push(part);
      else { closeWord(); cur = [part]; }
    });
  }
  closeWord();
  const wHTML = t => t ? `<span class="w" data-l="${b.idx}">${esc(t)}</span>` : '&nbsp;';
  html += words.map(w => w === ' ' ? ' ' : `<span class="wd">${w.map(p => `<span class="seg"${p.minW}>${p.ch}${wHTML(p.text)}</span>`).join('')}</span>`).join('');
  return html;
}

// Las secciones se guardan como las deja cleanup.js ([Coro], [Verso 2]…); en inglés se muestran
// traducidas, sin cambiar el cifrado guardado.
const SECTION_KEYS = { 'coro': 'sheet.sec.chorus', 'pre-coro': 'sheet.sec.prechorus', 'verso': 'sheet.sec.verse', 'puente': 'sheet.sec.bridge', 'final': 'sheet.sec.outro', 'coro (otra vez)': 'sheet.sec.chorusAgain' };
export function sectionLabel(text) {
  if (lang === 'es') return text;
  const m = text.match(/^(.+?)(\s+\d+)?(\s+×\d+)?$/);
  const k = m && SECTION_KEYS[m[1].toLowerCase()];
  return k ? t(k) + (m[2] || '') + (m[3] || '') : text;
}

export function renderSheet(blocks, times = {}) {
  return blocks.map(b => {
    if (b.type === 'section') return `<div class="section">${esc(sectionLabel(b.text))}</div>`;
    if (b.type === 'gap') return '';
    if (b.type === 'tabl') return `<pre class="tabl">${esc(b.lines.join('\n'))}</pre>`;
    if (b.type === 'chords') return `<div class="ln chordonly">${b.chords.map(c => `<span class="seg"><b class="ch${c.note ? ' note' : ''}" ${c.note ? '' : `data-c="${esc(c.name)}"`}>${esc(c.name)}</b>&nbsp;</span>`).join('')}</div>`;
    const t = times[b.idx];
    return `<div class="ln ${b.chords.length ? '' : 'no-chords'} ${t != null ? 'timed' : ''}" data-l="${b.idx}">
      <span class="tm">${t != null ? fmt(t) : ''}</span>${lineHTML(b)}</div>`;
  }).join('');
}

export function fmt(t) {
  const m = Math.floor(t / 60), s = Math.floor(t % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

// ---------- Letras sincronizadas (LRCLIB) ----------
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function similarity(a, b) {
  const A = new Set(norm(a).split(' ')), B = new Set(norm(b).split(' '));
  if (!A.size || !B.size) return 0;
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  return inter / Math.max(A.size, B.size);
}

const parseLrc = txt => txt.split('\n').map(l => {
  const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/);
  return m ? { t: +m[1] * 60 + +m[2], text: m[3] } : null;
}).filter(x => x && x.text);

// Todas las versiones sincronizadas que encuentre en LRCLIB, probando varias formas del nombre
// (con y sin guiones, y el título del video de YouTube).
export async function fetchSyncedAll(title, artist, extra = '') {
  const plain = title.replace(/[-_]+/g, '');
  const queries = [...new Set([`${title} ${artist}`, `${plain} ${artist}`, plain, extra].filter(q => q && q.trim()))];
  const seen = new Set(), out = [];
  for (const q of queries) {
    const r = await fetch(`https://lrclib.net/api/search?${new URLSearchParams({ q })}`);
    const list = r.ok ? await r.json() : [];
    for (const x of list) {
      if (!x.syncedLyrics || seen.has(x.id)) continue;
      seen.add(x.id);
      out.push({ id: x.id, duration: x.duration, lrc: parseLrc(x.syncedLyrics) });
    }
    if (out.length >= 6) break;
  }
  return out;
}

// Una versión concreta de LRCLIB (la que guarda la ficha de un video).
export async function fetchSyncedById(id) {
  const r = await fetch(`https://lrclib.net/api/get/${+id}`);
  const x = r.ok ? await r.json() : null;
  return x?.syncedLyrics ? { id: x.id, duration: x.duration, lrc: parseLrc(x.syncedLyrics) } : null;
}

// Entre las versiones de LRCLIB, la que va con el video: primero las que duran lo mismo
// (±2 s, el mismo audio) si emparejan buena parte de la letra; si no, la que más líneas empareja.
export function pickSynced(lines, found, videoDur = 0) {
  const all = found.map(f => { const times = alignTimes(lines, f.lrc); return { ...f, times, n: Object.keys(times).length, d: videoDur ? Math.abs(f.duration - videoDur) : Infinity }; });
  const most = Math.max(0, ...all.map(f => f.n));
  if (!most) return null;
  const same = all.filter(f => f.d <= 2 && f.n >= most * 0.6);
  const pool = same.length ? same : all.filter(f => f.n >= most * 0.9);
  return pool.sort((a, b) => b.n - a.n || a.d - b.d)[0];
}

// Empareja tus líneas con las de LRCLIB en orden (los coros repetidos caen bien).
// Muchos cifrados parten una línea de LRCLIB en dos: la segunda mitad toma un tiempo intermedio.
const contain = (a, b) => {
  const A = norm(a).split(' ').filter(Boolean), B = new Set(norm(b).split(' '));
  return A.length ? A.filter(w => B.has(w)).length / A.length : 0;
};
export function alignTimes(lines, lrc) {
  const times = {}, N = lines.length, K = lrc.length;
  const words = lines.map(l => norm(l.lyric).split(' ').filter(Boolean).length);
  // tu línea puede ser un pedazo de la de LRCLIB
  const S = lines.map((l, i) => lrc.map(x => { const s = similarity(l.lyric, x.text); return words[i] >= 3 ? Math.max(s, contain(l.lyric, x.text) * 0.85) : s; }));
  // 1) el mejor emparejamiento de toda la canción sin devolverse en el tiempo. M: la línea i va con k;
  //    F: lo mejor hasta ahí. La misma k puede servir para dos líneas seguidas (dos mitades).
  const F = Array.from({ length: N + 1 }, () => new Float64Array(K + 1)), M = F.map(() => new Float64Array(K + 1).fill(-1));
  const half = (i, k) => i > 1 && S[i - 2][k - 1] > 0.6 && S[i - 1][k - 1] > 0.6 ? M[i - 1][k] - 0.05 : -1;
  for (let i = 1; i <= N; i++) for (let k = 1; k <= K; k++) {
    const w = S[i - 1][k - 1] - 0.34;
    if (w > 0) M[i][k] = w + Math.max(F[i - 1][k - 1], half(i, k));
    F[i][k] = Math.max(F[i][k - 1], F[i - 1][k], M[i][k]);
  }
  const at = Array(N).fill(-1), used = new Set();
  for (let i = N, k = K, two = false; i > 0 && k > 0;) {
    if (!two) { if (F[i][k] === F[i][k - 1]) { k--; continue; } if (F[i][k] === F[i - 1][k]) { i--; continue; } }
    at[i - 1] = k - 1; used.add(k - 1);
    two = half(i, k) > F[i - 1][k - 1]; i--; if (!two) k--;
  }
  // 2) lo que quedó suelto: el cifrado puede tener otro orden (el coro primero). Una línea ya usada no
  //    se repite: si no, el último coro saltaría al primero.
  for (let i = 0; i < N; i++) {
    if (at[i] >= 0 || words[i] < 2) continue;
    let gS = 0.6; for (let k = 0; k < K; k++) if (!used.has(k) && S[i][k] > gS) { gS = S[i][k]; at[i] = k; }
    if (at[i] >= 0) used.add(at[i]);
  }
  let lastK = -1;
  for (let i = 0; i < N; i++) {
    const k = at[i]; if (k < 0) continue;
    let t = lrc[k].t;
    if (k === lastK) { // segunda mitad: avanza según dónde empieza tu pedazo dentro de la línea
      const ws = norm(lrc[k].text).split(' '), pos = Math.max(0, ws.indexOf(norm(lines[i].lyric).split(' ')[0])) / Math.max(ws.length, 1);
      t = +(t + ((lrc[k + 1]?.t ?? t + 4) - t) * pos).toFixed(2);
    }
    times[lines[i].idx] = t; lastK = k;
  }
  return times;
}
