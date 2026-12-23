// Empezar sin soltar el ukulele: los dos acordes que se ven hacen lo mismo que el botón principal de la pantalla.
// Lo demás se abre con la mano: elegir opciones con cuerdas sueltas se confundía y abría lo que no era.
import { pairOf, listenPair, mic } from './cue.js';
import { icon } from './icons.js';
import { toast } from './ui.js';
import { t } from './i18n.js';

const shown = x => x?.isConnected && !x.disabled && x.checkVisibility?.({ visibilityProperty: true }) !== false && x.getClientRects().length > 0 && !x.closest('[inert]');

// Encender el micrófono es lo primero de la app: un botón grande en medio del mapa que se usa una vez y se va
let later = false; // si el navegador no lo dejó, no insiste hasta la próxima vez que abras la app
function micButton(root, turnOn) {
  const panel = root.querySelector('.today-panel'); let b = null;
  const place = () => { if (!b) return; const side = panel.offsetLeft > 0, low = side ? Math.min(root.clientHeight, innerHeight - root.offsetTop) : panel.offsetTop; b.style.left = (side ? panel.offsetLeft : root.clientWidth) / 2 + 'px'; b.style.top = (60 + low) / 2 + 'px'; };
  const see = () => {
    if (!mic.known || mic.ok || later) { b?.remove(); b = null; return; }
    if (b) return;
    b = document.createElement('button'); b.type = 'button'; b.className = 'mic-mapa'; b.innerHTML = `${icon('mic')}<span>${t('hands.turnOn')}<small>${t('hands.why')}</small></span>`; root.append(b); place();
    b.onclick = async () => { b.disabled = true; await turnOn(); if (!mic.ok) { later = true; toast(t('hands.denied'), 5000); } see(); };
  };
  const size = new ResizeObserver(place); size.observe(panel); size.observe(root); addEventListener('uke-mic', see); see();
  return () => { size.disconnect(); removeEventListener('uke-mic', see); b?.remove(); };
}

// main(): el botón que abren los acordes (si no hay, no sale la señal); host(): dónde va la señal
export function handsOn({ main, host, seed = 0, label = 'hands.open', say = 'hands.cue', map = null }) {
  let cue = null, box = null, wrap = null, live = true, seedNow = seed;
  const open = () => { const x = main(); if (shown(x)) x.click(); setTimeout(arm, 80); };
  function arm() {
    if (!live) return;
    cue?.leave(); cue = null; wrap?.remove();
    const place = host(), two = pairOf({ seed: seedNow++, basic: true }); if (!place || !two || !main()) return;
    wrap = document.createElement('div'); wrap.className = 'manos'; box = document.createElement('button'); wrap.append(box); place.append(wrap);
    cue = listenPair(box, two, open, { patience: 8000, label, cue: say, wait: 900, invite: true });
  }
  arm(); const noButton = map && micButton(map, () => box?.onclick?.());
  return { arm, stop() { live = false; cue?.stop(); noButton?.(); } };
}
