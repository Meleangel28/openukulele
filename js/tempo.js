// Tempo de la canción (pulsos por minuto) desde ReccoBeats: API abierta y sin clave, que también permite
// proyectos con ingresos (https://reccobeats.com/docs/documentation/terms-of-service). Se le manda solo
// el título y el artista. Puede apagarse sin aviso: si no contesta, el tempo se escribe a mano.
import { t } from './i18n.js';
const API = 'https://api.reccobeats.com/v1/';
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʻʼ’'`]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
const OTHER = /\b(live|en vivo|remix|mix|karaoke|cover|acoustic|acustic[ao]|version|instrumental|sped up|slowed)\b/;

async function get(path) {
  let r;
  try { r = await fetch(API + path, { signal: AbortSignal.timeout(20000) }); } catch { throw new Error(t('tempo.noAnswer')); }
  if (!r.ok) throw new Error(t('tempo.noAnswer'));
  return (await r.json()).content || [];
}

// De varias grabaciones, el tempo en que más coinciden. Más de 140 suele ser a doble tiempo: se usa la
// mitad, que es el pulso que se siente al tocar y es más fácil para practicar.
export function pickTempo(list) {
  const all = list.filter(x => x > 30).map(raw => { let bpm = raw; while (bpm > 140) bpm /= 2; return { bpm, raw }; });
  const near = a => all.filter(b => Math.abs(b.bpm - a.bpm) <= a.bpm * .03).length;
  const best = all.reduce((a, b) => a && near(a) >= near(b) ? a : b, null); // si empatan, la primera: la que más se parece a lo que buscaste
  return best && { bpm: Math.round(best.bpm), raw: Math.round(best.raw) };
}

// Devuelve {bpm, raw} o null si no está.
export async function findTempo(title, artist = '') {
  const name = title.replace(/\s*[([].*$/, '').trim() || title, tw = norm(name), aw = norm(artist).split(' ').filter(w => w.length > 2);
  if (!tw) return null;
  const starts = x => (norm(x.trackTitle) + ' ').startsWith(tw + ' ');
  const by = x => !aw.length || (x.artists || []).some(a => { const n = norm(a.name).split(' '); return aw.every(w => n.includes(w)); });
  let list = (await get('track/search?size=50&searchText=' + encodeURIComponent(name))).filter(x => starts(x) && by(x));
  if (!list.length && aw.length) { // título muy común: se busca entre las canciones del artista
    const who = (await get('artist/search?size=5&searchText=' + encodeURIComponent(artist))).find(a => norm(a.name) === norm(artist));
    for (let p = 0; who && p < 3 && !list.length; p++) {
      const page = await get(`artist/${who.id}/track?size=50&page=${p}`);
      list = page.filter(starts); if (page.length < 50) break;
    }
  }
  if (!list.length) return null;
  const score = x => (norm(x.trackTitle) === tw ? 0 : 1) + (OTHER.test(norm(x.trackTitle).slice(tw.length)) ? 2 : 0), top = Math.min(...list.map(score));
  const ids = list.filter(x => score(x) === top).slice(0, 5).map(x => x.id);
  return pickTempo((await get('audio-features?ids=' + ids.join(','))).map(x => x.tempo));
}
