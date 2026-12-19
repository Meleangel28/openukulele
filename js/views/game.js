import { findChord, diagramSVG } from '../chords.js';
import { state, save, markPracticed, recordDetection, recordChange, today, rng, seedOf, checkAchievements } from '../store.js';
import { startMic, stopMic, detectChord, sameSound, sens } from '../audio.js';
import { sensHTML, bindSens } from '../listen.js';
import { toast, esc, keepAwake } from '../ui.js';
import { PACKS, songPacks, hardPack, dailyPack, levelOf, packCard } from '../packs.js';
import { renderEar } from './ear.js';

// ---------- Pestaña "Juego": tres modos ----------
const MODES = [['reloj', '⏱️', 'Contrarreloj', 'Reloj'], ['oido', '👂', 'Entrena el oído', 'Oído'], ['reto', '📅', 'Reto del día', 'Reto']];
const LAST_MODE = 'mi-ukulele-juego';

export function renderGame(el, mode, packId, memoria) {
  mode = MODES.some(m => m[0] === mode) ? mode : (localStorage.getItem(LAST_MODE) || 'reloj');
  localStorage.setItem(LAST_MODE, mode);
  el.innerHTML = `
    <div class="game-head"><h2>Juegos</h2>
      <nav class="game-modes">${MODES.map(([id, ic, label, short]) => `<a href="#/juego/${id}" class="${id === mode ? 'on' : ''}"><span>${ic}</span><em class="long">${label}</em><em class="short">${short}</em>${id === 'reto' && !state.daily[today()] ? '<i class="dotnew"></i>' : ''}</a>`).join('')}</nav>
    </div>
    <div id="gameBody"></div>`;
  const body = el.querySelector('#gameBody');
  if (mode === 'oido') return renderEar(body, packId);
  return renderRush(body, { packId, memoria: memoria === 'memoria', daily: mode === 'reto' });
}

// ---------- Contrarreloj (y Reto del día) ----------
// Empiezas con 30 s. Sale un acorde (no sabes cuál viene después); cuando suena bien, ganas
// segundos (más si fuiste rápido) y sale otro. Cada 8 acordes sube el nivel: el reloj corre más
// rápido y los premios bajan, así que tarde o temprano se acaba aunque toques muy bien.
const START = 30, MAX = 60, SKIP = 3, PER_LEVEL = 8;
const PREFS = 'mi-ukulele-reloj';
const bonusFor = t => t < 2 ? [4, '¡Rapidísimo!'] : t < 3.5 ? [3, '¡Rápido!'] : t < 5 ? [2, 'Bien'] : [1, ''];
const multFor = combo => Math.min(4, 1 + Math.floor(combo / 4));
const levelFor = hits => 1 + Math.floor(hits / PER_LEVEL);
const drainFor = L => 1 + 0.1 * (L - 1);       // nivel 4: el reloj va 1,3 veces más rápido
const prizeFor = L => Math.pow(0.85, L - 1);    // nivel 4: premios al 61 %
const fmtS = x => (Math.round(x * 2) / 2).toString().replace('.', ',');
const fmtN = n => n.toLocaleString('es');

function renderRush(el, { packId, memoria, daily }) {
  const prefs = JSON.parse(localStorage.getItem(PREFS) || '{}');
  const songs = songPacks(), hard = hardPack();
  const packs = [...PACKS, ...songs, ...(hard ? [hard] : [])];
  const day = today();
  let pack = daily ? dailyPack(day) : packs.find(p => p.id === (packId || prefs.pack)) || packs[0];
  let hide = daily ? false : (packId ? memoria : !!prefs.hide);
  const recKey = () => pack.id + (hide ? ':memoria' : '');
  const rec = () => state.timeRecords[recKey()];
  const done = () => state.daily[day];

  const badgeFor = id => {
    const n = levelOf(state.timeRecords[id]), m = levelOf(state.timeRecords[id + ':memoria']);
    return (n ? `<span title="Nivel máximo que lograste">⭐ Nivel ${n}</span>` : '') + (m ? `<span title="Nivel máximo en modo memoria">🧠 ${m}</span>` : '');
  };
  const grid = list => `<div class="rush-packs">${list.map(p => packCard(p, p.id === pack.id, badgeFor(p.id))).join('')}</div>`;

  const setupHTML = daily ? `
      <div class="daily-hero">
        <div class="daily-date">${new Date().toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h3>Reto de hoy: ${esc(pack.name)}</h3>
        <div class="rush-pack-chords">${pack.chords.map(c => `<i>${esc(c)}</i>`).join('')}</div>
        <p class="muted small">Un contrarreloj con los mismos acordes y en el mismo orden para todos. <b>Solo cuenta tu primera partida del día</b>; después puedes seguir jugando de práctica.</p>
        <div id="dailyRes"></div>
      </div>` : `
      <p class="muted small">Empiezas con <b>${START} s</b>. Sale un acorde y no sabes cuál viene después: tócalo y ganas segundos.
        Mientras más rápido cambies, más segundos y más puntos. Cada ${PER_LEVEL} acordes sube el nivel: el reloj corre más rápido y premia menos. Si te trabas, sáltalo (−${SKIP} s).</p>
      ${grid(PACKS)}
      ${songs.length ? `<h4 class="rush-sub">🎵 Tus canciones en proceso</h4>${grid(songs)}` : ''}
      <h4 class="rush-sub">🎯 Para mejorar</h4>
      ${hard ? grid([hard]) + `<p class="small muted hard-note">Tus cambios más lentos: ${hard.pairs.map(p => `<b>${esc(p.from)} → ${esc(p.to)}</b> ${fmtS(p.avg)} s`).join(' · ')}. El juego te los pone justo en ese orden.</p>`
      : '<p class="small muted hard-note">Juega unas partidas y aquí aparecerán tus cambios de acorde más lentos para practicarlos.</p>'}
`;

  el.innerHTML = `
    <div class="card rush" data-stage="setup">
      <div class="rush-setup">
        ${setupHTML}
        <div class="rush-opts">${daily ? '' : `<label class="small memo"><input type="checkbox" id="hide" ${hide ? 'checked' : ''}> Modo memoria (sin diagrama)</label>`}${sensHTML()}</div>
        <div class="rush-foot">
        <div class="rush-best small muted" id="best"></div>
        <div class="rush-gos">
          ${daily ? '<button class="btn big" id="practice" title="Los mismos acordes en otro orden. No cuenta para el reto.">🎯 Practicar primero</button>' : ''}
          <button class="btn primary big rush-go" id="go">¡Jugar!</button>
        </div>
        ${daily ? '<p class="small muted practice-note">La práctica usa los mismos acordes en otro orden y no cuenta: el reto sigue esperándote.</p>' : ''}
        </div>
      </div>
      <div class="rush-play">
        <div class="rush-hud">
          <div class="rush-stat"><span>Puntos</span><b id="score">0</b></div>
          <div class="rush-clock"><svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" class="bg"/><circle cx="50" cy="50" r="44" class="fg" id="ring"/></svg><b id="secs">${START}</b></div>
          <div class="rush-stat"><span>Racha</span><b id="combo">0</b><em id="mult"></em></div>
        </div>
        <div class="rush-level"><b id="level">Nivel 1</b><span class="rush-lvbar"><i id="lvbar"></i></span></div>
        <div class="rush-stage">
          <div class="rush-card" id="card"></div>
          <div class="rush-next" title="El siguiente es sorpresa">?</div>
          <div class="rush-pop" id="pop"></div>
        </div>
        <div class="small muted rush-heard" id="heard"></div>
        <div class="row" style="justify-content:center;gap:10px">
          <button class="btn" id="skip">Saltar (−${SKIP} s)</button>
          <button class="btn" id="quit">Terminar</button>
        </div>
      </div>
      <div class="rush-end">
        <div class="rush-badge" id="badge"></div>
        <div class="rush-final"><b id="fscore">0</b><span>puntos</span></div>
        <div class="rush-sum" id="sum"></div>
        <div class="rush-slow small" id="slow"></div>
        <div class="row" style="justify-content:center;gap:10px">
          <button class="btn primary big" id="again">Otra vez</button>
          ${daily ? '<button class="btn" id="retoNow" hidden>📅 Ahora sí, jugar el reto</button>' : '<button class="btn" id="back">Cambiar acordes</button>'}
        </div>
      </div>
    </div>
    ${daily ? '<div class="card"><h3 style="margin-top:0">Tus retos</h3><div id="recs"></div></div>' : '<div class="card"><h3 style="margin-top:0">Tus récords</h3><div id="recs"></div></div>'}`;

  const $ = s => el.querySelector(s);
  const root = $('.rush');
  const stage = s => root.dataset.stage = s;
  const savePrefs = () => { if (!daily) localStorage.setItem(PREFS, JSON.stringify({ pack: pack.id, hide })); };
  const showBest = () => {
    if (daily) {
      const d = done();
      $('#dailyRes').innerHTML = d ? `<div class="daily-done">✅ Ya jugaste el reto de hoy: <b>${fmtN(d.score)} puntos</b> · nivel ${d.level} · ${d.hits} acordes</div>` : '';
      $('#go').textContent = d ? 'Jugar de práctica' : '¡Jugar el reto!';
      $('#practice').hidden = !!d; el.querySelector('.practice-note').hidden = !!d;
      $('#best').textContent = '';
      return;
    }
    const r = rec();
    $('#best').textContent = r ? `Récord en «${pack.name}»${hide ? ' (memoria)' : ''}: ${fmtN(r.best)} puntos · nivel ${levelOf(r)}` : 'Todavía sin récord en este grupo.';
  };
  const showRecs = () => {
    if (daily) {
      const rows = Object.entries(state.daily).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14);
      $('#recs').innerHTML = rows.length ? `<div class="tablewrap"><table class="records"><tr><th>Día</th><th>Grupo</th><th>Nivel</th><th>Puntos</th><th>Acordes</th></tr>
        ${rows.map(([d, r]) => `<tr><td>${new Date(d + 'T12:00:00').toLocaleDateString('es', { weekday: 'short', day: 'numeric', month: 'short' })}</td><td>${esc(r.pack)}</td><td>⭐ ${r.level}</td><td><b>${fmtN(r.score)}</b></td><td>${r.hits}</td></tr>`).join('')}</table></div>`
        : '<p class="muted small">Todavía no has jugado ningún reto.</p>';
      return;
    }
    const rows = Object.entries(state.timeRecords).map(([k, r]) => {
      const [id, m] = k.split(':'); const p = packs.find(x => x.id === id);
      return { name: (p ? p.name : id.startsWith('song-') ? 'Canción' : id) + (m ? ' (memoria)' : ''), ...r };
    }).sort((a, b) => levelOf(b) - levelOf(a) || b.best - a.best);
    $('#recs').innerHTML = rows.length ? `<div class="tablewrap"><table class="records"><tr><th>Grupo</th><th>Nivel</th><th>Récord</th><th>Acordes</th><th>Última</th><th>Partidas</th></tr>
      ${rows.map(r => `<tr><td>${esc(r.name)}</td><td>⭐ ${levelOf(r)}</td><td><b>${fmtN(r.best)}</b></td><td>${r.chords}</td><td>${fmtN(r.last)}</td><td>${r.tries}</td></tr>`).join('')}</table></div>`
      : '<p class="muted small">Todavía no hay récords. ¡Juega tu primera partida!</p>';
  };
  const paintBadges = () => el.querySelectorAll('[data-lvl]').forEach(b => {
    b.innerHTML = badgeFor(b.dataset.lvl);
    b.closest('.rush-pack').classList.toggle('done', !!b.innerHTML);
  });
  showBest(); showRecs(); paintBadges(); bindSens(el);

  el.querySelectorAll('[data-pack]').forEach(b => b.onclick = () => {
    pack = packs.find(p => p.id === b.dataset.pack);
    el.querySelectorAll('[data-pack]').forEach(x => x.classList.toggle('on', x === b));
    savePrefs(); showBest();
  });
  if ($('#hide')) $('#hide').onchange = e => { hide = e.target.checked; savePrefs(); showBest(); };

  // ---------- partida ----------
  let running = false, raf = 0, usedMic = false, left = START, last = 0, rand = Math.random, counts = false;
  let cur = null, prev = null, shownAt = 0, hold = 0, score = 0, combo = 0, bestCombo = 0, hits = 0, skips = 0, times = [], changes = [];
  let cands = [];

  const pick = () => {
    // "Tus cambios difíciles": después de un acorde viene justo el que te cuesta
    if (pack.pairs && cur && rand() < 0.75) {
      const next = pack.pairs.filter(p => p.from === cur.name).map(p => findChord(p.to)).filter(Boolean);
      if (next.length) return next[Math.floor(rand() * next.length)];
    }
    const pool = cands.filter(c => !cur || (c.name !== cur.name && !sameSound(c, cur)));
    return pool[Math.floor(rand() * pool.length)];
  };
  const showCard = () => {
    $('#card').innerHTML = `${hide ? '' : diagramSVG(cur, 150)}<div class="rush-name">${esc(cur.name)}</div>`;
    const c = $('#card'); c.classList.remove('in'); void c.offsetWidth; c.classList.add('in');
    shownAt = performance.now(); hold = 0;
  };
  const pop = (text, kind) => {
    const p = document.createElement('div'); p.className = 'rush-float ' + kind; p.textContent = text;
    $('#pop').appendChild(p); setTimeout(() => p.remove(), 1100);
  };
  const paintHud = () => {
    $('#score').textContent = fmtN(score); $('#combo').textContent = combo;
    const m = multFor(combo); $('#mult').textContent = m > 1 ? '×' + m : '';
    root.classList.toggle('hot', combo >= 4);
    $('#level').textContent = 'Nivel ' + levelFor(hits);
    $('#lvbar').style.width = (hits % PER_LEVEL) / PER_LEVEL * 100 + '%';
  };
  const paintClock = () => {
    const C = 2 * Math.PI * 44;
    $('#ring').style.strokeDasharray = C;
    $('#ring').style.strokeDashoffset = C * (1 - Math.min(1, left / START));
    $('#secs').textContent = Math.ceil(left);
    root.classList.toggle('danger', left < 8);
  };

  function hit() {
    const t = (performance.now() - shownAt) / 1000;
    const L = levelFor(hits);
    const [base, word] = bonusFor(t);
    const bonus = Math.max(0.5, Math.round(base * prizeFor(L) * 2) / 2);
    combo++; bestCombo = Math.max(bestCombo, combo); hits++; times.push(t);
    score += Math.round((100 + Math.max(0, 5 - t) * 40) * multFor(combo) * (1 + 0.25 * (L - 1)));
    left = Math.min(MAX, left + bonus);
    if (levelFor(hits) > L) setTimeout(() => { pop(`¡Nivel ${levelFor(hits)}! El reloj va más rápido`, 'level'); root.classList.add('lvup'); setTimeout(() => root.classList.remove('lvup'), 700); }, 450);
    recordDetection(cur.name, Math.round(t * 1000));
    if (prev) { recordChange(prev.name, cur.name, t); changes.push({ from: prev.name, to: cur.name, t }); }
    pop(`+${fmtS(bonus)} s ${word}`, 'good');
    $('#card').classList.add('ok'); setTimeout(() => $('#card')?.classList.remove('ok'), 250);
    prev = cur; cur = pick(); paintHud(); showCard();
  }
  function skip() {
    if (!running) return;
    skips++; combo = 0; left = Math.max(0, left - SKIP);
    pop(`−${SKIP} s`, 'bad');
    root.classList.add('shake'); setTimeout(() => root.classList.remove('shake'), 350);
    prev = null; // el siguiente cambio no se mide: vienes de un acorde que no tocaste
    cur = pick(); paintHud(); showCard();
  }

  let practice = false, starting = false, gen = 0, wake = null;
  async function start(asPractice = false) {
    if (starting || running) return; // un doble toque no arranca dos partidas
    practice = !!(daily && asPractice);
    cands = pack.chords.map(n => findChord(n)).filter(Boolean);
    if (cands.length < 2) { toast('Ese grupo necesita al menos dos acordes.'); return; }
    starting = true; const g = ++gen;
    try { await startMic(); }
    catch { starting = false; toast('Necesito el micrófono para oír tus acordes: permítelo en el navegador.'); return; }
    if (g !== gen) { starting = false; stopMic(); return; } // terminaste o saliste antes de empezar
    usedMic = true;
    counts = daily && !done() && !practice;
    rand = daily && !practice ? rng(seedOf('reto-' + day)) : Math.random; // reto: la misma secuencia para todos
    stage('play');
    left = START; score = 0; combo = 0; bestCombo = 0; hits = 0; skips = 0; times = []; changes = []; cur = null; prev = null;
    paintHud(); paintClock(); $('#heard').textContent = '';
    for (const n of ['3', '2', '1']) {
      $('#card').innerHTML = `<div class="rush-count">${n}</div>`;
      await new Promise(r => setTimeout(r, 650));
      if (g !== gen) { starting = false; return; } // «Terminar» durante la cuenta: no se juega ni se gasta el reto
    }
    starting = false;
    wake = keepAwake(); // durante la partida la pantalla no se apaga
    cur = pick(); showCard();
    running = true; last = performance.now();
    loop();
  }

  function loop() {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    left -= (now - last) / 1000 * drainFor(levelFor(hits)); last = now;
    if (left <= 0) { left = 0; paintClock(); return finish(false); }
    paintClock();
    const r = detectChord(cands);
    if (!r?.chord) { hold = Math.max(0, hold - 1); return; }
    $('#heard').textContent = 'Escucho: ' + r.chord.name;
    if (sameSound(r.chord, cur)) { if (++hold >= Math.max(3, sens().hold - 3)) hit(); } else hold = 0;
  }

  function finish(aborted) {
    gen++; wake?.(); wake = null;
    cancelAnimationFrame(raf);
    if (usedMic) stopMic();
    usedMic = false;
    if (!running) { if (aborted && root.dataset.stage === 'play') stage('setup'); return; }
    running = false;
    if (aborted && hits === 0) { stage('setup'); return; }
    const L = levelFor(hits);
    let isRecord = false, title;
    if (daily) {
      if (counts) { state.daily[day] = { score, hits, level: L, pack: pack.name }; title = '📅 ¡Reto de hoy completado!'; }
      else title = practice && !done() ? '🎯 Práctica lista: cuando quieras, juega el reto' : 'Partida de práctica (el reto de hoy ya contó)';
    } else {
      const r = state.timeRecords[recKey()] || { best: 0, last: 0, tries: 0, chords: 0 };
      isRecord = score > r.best;
      r.tries++; r.last = score; if (isRecord) { r.best = score; r.chords = hits; }
      r.level = Math.max(levelOf(r), L);
      state.timeRecords[recKey()] = r;
      title = isRecord ? '🏆 ¡Nuevo récord!' : hits >= 20 ? '🔥 ¡Gran partida!' : hits >= 8 ? '👏 ¡Bien!' : '💪 Sigue practicando';
    }
    save();
    if (hits) markPracticed(1, `${daily ? 'reto del día' : 'contrarreloj'} ${pack.name}: ${hits} acordes, ${score} puntos`);
    const avg = times.length ? times.reduce((a, b) => a + b, 0) / times.length : 0;
    $('#badge').textContent = title;
    $('#badge').className = 'rush-badge' + (isRecord || (daily && counts) ? ' gold' : '');
    $('#fscore').textContent = fmtN(score);
    $('#sum').innerHTML = `<div><b>${hits}</b><span>${hits === 1 ? 'acorde' : 'acordes'}</span></div><div><b>${bestCombo}</b><span>mejor racha</span></div>
      <div><b>${avg ? avg.toFixed(1).replace('.', ',') + ' s' : '—'}</b><span>por cambio</span></div><div><b>${L}</b><span>nivel</span></div><div><b>${skips}</b><span>${skips === 1 ? 'saltado' : 'saltados'}</span></div>`;
    // el cambio que más te costó en esta partida
    const worst = changes.sort((a, b) => b.t - a.t)[0];
    $('#slow').innerHTML = worst && changes.length >= 3 ? `Tu cambio más lento esta vez: <b>${esc(worst.from)} → ${esc(worst.to)}</b> (${fmtS(worst.t)} s). Queda guardado en «Tus cambios difíciles».` : '';
    stage('end'); showBest(); showRecs(); paintBadges();
    if (daily) { const p = practice && !done(); $('#retoNow').hidden = !p; $('#again').textContent = p ? 'Practicar otra vez' : 'Otra vez'; }
    checkAchievements();
  }

  $('#go').onclick = () => start(false);
  $('#again').onclick = () => start(practice);
  if (daily) { $('#practice').onclick = () => start(true); $('#retoNow').onclick = () => start(false); }
  if ($('#back')) $('#back').onclick = () => stage('setup');
  $('#skip').onclick = skip;
  $('#quit').onclick = () => finish(true);
  return () => finish(true);
}
