import { t } from './i18n.js';

// Ventana con dos o más opciones. Se cierra con Escape o tocando afuera; devuelve lo escogido.
export function ask(title, text, body, close = t('sync.cancel')) {
  return new Promise(done => {
    const back = document.activeElement, box = document.createElement('div');
    box.className = 'welcome data-ask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    box.innerHTML = `<div class="welcome-card"><h3>${title}</h3>${text ? `<p>${text}</p>` : ''}${body}<button class="linkish" data-pick="">${close}</button></div>`;
    const away = () => end(''); // cambiaste de pantalla: la ventana no se queda encima
    const end = v => { removeEventListener('keydown', key, true); removeEventListener('hashchange', away); box.remove(); back?.focus?.(); done(v); };
    const key = e => {
      if (e.key === 'Escape') { e.stopPropagation(); return end(''); }
      if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button')], i = f.indexOf(document.activeElement); // el foco no sale de la ventana
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    addEventListener('hashchange', away); addEventListener('keydown', key, true);
    box.onclick = e => { const b = e.target.closest('[data-pick]'); if (b) end(b.dataset.pick); else if (e.target === box) end(''); };
    document.body.appendChild(box); box.querySelector('button').focus();
  });
}

// Sí o no, en vez de la ventana del navegador.
export const sure = (title, text, yes) => ask(title, text, `<button class="btn primary big" data-pick="1">${yes}</button>`);
