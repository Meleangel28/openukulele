import './jam.js';
import { face } from './islands.js';
import { streak, applyFreezes, state, importJSON } from './store.js';
import { initSync, catchGoogle, status as syncStatus } from './sync.js';
import { VERSION } from './version.js';
import { SENS_HELP } from './listen.js';
import { wear } from './character.js';
// Cada pantalla se carga cuando la abres (antes se bajaban todas al abrir la app).
const V = {
  home: () => import('./views/home.js'),
  tuner: () => import('./views/tuner.js'),
  songs: () => import('./views/songs.js'),
  chords: () => import('./views/chords.js'),
  game: () => import('./views/game.js'),
  lesson: () => import('./views/lesson.js'),
  me: () => import('./views/me.js'),
  data: () => import('./views/data.js'),
};

import { icon } from './icons.js';
import { esc as safe } from './ui.js';
import { SUPPORT } from './config.js';
import { maybeWelcome, maybeFirstSong } from './welcome.js';
import { playFanfare, SENS, getSens, setSens } from './audio.js';
import { setMode, getMode, applyMetaColor } from './theme.js';
import { startSounds, play, getSound, setSound, LEVELS } from './sfx.js';
import { t, tn, lang, setLang, translateDom } from './i18n.js';

const view = document.getElementById('view');
// alto de la barra de arriba: las barras fijas (micrófono) se pegan justo debajo
const setTopbarH = () => document.documentElement.style.setProperty('--topbar-h', document.querySelector('.topbar').offsetHeight + 'px');
setTopbarH(); addEventListener('resize', setTopbarH);
let cleanup = null;

translateDom();
wear(); // los colores de tu personaje
// Tuerca de ajustes (arriba a la derecha): idioma, claro/oscuro/automático y versión
function showNews() {
  localStorage.setItem('mi-ukulele-version', VERSION); gear.classList.remove('new');
  const box = document.createElement('div'); box.className = 'welcome'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  box.innerHTML = `<div class="welcome-card news-card">
    <button class="welcome-skip linkish small" data-close>${t('version.close')}</button>
    <div class="welcome-icon">🎉</div><h3>${t('version.newsTitle', { v: VERSION })}</h3>
    <ul>${[t('version.news.lowG'), t('version.news.hear'), t('version.news.grade'), t('version.news.fingers'), t('version.news.woman'), t('version.news.tuner'), t('version.news.sound'), t('version.news.hands'), t('version.news.mic'), t('version.news.isle'), t('version.news.both'), t('version.news.choose'), t('version.news.save'), t('version.news.account'), t('version.news.syllabus'), t('version.news.print')].map(x => `<li>${x}</li>`).join('')}</ul>
    <a class="small" href="https://github.com/Meleangel28/openukulele/releases" target="_blank" rel="noopener">${t('version.all')}</a></div>`;
  box.onclick = e => { if (e.target === box || e.target.closest('[data-close]')) box.remove(); };
  document.body.appendChild(box); box.querySelector('[data-close]').focus();
}
const gear = document.getElementById('gear');
gear.innerHTML = icon('tuerca');
gear.title = t('settings.open');
{
  const seen = localStorage.getItem('mi-ukulele-version');
  if (seen && seen !== VERSION) gear.classList.add('new'); // se actualizó: puntito hasta que mires lo nuevo
  if (!seen) localStorage.setItem('mi-ukulele-version', VERSION);
}
function openSettings() {
  if (document.getElementById('settingsPop')) return closeSettings();
  const seg = (name, opts, cur) => `<div class="segctl" role="radiogroup" aria-label="${t({ lang: 'settings.lang', mode: 'settings.mode', sens: 'settings.sens', sound: 'settings.sound' }[name])}">${opts.map(([v, l, ln]) =>
    `<button type="button" role="radio" data-${name}="${v}" aria-checked="${v === cur}" class="${v === cur ? 'on' : ''}"${ln ? ` lang="${ln}"` : ''}>${l}</button>`).join('')}</div>`;
  const pop = document.createElement('div');
  pop.id = 'settingsPop'; pop.className = 'settings-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', t('settings.title'));
  pop.innerHTML = `
    <h4>${t('settings.lang')}</h4>${seg('lang', [['es', 'Español', 'es'], ['en', 'English', 'en']], lang)}
    <h4>${t('settings.mode')}</h4>${seg('mode', [['claro', `${icon('sol')} ${t('settings.light')}`], ['oscuro', `${icon('luna')} ${t('settings.dark')}`], ['auto', t('settings.auto')]], getMode())}
    <h4>${t('settings.sound')}</h4>${seg('sound', LEVELS.map(k => [k, t({ todo: 'settings.soundAll', toques: 'settings.soundTaps', nada: 'settings.soundOff' }[k])]), getSound())}
    <h4>${t('settings.sens')}</h4>${seg('sens', Object.entries(SENS).map(([k, v]) => [k, v.label]), getSens())}
    <p class="small muted settings-hint" id="sensHint">${SENS_HELP[getSens()]}</p>
    <a class="settings-ver" href="#/datos"><span>${t('sync.page')}</span><span class="linkish">${syncStatus().code ? safe(syncStatus().name) || t('sync.set.on') : t('sync.set.off')}</span></a>
    <button type="button" class="settings-ver" data-news><span>${t('settings.version')} <b>${VERSION}</b></span><span class="linkish">${t('version.title')}${gear.classList.contains('new') ? ' <i class="dotnew-inline"></i>' : ''}</span></button>
    ${SUPPORT ? `<a class="settings-ver" href="${SUPPORT}" target="_blank" rel="noopener"><span>${t('support.like')}</span><span class="linkish">${t('support.go')}</span></a>` : ''}`;
  pop.onclick = e => {
    const l = e.target.closest('[data-lang]'), m = e.target.closest('[data-mode]'), h = e.target.closest('[data-sens]'), s = e.target.closest('[data-sound]');
    if (s) { setSound(s.dataset.sound); pop.querySelectorAll('[data-sound]').forEach(b => { const on = b === s; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
    if (h) { setSens(h.dataset.sens); pop.querySelectorAll('[data-sens]').forEach(b => { const on = b === h; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); pop.querySelector('#sensHint').textContent = SENS_HELP[h.dataset.sens]; }
    if (l) setLang(l.dataset.lang);
    if (m) { setMode(m.dataset.mode); pop.querySelectorAll('[data-mode]').forEach(b => { const on = b === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); }
    if (e.target.closest('[data-news]')) { closeSettings(); showNews(); }
  };
  document.body.appendChild(pop);
  gear.setAttribute('aria-expanded', 'true');
  setTimeout(() => { document.addEventListener('pointerdown', outside); document.addEventListener('keydown', esc); });
  pop.querySelector('[aria-checked="true"]')?.focus();
}
const outside = e => { if (!e.target.closest?.('#settingsPop, #gear')) closeSettings(); };
const esc = e => { if (e.key === 'Escape') { closeSettings(); gear.focus(); } };
function closeSettings() {
  document.getElementById('settingsPop')?.remove(); gear.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc);
}
gear.onclick = openSettings;
addEventListener('hashchange', closeSettings);
initSync({ get: () => JSON.stringify(state), apply: text => { importJSON(text); wear(); }, choose: x => V.data().then(v => v.chooseCopy(x)) });
// textos que pone el CSS (content: var(--t-…))
document.documentElement.style.setProperty('--t-paused', JSON.stringify(t('app.css.paused')));
const TABS = [['inicio', 'hoy', t('app.tab.home')], ['afinador', 'afinador', t('app.tab.tuner')], ['canciones', 'canciones', t('app.tab.songs')], ['acordes', 'acordes', t('app.tab.chords')], ['juego', 'juego', t('app.tab.game')]];
document.getElementById('tabbar').innerHTML = TABS.map(([t, i, l]) => `<a href="#/${t}" data-tab="${t}">${icon(i)}${l}</a>`).join('');

const routes = [
  [/^inicio$/, 'home', (v, m) => v.renderHome(view), 'inicio'],
  [/^progreso$/, 'home', v => v.renderProgress(view), 'inicio'],
  [/^datos$/, 'data', v => v.renderData(view), 'datos'],
  [/^personaje$/, 'me', v => v.renderMe(view), 'inicio'],
  [/^leccion\/(\d-\d)$/, 'lesson', (v, m) => v.renderLesson(view, m[1]), 'inicio'],
  [/^afinador$/, 'tuner', v => v.renderTuner(view), 'afinador'],
  [/^canciones$/, 'songs', v => { maybeFirstSong(); return v.renderSongList(view); }, 'canciones'],
  [/^cancion\/(.+)$/, 'songs', (v, m) => v.renderSong(view, m[1]), 'canciones'],
  [/^editar\/(.+)$/, 'songs', (v, m) => v.renderEditor(view, m[1]), 'canciones'],
  [/^acordes$/, 'chords', v => v.renderChordBooks(view), 'acordes'],
  [/^acordes\/(.+)$/, 'chords', (v, m) => v.renderChordBooks(view, decodeURIComponent(m[1])), 'acordes'],
  // #/juego, #/juego/oido, #/juego/reloj/do, #/juego/reloj/song-x/memoria
  [/^juego(?:\/([a-z]+))?(?:\/([^/]+))?(?:\/(memoria))?$/, 'game', (v, m) => v.renderGame(view, m[1], m[2] && decodeURIComponent(m[2]), m[3]), 'juego'],
];

const paintStreak = () => {
  const n = streak();
  document.getElementById('streak').innerHTML = n ? `<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1c7 7 10 12 10 17a10 9.500 0 0 1-20 0c0-4 2-7 4-9 1 3 2 4 3 4 0-4 0-8 3-12z" fill="#f2613f"/><path d="M12 13c4 4 5 6 5 8a5 5 0 0 1-10 0c0-2 1-4 2-5 1 1 1 2 2 2 0-2 0-3 1-5z" fill="#ffd34f"/></svg>${tn('app.streak', n)}` : '';
  const you = document.getElementById('tuyo'); you.innerHTML = `<i>${face}</i><span>${t('me.title')}</span>`; you.title = t('me.change'); you.setAttribute('aria-label', t('me.change'));
};
let routeGen = 0;
async function route() {
  const g = ++routeGen;
  const path = location.hash.replace(/^#\/?/, '') || 'inicio';
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { console.error(e); } }
  cleanup = null;
  const prevScroll = route.last === path || (/^juego/.test(path) && /^juego/.test(route.last)) ? scrollY : 0; // entre juegos la página no salta
  route.last = path;
  applyFreezes(); paintStreak();
  let [re, mod, fn, tab] = routes.find(([re]) => re.test(path)) || routes[0];
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  let v;
  try { v = await V[mod](); }
  catch { if (g === routeGen) view.innerHTML = `<p class="card">${t('app.loadError')}</p>`; return; }
  if (g !== routeGen) return; // ya pediste otra pantalla mientras esta cargaba
  // en las pantallas de la isla, data-leccion lo maneja shell.js
  const root = document.documentElement, isle = ['home', 'lesson', 'me'].includes(mod);
  root.dataset.tab = isle ? 'inicio' : tab;
  if (!isle) root.removeAttribute('data-leccion');
  setTopbarH();
  applyMetaColor();
  cleanup = fn(v, path.match(re));
  if (!view.shell?.root.isConnected || prevScroll) window.scrollTo(0, prevScroll);
}

window.addEventListener('hashchange', route);
// En tu computadora (serve.py): si la app cambió desde que abriste la pestaña, se recarga sola al cambiar de
// pantalla o al volver a «Hoy». Nunca en medio de una lección o una canción.
if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  const ask = () => fetch('api/huella').then(r => r.ok ? r.json() : null).then(d => d?.huella, () => null);
  let first = null; ask().then(h => first = h);
  const check = async () => { const h = await ask(); if (h && first && h !== first) location.reload(); else first ||= h; };
  // se abrió con el servidor apagado (copia guardada, quizás vieja): al volver, trae lo nuevo
  ask().then(h => { if (h) return; const wait = setInterval(async () => { if (await ask()) { clearInterval(wait); if (!first) first = -1; } }, 5000); });
  addEventListener('hashchange', check);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && /^#?\/?(inicio)?$/.test(location.hash)) check(); });
}
window.addEventListener('racha', paintStreak);

// Avisos grandes: logros, protectores de racha
const queue = [];
let showing = false;
function nextAnnounce() {
  if (showing || !queue.length) return;
  if (document.querySelector('.jugando')) { setTimeout(nextAnnounce, 1500); return; } // en plena partida, no
  showing = true;
  const a = queue.shift();
  const n = document.createElement('div');
  n.className = 'announce';
  n.innerHTML = `<span class="announce-icon">${a.icon}</span><div><b></b><small></small></div>`;
  n.querySelector('b').textContent = a.title; n.querySelector('small').textContent = a.text;
  document.body.appendChild(n);
  requestAnimationFrame(() => n.classList.add('in'));
  if (a.sound !== false && document.visibilityState === 'visible') { if (document.querySelector('.les-toca.oye')) play('party'); else if (getSound() !== 'nada') playFanfare(); } // si te está oyendo, un brillo corto que no tape tu próximo acorde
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
catchGoogle();
startSounds();
route();
maybeWelcome();
// solo en la copia del dueño: sus canciones pasan a la versión preparada (la suya queda guardada)
if (['localhost', '127.0.0.1'].includes(location.hostname)) import('./verified.js').then(m => m.bringReady()).then(l => {
  if (!l?.length) return; import('./ui.js').then(u => u.toast(tn('ready.brought', l.length), 6000)); if (/^#\/cancion/.test(location.hash)) route();
}).catch(() => { });
// al volver a «Inicio» con algo aprendido y sin copia guardada: un aviso, pocas veces
const nudge = () => { if (/^#?\/?(inicio)?$/.test(location.hash)) setTimeout(() => { if (/^#?\/?(inicio)?$/.test(location.hash)) V.data().then(v => v.remind()); }, 1800); };
nudge(); addEventListener('hashchange', nudge);

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => { });
}
