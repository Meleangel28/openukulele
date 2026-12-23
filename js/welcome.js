// Guía corta de bienvenida: solo la primera vez que alguien abre la app (sin canciones ni acordes).
import { state } from './store.js';
import { t } from './i18n.js';

const KEY = 'mi-ukulele-bienvenida';
// La primera canción que propone la guía: la más famosa del ukulele, en su video oficial.
const FIRST_SONG = 'https://www.youtube.com/watch?v=V1bFr2SWP1I';

const STEPS = [
  { icon: '🎵', title: t('welcome.mic.title'), text: t('welcome.mic.text'), btn: t('welcome.mic.btn'), act: 'mic' },
  { icon: '🎚️', title: t('welcome.tune.title'), text: t('welcome.tune.text'), btn: t('welcome.tune.btn'), act: '#/afinador' },
  { icon: '💾', title: t('welcome.data.title'), text: t('welcome.data.text'), btn: t('welcome.data.btn'), act: '#/inicio' },
];

export function maybeWelcome() {
  if (localStorage.getItem(KEY)) return;
  const fresh = !state.songs.length && !Object.keys(state.chords).length && !state.days.length;
  if (!fresh) { localStorage.setItem(KEY, '1'); return; } // ya la usabas: no hace falta
  showWelcome();
}

export function showWelcome() {
  let i = 0;
  const box = document.createElement('div');
  box.className = 'welcome';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  document.body.appendChild(box);
  const close = () => { localStorage.setItem(KEY, '1'); box.remove(); };
  const draw = () => {
    const s = STEPS[i];
    box.innerHTML = `<div class="welcome-card">
      <button class="welcome-skip linkish small" data-skip>${t('welcome.skip')}</button>
      <div class="welcome-icon">${s.icon}</div>
      <h3>${s.title}</h3>
      <p>${s.text}</p>
      <div class="welcome-msg small" id="wMsg"></div>
      <button class="btn primary big" data-act>${s.btn}</button>
      ${i < STEPS.length - 1 ? `<button class="btn ghost" data-next>${t('welcome.later')}</button>` : ''}
      ${i === 0 ? `<button class="linkish small" data-back>${t('welcome.back')}</button>` : ''}
      <div class="welcome-dots">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    </div>`;
    box.querySelector('[data-skip]').onclick = close;
    box.querySelector('[data-back]')?.addEventListener('click', () => { close(); location.hash = '#/datos'; });
    box.querySelector('[data-next]')?.addEventListener('click', () => { i++; draw(); });
    box.querySelector('[data-act]').onclick = async () => {
      if (s.act === 'mic') {
        try {
          const st = await navigator.mediaDevices.getUserMedia({ audio: true });
          st.getTracks().forEach(t => t.stop());
          i++; draw();
        } catch {
          box.querySelector('#wMsg').textContent = t('welcome.micError');
        }
        return;
      }
      if (i < STEPS.length - 1) { location.hash = s.act; i++; draw(); box.classList.add('mini'); }
      else { close(); location.hash = s.act; }
    };
  };
  draw();
}

// Agregar la primera canción se ofrece la primera vez que entras a «Canciones», no al abrir la app:
// así la bienvenida no te saca de «Inicio».
const SONG = 'mi-ukulele-primera-cancion';
export function maybeFirstSong() {
  if (localStorage.getItem(SONG) || document.querySelector('.welcome')) return;
  if (state.songs.length) return localStorage.setItem(SONG, '1');
  const box = document.createElement('div'); box.className = 'welcome'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true');
  const close = () => { localStorage.setItem(SONG, '1'); box.remove(); };
  box.innerHTML = `<div class="welcome-card"><button class="welcome-skip linkish small" data-skip>${t('welcome.skip')}</button><div class="welcome-icon">🌈</div>
    <h3>${t('welcome.song.title')}</h3><p>${t('welcome.song.text')}</p><button class="btn primary big" data-act>${t('welcome.song.btn')}</button><button class="btn ghost" data-other>${t('welcome.song.other')}</button></div>`;
  document.body.append(box);
  const away = () => { if (box.isConnected && !box.classList.contains('mini')) box.remove(); removeEventListener('hashchange', away); }; addEventListener('hashchange', away);
  box.querySelector('[data-skip]').onclick = close;
  box.querySelector('[data-other]').onclick = () => { close(); location.hash = '#/editar/nueva'; };
  box.querySelector('[data-act]').onclick = () => { box.classList.add('mini'); guideFirstSong(box, close); };
}

// Acompaña a guardar la primera canción: abre «Nueva canción» con el enlace ya puesto, espera a que
// la app llene nombre, artista y cifrado, señala «Guardar» y termina cuando la canción quedó guardada.
function guideFirstSong(box, close) {
  sessionStorage.setItem('mi-ukulele-desde-cero', '1'); // sin la lista de canciones ya preparadas: la idea es aprender a agregarla
  sessionStorage.setItem('mi-ukulele-compartido', FIRST_SONG); // «Nueva canción» lo toma como si lo hubieras pegado
  if (location.hash === '#/editar/nueva') dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#/editar/nueva';
  box.classList.add('mini');
  const say = (icon, title, text, btn) => {
    box.innerHTML = `<div class="welcome-card">
      <button class="welcome-skip linkish small" data-skip>${t('welcome.skip')}</button>
      <div class="welcome-icon">${icon}</div><h3>${title}</h3><p>${text}</p>
      ${btn ? `<button class="btn primary" data-done>${btn}</button>` : ''}</div>`;
    box.querySelector('[data-skip]').onclick = stop;
    box.querySelector('[data-done]')?.addEventListener('click', stop);
  };
  let timer = 0, pulsed = null;
  function stop() { clearInterval(timer); removeEventListener('hashchange', onHash); pulsed?.classList.remove('coach-pulse'); close(); }
  function onHash() {
    if (!location.hash.startsWith('#/cancion/')) return;
    clearInterval(timer); pulsed?.classList.remove('coach-pulse');
    say('🎉', t('welcome.saved.title'), t('welcome.saved.text'), t('welcome.saved.btn'));
    setTimeout(() => document.querySelector('#stageBtn')?.classList.add('coach-pulse'), 600);
  }
  addEventListener('hashchange', onHash);
  say('🔎', t('welcome.finding.title'), t('welcome.finding.text'));
  let n = 0;
  timer = setInterval(() => {
    const btn = document.querySelector('#saveTop');
    if (btn && !btn.hidden && btn !== pulsed) {
      pulsed = btn; btn.classList.add('coach-pulse');
      btn.scrollIntoView({ block: 'center', behavior: 'smooth' });
      say('👇', t('welcome.ready.title'), t('welcome.ready.text'));
    } else if (!pulsed && ++n > 60) { // 30 s sin poder llenarla (sin internet, por ejemplo)
      clearInterval(timer);
      say('🙈', t('welcome.slow.title'), t('welcome.slow.text'), t('welcome.slow.btn'));
    }
  }, 500);
}
