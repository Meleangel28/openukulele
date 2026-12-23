import { CHORDS, BOOKS, findChord, STRINGS } from '../chords.js';
import { chordInfo, CHORD_DAYS, CHORD_STATUS_LABEL, recordDetection, state, songChords, unlockSuggestions } from '../store.js';
import { playTone, midiToFreq } from '../audio.js';
import { createListener } from '../listen.js';
import { tabHead } from '../scenes.js';
import { FINGERS, fingerText, fingerDiagram, sayChord, nameChord } from '../course.js';
import { esc, refresh, keepAwake } from '../ui.js';
import { icon } from '../icons.js';
import { t, tn, num } from '../i18n.js';

let book = 1;

export const ago = ms => {
  const d = Math.floor((Date.now() - ms) / 86400000);
  return d <= 0 ? t('chordsView.today') : d === 1 ? t('chordsView.yesterday') : t('chordsView.daysAgo', { n: d });
};
const metaText = name => {
  const r = state.chords[name];
  if (!r) return '';
  const n = r.detected || 0;
  const { status, done } = chordInfo(name);
  return `${tn('chordsView.times', n)} · ${ago(r.lastDetected || r.last)}${status === 'learning' ? `<b>${t('chordsView.daysDone', { n: done, max: CHORD_DAYS })}</b>` : ''}`;
};
// qué falta para dominarlo: no son más veces, son más días
const goalText = name => {
  const i = chordInfo(name);
  if (i.status === 'never') return t('chordsView.goal', { max: CHORD_DAYS });
  if (i.status !== 'learning') return '';
  return t('chordsView.goal', { max: CHORD_DAYS }) + ' ' + (i.today ? tn('chordsView.goalLeft', i.left) : t('chordsView.goalToday'));
};
export function flash(node) {
  if (!node) return;
  node.classList.remove('flash'); void node.offsetWidth; node.classList.add('flash');
  setTimeout(() => node.classList.remove('flash'), 1100);
}

// Libros de acordes: el micrófono escucha todo el tiempo; cada acorde que reconoce
// se ilumina en verde y suma una detección. Tocar un acorde abre su práctica debajo.
export function renderChordBooks(el, openName = null) {
  const pre = openName ? findChord(openName) : null;
  if (pre) book = pre.book;

  el.innerHTML = `
    ${tabHead('acordes', t('chordsView.title'))}
    <p class="oye" id="micState" aria-live="polite"><i class="dot"></i><span id="micLabel">${t('chordsView.micStarting')}</span><button class="btn" id="retry" hidden>${icon('mic')} ${t('chordsView.micRetry')}</button></p>
    <nav class="pestanas">${BOOKS.map(b => `<button class="${book === b.id ? 'on' : ''}" aria-pressed="${book === b.id}" data-b="${b.id}">${b.title.replace(/^.*· /, '')}<small data-bc="${b.id}"></small></button>`).join('')}</nav>
    <div id="unlock"></div>
    <div class="chord-grid" id="grid">
      ${CHORDS.filter(c => c.book === book).map(c => `
        <button class="chord-card" data-c="${esc(c.name)}" aria-expanded="false">
          <div class="nm">${c.name.replace(' (alto)', '')}</div>${sayChord(c.name) === c.name ? '' : `<div class="nombre">${sayChord(c.name)}</div>`}${fingerDiagram(c.name)}
          <span class="pill" data-pill></span>
          <div class="meta" data-meta></div>
        </button>`).join('')}
    </div>`;

  const $ = s => el.querySelector(s);
  const grid = $('#grid');
  let openChord = null, lastEvent = performance.now(); // para medir cuánto tardas en cambiar al acorde
  const cardOf = name => grid.querySelector(`[data-c="${CSS.escape(name)}"]`);

  // ---- pintar estados sin redibujar la página ----
  const paintCard = name => {
    const card = cardOf(name);
    if (!card) return;
    const st = chordInfo(name).status;
    const pill = card.querySelector('[data-pill]');
    pill.className = 'pill cs-' + st; pill.innerHTML = st === 'never' ? '' : CHORD_STATUS_LABEL[st] + (st === 'learning' ? `<i>${t('chordsView.daysDone', { n: chordInfo(name).done, max: CHORD_DAYS })}</i>` : ''); // en pantallas anchas los días van aquí, para ahorrar un renglón
    card.querySelector('[data-meta]').innerHTML = metaText(name);
  };
  const paintSummary = () => {
    BOOKS.forEach(b => {
      const inBook = CHORDS.filter(c => c.book === b.id);
      el.querySelector(`[data-bc="${b.id}"]`).textContent = `${inBook.filter(c => chordInfo(c.name).status === 'mastered').length}/${inBook.length}`;
    });
    const unlock = unlockSuggestions().slice(0, 1);
    $('#unlock').innerHTML = unlock.length ? `<p>${unlock.map(([c, songs]) => t('chordsView.unlock', { chord: c, songs: songs.map(esc).join(', ') })).join('<br>')}</p>` : '';
  };
  CHORDS.filter(c => c.book === book).forEach(c => paintCard(c.name));
  paintSummary();

  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
    book = +b.dataset.b; history.replaceState(null, '', '#/acordes'); refresh();
  });

  // ---- panel de práctica (acordeón) ----
  const statsHTML = name => {
    const r = chordInfo(name).rec;
    return `
      <div><b>${r?.detected || 0}</b>${t('chordsView.stat.detected')}</div>
      <div><b>${r?.bestMs ? num(r.bestMs / 1000, 1) + ' s' : '—'}</b>${t('chordsView.stat.fastest')}</div>
      <div><b>${r ? ago(r.lastDetected || r.last) : '—'}</b>${t('chordsView.stat.last')}</div>`;
  };
  function closePanel() {
    grid.querySelector('.chord-panel')?.remove();
    grid.querySelectorAll('.chord-card.open').forEach(c => { c.classList.remove('open'); c.setAttribute('aria-expanded', 'false'); });
    openChord = null;
  }
  function openPanel(name, scroll = true) {
    const chord = findChord(name);
    const card = chord && cardOf(chord.name);
    if (!card) return;
    closePanel();
    openChord = chord;
    card.classList.add('open'); card.setAttribute('aria-expanded', 'true');
    // el panel va después del último acorde de la misma fila
    const cards = [...grid.querySelectorAll('.chord-card')];
    let after = card;
    for (const c of cards.slice(cards.indexOf(card) + 1)) { if (c.offsetTop === card.offsetTop) after = c; else break; }
    const songs = state.songs.filter(s => songChords(s).includes(chord.name));
    const st = chordInfo(chord.name).status;
    after.insertAdjacentHTML('afterend', `
      <div class="chord-panel" id="panel">
        <div class="cp-diagram">${fingerDiagram(chord.name)}</div>
        <div class="cp-info">
          <div class="row"><h3 class="cp-title">${nameChord(chord.name)}</h3><span class="pill cs-${st}" id="cpPill">${CHORD_STATUS_LABEL[st]}</span><span class="spacer"></span>
            <button class="btn ghost" id="cpClose" aria-label="${t('chordsView.close')}">${icon('cerrar')}</button></div>
          ${FINGERS[chord.name]?.some(Boolean) ? `<p class="cp-hint">${fingerText(chord.name)}</p>` : ''}
          <p class="cp-msg" id="cpMsg" aria-live="polite">${t('chordsView.cpMsg')}</p>
          <p class="cp-goal" id="cpGoal">${goalText(chord.name)}</p>
          <div class="row">
            <button class="btn" id="hear">${icon('parlante')} ${t('chordsView.hear')}</button>
            ${songs.slice(0, 3).map(s => `<a class="btn ghost" href="#/cancion/${s.id}">${icon('canciones')} ${esc(s.title)}</a>`).join('')}
          </div>
          <div class="cp-stats" id="cpStats">${statsHTML(chord.name)}</div>
        </div>
      </div>`);
    const panel = grid.querySelector('#panel');
    panel.querySelector('#cpClose').onclick = () => { closePanel(); history.replaceState(null, '', '#/acordes'); };
    panel.querySelector('#hear').onclick = () => {
      listener.mute(2600); // que no se escuche a sí mismo
      chord.frets.forEach((f, i) => setTimeout(() => playTone(midiToFreq(STRINGS[i].midi + f), 1.8), i * 90));
    };
    history.replaceState(null, '', '#/acordes/' + encodeURIComponent(chord.name));
    lastEvent = performance.now();
    if (scroll) requestAnimationFrame(() => {
      const r = panel.getBoundingClientRect();
      if (r.bottom > innerHeight - 80 || r.top < 70) window.scrollBy({ top: card.getBoundingClientRect().top - 80, behavior: 'smooth' });
    });
  }
  grid.addEventListener('click', e => {
    if (e.target.closest('.chord-panel')) return;
    const card = e.target.closest('.chord-card');
    if (!card) return;
    if (openChord?.name === card.dataset.c) { closePanel(); history.replaceState(null, '', '#/acordes'); }
    else openPanel(card.dataset.c);
  });
  let rt = 0;
  const onResize = () => { clearTimeout(rt); rt = setTimeout(() => openChord && openPanel(openChord.name, false), 150); };
  addEventListener('resize', onResize);

  // ---- micrófono siempre encendido ----
  // solo escucha los acordes del libro abierto: así D y «D (alto)», que suenan igual, no se confunden
  const listener = createListener({
    candidates: CHORDS.filter(c => c.book === book),
    onChord: (chord, now) => {
      const isTarget = openChord?.name === chord.name;
      const ms = now - lastEvent; lastEvent = now;
      recordDetection(chord.name, isTarget ? ms : null);
      paintCard(chord.name); paintSummary();
      const card = cardOf(chord.name);
      flash(card);
      { const n = chordInfo(chord.name).rec?.detected || 1; $('#micLabel').textContent = tn('chordsView.heardTimes', n, { chord: chord.name }); }
      const say = $('#plSay'), post = say.parentNode; say.textContent = chord.name.replace(' (alto)', ''); say.className = say.textContent.length > 4 ? 'long' : say.textContent.length > 2 ? 'medio' : '';
      post.classList.remove('pop'); void post.offsetWidth; post.classList.add('pop');
      const p = grid.querySelector('#panel');
      if (openChord && p) {
        p.querySelector('#cpStats').innerHTML = statsHTML(openChord.name);
        const st = chordInfo(openChord.name).status;
        p.querySelector('#cpGoal').textContent = goalText(openChord.name);
        p.querySelector('#cpPill').className = 'pill cs-' + st; p.querySelector('#cpPill').textContent = CHORD_STATUS_LABEL[st];
        if (isTarget) { p.querySelector('#cpMsg').textContent = t('chordsView.recognized', { chord: chord.name }) + (ms < 15000 ? ' ' + t('chordsView.changeIn', { s: num(ms / 1000, 1) }) : '') + ' ' + t('chordsView.tryAgain'); flash(p); }
        else p.querySelector('#cpMsg').textContent = t('chordsView.wrongChord', { chord: chord.name, target: openChord.name });
      }
    },
  });
  if (pre) openPanel(pre.name);
  const micState = (txt, cls) => { $('#micLabel').textContent = txt; $('#micState').className = 'oye ' + cls; };
  async function start() {
    try { await listener.start(); micState(t('chordsView.listening', { n: book }), 'on'); $('#retry').hidden = true; }
    catch { micState(t('chordsView.micDenied'), 'off'); $('#retry').hidden = false; }
  }
  $('#retry').onclick = start;
  start();

  const awake = keepAwake({ idleMs: 10 * 60 * 1000 }); // que la pantalla no se apague mientras practicas
  return () => { awake(); listener.stop(); removeEventListener('resize', onResize); };
}
