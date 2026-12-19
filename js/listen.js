// Escucha continua: avisa cada vez que reconoces un acorde.
// Una "detección" = el acorde suena estable. Rasguear el mismo acorde varias veces seguidas
// cuenta una sola vez; vuelve a contar si cambias de acorde o si hubo un silencio antes.
import { startMic, stopMic, detectChord, sameSound, sens, SENS, getSens, setSens } from './audio.js';
import { CHORDS } from './chords.js';

// Selector de sensibilidad (se guarda para toda la app)
const SENS_HELP = {
  estricta: 'Solo cuenta acordes muy limpios. Úsala cuando ya los tocas bien y quieres pulirlos.',
  normal: 'El punto medio. Perdona un poco de ruido.',
  facil: 'Cuenta el acorde aunque una cuerda suene apagada o haya ruido. Para empezar o en lugares ruidosos.',
};
export const sensHTML = () => `<span class="sens-ctl"><details class="sens-info"><summary title="¿Qué es la exigencia?">Exigencia <i>?</i></summary>
  <div class="sens-pop"><b>¿Qué tan limpio debe sonar un acorde para que el micrófono lo cuente?</b>
  ${Object.entries(SENS).map(([k, v]) => `<p><b>${v.label}:</b> ${SENS_HELP[k] || ''}</p>`).join('')}<button type="button" class="btn sens-close">Entendido</button></div></details>${Object.entries(SENS).map(([k, v]) => `<button class="btn ${getSens() === k ? 'on' : ''}" data-sens="${k}" title="${SENS_HELP[k] || ''}">${v.label}</button>`).join('')}</span>`;
export function bindSens(root) {
  root.querySelectorAll('.sens-info').forEach(d => d.querySelector('.sens-close').onclick = () => d.open = false);
  root.querySelectorAll('[data-sens]').forEach(b => b.onclick = () => {
    setSens(b.dataset.sens);
    root.querySelectorAll('[data-sens]').forEach(x => x.classList.toggle('on', x === b));
  });
}

export function createListener({ onChord = () => { }, onFrame = () => { }, candidates = CHORDS } = {}) {
  let running = false, want = false, raf = 0, cand = null, hold = 0, lastCounted = null, silentSince = 0, rested = true, muteUntil = 0, paused = false, pauseShown = false, lastRun = 0;

  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (paused) { // en pausa (por ejemplo, mientras suena el video) no se analiza nada: ahorra batería
      if (!pauseShown) { pauseShown = true; hold = 0; cand = null; onFrame({ level: 0, chord: null, muted: true, quiet: true }); }
      return;
    }
    // como mucho 60 análisis por segundo, aunque la pantalla sea de 90 o 120 Hz
    if (now - lastRun < 15) return;
    lastRun = now;
    const r = detectChord(candidates);
    if (!r) return;
    const quiet = r.level < 0.01;
    if (quiet) { silentSince = silentSince || now; if (now - silentSince > 300) { rested = true; } }
    else silentSince = 0;
    const muted = paused || now < muteUntil;
    onFrame({ level: r.level, chord: muted ? null : r.chord, muted, quiet });
    if (muted || !r.chord) { hold = 0; cand = null; return; }
    if (cand && sameSound(cand, r.chord)) hold++; else { cand = r.chord; hold = 1; }
    if (hold === sens().hold) { // ~0.1–0.2 s estable, según la sensibilidad
      if (rested || !sameSound(lastCounted, cand)) {
        lastCounted = cand; rested = false;
        onChord(cand, now);
      }
    }
  }

  return {
    async start() {
      if (running || want) return;
      want = true;
      try { await startMic(); } catch (e) { want = false; throw e; }
      if (!want) { stopMic(); return; } // te fuiste mientras el navegador pedía el permiso
      running = true; rested = true; loop();
    },
    stop() { want = false; if (!running) return; cancelAnimationFrame(raf); stopMic(); running = false; },
    mute(ms) { muteUntil = performance.now() + ms; },
    pause(p) { paused = p; if (p) rested = true; else pauseShown = false; },
    get running() { return running; },
  };
}
