// Juntar dos copias del progreso en una: nada se pierde de ninguna. En lo que las dos tienen, se queda
// lo más avanzado. Se usa cuando alguien practicó en dos equipos (o navegadores) y quiere seguir con todo.
const arr = x => Array.isArray(x) ? x : [], obj = x => x && typeof x === 'object' && !Array.isArray(x) ? x : {};
const union = (a, b) => [...new Set([...arr(a), ...arr(b)])].sort();
const max = (a, b) => Math.max(+a || 0, +b || 0);
const flat = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
// junta dos objetos clave por clave; «both» decide cuando la clave está en los dos
const keys = (a, b, both) => { const r = { ...obj(a) }; for (const [k, v] of Object.entries(obj(b))) r[k] = k in r ? both(r[k], v) : v; return r; };
const best = f => (a, b) => f(b) > f(a) ? b : a;

const RANK = ['por-comenzar', 'en-proceso', 'puliendo', 'aprendida'];
const empty = v => v == null || v === '' || v === 0 || (typeof v === 'object' && !Object.keys(v).length);
// El cifrado, los tiempos y el video van juntos: mezclar los de una copia con los de la otra los descuadra.
const PACK = ['sheet', 'times', 'offset', 'youtube', 'tabUrl', 'strum', 'bpm', 'bpmFrom', 'lrcId', 'syncOk', 'sheetCheck', 'timesMarked', 'videoAlts', 'videoTitle', 'capo', 'ct', 'verified', 'vfp', 'vmark', 'before', 'tablOk'];
const ready = s => (s.verified ? 4 : 0) + (s.sheet ? 2 : 0) + (Object.keys(obj(s.times)).length ? 1 : 0) + (s.youtube ? .5 : 0);
function song(a, b) {
  const src = ready(b) > ready(a) || (ready(b) === ready(a) && max(b.lastPlayed) > max(a.lastPlayed)) ? b : a, other = src === a ? b : a;
  const r = { ...other, ...src };
  if (src.sheet) { for (const k of PACK) if (k in src) r[k] = src[k]; else delete r[k]; }
  else for (const k of Object.keys(other)) if (empty(src[k]) && !empty(other[k])) r[k] = other[k];
  if (a.notes || b.notes) r.notes = a.notes && b.notes && a.notes !== b.notes && !a.notes.includes(b.notes) ? b.notes.includes(a.notes) ? b.notes : `${a.notes}\n${b.notes}` : a.notes?.length > (b.notes?.length || 0) ? a.notes : b.notes || a.notes;
  r.id = a.id; r.status = RANK[Math.max(RANK.indexOf(a.status), RANK.indexOf(b.status), 0)];
  r.lastPlayed = max(a.lastPlayed, b.lastPlayed) || null;
  for (const k of ['playCount', 'fullPlays']) if (a[k] || b[k]) r[k] = max(a[k], b[k]);
  if (a.playDays || b.playDays) r.playDays = union(a.playDays, b.playDays);
  return r;
}
const sameSong = (x, y) => (x.verified && x.verified === y.verified) || (flat(x.title) === flat(y.title) && (x.id === y.id || arr(x.artists).some(p => arr(y.artists).some(q => flat(p) === flat(q)))));
export function mergeSongs(a, b) {
  const out = arr(a).map(s => ({ ...s }));
  for (const s of arr(b)) {
    const i = out.findIndex(x => sameSong(x, s));
    if (i >= 0) { out[i] = song(out[i], s); continue; }
    let id = s.id, n = 2; while (out.some(x => x.id === id)) id = `${s.id}-${n++}`;
    out.push({ ...s, id });
  }
  return out;
}

export function merge(a, b) {
  if (typeof a === 'string') a = JSON.parse(a); if (typeof b === 'string') b = JSON.parse(b);
  const newest = max(...[a, b].map(d => Math.max(0, ...arr(d.log).map(x => x.at || 0)))) === Math.max(0, ...arr(b.log).map(x => x.at || 0)) ? b : a;
  const log = [...new Map([...arr(a.log), ...arr(b.log)].map(x => [x.at + '|' + x.what, x])).values()].sort((x, y) => x.at - y.at).slice(-2000);
  const days = union(a.days, b.days);
  return {
    ...a, ...b, ...(newest === a ? a : {}), // lo que solo es un gusto (el personaje, por ejemplo): lo de la copia más reciente
    songs: mergeSongs(a.songs, b.songs), days, log,
    chords: keys(a.chords, b.chords, (x, y) => ({ ...best(r => (r.good || 0) * 1000 + (r.detected || 0))(x, y), detected: max(x.detected, y.detected), last: max(x.last, y.last), bestMs: [x.bestMs, y.bestMs].filter(Boolean).sort((p, q) => p - q)[0] || null })),
    course: keys(a.course, b.course, Math.min), achievements: keys(a.achievements, b.achievements, Math.min),
    timeRecords: keys(a.timeRecords, b.timeRecords, best(r => r.best || 0)), earRecords: keys(a.earRecords, b.earRecords, best(r => r.best || 0)), records: keys(a.records, b.records, best(r => r?.best || 0)),
    changes: keys(a.changes, b.changes, best(r => r.n || 0)), daily: keys(a.daily, b.daily, best(r => r.score || 0)),
    frozen: union(a.frozen, b.frozen).filter(d => !days.includes(d)), freezeWeeks: union(a.freezeWeeks, b.freezeWeeks), freezes: max(a.freezes, b.freezes), freezeUsed: max(a.freezeUsed, b.freezeUsed),
    tuned: max(a.tuned, b.tuned) || undefined, seedVersion: max(a.seedVersion, b.seedVersion) || undefined,
  };
}
