import { startMic, stopMic, readPitch, freqToNote, midiToFreq, playTone } from '../audio.js';
import { STRINGS } from '../chords.js';
import { markPracticed, dailyPlan } from '../store.js';
import { keepAwake } from '../ui.js';

export function renderTuner(el) {
  el.innerHTML = `
    <h2>Afinador</h2>
    <div class="card tuner">
      <div class="row" style="justify-content:center">
        <label class="row small" style="margin:0"><input type="checkbox" id="auto" checked> Detectar la cuerda sola</label>
        <label class="row small" style="margin:0"><input type="checkbox" id="guided"> Modo guiado (G → C → E → A)</label>
      </div>
      <div class="pegs" id="pegs">
        ${STRINGS.map((s, i) => `<button type="button" class="peg" data-i="${i}" aria-label="Escuchar la nota ${s.name}, ${i + 1}ª cuerda">${s.name}<small>${i + 1}ª cuerda</small></button>`).join('')}
      </div>
      <svg class="gauge" viewBox="0 0 300 170">
        <path d="M30 150 A120 120 0 0 1 270 150" fill="none" class="track" stroke-width="14" stroke-linecap="round"/>
        <path d="M137 32 A120 120 0 0 1 163 32" fill="none" class="zone" stroke-width="14"/>
        ${[-50, -25, 0, 25, 50].map(c => { const a = (c / 50) * 75 * Math.PI / 180; return `<text x="${150 + 140 * Math.sin(a)}" y="${150 - 140 * Math.cos(a) + 4}" class="tick" font-size="10" text-anchor="middle">${c > 0 ? '+' + c : c}</text>`; }).join('')}
        <line id="needle" x1="150" y1="150" x2="150" y2="34" class="needle" stroke-width="7" stroke-linecap="round" style="transition:transform .12s;transform-origin:150px 150px"/>
        <circle cx="150" cy="150" r="12" class="hub"/>
      </svg>
      <div class="note" id="note">–</div>
      <div class="freq" id="freq">Toca una cuerda</div>
      <div class="hint" id="hint"></div>
      <div class="tuned-all" id="tunedAll" hidden></div>
      <div class="row" style="justify-content:center;margin-top:14px">
        <button class="btn primary big" id="go">Encender micrófono</button>
      </div>
      <p class="small muted" style="margin-top:14px">Toca un círculo para escuchar la nota de referencia. Cada cuerda queda marcada con ✓ cuando suena afinada un segundo seguido.</p>
    </div>`;

  const pegs = [...el.querySelectorAll('.peg')];
  const $ = id => el.querySelector('#' + id);
  let running = false, starting = false, gen = 0, raf = 0, target = 0, okSince = 0, smoothCents = 0;
  // mientras suena una nota de la app, el micrófono no cuenta (si no, se «afina» con su propio sonido)
  let deafUntil = 0, wake = null;
  const deaf = secs => { deafUntil = Math.max(deafUntil, performance.now() + secs * 1000 + 250); okSince = 0; };
  const done = new Set();

  pegs.forEach(p => p.onclick = () => {
    target = +p.dataset.i;
    $('auto').checked = false;
    playTone(midiToFreq(STRINGS[target].midi)); deaf(1.6);
    paintPegs();
  });
  $('guided').onchange = e => {
    if (e.target.checked) { $('auto').checked = false; target = 0; done.clear(); }
    paintPegs();
  };

  function paintPegs() {
    pegs.forEach((p, i) => {
      p.classList.toggle('current', i === target && !$('auto').checked);
      p.classList.toggle('ok', done.has(i));
    });
  }

  $('go').onclick = async () => {
    if (running) return stop();
    if (starting) return;
    starting = true; const g = ++gen;
    try { await startMic(); } catch { starting = false; $('freq').textContent = 'No pude usar el micrófono: revisa el permiso del navegador.'; return; }
    starting = false;
    if (g !== gen) { stopMic(); return; } // saliste mientras el navegador pedía el permiso
    running = true; wake = keepAwake(); $('go').textContent = 'Apagar micrófono'; loop();
  };

  function loop() {
    raf = requestAnimationFrame(loop);
    if (performance.now() < deafUntil) return;
    const p = readPitch();
    if (!p || !p.freq) { $('hint').textContent = ''; return; }
    const auto = $('auto').checked;
    let i = target;
    if (auto) {
      // la cuerda más cercana a la nota que suena
      const m = 69 + 12 * Math.log2(p.freq / 440);
      i = STRINGS.reduce((b, s, k) => Math.abs(s.midi - m) < Math.abs(STRINGS[b].midi - m) ? k : b, 0);
      target = i;
    }
    const s = STRINGS[i];
    const cents = 1200 * Math.log2(p.freq / midiToFreq(s.midi));
    if (Math.abs(cents) > 600) return; // muy lejos: probablemente otra cosa
    smoothCents = smoothCents * 0.7 + cents * 0.3;
    const c = Math.max(-50, Math.min(50, smoothCents));
    $('needle').style.transform = `rotate(${(c / 50) * 75}deg)`;
    const n = freqToNote(p.freq);
    $('note').textContent = n.name.replace('#', '♯');
    $('freq').textContent = `${p.freq.toFixed(1)} Hz · cuerda ${s.name} (${midiToFreq(s.midi).toFixed(1)} Hz)`;
    const ok = Math.abs(smoothCents) <= 5;
    el.querySelector('.gauge').classList.toggle('in', ok);
    $('note').style.color = ok ? 'var(--good)' : Math.abs(smoothCents) < 20 ? 'var(--warn)' : 'var(--bad)';
    $('hint').innerHTML = ok ? '<span class="tuned-pill">✓ Afinada</span>' : smoothCents < 0 ? '⬆ Aprieta un poco (sube)' : '⬇ Afloja un poco (baja)';
    if (ok) {
      okSince = okSince || performance.now();
      if (performance.now() - okSince > 900 && !done.has(i)) {
        done.add(i);
        chime(done.size === 4);
        if ($('guided').checked && i < 3) target = i + 1;
        if (done.size === 4) allTuned();
      }
    } else okSince = 0;
    paintPegs();
  }

  // un «ding» corto al afinar cada cuerda; un acorde que sube al terminar las 4
  function chime(final) {
    const notes = final ? [72, 76, 79, 84] : [84, 91];
    deaf(final ? 1.3 : 0.6);
    notes.forEach((m, k) => setTimeout(() => playTone(midiToFreq(m), final ? 0.9 : 0.35, 0.12), k * (final ? 110 : 90)));
  }
  let goTimer = 0;
  function allTuned() {
    markPracticed(0, 'afinó');
    const next = dailyPlan().find(x => x.href && x.href !== '#/afinador');
    const box = $('tunedAll'); box.hidden = false;
    box.innerHTML = `<b>🎉 ¡Las 4 cuerdas afinadas!</b>
      ${next ? `<p>Lo siguiente de tu práctica: ${next.text}</p><div class="row" style="justify-content:center"><a class="btn primary" href="${next.href}">Seguir <span id="tunedCount">en 5</span> →</a><button class="btn" id="tunedStay">Quedarme aquí</button></div>` : ''}`;
    if (!next) return;
    let n = 5;
    goTimer = setInterval(() => {
      n--; const c = el.querySelector('#tunedCount');
      if (!c) return clearInterval(goTimer);
      if (n <= 0) { clearInterval(goTimer); location.hash = next.href; } else c.textContent = 'en ' + n;
    }, 1000);
    el.querySelector('#tunedStay').onclick = () => { clearInterval(goTimer); el.querySelector('#tunedCount').textContent = ''; el.querySelector('#tunedStay').remove(); };
  }

  function stop() {
    gen++; wake?.(); wake = null;
    clearInterval(goTimer);
    cancelAnimationFrame(raf);
    if (running) stopMic();
    running = false;
    $('go').textContent = 'Encender micrófono';
  }
  paintPegs();
  $('go').click(); // el micrófono se enciende solo al entrar
  return stop; // se llama al salir de la vista
}
