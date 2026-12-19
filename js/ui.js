export const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Vuelve a dibujar la vista actual pasando por el router (así se limpian micrófono y reproductor).
export const refresh = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

let tt = 0;
export function toast(msg, ms = 3200) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), ms);
}
