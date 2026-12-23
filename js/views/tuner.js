// Afinador: tocas una cuerda y tu canoa se mueve; cuando queda en la bandera, está afinada.
import { startMic, stopMic, readPitch, midiToFreq, playTone } from '../audio.js';
import { createEar, advice, place, lowG, saveLowG, tuningStrings } from '../tune.js';
import { STRINGS } from '../chords.js';
import { markTuned, lastTuned } from '../store.js';
import { keepAwake } from '../ui.js';
import { race } from '../scenes.js';
import { icon } from '../icons.js';
import { pairOf, listenPair } from '../cue.js';
import { t, ago } from '../i18n.js';

// La cabeza del ukulele vista de frente: G y A en las clavijas de abajo, C y E en las de arriba
const PEG = [[62, 176, -1], [62, 86, -1], [238, 86, 1], [238, 176, 1]], NUT = [126, 142, 158, 174], POST = [[116, 176], [116, 86], [184, 86], [184, 176]];
const head = `<svg class="cabeza" viewBox="0 0 300 300" aria-hidden="true">
  <g>${PEG.map(([x, y, d], i) => `<g class="clavija" data-p="${i}"><path d="M150 ${y - 4}H${x}v8H150z" fill="#b9c4c9"/><rect class="giro" x="${x - 17 + d * 14}" y="${y - 20}" width="34" height="40" rx="13"/></g>`).join('')}</g>
  <path d="M112 300L108 226Q82 214 84 172L78 62Q74 26 108 34Q132 40 150 22Q168 40 192 34Q226 26 222 62L216 172Q218 214 192 226L188 300z" fill="var(--yo-uke)"/>
  <path d="M112 300L108 226Q82 214 84 172L78 62Q74 26 108 34" fill="none" stroke="#12343b" stroke-opacity=".12" stroke-width="8"/>
  <path d="M112 246H188V300H112z" fill="var(--yo-uke2)"/><path d="M109 236H191V247H109z" fill="#fff4dc"/>
  <g class="hilos">${STRINGS.map((s, i) => `<path data-h="${i}" d="M${POST[i]}L${NUT[i]} 240V300" stroke-width="${[2.6, 4.6, 3.6, 2.4][i]}"/>`).join('')}</g>
  ${POST.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#dfe6e9"/><circle cx="${x}" cy="${y}" r="4" fill="#8b979d"/>`).join('')}</svg>`;

export function renderTuner(el) {
  let strings = tuningStrings();
  el.innerHTML = `<div class="afina">
    ${race(t('tuner.low'), t('tuner.high'))}
    <section class="afina-panel">
      <h2 class="sr">${t('tuner.title')}</h2>
      <p class="afina-last" id="last"></p>
      <select class="afina-tuning" aria-label="${t('tuner.tuning')}">
        <option value="high-g">${t('tuner.highG')}</option>
        <option value="low-g" ${lowG() ? 'selected' : ''}>${t('tuner.lowG')}</option>
      </select>
      <div class="afina-say" aria-live="polite"><b id="note"></b><p id="hint">${t('tuner.pluck')}</p></div>
      <div class="afina-uke">${head}${STRINGS.map((s, i) => `<button type="button" class="peg p${i}" data-i="${i}" aria-pressed="false" aria-label="${t('tuner.pegAria', { note: s.name, n: i + 1 })}">${s.name}<i>${icon('check')}</i></button>`).join('')}</div>
      <p class="afina-foot" id="foot">${t('tuner.help')}</p>
      <button class="go-btn" id="go" hidden>${icon('mic')} ${t('tuner.micOn')}</button>
    </section></div>`;
  const $ = s => el.querySelector(s), pegs = [...el.querySelectorAll('.peg')], sea = $('.mar');
  let starting = false, running = false, gen = 0, raf = 0, heardAt = 0, full = false, cue = null; let ear = createEar(strings), done = ear.done; const timers = [], foot = $('#foot');
  let deafUntil = 0, wake = null; // mientras suena una nota de la app, el micrófono no cuenta
  const deaf = s => { deafUntil = Math.max(deafUntil, performance.now() + s * 1000 + 250); };
  const show = (i, cls) => {
    pegs.forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('ok', done.has(k)); p.setAttribute('aria-pressed', k === i); });
    el.querySelectorAll('[data-h]').forEach((h, k) => h.classList.toggle('suena', k === i && !!cls));
    el.querySelectorAll('[data-p]').forEach((h, k) => { h.classList.toggle('sube', k === i && cls === 'low'); h.classList.toggle('baja', k === i && cls === 'high'); });
    sea.dataset.at = cls || '';
  };
  const say = (note, text) => { $('#note').textContent = note; $('#hint').textContent = text; };

  // la app pide una cuerda; al tocar una clavija suena su nota y pasa a esa cuerda
  const askFor = () => { const n = STRINGS[ear.at].name; sea.style.setProperty('--x', 0); say(n, t('tuner.ask', { note: n, where: t(`tuner.where${ear.at}`) })); show(ear.at); };
  pegs.forEach((p, i) => p.onclick = () => { if (full) return playTone(midiToFreq(strings[i].midi)); ear.pick(i); playTone(midiToFreq(strings[i].midi)); deaf(1.6); heardAt = 0; askFor(); });

  $('.afina-tuning').onchange = e => {
    saveLowG(e.target.value === 'low-g');
    strings = tuningStrings(); ear = createEar(strings); done = ear.done;
    timers.forEach(clearTimeout); timers.length = 0;
    cue?.stop(); cue = null;
    if (full) { $('.les-sig').replaceWith(foot); full = false; }
    heardAt = 0;
    askFor();
  };

  const paintLast = () => { const at = lastTuned(); $('#last').innerHTML = at ? `${icon('reloj')} ${t('tuner.last', { when: ago(at) })}` : t('tuner.never'); };
  paintLast();
  async function start() {
    if (running || starting) return;
    starting = true; const g = ++gen;
    try { await startMic(); } catch { starting = false; if (g === gen) { say('', t('tuner.micError')); $('#go').hidden = false; $('#foot').hidden = true; } return; }
    starting = false;
    if (g !== gen) { stopMic(); return; } // saliste mientras el navegador pedía el permiso
    running = true; wake = keepAwake(); $('#go').hidden = true; $('#foot').hidden = false; askFor(); loop();
  }
  $('#go').onclick = start;

  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (now < deafUntil || full) return;
    const r = ear.feed(readPitch(strings[0].midi === 55 ? 110 : 180), now);
    // lo último que se dijo se queda un rato, para leerlo mientras giras la clavija
    if (!r) { if (heardAt && now - heardAt > 6000) { heardAt = 0; askFor(); } return; }
    heardAt = now; sea.style.setProperty('--x', place(r.cents).toFixed(3));
    show(r.i, r.ok ? 'ok' : r.cents < 0 ? 'low' : 'high'); say(STRINGS[r.i].name, t(...advice(r)));
    if (!r.ready) return;
    heardAt = 0; chime(done.size === 4); if (done.size === 4) all(); else timers.push(setTimeout(askFor, 1000));
  }

  // dos notas al afinar cada cuerda; un acorde que sube al terminar las 4
  function chime(final) {
    const notes = final ? [72, 76, 79, 84] : [84, 91];
    deaf(final ? 1.6 : .7);
    notes.forEach((m, k) => timers.push(setTimeout(() => playTone(midiToFreq(m), final ? .9 : .35, .12), k * (final ? 110 : 90))));
  }
  function all() {
    full = true; show(-1);
    markTuned(); paintLast();
    say('', t('tuner.allTuned')); sea.dataset.at = 'fin'; sea.style.setProperty('--x', 0);
    $('#foot').outerHTML = `<div class="les-sig"><a class="go-btn" id="foot" href="#/inicio">${t('tuner.go')}</a><button></button></div>`;
    // ya tienes el ukulele en las manos: los dos acordes también te llevan a «Inicio». Espera a que se calle el acorde final
    const two = pairOf({ basic: true, seed: new Date().getDate() });
    cue = listenPair($('.les-sig button'), two, () => { location.hash = '#/inicio'; }, { label: 'tuner.goChords', patience: 8000, wait: 1900 });
  }
  function stop() {
    gen++; cue?.stop(); cue = null; wake?.(); wake = null; timers.forEach(clearTimeout); cancelAnimationFrame(raf);
    if (running) stopMic();
    running = false;
  }
  start(); // el micrófono se enciende solo al entrar
  return stop;
}
