import { streak } from './store.js';
import { renderHome } from './views/home.js';
import { renderTuner } from './views/tuner.js';
import { renderSongList, renderSong, renderEditor } from './views/songs.js';
import { renderChordBooks } from './views/chords.js';
import { renderGame } from './views/game.js';

import { icon } from './icons.js';
import { maybeWelcome } from './welcome.js';
import { playFanfare } from './audio.js';
import { toggleMode } from './theme.js';

const view = document.getElementById('view');
// alto de la barra de arriba: las barras fijas (micrófono) se pegan justo debajo
const setTopbarH = () => document.documentElement.style.setProperty('--topbar-h', document.querySelector('.topbar').offsetHeight + 'px');
setTopbarH(); addEventListener('resize', setTopbarH);
let cleanup = null;

const TABS = [['inicio', 'hoy', 'Hoy'], ['afinador', 'afinador', 'Afinador'], ['canciones', 'canciones', 'Canciones'], ['acordes', 'acordes', 'Acordes'], ['juego', 'juego', 'Juego']];
document.getElementById('tabbar').innerHTML = TABS.map(([t, i, l]) => `<a href="#/${t}" data-tab="${t}">${icon(i)}${l}</a>`).join('');
const modeBtn = document.getElementById('mode');
const paintMode = () => { modeBtn.innerHTML = icon(document.documentElement.dataset.modo === 'oscuro' ? 'sol' : 'luna'); };
modeBtn.onclick = () => { toggleMode(); paintMode(); };
paintMode();

const routes = [
  [/^inicio$/, () => renderHome(view), 'inicio'],
  [/^afinador$/, () => renderTuner(view), 'afinador'],
  [/^canciones$/, () => renderSongList(view), 'canciones'],
  [/^cancion\/(.+)$/, m => renderSong(view, m[1]), 'canciones'],
  [/^editar\/(.+)$/, m => renderEditor(view, m[1]), 'canciones'],
  [/^acordes$/, () => renderChordBooks(view), 'acordes'],
  [/^acordes\/(.+)$/, m => renderChordBooks(view, decodeURIComponent(m[1])), 'acordes'],
  // #/juego, #/juego/oido, #/juego/reloj/do, #/juego/reloj/song-x/memoria
  [/^juego(?:\/([a-z]+))?(?:\/([^/]+))?(?:\/(memoria))?$/, m => renderGame(view, m[1], m[2] && decodeURIComponent(m[2]), m[3]), 'juego'],
];

function route() {
  const path = location.hash.replace(/^#\/?/, '') || 'inicio';
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null;
  const prevScroll = route.last === path ? scrollY : 0;
  route.last = path;
  for (const [re, fn, tab] of routes) {
    const m = path.match(re);
    if (!m) continue;
    cleanup = fn(m);
    document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
    break;
  }
  if (!cleanup && !routes.some(([re]) => re.test(path))) renderHome(view);
  window.scrollTo(0, prevScroll);
  const n = streak();
  document.getElementById('streak').textContent = n ? `${n} ${n === 1 ? 'día seguido' : 'días seguidos'}` : '';
}

window.addEventListener('hashchange', route);

// Avisos grandes: logros, protectores de racha
const queue = [];
let showing = false;
function nextAnnounce() {
  if (showing || !queue.length) return;
  showing = true;
  const a = queue.shift();
  const n = document.createElement('div');
  n.className = 'announce';
  n.innerHTML = `<span class="announce-icon">${a.icon}</span><div><b></b><small></small></div>`;
  n.querySelector('b').textContent = a.title; n.querySelector('small').textContent = a.text;
  document.body.appendChild(n);
  requestAnimationFrame(() => n.classList.add('in'));
  if (a.sound !== false && document.visibilityState === 'visible') playFanfare();
  const close = () => { n.classList.remove('in'); setTimeout(() => { n.remove(); showing = false; nextAnnounce(); }, 350); };
  n.onclick = close; setTimeout(close, 4200);
}
window.addEventListener('anuncio', e => { queue.push(e.detail); nextAnnounce(); });
// Compartir desde otra app (YouTube, el navegador) a la app instalada: abre «Nueva canción» con el enlace
{
  const qp = new URLSearchParams(location.search);
  const shared = ['url', 'text', 'title'].map(k => qp.get(k) || '').join(' ');
  const link = shared.match(/https?:\/\/\S+/)?.[0];
  if (link) {
    sessionStorage.setItem('mi-ukulele-compartido', link);
    history.replaceState(null, '', location.pathname + '#/editar/nueva');
  }
}
route();
maybeWelcome();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
}
