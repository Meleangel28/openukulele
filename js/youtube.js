// Reproductor oficial de YouTube (IFrame Player API): gratis, sin cuenta.
import { lang } from './i18n.js';
let apiReady = null;

function loadAPI() {
  if (apiReady) return apiReady;
  apiReady = new Promise(res => {
    if (window.YT?.Player) return res();
    window.onYouTubeIframeAPIReady = () => res();
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { s.remove(); apiReady = null; }; // sin internet: la próxima vez se intenta de nuevo
    document.head.appendChild(s);
  });
  return apiReady;
}

export function videoId(url = '') {
  url = url.trim();
  if (/^[\w-]{11}$/.test(url)) return url;
  const m = url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export async function createPlayer(el, id, onError) {
  await loadAPI();
  return new Promise(res => {
    const p = new YT.Player(el, {
      videoId: id,
      playerVars: { playsinline: 1, rel: 0, modestbranding: 1, hl: lang }, // hl: botones del video en el idioma de la app
      // 101/150: el dueño no deja verlo fuera de YouTube; 100: ya no existe
      events: { onReady: () => res(p), onError: e => onError?.(e.data) },
    });
  });
}
