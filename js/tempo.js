// Tempo de la canción (pulsos por minuto) desde Deezer: su API da el «bpm» de cada canción.
// Deezer no deja leerla con fetch desde otra página, pero sí con JSONP (un <script>), así que
// funciona sin puente ni clave.
import { t } from './i18n.js';
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

function jsonp(url) {
  return new Promise((resolve, reject) => {
    const cb = 'dz' + Math.random().toString(36).slice(2);
    const s = document.createElement('script');
    const done = () => { delete window[cb]; s.remove(); clearTimeout(timer); };
    const timer = setTimeout(() => { done(); reject(new Error(t('tempo.noAnswer'))); }, 8000);
    window[cb] = d => { done(); resolve(d); };
    s.onerror = () => { done(); reject(new Error(t('tempo.noAnswer'))); };
    s.src = url + (url.includes('?') ? '&' : '?') + 'output=jsonp&callback=' + cb;
    document.head.appendChild(s);
  });
}

// Devuelve {bpm, raw} o null. Si Deezer da más de 140 (suele contar a doble tiempo),
// usa la mitad: es el pulso que se siente al tocar y es más fácil para practicar.
export async function findTempo(title, artist = '') {
  const tw = norm(title).split(' ').filter(Boolean), aw = norm(artist).split(' ').filter(w => w.length > 2);
  const q = artist ? `artist:"${artist}" track:"${title}"` : title;
  let list = (await jsonp('https://api.deezer.com/search?q=' + encodeURIComponent(q))).data || [];
  if (!list.length && artist) list = (await jsonp('https://api.deezer.com/search?q=' + encodeURIComponent(`${artist} ${title}`))).data || [];
  const fits = x => { const t = norm(x.title), a = norm(x.artist?.name); return tw.every(w => t.includes(w)) && (!aw.length || aw.some(w => a.includes(w))); };
  for (const x of list.filter(fits).slice(0, 3)) {
    const t = await jsonp('https://api.deezer.com/track/' + x.id);
    if (t.bpm > 30) {
      let bpm = t.bpm;
      while (bpm > 140) bpm /= 2;
      return { bpm: Math.round(bpm), raw: t.bpm };
    }
  }
  return null;
}
