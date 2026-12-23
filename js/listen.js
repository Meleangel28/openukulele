// Escucha continua: avisa cada vez que reconoces un acorde.
// Una "detección" = el acorde suena estable. Rasguear el mismo acorde varias veces seguidas
// cuenta una sola vez; vuelve a contar si cambias de acorde o si hubo un silencio antes.
import { startMic, stopMic, detectChord, hearsChord, leakFloor, sameSound, sens, SENS, getSens, setSens } from './audio.js';
import { CHORDS } from './chords.js';
import { t } from './i18n.js';

// Selector de sensibilidad (se guarda para toda la app)
export const SENS_HELP = {
  estricta: t('listen.help.estricta'),
  normal: t('listen.help.normal'),
  facil: t('listen.help.facil'),
};
export const sensHTML = () => `<span class="sens-ctl"><details class="sens-info"><summary title="${t('listen.whatTitle')}">${t('listen.label')} <i>?</i></summary>
  <div class="sens-pop"><b>${t('listen.question')}</b>
  ${Object.entries(SENS).map(([k, v]) => `<p><b>${v.label}:</b> ${SENS_HELP[k] || ''}</p>`).join('')}<button type="button" class="btn sens-close">${t('listen.ok')}</button></div></details>${Object.entries(SENS).map(([k, v]) => `<button class="btn ${getSens() === k ? 'on' : ''}" data-sens="${k}" title="${SENS_HELP[k] || ''}">${v.label}</button>`).join('')}</span>`;
export function bindSens(root) {
  root.querySelectorAll('.sens-info').forEach(d => d.querySelector('.sens-close').onclick = () => d.open = false);
  root.querySelectorAll('[data-sens]').forEach(b => b.onclick = () => {
    setSens(b.dataset.sens);
    root.querySelectorAll('[data-sens]').forEach(x => x.classList.toggle('on', x === b));
  });
}

// Mientras suena la app no se te escucha, para no confundir su sonido con el tuyo. Quien dibuja el micrófono lo mira aquí.
export const app = { until: 0 };

// expect: qué acorde se está pidiendo (lecciones): se busca ese, que es mucho más seguro que adivinar.
// again: rasguear otra vez el mismo acorde también cuenta, sin esperar a que se apague (lecciones)
export function createListener({ onChord = () => { }, onFrame = () => { }, candidates = CHORDS, capo = 0, again = false, expect = null } = {}) {
  let running = false, want = false, raf = 0, cand = null, hold = 0, lastCounted = null, silentSince = 0, rested = true, muteUntil = 0, paused = false, pauseShown = false, lastRun = 0, floor = .004, low = 1, countedAt = 0;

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
    const mine = leakFloor(), ask = expect?.(), h = ask && hearsChord(ask, Math.max(.002, floor * 1.8, mine)), r = h?.ok ? { level: h.level, chord: ask } : detectChord(candidates, undefined, capo);
    if (!r) return;
    if (r.level < mine) r.chord = null; // es la música de la app, no tú
    floor = Math.min(r.level, floor * 1.002 + 1e-7); // el ruido de tu cuarto
    const quiet = r.level < (expect ? Math.max(.002, floor * 1.8, mine) : Math.max(.01, mine));
    if (quiet) { silentSince = silentSince || now; if (now - silentSince > 300) { rested = true; hold = 0; cand = null; } }
    else silentSince = 0;
    low = Math.min(low, r.level);
    if (again && !rested && now - countedAt > 380 && r.level > low * 1.45 + .001) { rested = true; hold = 0; low = r.level; }
    const muted = paused || now < muteUntil;
    onFrame({ level: r.level, chord: muted ? null : r.chord, muted, quiet, ask, strings: h?.strings });
    // si el acorde pedido ya venía sonando, un cuadro dudoso solo resta: no borra lo que llevabas
    if (!muted && ask && hold > 1 && sameSound(cand, ask) && !(r.chord && sameSound(r.chord, ask))) { hold--; return; }
    if (muted || !r.chord) { hold = 0; cand = null; return; }
    if (cand && sameSound(cand, r.chord)) hold = Math.min(hold + 1, 14); // el tope evita que un acorde largo siga «sonando» después de apagarse
    else { cand = r.chord; hold = 1; }
    if (hold >= (h?.ok ? 6 : sens().hold)) { // ~0.1–0.2 s estable, según la sensibilidad
      if (rested || !sameSound(lastCounted, cand)) {
        lastCounted = cand; rested = false; countedAt = now; low = r.level;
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
    stop() { want = false; if (app.until === Infinity) app.until = 0; if (!running) return; cancelAnimationFrame(raf); stopMic(); running = false; },
    mute(ms) { app.until = muteUntil = performance.now() + ms; },
    pause(p) { paused = p; app.until = p ? Infinity : 0; if (p) rested = true; else pauseShown = false; },
    get running() { return running; },
  };
}
