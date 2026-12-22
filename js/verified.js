// Canciones listas para tocar: un toque y se abren con video, letra a tiempo y acordes revisados.
//
// Aquí NO se guarda la letra de ninguna canción: solo números. «lrc» dice qué versión de LRCLIB
// usar (se pide al abrirla) y «chords» sobre qué palabra de cada renglón cae cada acorde.
//   'Am0 G4:2 C7:4' = Am en la palabra 0, G en la 4 y C en la 7; «:2» = pulsos después de que
//   empieza el renglón. Una palabra que no existe deja el acorde después del texto.
// «sum» es la huella de esa versión de LRCLIB: si alguien la cambia allá, la app se da cuenta.
import { fetchSyncedById, parseSheet, lyricLines } from './sheet.js';
import { fetchTab } from './tabs.js';
import { state, save } from './store.js';
import { videoId } from './youtube.js';
import SEALS from './seals.js';

// Riptide: verso y coro se repiten iguales; cambian solo los puntos donde entra la palabra.
const VERSE_1 = ['Am0 G4:2 C7:4', 'Am0 G4:2 C7:4', 'Am0 G3:2 C6:4', 'Am0 G3:2 C6:4', 'Am0 G1:2 C2:4', 'Am0 G3:2 C4:4'];
const VERSE_2 = ['Am0 G3:2 C7:4', 'Am1 G4:2 C8:4', 'Am1 G2:2 C4:4', 'Am1 G4:2 C7:4', 'Am0 G1:2 C2:4', 'Am0 G3:2 C4:4'];
const chorus = first => [first, 'Am4:2', 'G0 C4:2', 'Am1 G3:2 C7:4', 'Am6:2', 'G0 C5:2'];
const LADY = 'Am0 G1:2 C5:4', OH_LADY = 'Am1 G2:2 C6:4';

export const VERIFIED = [
  {
    id: 'riptide', title: 'Riptide', artist: 'Vance Joy',
    video: 'uJ_1HMAGb4k', // video oficial
    lrc: 40926622, sum: '1ff9qb6',
    capo: 1, // la grabación suena medio tono más arriba que Am G C F
    strum: 'D-D--UDU', pulse: 204, bpm: 102, // medido en la introducción, donde el ukulele suena solo: un rasgueo completo cada dos pulsos
    was: { '1jifado': 'D-DU-UDU' }, // antes de revisar el rasgueo
    intro: 'Am G C',
    sections: { 0: 'Verso 1', 6: 'Coro', 12: 'Verso 2', 18: 'Coro', 24: 'Puente', 30: 'Coro', 36: 'Coro', 42: 'Coro' },
    fix: { 12: [0, 'There\'s'] }, // esa versión trae una palabra mal oída
    chords: [
      ...VERSE_1, ...chorus(LADY), ...VERSE_2, ...chorus(LADY),
      'Am0 G6:4', 'C0 F6:4', 'Am0 G6:4', 'C0 F8:4', 'Am0 G3:2 C6:4', 'Am0 G3:2 C8:4',
      ...chorus(LADY), ...chorus(OH_LADY), ...chorus(OH_LADY),
      'Am7:3', 'G0 C5:2',
    ],
  },
];
// el último coro cierra repitiendo sus dos renglones finales: por eso son 50 y no 48

const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
export const lyricSum = lrc => hash(lrc.map(x => x.t.toFixed(2) + x.text).join('\n'));
export const fingerprint = v => hash(JSON.stringify([v.video, v.lrc, v.sum, v.capo || 0, v.intro || '', v.sections, v.fix || {}, v.chords, v.strum, v.pulse || v.bpm, ...(v.tab ? [v.tab, v.at] : [])]));
export const entry = id => VERIFIED.find(v => v.id === id);
export const sealOf = v => { const s = SEALS[v.id]; return s && s.fp === fingerprint(v) ? s : null; };
const SPEC = /^([A-G][#b]?(?:maj7|m7|m|7(?=\d))?)(\d+)(?::([\d.]+))?$/;
export const chordsOf = v => v.names || [...new Set(v.chords.join(' ').split(' ').filter(Boolean).map(x => x.match(SPEC)[1]))];

// Arma el cifrado (acordes encima de la letra) y los tiempos con la letra recién bajada.
export function build(v, lrc) {
  const beat = 60 / v.bpm, rows = [], times = {}, ct = {};
  if (v.intro) rows.push('[Intro]', v.intro.split(' ').join('    '), '');
  v.chords.forEach((spec, i) => {
    let text = lrc[i].text;
    if (v.fix?.[i]) { const w = text.split(/\s+/); w[v.fix[i][0]] = v.fix[i][1]; text = w.join(' '); }
    const starts = [...text.matchAll(/\S+/g)].map(m => m.index);
    let line = ''; ct[i] = [];
    for (const c of spec.split(' ').filter(Boolean)) {
      const [, name, word, late] = c.match(SPEC);
      const col = Math.max(starts[+word] ?? text.length + 3, line.length ? line.length + 1 : 0);
      line = line.padEnd(col) + name; ct[i].push(+(lrc[i].t + (+late || 0) * beat).toFixed(2));
    }
    if (v.sections[i]) rows.push('', `[${v.sections[i]}]`);
    rows.push(line, text); times[i] = lrc[i].t;
  });
  return { sheet: rows.join('\n').trim(), times, ct };
}

// Las que usan un cifrado publicado en vez de LRCLIB: los tiempos van por renglón. null si la hoja no es esa.
export function timed(v, sheet) {
  const lines = lyricLines(parseSheet(sheet)).filter(l => !/^\W*(intro|coro|verso|puente|final)\W*$/i.test(l.lyric));
  if (lines.length !== v.at.length) return null;
  const times = {}, ct = {};
  lines.forEach((l, i) => {
    const words = l.lyric.trim().split(/\s+/).length, secs = Math.min((v.at[i + 1] ?? v.at[i] + 6) - v.at[i], Math.max(3, words * .95)), t0 = v.at[i];
    times[l.idx] = t0; ct[l.idx] = l.chords.filter(c => !c.note).map(c => +(t0 + secs * Math.min(1, c.col / Math.max(1, l.lyric.length))).toFixed(2));
  });
  return { sheet, times, ct };
}

const same = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export const mine = v => state.songs.find(s => s.verified === v.id)
  || state.songs.find(s => same(s.title) === same(v.title) && (s.artists || []).some(a => same(a) === same(v.artist)));
// (el ajuste de tiempo no cuenta: es de cada quien, y moverlo no cambia la canción)
const mark = s => hash([s.sheet, videoId(s.youtube || ''), JSON.stringify(s.times), 0].join('|'));
// ¿Esta canción sigue tal como la preparamos? (si cambiaste el video o el cifrado, ya no)
export const intact = s => {
  const v = s.verified && entry(s.verified), old = v?.was?.[s.vfp];
  // la preparamos mejor y tú no la habías tocado: recibe el rasgueo nuevo (si ya usabas otro, se queda el tuyo)
  if (old && s.vmark === mark(s)) { if (s.strum === old) Object.assign(s, { strum: v.strum, bpm: v.pulse || v.bpm, bpmFrom: '' }); s.vfp = fingerprint(v); save(); }
  return v && s.vfp === fingerprint(v) && s.vmark === mark(s) ? v : null;
};

const KEEP = ['sheet', 'times', 'offset', 'youtube', 'tabUrl', 'strum', 'bpm', 'bpmFrom', 'lrcId', 'syncOk', 'sheetCheck', 'timesMarked', 'videoAlts', 'videoTitle', 'capo', 'ct'];
// Deja la canción lista en «Canciones». Si ya la tenías, conserva tus estrellas y guarda tu
// versión anterior para poder volver a ella. Devuelve su id.
export async function openVerified(id) {
  const v = entry(id), old = mine(v);
  if (old && intact(old)) return old.id;
  let made;
  if (v.tab) {
    made = (old?.sheet && timed(v, old.sheet)) || timed(v, (await fetchTab(v.tab)).text);
    if (!made) throw new Error('letra-cambio');
  } else {
    const f = await fetchSyncedById(v.lrc);
    if (!f) throw new Error('sin-letra');
    if (lyricSum(f.lrc) !== v.sum) throw new Error('letra-cambio');
    made = build(v, f.lrc);
  }
  const song = old || { id: v.id, title: v.title, artists: [v.artist], status: 'por-comenzar', notes: '', lastPlayed: null, playCount: 0 };
  // tu versión se guarda siempre, también si era la verificada con tus cambios (y dentro, la que tenías antes)
  if (old?.sheet) song.before = { ...Object.fromEntries(KEEP.filter(k => old[k] !== undefined).map(k => [k, old[k]])), ...(old.before ? { before: old.before } : {}) };
  Object.assign(song, made, {
    verified: v.id, vfp: fingerprint(v), youtube: 'https://www.youtube.com/watch?v=' + v.video, tabUrl: v.tab || '', offset: sealOf(v)?.off || 0, // el tiempo con que se selló
    lrcId: v.lrc || null, capo: v.capo || 0, strum: v.strum, bpm: v.pulse || v.bpm, bpmFrom: '', syncOk: true, sheetCheck: null, timesMarked: true, tablOk: true, ytNone: false, videoAlts: [], videoBad: [],
  });
  song.vmark = mark(song);
  if (!old) { if (state.songs.some(s => s.id === song.id)) song.id += '-lista'; state.songs.push(song); }
  save();
  return song.id;
}
// Las canciones de tu lista pasan solas a la versión preparada, una sola vez cada una: si luego vuelves a
// la tuya, se respeta. Solo en la copia del dueño, que es quien las revisa. Devuelve cuáles cambió.
// Si el sitio del cifrado pidió una pausa, no se le vuelve a preguntar en 24 horas: esto corre cada vez que abres la app.
const PAUSE = 'mi-ukulele-pausa';
export async function bringReady() {
  if (!await canSeal()) return [];
  const done = [];
  for (const v of VERIFIED) {
    const s = mine(v); if (!s || (state.brought || []).includes(v.id)) continue;
    if (!s.verified) {
      if (v.tab && Date.now() < +localStorage.getItem(PAUSE) && !(s.sheet && timed(v, s.sheet))) continue;
      try { await openVerified(v.id); done.push(s.title); }
      catch (e) { if (e.code === 'pausa') localStorage.setItem(PAUSE, Date.now() + 864e5); continue; }
    }
    (state.brought = state.brought || []).push(v.id); save();
  }
  return done;
}
export function restoreMine(song) {
  const { before: older, ...mine } = song.before || {};
  for (const k of KEEP) delete song[k];
  Object.assign(song, { sheet: '', times: {}, offset: 0, youtube: '', tabUrl: '' }, mine);
  for (const k of ['before', 'verified', 'vfp', 'vmark', 'review']) delete song[k];
  if (older) song.before = older;
  save();
}

// ---------- Sellar (solo en la copia del dueño) ----------
// Solo su serve.py tiene /api/sello; en internet y en las copias públicas esto no existe.
let owner = null;
export const canSeal = () => owner ??= ['localhost', '127.0.0.1'].includes(location.hostname)
  ? fetch('api/sello').then(r => r.ok ? r.json() : null).then(x => !!x?.ok).catch(() => false) : Promise.resolve(false);
export async function seal(v, on = true, off = 0) {
  const r = await fetch('api/sello', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: v.id, fp: fingerprint(v), on, off: off || 0 }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || r.status);
  const all = await r.json();
  for (const k of Object.keys(SEALS)) delete SEALS[k];
  Object.assign(SEALS, all);
}
const SEAL_EDGE = (() => { let d = ''; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? 19.5 : 23; d += (i ? 'L' : 'M') + (24 + r * Math.sin(a)).toFixed(1) + ' ' + (24 - r * Math.cos(a)).toFixed(1); } return d + 'z'; })();
export const sealSVG = `<svg class="seal" viewBox="0 0 48 48" aria-hidden="true"><path fill="currentColor" d="${SEAL_EDGE}"/><path d="M15 24.5l6.5 6.5L34 18" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// el mismo sello, solo el borde: todavía no la revisó nadie
export const sealTodoSVG = `<svg class="seal todo" viewBox="0 0 48 48" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" d="${SEAL_EDGE}"/></svg>`;
