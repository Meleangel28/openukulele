export const esc = (s = '') => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Vuelve a dibujar la vista actual pasando por el router (así se limpian micrófono y reproductor).
export const refresh = () => window.dispatchEvent(new HashChangeEvent('hashchange'));

let tt = 0;
export function toast(msg, ms = 3200) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(tt); tt = setTimeout(() => (t.hidden = true), ms);
}

// Que la pantalla no se apague mientras practicas. El navegador suelta el permiso cuando
// la app pasa a segundo plano: al volver se pide otra vez. Con idleMs, se suelta si pasan
// esos milisegundos sin que toques nada (poke() cuenta como actividad: video sonando, acorde oído…).
export function keepAwake({ idleMs = 0 } = {}) {
  let lock = null, on = true, idle = false, timer = 0;
  const release = () => { try { lock?.release(); } catch { } lock = null; };
  const req = async () => {
    if (!on || idle || lock || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try { const l = await navigator.wakeLock.request('screen'); if (on && !idle) { lock = l; l.addEventListener?.('release', () => { if (lock === l) lock = null; }); } else l.release(); } catch { }
  };
  const poke = () => {
    if (!on) return;
    if (idle) { idle = false; req(); }
    if (idleMs) { clearTimeout(timer); timer = setTimeout(() => { idle = true; release(); }, idleMs); }
  };
  const onVis = () => { if (document.visibilityState === 'visible') req(); };
  document.addEventListener('visibilitychange', onVis);
  if (idleMs) { addEventListener('pointerdown', poke); addEventListener('keydown', poke); }
  poke(); req();
  const stop = () => {
    on = false; clearTimeout(timer); release();
    document.removeEventListener('visibilitychange', onVis);
    removeEventListener('pointerdown', poke); removeEventListener('keydown', poke);
  };
  stop.poke = poke;
  return stop;
}
