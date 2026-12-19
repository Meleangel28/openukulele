import { streak, applyFreezes } from './store.js';
// Cada pantalla se carga cuando la abres (antes se bajaban todas al abrir la app).
const V = {
  home: () => import('./views/home.js'),
  tuner: () => import('./views/tuner.js'),
  songs: () => import('./views/songs.js'),
  chords: () => import('./views/chords.js'),
  game: () => import('./views/game.js'),
};

import { icon } from './icons.js';
import { maybeWelcome } from './welcome.js';
import { playFanfare } from './audio.js';
import { toggleMode } from './theme.js';
import { t, tn, lang, setLang, translateDom } from './i18n.js';

const view = document.getElementById('view');
// alto de la barra de arriba: las barras fijas (micrófono) se pegan justo debajo
const setTopbarH = () => document.documentElement.style.setProperty('--topbar-h', document.querySelector('.topbar').offsetHeight + 'px');
setTopbarH(); addEventListener('resize', setTopbarH);
let cleanup = null;

translateDom();
// textos que pone el CSS (content: var(--t-…))
document.documentElement.style.setProperty('--t-paused', JSON.stringify(t('app.css.paused')));
const TABS = [['inicio', 'hoy', t('app.tab.home')], ['afinador', 'afinador', t('app.tab.tuner')], ['canciones', 'canciones', t('app.tab.songs')], ['acordes', 'acordes', t('app.tab.chords')], ['juego', 'juego', t('app.tab.game')]];
document.getElementById('tabbar').innerHTML = TABS.map(([t, i, l]) => `<a href="#/${t}" data-tab="${t}">${icon(i)}${l}</a>`).join('');
const modeBtn = document.getElementById('mode');
const paintMode = () => { modeBtn.innerHTML = icon(document.documentElement.dataset.modo === 'oscuro' ? 'sol' : 'luna'); };
modeBtn.onclick = () => { toggleMode(); paintMode(); };
paintMode();
// Idioma: un toque cambia entre español e inglés (la página se vuelve a cargar en el otro idioma)
const langBtn = document.getElementById('lang');
const other = lang === 'es' ? 'en' : 'es';
langBtn.textContent = t('app.lang.other'); // el nombre del otro idioma, escrito en ese idioma
langBtn.lang = other;
langBtn.title = t('app.lang.switch');
langBtn.onclick = () => setLang(other);

const routes = [
  [/^inicio$/, 'home', (v, m) => v.renderHome(view), 'inicio'],
  [/^afinador$/, 'tuner', v => v.renderTuner(view), 'afinador'],
  [/^canciones$/, 'songs', v => v.renderSongList(view), 'canciones'],
  [/^cancion\/(.+)$/, 'songs', (v, m) => v.renderSong(view, m[1]), 'canciones'],
  [/^editar\/(.+)$/, 'songs', (v, m) => v.renderEditor(view, m[1]), 'canciones'],
  [/^acordes$/, 'chords', v => v.renderChordBooks(view), 'acordes'],
  [/^acordes\/(.+)$/, 'chords', (v, m) => v.renderChordBooks(view, decodeURIComponent(m[1])), 'acordes'],
  // #/juego, #/juego/oido, #/juego/reloj/do, #/juego/reloj/song-x/memoria
  [/^juego(?:\/([a-z]+))?(?:\/([^/]+))?(?:\/(memoria))?$/, 'game', (v, m) => v.renderGame(view, m[1], m[2] && decodeURIComponent(m[2]), m[3]), 'juego'],
];

const paintStreak = () => {
  const n = streak();
  document.getElementById('streak').textContent = n ? tn('app.streak', n) : '';
};
let routeGen = 0;
async function route() {
  const g = ++routeGen;
  const path = location.hash.replace(/^#\/?/, '') || 'inicio';
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null;
  const prevScroll = route.last === path ? scrollY : 0;
  route.last = path;
  applyFreezes(); paintStreak();
  let [re, mod, fn, tab] = routes.find(([re]) => re.test(path)) || routes[0];
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  let v;
  try { v = await V[mod](); }
  catch { if (g === routeGen) view.innerHTML = `<p class="card">${t('app.loadError')}</p>`; return; }
  if (g !== routeGen) return; // ya pediste otra pantalla mientras esta cargaba
  cleanup = fn(v, path.match(re));
  window.scrollTo(0, prevScroll);
}

window.addEventListener('hashchange', route);
window.addEventListener('racha', paintStreak);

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
