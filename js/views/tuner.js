// Afinador: tocas una cuerda y tu canoa se mueve; cuando queda en la bandera, está afinada.
import { startMic, stopMic, readPitch, freqToNote, midiToFreq, playTone } from '../audio.js';
import { STRINGS } from '../chords.js';
import { markTuned, lastTuned } from '../store.js';
import { keepAwake } from '../ui.js';
import { race } from '../scenes.js';
import { icon } from '../icons.js';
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
  el.innerHTML = `<div class="afina">
    ${race(t('tuner.low'), t('tuner.high'))}
    <section class="afina-panel">
      <h2 class="sr">${t('tuner.title')}</h2>
      <p class="afina-last" id="last"></p>
      <div class="afina-say" aria-live="polite"><b id="note"></b><p id="hint">${t('tuner.pluck')}</p></div>
      <div class="afina-uke">${head}${STRINGS.map((s, i) => `<button type="button" class="peg p${i}" data-i="${i}" aria-pressed="false" aria-label="${t('tuner.pegAria', { note: s.name, n: i + 1 })}">${s.name}<i>${icon('check')}</i></button>`).join('')}</div>
      <p class="afina-foot" id="foot">${t('tuner.help')}</p>
      <button class="go-btn" id="go" hidden>${icon('mic')} ${t('tuner.micOn')}</button>
    </section></div>`;
  const $ = s => el.querySelector(s), pegs = [...el.querySelectorAll('.peg')], sea = $('.mar');
  let starting = false, running = false, gen = 0, raf = 0, only = -1, okSince = 0, cents = 0, last = -1, heardAt = 0;
  let deafUntil = 0, wake = null; // mientras suena una nota de la app, el micrófono no cuenta
  const deaf = s => { deafUntil = Math.max(deafUntil, performance.now() + s * 1000 + 250); okSince = 0; };
  const done = new Set(), timers = [];
  const show = (i, cls) => {
    pegs.forEach((p, k) => { p.classList.toggle('now', k === i); p.classList.toggle('ok', done.has(k)); p.setAttribute('aria-pressed', k === only); });
    el.querySelectorAll('[data-h]').forEach((h, k) => h.classList.toggle('suena', k === i && !!cls));
    el.querySelectorAll('[data-p]').forEach((h, k) => { h.classList.toggle('sube', k === i && cls === 'low'); h.classList.toggle('baja', k === i && cls === 'high'); });
    sea.dataset.at = cls || '';
  };
  const say = (note, text) => { $('#note').textContent = note; $('#hint').textContent = text; };

  // tocar una clavija: suena su nota y el afinador escucha solo esa cuerda; otra vez, las escucha todas
  pegs.forEach((p, i) => p.onclick = () => {
    only = only === i ? -1 : i; last = -1; cents = 0; okSince = 0; sea.style.setProperty('--x', 0);
    if (only < 0) { say('', t('tuner.pluck')); return show(-1); }
    playTone(midiToFreq(STRINGS[i].midi)); deaf(1.6); say(STRINGS[i].name, t('tuner.only', { note: STRINGS[i].name })); show(i);
  });

  const paintLast = () => { const at = lastTuned(); $('#last').innerHTML = at ? `${icon('reloj')} ${t('tuner.last', { when: ago(at) })}` : t('tuner.never'); };
  paintLast();
  async function start() {
    if (running || starting) return;
    starting = true; const g = ++gen;
    try { await startMic(); } catch { starting = false; if (g === gen) { say('', t('tuner.micError')); $('#go').hidden = false; $('#foot').hidden = true; } return; }
    starting = false;
    if (g !== gen) { stopMic(); return; } // saliste mientras el navegador pedía el permiso
    running = true; wake = keepAwake(); $('#go').hidden = true; $('#foot').hidden = false; say('', t('tuner.pluck')); loop();
  }
  $('#go').onclick = start;

  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    if (now < deafUntil) return;
    const p = readPitch();
    if (!p?.freq) { if (heardAt && now - heardAt > 2500) { heardAt = 0; show(only); } return; }
    // la cuerda más cercana a la nota que suena
    const m = 69 + 12 * Math.log2(p.freq / 440);
    const i = only >= 0 ? only : STRINGS.reduce((b, s, k) => Math.abs(s.midi - m) < Math.abs(STRINGS[b].midi - m) ? k : b, 0);
    const s = STRINGS[i], off = (m - s.midi) * 100;
    if (Math.abs(off) > 700) return; // muy lejos: probablemente otra cosa
    if (i !== last) { cents = off; last = i; okSince = 0; } else cents = cents * .7 + off * .3;
    heardAt = now;
    const ok = Math.abs(cents) <= 5;
    sea.style.setProperty('--x', Math.max(-1, Math.min(1, cents / 50)).toFixed(3));
    show(i, ok ? 'ok' : cents < 0 ? 'low' : 'high');
    const far = Math.abs(off) > 100 ? ' ' + t('tuner.sounds', { note: freqToNote(p.freq).name.replace('#', '♯') }) : '';
    say(s.name, ok ? t('tuner.inTune') : (cents < 0 ? t('tuner.tighten') : t('tuner.loosen')) + far);
    if (!ok) { okSince = 0; return; }
    okSince ||= now;
    if (now - okSince > 900 && !done.has(i)) {
      done.add(i); if (only >= 0) only = -1;
      chime(done.size === 4); show(i, 'ok');
      if (done.size === 4) all();
    }
  }

  // dos notas al afinar cada cuerda; un acorde que sube al terminar las 4
  function chime(final) {
    const notes = final ? [72, 76, 79, 84] : [84, 91];
    deaf(final ? 1.6 : .7);
    notes.forEach((m, k) => timers.push(setTimeout(() => playTone(midiToFreq(m), final ? .9 : .35, .12), k * (final ? 110 : 90))));
  }
  function all() {
    markTuned(); paintLast();
    say('', t('tuner.allTuned')); sea.dataset.at = 'fin'; sea.style.setProperty('--x', 0);
    $('#foot').outerHTML = `<a class="go-btn" id="foot" href="#/inicio">${t('tuner.go')}</a>`;
  }
  function stop() {
    gen++; wake?.(); wake = null; timers.forEach(clearTimeout); cancelAnimationFrame(raf);
    if (running) stopMic();
    running = false;
  }
  start(); // el micrófono se enciende solo al entrar
  return stop;
}
