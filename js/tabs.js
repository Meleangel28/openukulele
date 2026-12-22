// Trae cifrados de ukulele-tabs.com y busca videos a través de un puente: el servidor local
// (serve.py) o, si la app está publicada, el puente en internet (bridge/worker.js).
import { BRIDGE } from './config.js';
import { t, lang } from './i18n.js';
// los apóstrofos se quitan sin dejar espacio: «Kamakawiwoʻole» = «kamakawiwoole»
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’ʻ`´]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const words = s => norm(s).split(' ').filter(w => w.length > 1 || /\d/.test(w));

let base = null; // '' = serve.py en esta misma dirección; otra = el puente en internet
async function tryBase(b, path) {
  let r;
  try { r = await fetch(b + path); } catch { return null; }
  if (!(r.headers.get('content-type') || '').includes('json')) return null; // aquí no hay puente
  const data = await r.json();
  if (!r.ok) {
    // «pausa»: el sitio frenó por muchas búsquedas seguidas (el puente lo avisa con 429 o con esa palabra)
    // los puentes nuevos mandan un código; los viejos, solo el texto en español
    const code = data.code || (/429|pausa/.test(data.error || '') ? 'pausa' : '');
    const known = { pausa: 'tabs.paused', 'solo-ukulele-tabs': 'tabs.onlySite', 'sin-cifrado': 'tabs.noSheet' }[code];
    throw Object.assign(new Error(known ? t(known) : data.error || 'error'), { code });
  }
  return data;
}
async function api(path) {
  const bridge = (localStorage.getItem('mi-ukulele-puente') || BRIDGE).replace(/\/$/, '');
  const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname); // serve.py solo corre en tu equipo o tu red
  const order = base !== null ? [base] : [...(local ? [''] : []), ...(bridge ? [bridge] : [])];
  for (const b of order) {
    const data = await tryBase(b, path);
    if (data !== null) { base = b; return data; }
  }
  base = null;
  throw new Error('sin-servidor');
}

// Busca el video en YouTube y ordena: primero las versiones oficiales, de audio o con letra;
// al final las en vivo, covers, tutoriales y karaokes.
export async function searchVideos(title, artist = '') {
  const list = await api('/api/ytsearch?q=' + encodeURIComponent(`${title} ${artist}`.trim()) + (lang === 'en' ? '&lang=en' : ''));
  const tw = words(title), aw = words(artist);
  const bad = /\b(live|en vivo|cover|tutorial|karaoke|reacci|reaction|remix|slowed|speed|8d|instrumental|como tocar|acordes|chords|lesson)\b/;
  const good = /\b(official|oficial|audio|lyric|lyrics|letra)\b/;
  const score = v => {
    const t = norm(v.title), all = words(v.title + ' ' + v.channel);
    let s = tw.filter(w => all.includes(w)).length / Math.max(tw.length, 1);
    s += aw.length ? 0.5 * aw.filter(w => all.includes(w)).length / aw.length : 0;
    if (good.test(t)) s += 0.3;
    if (bad.test(t)) s -= 1;
    return s;
  };
  return list.map((v, i) => ({ ...v, score: score(v) - i * 0.02 })).sort((a, b) => b.score - a.score);
}

// Del enlace de YouTube saca nombre y artista: lee el título del video y lo confirma en LRCLIB.
export async function songFromVideo(id) {
  // YouTube deja leer el título directo (oEmbed); el puente queda de respaldo
  let info;
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id));
    if (!r.ok) throw 0;
    info = await r.json();
  } catch { info = await api('/api/ytinfo?id=' + encodeURIComponent(id)); }
  let t = (info.title || '').replace(/\s*[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/\b(music video|video ?clip|visuali[sz]er|remaster(ed)?|official|oficial|original|video|lyrics?|letra|audio|hd|hq|4k)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  const channel = (info.author_name || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  const unq = x => x.replace(/^["'«“]|["'»”]$/g, '').trim();
  // «Artista - Canción» o «Canción - Artista»: los dos órdenes se usan, así que se prueban ambos
  const m = t.split(/\s*[-–—|]\s+|\s+[-–—|]\s*/).map(x => x.trim()).filter(Boolean); // «A - B», «A- B», «A -B»
  const orders = m.length >= 2
    ? [[m[0], m.slice(1).join(' ')], [m.slice(1).join(' '), m[0]]] // [artista, canción]
    : [[channel, t]];
  if (m.length >= 2) {
    // sin LRCLIB: si el canal se parece a un lado, ese lado es el artista
    const cw = words(channel), like = x => words(x).filter(w => cw.includes(w)).length;
    if (like(m.slice(1).join(' ')) > like(m[0])) orders.reverse();
  }
  let [artist, title] = orders[0].map(unq);
  // LRCLIB tiene los nombres bien escritos (tildes, mayúsculas) y dice cuál lado es la canción
  try {
    const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ q: t }));
    const list = r.ok ? await r.json() : [];
    // el nombre de LRCLIB debe ser el mismo título (sin el artista pegado ni palabras de más)
    const ok = (x, a, ti) => {
      const xw = words(x.trackName), tw = words(ti), aw = words(a);
      return tw.length && tw.every(w => xw.includes(w)) && xw.length <= tw.length + 1 && !aw.some(w => w.length > 2 && xw.includes(w) && !tw.includes(w));
    };
    // gana el orden que más entradas respaldan (LRCLIB tiene alguna subida al revés)
    const votes = orders.map(([a, ti]) => list.filter(x => ok(x, a, ti)));
    const best = votes.reduce((b, v, i) => v.length > votes[b].length ? i : b, 0);
    const hit = votes[best][0];
    if (hit) { title = hit.trackName; artist = hit.artistName; }
  } catch { }
  return { title, artists: artist.split(/\s*(?:,|&| y | feat\.? | ft\.? )\s*/i).filter(Boolean) };
}

export const fetchTab = url => api('/api/tab?url=' + encodeURIComponent(url));

// Fichas verificadas (bridge/verified.js): para un video, la versión de LRCLIB, el desfase y el
// cifrado que otras personas ya confirmaron. Van directo al puente en internet (serve.py no las tiene).
const bridgeURL = () => (localStorage.getItem('mi-ukulele-puente') || BRIDGE).replace(/\/$/, '');
export async function getVerified(video) {
  if (!bridgeURL() || !/^[\w-]{11}$/.test(video || '')) return null;
  try { const r = await fetch(`${bridgeURL()}/api/verified?v=${video}`); return r.ok ? await r.json() : null; } catch { return null; }
}
export async function sendVerified(ficha) {
  if (!bridgeURL()) return null;
  try {
    const r = await fetch(`${bridgeURL()}/api/verified`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ficha) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// Lo que otras personas dicen de una canción verificada (bridge/opinions.js). Solo viaja la respuesta.
export async function opinions(id, fp, mine) {
  if (!bridgeURL()) return null;
  try {
    const r = await fetch(`${bridgeURL()}/api/opinion` + (mine ? '' : `?id=${id}&fp=${fp}`),
      mine ? { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, fp, ...mine }) } : { cache: 'no-store' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// Busca la canción y ordena los resultados por parecido con título y artista.
export async function searchTabs(title, artist = '') {
  // el buscador del sitio solo entiende el título (con el artista no devuelve nada)
  // en inglés se buscan las páginas en inglés del sitio (mismo cifrado, la página alrededor en inglés)
  const res = await api('/api/tabsearch?q=' + encodeURIComponent(title.replace(/[-_]+/g, ' ')) + (lang === 'en' ? '&lang=en' : ''));
  const tw = words(title), aw = words(artist);
  const score = r => {
    const rt = words(r.title), ra = words(r.artist);
    const tHit = tw.filter(w => rt.includes(w)).length / Math.max(tw.length, 1);
    const extra = rt.filter(w => !tw.includes(w)).length / Math.max(rt.length, 1);
    const aHit = aw.length ? aw.filter(w => ra.includes(w)).length / aw.length : 0.5;
    return tHit * 0.65 + aHit * 0.35 - extra * 0.15;
  };
  return res.map(r => ({ ...r, score: score(r) })).sort((a, b) => b.score - a.score);
}

// Busca el mejor cifrado: prueba hasta 3 de la misma canción, los ordena y se queda con el más
// completo (comparando con la letra de LRCLIB). Devuelve {url, text, quality, msg, alts}
// o {candidates} si no está segura de cuál canción es.
export async function findSheet(song, { onStep, video } = {}) {
  const { tidySheet } = await import('./cleanup.js');
  const { fetchSyncedAll } = await import('./sheet.js');
  const artist = (song.artists || [])[0] || '';
  const lrcP = fetchSyncedAll(song.title, artist).then(l => l.map(x => x.lrc).filter(Boolean)).catch(() => null);
  const prepare = async url => { const t = await fetchTab(url); return { url, ...(await tidySheet(t.text, song.title, artist, await lrcP)) }; };
  if (song.tabUrl && /ukulele-tabs\.com/.test(song.tabUrl)) return prepare(song.tabUrl);
  // el cifrado que otras personas ya usaron con este mismo video
  const fic = video ? await getVerified(video) : null;
  if (fic?.tab) { try { return { ...(await prepare(fic.tab)), verified: true }; } catch (e) { if (e.message === 'sin-servidor') throw e; } }
  const list = await searchTabs(song.title, artist);
  const same = list.filter(r => r.score >= 0.8);
  if (!same.length) return { candidates: list.filter(r => r.score > 0.2).slice(0, 5) };
  const alts = list.filter(r => r.score > 0.5).slice(0, 8).map(({ url, title, artist }) => ({ url, title, artist }));
  let best = null, lastErr = null;
  for (const [n, c] of same.slice(0, 3).entries()) {
    onStep?.(n);
    try {
      const r = await prepare(c.url);
      if (!best || r.quality.score > best.quality.score) best = r;
      if (r.quality.ok) break;
    } catch (e) { if (e.message === 'sin-servidor' || e.code === 'pausa') throw e; lastErr = e; }
  }
  if (!best) throw lastErr || new Error(t('tabs.fetchFailed'));
  // ninguno se parece a la letra (el sitio pudo mandar otra página): mejor que elijas tú
  if (best.quality.coverage === 0) return { candidates: list.filter(r => r.score > 0.2).slice(0, 5) };
  return { ...best, alts };
}
