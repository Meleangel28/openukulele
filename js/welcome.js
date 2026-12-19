// Guía corta de bienvenida: solo la primera vez que alguien abre la app (sin canciones ni acordes).
import { state } from './store.js';
import { t } from './i18n.js';

const KEY = 'mi-ukulele-bienvenida';

const STEPS = [
  { icon: '🎵', title: t('welcome.mic.title'), text: t('welcome.mic.text'), btn: t('welcome.mic.btn'), act: 'mic' },
  { icon: '🎚️', title: t('welcome.tune.title'), text: t('welcome.tune.text'), btn: t('welcome.tune.btn'), act: '#/afinador' },
  { icon: '📝', title: t('welcome.song.title'), text: t('welcome.song.text'), btn: t('welcome.song.btn'), act: '#/editar/nueva' },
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
      <div class="welcome-dots">${STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</div>
    </div>`;
    box.querySelector('[data-skip]').onclick = close;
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
