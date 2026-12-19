import { state, save, STATUSES, statusLabel, getSong, upsertSong, deleteSong, songPlayed, songChords, exportJSON, importJSON, chordInfo, CHORD_STATUS_LABEL, songStars, starsHTML, announce, songCompleted, syncStatus, STAR_MAX } from '../store.js';
import { parseSheet, renderSheet, lyricLines, fetchSyncedAll, alignTimes, fmt, migrateTimes } from '../sheet.js';
import { findChord, diagramSVG } from '../chords.js';
import { videoId, createPlayer } from '../youtube.js';
import { toast, esc, refresh, keepAwake } from '../ui.js';
import { icon } from '../icons.js';
import { PRESETS, strumHTML, playStrum, parseStrum } from '../strum.js';
import { createListener, sensHTML, bindSens } from '../listen.js';
import { recordDetection } from '../store.js';
import { flash } from './chords.js';
import { findSheet, searchVideos, songFromVideo, searchTabs } from '../tabs.js';
import { tidySheet } from '../cleanup.js';
import { findTempo } from '../tempo.js';
import { createVoiceFollower, guessLang, voiceSupported, releaseVoice } from '../voice.js';

let filter = 'todas', query = '';
let sortBy = localStorage.getItem('mi-ukulele-orden') || 'estado';
let only = { sheet: false, video: false };
const TAB_LABEL = { 'en-proceso': 'En proceso', puliendo: 'Puliendo', 'por-comenzar': 'Por comenzar', aprendida: 'Aprendidas' };
const SORTS = [['estado', 'Por estado'], ['az', 'Nombre (A–Z)'], ['artista', 'Artista (A–Z)'], ['reciente', 'Tocadas hace poco'], ['estrellas', 'Más estrellas'], ['nuevas', 'Agregadas al final']];

// ================= Lista =================
export function renderSongList(el) {
  const counts = Object.fromEntries(STATUSES.map(s => [s.id, state.songs.filter(x => x.status === s.id).length]));
  el.innerHTML = `
    <div class="row"><h2>Mis canciones</h2><span class="spacer"></span><a class="btn primary" href="#/editar/nueva">${icon('mas')} Nueva</a></div>
    <input type="search" id="q" placeholder="Buscar por canción o artista…" value="${esc(query)}">
    <nav class="stabs" id="stabs" aria-label="Filtrar por estado">
      ${['en-proceso', 'puliendo', 'por-comenzar', 'aprendida'].map(id => STATUSES.find(x => x.id === id)).filter(Boolean).map(s => `<button data-f="${s.id}" class="${filter === s.id ? 'on' : ''}" aria-pressed="${filter === s.id}">${TAB_LABEL[s.id] || s.label}<small>${counts[s.id]}</small></button>`).join('')}
      <i class="stabs-bar" id="stabsBar"></i>
    </nav>
    <div class="list-tools">
      <span class="small muted" id="nshown"></span>
      <div class="sort-menu">
        <button class="sort-btn" id="sortBtn" aria-haspopup="true" aria-expanded="false"></button>
        <div class="sort-pop" id="sortPop" hidden>
          <h5>Ordenar por</h5>
          ${SORTS.map(([k, l]) => `<button class="it ${k === sortBy ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}
          <hr><h5>Mostrar solo</h5>
          <label><input type="checkbox" data-only="sheet" ${only.sheet ? 'checked' : ''}> Con cifrado</label>
          <label><input type="checkbox" data-only="video" ${only.video ? 'checked' : ''}> Con video</label>
        </div>
      </div>
    </div>
    <div class="card" style="padding:0" id="list"></div>
    <div class="card">
      <h3 style="margin-top:0">Respaldo</h3>
      <p class="small muted">Tus datos viven en este navegador. Descarga un respaldo de vez en cuando.</p>
      <div class="row">
        <button class="btn" id="exp">${icon('bajar')} Descargar respaldo</button>
        <label class="btn" style="margin:0">${icon('subir')} Restaurar respaldo<input type="file" id="imp" accept=".json" hidden></label>
      </div>
    </div>`;

  const order = { 'en-proceso': 0, puliendo: 1, 'por-comenzar': 2, aprendida: 3 };
  const draw = () => {
    const q = query.toLowerCase();
    let list = state.songs
      .filter(s => filter === 'todas' || s.status === filter)
      .filter(s => !q || (s.title + ' ' + s.artists.join(' ')).toLowerCase().includes(q))
      .filter(s => (!only.sheet || s.sheet) && (!only.video || s.youtube));
    const byTitle = (a, b) => a.title.localeCompare(b.title, 'es');
    const cmp = {
      estado: (a, b) => order[a.status] - order[b.status] || byTitle(a, b),
      az: byTitle,
      artista: (a, b) => (a.artists[0] || '~').localeCompare(b.artists[0] || '~', 'es') || byTitle(a, b),
      reciente: (a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0) || byTitle(a, b),
      estrellas: (a, b) => songStars(b).n - songStars(a).n || order[a.status] - order[b.status] || byTitle(a, b),
      nuevas: () => 0,
    }[sortBy] || byTitle;
    list.sort(cmp);
    if (sortBy === 'nuevas') list.reverse();
    el.querySelector('#nshown').textContent = `${list.length} ${list.length === 1 ? 'canción' : 'canciones'}`;
    el.querySelector('#list').innerHTML = list.map(s => {
      const chords = songChords(s);
      return `<div class="song-row" data-id="${s.id}">
        <div class="ta"><span class="t">${esc(s.title)}</span> <span class="a">${esc(s.artists.join(', ') || '—')}${chords.length ? ' · ' + chords.join(' ') : ''}</span></div>
        <div class="badges">
          ${s.youtube ? '<span title="Tiene video">' + icon('play') + '</span>' : ''}${s.sheet ? '<span title="Tiene cifrado">' + icon('doc') + '</span>' : ''}
          ${starsHTML(songStars(s).n)}<span class="pill st-${s.status}">${statusLabel(s.status)}</span>
        </div></div>`;
    }).join('') || (state.songs.length ? '<p class="muted" style="padding:14px">No hay canciones con ese filtro.</p>'
      : `<div class="empty-songs"><b>Todavía no tienes canciones.</b><p class="muted small">Agrega las que estás aprendiendo: con su video de YouTube y su cifrado, la app te las sigue, te arma juegos con sus acordes y te da estrellas.</p><a class="btn primary" href="#/editar/nueva">${icon('mas')} Agregar mi primera canción</a></div>`);
    el.querySelectorAll('.song-row').forEach(r => r.onclick = () => location.hash = '#/cancion/' + r.dataset.id);
  };
  draw();
  el.querySelector('#q').oninput = e => { query = e.target.value; draw(); };
  // pestañas de estado: sin ninguna elegida la barra naranja las cubre todas (= todas las canciones);
  // al elegir una, la barra se encoge hasta ella; tocarla otra vez la suelta y la barra se vuelve a estirar
  const tabs = el.querySelector('#stabs'), bar = el.querySelector('#stabsBar');
  const moveBar = (animate = true) => {
    const btns = [...tabs.querySelectorAll('[data-f]')];
    const on = btns.find(b => b.dataset.f === filter);
    const a = on || btns[0], z = on || btns[btns.length - 1];
    bar.style.transition = animate ? '' : 'none';
    bar.style.left = a.offsetLeft + 'px';
    bar.style.width = (z.offsetLeft + z.offsetWidth - a.offsetLeft) + 'px';
    tabs.classList.toggle('all', !on);
  };
  tabs.querySelectorAll('[data-f]').forEach(b => b.onclick = () => {
    filter = filter === b.dataset.f ? 'todas' : b.dataset.f;
    tabs.querySelectorAll('[data-f]').forEach(x => { x.classList.toggle('on', x.dataset.f === filter); x.setAttribute('aria-pressed', x.dataset.f === filter); });
    moveBar(); draw();
  });
  requestAnimationFrame(() => moveBar(false));
  const onResize = () => moveBar(false);
  addEventListener('resize', onResize);
  // menú «Ordenar»
  const sortBtn = el.querySelector('#sortBtn'), pop = el.querySelector('#sortPop');
  const paintSort = () => {
    const n = (only.sheet ? 1 : 0) + (only.video ? 1 : 0);
    sortBtn.innerHTML = `⇅ ${SORTS.find(x => x[0] === sortBy)?.[1] || 'Ordenar'}${n ? ` <span class="sort-n">+${n}</span>` : ''} <i>▾</i>`;
  };
  paintSort();
  const closePop = () => { pop.hidden = true; sortBtn.setAttribute('aria-expanded', 'false'); };
  sortBtn.onclick = e => { e.stopPropagation(); pop.hidden = !pop.hidden; sortBtn.setAttribute('aria-expanded', String(!pop.hidden)); };
  pop.onclick = e => e.stopPropagation();
  const outside = () => closePop();
  document.addEventListener('click', outside);
  pop.querySelectorAll('[data-sort]').forEach(b => b.onclick = () => {
    sortBy = b.dataset.sort; localStorage.setItem('mi-ukulele-orden', sortBy);
    pop.querySelectorAll('[data-sort]').forEach(x => x.classList.toggle('on', x === b));
    paintSort(); draw(); closePop();
  });
  pop.querySelectorAll('[data-only]').forEach(c => c.onchange = () => { only[c.dataset.only] = c.checked; paintSort(); draw(); });
  el.querySelector('#exp').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportJSON()], { type: 'application/json' }));
    a.download = `mi-ukulele-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  el.querySelector('#imp').onchange = async e => {
    try { importJSON(await e.target.files[0].text()); toast('Respaldo restaurado'); refresh(); }
    catch (err) { toast('No pude leerlo: ' + err.message); }
  };
  return () => { removeEventListener('resize', onResize); document.removeEventListener('click', outside); };
}

// ================= Diseños de la página de canción =================
// Cada diseño reparte los mismos bloques en columnas. Se hace antes de crear el reproductor,
// porque mover un video de YouTube de lugar lo reinicia.
const WIDE = '(min-width: 900px)';
const LAYOUTS = {
  actual: { wide: [['row', ['head']], ['strip', ['chords', 'strum']], ['col', ['video', 'sheet', 'notes']]] },
  estudio: { wide: [['row', ['head']], ['cols', [['main', ['video', 'sheet']], ['side sticky', ['chords', 'strum', 'notes']]]]] },
  lado: { wide: [['row', ['head']], ['strip', ['chords', 'strum']], ['cols', [['left sticky', ['video']], ['main', ['sheet', 'notes']]]]] },
  foco: { wide: [['row', ['head']], ['cols', [['left sticky', ['video', 'strum', 'notes']], ['main', ['sheet']], ['right sticky', ['chords']]]]] },
  dock: { wide: [['col', ['head', 'video', 'sheet', 'notes']], ['dock', ['chords', 'strum']]], narrow: [['col', ['head', 'video', 'sheet', 'notes']], ['dock', ['chords', 'strum']]] },
};
// teléfono: la letra justo debajo del video; acordes, micrófono y rasgueo en una barra fija abajo
const NARROW = [['col', ['head', 'video', 'sheet', 'notes']], ['dock phone', ['chords', 'strum']]];
const stageStrumHTML = strum => strumHTML(strum) ||
  `<select class="stage-strum-pick" aria-label="Elegir rasgueo"><option value="">Rasgueo…</option>${PRESETS.map(p => `<option value="${p.p}">${p.name}</option>`).join('')}</select>`;

function arrangeSong(sd) {
  const d = document.documentElement.dataset.diseno || 'actual';
  const L = LAYOUTS[d] || LAYOUTS.actual;
  const plan = matchMedia(WIDE).matches ? L.wide : (L.narrow || NARROW);
  const parts = {};
  for (const k of ['head', 'chords', 'strum', 'video', 'sheet', 'notes']) parts[k] = sd.querySelector(':scope > .sd-' + k);
  const box = (cls, keys) => {
    const b = document.createElement('div'); b.className = 'sd-box sd-' + cls.split(' ').join(' sd-');
    for (const k of keys) {
      if (Array.isArray(k)) b.appendChild(box(k[0], k[1]));
      else if (parts[k]) b.appendChild(parts[k]);
    }
    return b;
  };
  const frag = document.createDocumentFragment();
  for (const [cls, keys] of plan) frag.appendChild(box(cls, keys));
  sd.replaceChildren(frag);
  sd.dataset.layout = d;
  sd.classList.toggle('wide', matchMedia(WIDE).matches);
}

const starsBoxHTML = stars => `<summary title="Cómo ganar las estrellas">${starsHTML(stars.n)}</summary>
  <div class="stars-pop"><b>Estrellas de esta canción · ${stars.n} de ${STAR_MAX}</b>
    ${stars.steps.map(x => `<div class="star-step ${x.done ? 'done' : ''}"><span>${x.done ? '★' : '☆'}</span><div><b>${x.title}</b> · ${x.text}<small>${x.done ? '¡Lograda!' : x.have}${!x.done && x.href ? ` · <a href="${x.href}">Ir al juego</a>` : ''}</small></div></div>`).join('')}
  </div>`;

// ================= Detalle =================
export function renderSong(el, id) {
  const song = getSong(id);
  if (!song) { el.innerHTML = '<p>No encontré esa canción.</p>'; return; }
  if (!song.tablOk) { // una vez: los tiempos viejos contaban la tablatura como letra
    const m = migrateTimes(song.sheet || '', song.times || {});
    if (m) song.times = m;
    song.tablOk = true; save();
  }
  const blocks = parseSheet(song.sheet);
  const lines = lyricLines(blocks);
  const chords = songChords(song).map(findChord).filter(Boolean);
  const vid = videoId(song.youtube);

  if (syncStatus(song)) save(); // el estado sigue a las estrellas (también con lo ya ganado)
  const stLabel = STATUSES.find(x => x.id === song.status)?.label || '';
  const stars = songStars(song);
  el.innerHTML = `
  <div class="sd">
    <header class="sd-head">
      <a href="#/canciones" class="small sd-back">${icon('volver')} Canciones</a>
      <div class="sd-title">
        <h2>${esc(song.title)}</h2>
        <span class="sd-artist">${esc(song.artists.join(', '))}</span>
        <label class="status-pill st-${song.status}" title="Estado de la canción">${esc(stLabel)}
          <select id="status" aria-label="Estado">${STATUSES.map(x => `<option value="${x.id}" ${x.id === song.status ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
        <details class="stars-box">${starsBoxHTML(stars)}</details>
      </div>
      <div class="sd-actions">
        <button class="btn good" id="played" title="Registrar que la practicaste hoy">${icon('check')}<span> La toqué hoy</span></button>
        <a class="btn" href="#/editar/${song.id}" title="Editar">${icon('lapiz')}<span> Editar</span></a>
        <details class="sd-settings" id="sdSettings"><summary class="btn" title="Ajustes de esta página">${icon('ajustes')}<span> Ajustes</span></summary>
          <div class="sd-set-pop">
            <div class="sd-set-head"><b>Ajustes</b><button type="button" class="btn ghost icon-btn" data-close-set aria-label="Cerrar">${icon('cerrar')}</button></div>
            ${chords.length ? `<section><h5>Micrófono</h5>
              ${vid ? `<label class="inline small"><input type="checkbox" id="phones" ${localStorage.getItem('mi-ukulele-audifonos') === '1' ? 'checked' : ''}> Uso audífonos (cuenta acordes aunque suene el video)</label>` : ''}
              ${sensHTML()}</section>` : ''}
            ${vid && song.sheet ? `<section id="syncFix"><h5>¿La letra no va a tiempo con el video?</h5>
              <div class="fix-row"><span><b>Va un poquito corrida</b>: muévela medio segundo.</span>
          <button class="btn" data-off="0.5">Va adelantada</button><button class="btn" data-off="-0.5">Va atrasada</button><b id="off" class="small muted">${(song.offset || 0).toFixed(1)} s</b></div>
        <div class="fix-row"><span><b>Va muy corrida</b>: dale aquí y, cuando empiecen a cantar una línea, tócala.</span>
          <button class="btn" id="align">${icon('diana')} Arreglar con un toque</button></div>
        <div class="fix-row"><span><b>No se mueve nada</b>: marca tú cada línea mientras suena.</span>
          <button class="btn" id="mark">${icon('reloj')} Marcar a mano</button><button class="btn ghost" id="lrc">${icon('buscar')} Buscar otra vez</button></div>
            </section>` : ''}
            ${song.sheet && voiceSupported() ? `<section><h5>Seguir mi voz</h5>
              <label class="inline small">Reconocimiento <select id="voiceMotor">
                <option value="">Automático</option>
                <option value="whisper" ${localStorage.getItem('mi-ukulele-voz-motor') === 'whisper' ? 'selected' : ''}>Solo Whisper (en tu equipo)</option></select></label></section>` : ''}
            <section id="tabSet"><h5>Cifrado</h5>
              <p class="small muted" style="margin:0 0 8px">${song.tabUrl ? `De <a href="${esc(song.tabUrl)}" target="_blank" rel="noopener">ukulele-tabs</a>${song.sheetCheck ? ` · ${song.sheetCheck.ok ? '✓ completo' : '⚠️ ' + esc(song.sheetCheck.reasons[0])}` : ''}` : song.sheet ? 'Lo pegaste tú.' : 'Todavía no tiene cifrado.'}</p>
              <div class="tab-alts" id="tabAlts"></div>
              <div class="tab-link"><input type="url" id="tabLink" placeholder="Pega otro enlace de ukulele-tabs.com"><button class="btn" id="tabLinkGo">Usar</button></div>
              <p class="small muted" id="tabSetMsg" style="margin:6px 0 0"></p>
            </section>
            <section><h5>Página</h5><div class="row">
              ${vid ? '<button class="btn" id="vidChange">Cambiar video</button>' : ''}
              <a class="btn" href="disenos.html">Cambiar diseño</a></div></section>
          </div></details>
        ${song.sheet ? `<button class="btn primary" id="stageBtn">${icon('pantalla')}<span class="big-lbl"> Modo escenario</span><span class="phone-lbl"> Tocar la canción</span></button>` : ''}
      </div>
      <div class="sd-meta small muted">${song.playCount ? `La has tocado ${song.playCount} ${song.playCount === 1 ? 'vez' : 'veces'} · última: ${new Date(song.lastPlayed).toLocaleDateString('es')}` : 'Aún no la registras como practicada.'}${song.tabUrl ? ` · <a href="${esc(song.tabUrl)}" target="_blank" rel="noopener">Cifrado original</a>` : ''}</div>
    </header>

    ${chords.length ? `<section class="sd-chords">
      <div class="song-chords">${chords.map(c => {
      const st = chordInfo(c.name).status;
      const n = state.chords[c.name]?.detected || 0;
      return `<a class="mini" data-c="${esc(c.name)}" href="#/acordes/${encodeURIComponent(c.name)}" title="${CHORD_STATUS_LABEL[st]}">${diagramSVG(c, 62)}<div class="pill cs-${st}" style="margin:2px 0 2px">${c.name}</div><div class="mini-n">${n}×</div></a>`;
    }).join('')}</div>
      <div class="listen-bar compact">
        <span class="mic-state" id="micState"><span class="dot"></span><span id="micLabel">Encendiendo micrófono…</span></span>
        <span class="heard-now" id="heardNow"></span>
        <button class="btn" id="retry" hidden>${icon('mic')}<span class="big-lbl"> Activar</span><span class="phone-lbl"> Contar acordes</span></button>
        <button class="btn dock-strum-btn" id="dockStrum" aria-expanded="false">${icon('play')} Rasgueo</button>
      </div>
    </section>` : ''}

    <section class="sd-strum">
      <div class="strum-line">
        <b class="lbl">Rasgueo</b>
        <div id="strumView" class="strum-inline">${strumHTML(song.strum) || '<button class="linkish small" data-open-strum>Elegir uno</button>'}</div>
        <button class="btn primary icon-btn" id="strumPlay" title="Escuchar el rasgueo" aria-label="Escuchar el rasgueo" ${parseStrum(song.strum).length ? '' : 'disabled'}>${icon('play')}</button>
        <button class="btn ghost icon-btn" id="strumEditBtn" title="Cambiar el rasgueo" aria-label="Cambiar el rasgueo">${icon('lapiz')}</button>
      </div>
      <div class="strum-edit" id="strumEdit" hidden>
        <input type="text" id="strumIn" value="${esc(song.strum || '')}" placeholder="Ej.: D-DU-UDU" autocomplete="off">
        <select id="strumPre"><option value="">Elegir uno…</option>${PRESETS.map(p => `<option value="${p.p}">${p.name} · ${p.p}</option>`).join('')}</select>
        <label class="inline">Tempo <input type="number" id="bpm" min="40" max="220" value="${song.bpm || 90}"></label><span class="small muted" id="bpmFrom">${song.bpmFrom === 'deezer' ? 'el de la canción (Deezer)' : ''}</span>
        ${chords.length ? `<label class="inline">Con <select id="strumChord">${chords.map(c => `<option>${c.name}</option>`).join('')}</select></label>` : ''}
        <p class="small muted">D abajo · U arriba · X golpe · - silencio. Cada letra es una corchea.</p>
      </div>
    </section>

    <section class="sd-video">
    <div class="card vid-pick" id="vidPick" hidden></div>
    ${vid ? `
    <div class="player-wrap">
      <div class="player" id="playerBox"><div id="player"></div></div>
      ${song.sheet ? `
      <div class="sync-bar">
        <span class="sync-state" id="syncState"></span>
        <label class="inline small"><input type="checkbox" id="follow" checked> Seguir la letra</label>
        <button class="btn ghost small" id="mini" title="Achicar o agrandar el video" aria-label="Achicar o agrandar el video">${icon('canciones')}</button>
      </div>
` : `<div class="sync-bar"><button class="btn ghost small" id="mini" title="Achicar o agrandar el video" aria-label="Achicar o agrandar el video">${icon('canciones')}</button></div>`}
      <div id="markbar" class="sync-bar" hidden>
        <span>Reproduce y pulsa <b>Espacio</b> (o el botón) cuando empiece la línea marcada.</span>
        <button class="btn primary" id="stamp">Marcar línea</button>
        <button class="btn" id="undo">Deshacer</button>
        <button class="btn" id="endmark">Listo</button>
      </div>
    </div>` : `<div class="card small" id="vidMsg">${icon('buscar')} Buscando el video en YouTube…</div>`}
    </section>

    <section class="sd-sheet">
    ${song.sheet && voiceSupported() ? `<div class="voice-bar"><button class="btn" id="voiceBtn">${icon('mic')} Seguir mi voz</button><span class="vu" title="Volumen de tu micrófono" hidden><i></i></span><span class="small muted" id="voiceSpeed" title="Cuánto tarda en entender cada trozo"></span><button class="linkish small" id="voiceReplay" title="Oír los últimos segundos que le llegaron al reconocedor" hidden>▶ Oír lo que me llegó</button>
      <span class="heard-voice small"></span><span class="small muted" id="voiceState">Canta y la letra te sigue. Si se pierde, toca la línea donde vas.</span></div>` : ''}
    ${song.sheet && song.sheetCheck && !song.sheetCheck.ok ? `<div class="sheet-warn" id="sheetWarn">⚠️ <span>Este cifrado parece incompleto: ${esc(song.sheetCheck.reasons.join(', '))}.</span>
      <button class="btn small" data-open-tabs>Cambiar cifrado</button><button class="btn ghost small" id="warnOk" title="No volver a avisar">Está bien así</button></div>` : ''}
    <div class="card sheet" id="sheet">${song.sheet ? renderSheet(blocks, song.times) : `<p class="muted" id="tabMsg">${icon('buscar')} Buscando el cifrado en ukulele-tabs…</p><div id="tabPick"></div>`}</div>
    </section>
    ${song.notes ? `<section class="sd-notes card"><h3>Notas</h3>${esc(song.notes).replace(/\n/g, '<br>')}</section>` : ''}
  </div>
    <div class="stage" id="stage" hidden>
      <div class="stage-bar">
        <b class="stage-title">${esc(song.title)}</b>
        ${chords.length ? `<div class="stage-now ${vid ? 'paused' : ''}" id="stageNow" title="Acorde de ahora y el que sigue. Toca una línea de la letra para ver sus acordes."><div class="sn-now"><span class="sn-k">Ahora</span><div class="sn-d"></div></div><div class="sn-next"><span class="sn-k">Luego</span><div class="sn-d"></div></div></div>` : ''}
        ${chords.length ? `<div class="stage-chords" title="Acordes de la canción">${chords.map(c => `<div class="sc">${diagramSVG(c, 40)}<b>${c.name}</b></div>`).join('')}</div>` : ''}
        <div class="stage-strum" title="Rasgueo">${stageStrumHTML(song.strum)}</div>
        <span class="heard-voice small stage-heard"></span>
        <span class="spacer"></span>
        <div class="seg-ctl"><button class="btn" data-sm="fit">Toda</button><button class="btn" data-sm="scroll">Desplazar</button></div>
        <button class="btn" id="sMinus" aria-label="Letra más pequeña">A−</button><button class="btn" id="sPlus" aria-label="Letra más grande">A+</button>
        <label class="inline" id="sSpeedBox">Velocidad <input type="range" id="sSpeed" min="4" max="90"></label>
        ${song.sheet && voiceSupported() ? `<span class="vu" title="Volumen de tu micrófono" hidden><i></i></span><button class="btn" id="sVoice" title="Seguir mi voz" aria-label="Seguir mi voz">${icon('mic')}</button>` : ''}
        <button class="btn primary" id="sPlay">${icon('play')}</button>
        ${vid ? `<button class="btn" id="sVid" title="Mostrar u ocultar el video" aria-label="Mostrar u ocultar el video">${icon('canciones')}</button>` : ''}
        <button class="btn" id="sClose" aria-label="Salir">${icon('cerrar')}</button>
      </div>
      <div class="stage-sheet sheet" id="stageSheet">${renderSheet(blocks, song.times)}</div>
    </div>`;

  // alive = seguimos en esta canción. Las búsquedas que terminan después de salir
  // guardan lo que encontraron, pero no tocan la pantalla nueva.
  let alive = true;
  const $ = s => alive ? el.querySelector(s) : null;
  const redraw = () => { if (alive) refresh(); };
  const awake = keepAwake({ idleMs: 10 * 60 * 1000 }); // la pantalla no se apaga mientras practicas
  arrangeSong(el.querySelector('.sd'));
  el.querySelector('[data-close-set]').onclick = () => $('#sdSettings').open = false;
  $('#voiceMotor')?.addEventListener('change', e => { if (e.target.value) localStorage.setItem('mi-ukulele-voz-motor', e.target.value); else localStorage.removeItem('mi-ukulele-voz-motor'); toast('Listo: se usa la próxima vez que actives «Seguir mi voz».'); });
  bindSens(el);
  // ----- Cifrado automático desde ukulele-tabs -----
  const useSheet = r => {
    song.sheet = r.text; song.tabUrl = r.url; song.sheetCheck = { ok: r.quality.ok, reasons: r.quality.reasons };
    if (r.alts) song.tabAlts = r.alts;
    song.times = {}; song.timesTried = false; // la letra cambió: hay que sincronizarla otra vez
    save();
  };
  const qualityLine = q => q.ok ? `✓ Completo (${q.lines} líneas, ${q.chords} acordes)` : `⚠️ Incompleto: ${q.reasons.join(', ')}`;
  async function loadSheet(pick) {
    const msg = $('#tabMsg'), box = $('#tabPick');
    try {
      const r = pick ? await findSheet({ ...song, tabUrl: pick }) : await findSheet(song, { onStep: n => { if (n) msg.textContent = `El primer cifrado estaba incompleto. Revisando otro (${n + 1})…`; } });
      if (!alive) { if (r.text && (r.quality.ok || pick) && !song.sheet) useSheet(r); return; }
      if (r.text) {
        if (r.quality.ok || pick) {
          useSheet(r);
          toast(r.quality.ok ? 'Cifrado traído, ordenado y revisado.' : 'Cifrado agregado. Ojo: ' + r.quality.reasons.join(', ') + '.');
          return redraw();
        }
        // el mejor que hay está incompleto: no lo agrega sin preguntar
        msg.innerHTML = `Encontré un cifrado, pero está incompleto: <b>${esc(r.quality.reasons.join(', '))}</b>.`;
        box.innerHTML = `<pre class="tab-peek">${esc(r.text.split('\n').slice(0, 8).join('\n'))}${r.text.split('\n').length > 8 ? '\n…' : ''}</pre>
          <button class="btn" id="useAnyway">Usarlo igual</button>
          ${(r.alts || []).filter(a => a.url !== r.url).slice(0, 5).map(c => `<button class="btn" data-pick="${esc(c.url)}">${esc(c.title)} <span class="muted">· ${esc(c.artist)}</span></button>`).join('')}
          <a class="btn ghost" href="#/editar/${song.id}">${icon('lapiz')} Pegarlo yo</a>`;
        $('#useAnyway').onclick = () => { useSheet(r); redraw(); };
      } else {
        msg.textContent = r.candidates.length ? 'No estoy segura de cuál es. ¿Es alguna de estas?' : 'No la encontré en ukulele-tabs.';
        box.innerHTML = r.candidates.map(c => `<button class="btn" data-pick="${esc(c.url)}">${esc(c.title)} <span class="muted">· ${esc(c.artist)}</span></button>`).join('')
          + ` <a class="btn ghost" href="#/editar/${song.id}">${icon('lapiz')} Pegarlo yo</a>`;
      }
      box.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { msg.textContent = 'Trayendo y revisando el cifrado…'; box.innerHTML = ''; loadSheet(b.dataset.pick); });
    } catch (e) {
      if (!alive) return;
      msg.innerHTML = e.message === 'sin-servidor'
        ? `Aquí no puedo buscar cifrados solo. Cópialo de la página donde lo tengas y <a href="#/editar/${song.id}">pégalo aquí</a>.`
        : `No pude traer el cifrado (${esc(e.message)}). <a href="#/editar/${song.id}">Pégalo aquí</a>${song.tabUrl ? ` desde <a href="${esc(song.tabUrl)}" target="_blank" rel="noopener">ukulele-tabs</a>` : ''}.`;
    }
  }
  // ----- Cambiar cifrado (Ajustes) -----
  async function tryTab(url, btn) {
    const m = $('#tabSetMsg');
    if (!/^https:\/\/(www\.)?ukulele-tabs\.com\//.test(url)) { m.textContent = 'Ese enlace no es de ukulele-tabs.com'; return; }
    m.textContent = 'Trayendo y revisando el cifrado…'; if (btn) btn.disabled = true;
    try {
      const r = await findSheet({ ...song, tabUrl: url });
      const old = song.sheet;
      useSheet(r);
      if (!alive) return;
      toast(`Cifrado cambiado. ${qualityLine(r.quality)}`, 5000);
      redraw();
      if (old) setTimeout(() => toast('Si el anterior era mejor, vuelve a elegirlo en Ajustes → Cifrado.', 4000), 5200);
    } catch (e) {
      if (!alive) return;
      m.textContent = e.message === 'sin-servidor' ? 'Aquí no puedo traer cifrados solo: pégalo en Editar.' : 'No pude traerlo: ' + e.message;
      if (btn) btn.disabled = false;
    }
  }
  async function showTabAlts() {
    const box = $('#tabAlts'); if (!box) return;
    let alts = song.tabAlts;
    if (!alts?.length) {
      box.innerHTML = '<span class="small muted">Buscando otros cifrados…</span>';
      try { alts = (await searchTabs(song.title, (song.artists || [])[0] || '')).filter(r => r.score > 0.5).slice(0, 8).map(({ url, title, artist }) => ({ url, title, artist })); song.tabAlts = alts; save(); if (!alive) return; }
      catch { if (!alive) return; box.innerHTML = '<span class="small muted">No pude buscar otros (pega un enlace abajo).</span>'; return; }
    }
    box.innerHTML = alts.length ? alts.map((a, n) => `<button class="tab-alt ${a.url === song.tabUrl ? 'on' : ''}" data-alt="${esc(a.url)}"><b>${esc(a.title)}</b><span>${esc(a.artist)} · versión ${n + 1}${a.url === song.tabUrl ? ' · la que usas' : ''}</span></button>`).join('')
      : '<span class="small muted">No encontré otras versiones.</span>';
    box.querySelectorAll('[data-alt]').forEach(b => b.onclick = () => b.classList.contains('on') ? null : tryTab(b.dataset.alt, b));
  }
  $('#sdSettings').addEventListener('toggle', e => { if (e.target.open && !$('#tabAlts').childElementCount) showTabAlts(); });
  $('#tabLinkGo').onclick = () => tryTab($('#tabLink').value.trim(), $('#tabLinkGo'));
  el.querySelectorAll('[data-open-tabs]').forEach(b => b.onclick = () => { $('#sdSettings').open = true; $('#tabSet').scrollIntoView({ block: 'nearest' }); });
  $('#warnOk')?.addEventListener('click', () => { song.sheetCheck = { ...song.sheetCheck, ok: true }; save(); $('#sheetWarn').remove(); });
  if (!song.sheet) loadSheet();
  if (!song.bpm && !song.bpmTried) findTempo(song.title, (song.artists || [])[0] || '').then(r => {
    song.bpmTried = true;
    if (r && !song.bpm) { song.bpm = r.bpm; song.bpmFrom = 'deezer'; if ($('#bpm')) $('#bpm').value = r.bpm; if ($('#bpmFrom')) $('#bpmFrom').textContent = 'el de la canción (Deezer)'; }
    save();
  }).catch(() => { });

  // ----- Video automático desde YouTube -----
  const useVideo = (v, list) => {
    song.youtube = 'https://www.youtube.com/watch?v=' + v.id;
    song.videoTitle = v.title; song.offset = 0;
    if (list) song.videoAlts = list.slice(0, 6).map(x => ({ id: x.id, title: x.title, channel: x.channel, length: x.length }));
    save(); redraw();
  };
  async function findVideo(show) {
    try {
      const list = await searchVideos(song.title, (song.artists || [])[0] || '');
      if (!list.length) throw new Error('nada');
      if (show) return alive && showPicker(list);
      useVideo(list[0], list);
      if (alive) toast(`Puse «${list[0].title}». Si no es el que quieres, toca «Cambiar video».`, 5000);
    } catch (e) {
      const m = $('#vidMsg');
      // solo se da por perdida si YouTube no devolvió nada; si falló el servidor, lo vuelve a intentar la próxima vez
      if (e.message === 'nada') { song.ytNone = true; save(); }
      if (m) m.innerHTML = e.message === 'nada'
        ? `No encontré el video. Pega el enlace de YouTube en <a href="#/editar/${song.id}">Editar</a>.`
        : `${e.message === 'sin-servidor' ? 'Aquí no puedo buscar videos solo' : 'No pude buscar el video'}. Pega el enlace de YouTube en <a href="#/editar/${song.id}">Editar</a>.`;
    }
  }
  function showPicker(list) {
    const box = $('#vidPick');
    box.hidden = false;
    box.innerHTML = `<div class="row"><b>Elige el video</b><span class="spacer"></span><button class="btn ghost" id="vidPickClose">${icon('cerrar')}</button></div>`
      + list.slice(0, 6).map(v => `<button class="vid-opt ${song.youtube?.includes(v.id) ? 'on' : ''}" data-v="${v.id}"><img src="https://i.ytimg.com/vi/${v.id}/mqdefault.jpg" alt="" loading="lazy"><span><b>${esc(v.title)}</b><span class="muted small">${esc(v.channel)} · ${esc(v.length)}</span></span></button>`).join('')
      + `<p class="small muted">¿No está? Pega el enlace en <a href="#/editar/${song.id}">Editar</a>.</p>`;
    box.querySelector('#vidPickClose').onclick = () => { box.hidden = true; };
    box.querySelectorAll('[data-v]').forEach(b => b.onclick = () => useVideo(list.find(v => v.id === b.dataset.v), list));
    window.scrollTo({ top: box.getBoundingClientRect().top + scrollY - 70, behavior: 'smooth' });
  }
  $('#vidChange')?.addEventListener('click', () => song.videoAlts?.length ? showPicker(song.videoAlts) : findVideo(true));
  if (!vid && !song.ytNone) findVideo(false);
  else if (!vid) $('#vidMsg').innerHTML = `Agrega el enlace de YouTube en <a href="#/editar/${song.id}">Editar</a> y podrás tocar cualquier palabra para escuchar desde esa línea.`;
  // si el dueño no deja ver el video fuera de YouTube, pasa al siguiente de la lista
  const onVideoError = () => {
    const alts = (song.videoAlts || []).filter(v => !song.youtube.includes(v.id) && !(song.videoBad || []).includes(v.id));
    song.videoBad = [...(song.videoBad || []), vid];
    if (alts.length) { toast('Ese video no se puede ver aquí; pongo otro.'); useVideo(alts[0]); }
    else toast('Este video no se puede ver fuera de YouTube. Toca «Cambiar video».', 6000);
  };

  $('#status').onchange = e => {
    song.status = e.target.value; save();
    const pill = $('.status-pill'); pill.className = 'status-pill st-' + song.status; pill.firstChild.textContent = statusLabel(song.status);
    toast('Estado: ' + statusLabel(song.status));
  };
  $('#played').onclick = () => {
    const before = songStars(song).n;
    songPlayed(song); save();
    const after = songStars(song).n;
    if (after > before) starUp(after);
    else toast('¡Registrado en tu racha! Para las estrellas, tócala completa en «Tocar la canción».', 5000);
    redraw();
  };

  // ----- Rasgueo -----
  let stopStrum = null;
  const lightStep = i => document.querySelectorAll('.strum .st').forEach(n => n.classList.toggle('now', +n.dataset.i === i));
  const endStrum = () => { stopStrum?.(); stopStrum = null; $('#strumPlay').innerHTML = icon('play'); syncPause(); };
  const saveStrum = () => {
    const nb = Math.min(220, Math.max(40, +$('#bpm').value || 90));
    if (nb !== song.bpm) { song.bpmFrom = 'tuyo'; if ($('#bpmFrom')) $('#bpmFrom').textContent = ''; }
    song.strum = $('#strumIn').value.trim(); song.bpm = nb; save();
    $('#strumView').innerHTML = strumHTML(song.strum) || '<button class="linkish small" data-open-strum>Elegir uno</button>';
    $('.stage-strum').innerHTML = stageStrumHTML(song.strum);
    $('#strumPlay').disabled = !parseStrum(song.strum).length;
    if (stopStrum) { endStrum(); $('#strumPlay').click(); }
  };
  $('#strumEditBtn').onclick = () => { $('#strumEdit').hidden = !$('#strumEdit').hidden; };
  // teléfono: el rasgueo se abre desde la barra de abajo
  $('#dockStrum')?.addEventListener('click', e => {
    const d = el.querySelector('.sd-dock'); if (!d) return;
    const on = d.classList.toggle('show-strum'); e.currentTarget.setAttribute('aria-expanded', String(on));
  });
  $('#strumView').addEventListener('click', e => { if (e.target.closest('[data-open-strum]')) { $('#strumEdit').hidden = false; $('#strumIn').focus(); } });
  $('#strumIn').oninput = saveStrum;
  // en el escenario: si no hay rasgueo, elegir uno ahí mismo
  el.querySelector('.stage-strum').addEventListener('change', e => {
    if (e.target.matches('select')) { $('#strumIn').value = e.target.value; saveStrum(); }
  });
  $('#bpm').onchange = saveStrum;
  $('#strumPre').onchange = e => { if (e.target.value) { $('#strumIn').value = e.target.value; saveStrum(); } e.target.value = ''; };
  $('#strumPlay').onclick = () => {
    if (stopStrum) return endStrum();
    stopStrum = playStrum(song.strum, song.bpm || 90, $('#strumChord')?.value || chords[0]?.name || 'C', lightStep);
    syncPause();
    $('#strumPlay').innerHTML = icon('pausa');
  };

  // ----- Modo escenario (pantalla completa) -----
  const api = { player: null, hasTimes: () => !!vid && Object.keys(song.times).length > 0 };
  const stage = song.sheet ? setupStage(el, api) : null;
  $('#stageBtn')?.addEventListener('click', () => stage.open());

  // ----- Estrellas -----
  const starUp = n => {
    syncStatus(song); save();
    announce({ icon: '⭐', title: `¡Estrella ${n} de ${STAR_MAX} en ${song.title}!`, text: n >= STAR_MAX ? '¡Las 5 estrellas! La canción queda como aprendida.' : 'Abre las estrellas junto al título para ver cómo ganar la siguiente.' });
  };
  // se repintan solo las estrellas y el estado: recargar la página cortaría el video y el micrófono
  const paintStars = () => {
    const box = el.querySelector('.stars-box'); if (box) { const o = box.open; box.innerHTML = starsBoxHTML(songStars(song)); box.open = o; }
    const pill = el.querySelector('.status-pill'), sel = el.querySelector('#status');
    if (pill && sel) { pill.className = 'status-pill st-' + song.status; pill.firstChild.textContent = statusLabel(song.status); sel.value = song.status; }
  };
  const starCheck = before => { const n = songStars(song).n; if (n > before) { starUp(n); paintStars(); } };
  // «La tocaste completa»: en el modo escenario, que la letra pase por la mayoría de las líneas
  // y llegue al final (siguiendo el video o tu voz), o que el desplazamiento llegue abajo.
  const lyricIdx = () => [...new Set([...el.querySelectorAll('#sheet .ln[data-l]')].filter(n => n.querySelector('.w')).map(n => +n.dataset.l))].sort((a, b) => a - b);
  let run = null;
  const fullDone = () => {
    if (!run || run.done) return; run.done = true;
    const before = songStars(song).n;
    songCompleted(song); save();
    toast('¡La tocaste completa! Cuenta para tus estrellas.', 4000);
    starCheck(before);
  };
  api.onOpen = () => { run = { t: Date.now(), seen: new Set(), done: false }; };
  api.onClose = () => { run = null; };
  api.onReach = idx => {
    if (!run || run.done) return;
    run.seen.add(idx);
    const L = lyricIdx(); if (!L.length) return;
    const hit = L.filter(i => run.seen.has(i)).length;
    if (L.slice(-2).some(i => run.seen.has(i)) && hit >= L.length * 0.6 && Date.now() - run.t > 45000) fullDone();
  };
  api.onEnd = () => { if (run && Date.now() - run.t > 60000) fullDone(); };

  // ----- Micrófono: cuenta los acordes que tocas en esta canción -----
  // Mientras suena el video (o el rasgueo de ejemplo) no cuenta, porque el micrófono
  // escucharía la grabación; con audífonos sí.
  let videoPlaying = false;
  function syncPause() {
    if (!listener) return;
    const phones = $('#phones')?.checked;
    const p = !!stopStrum || (videoPlaying && !phones);
    listener.pause(p);
    if (listener.running) micState(p ? (stopStrum ? 'En pausa mientras suena el rasgueo' : 'En pausa mientras suena el video (marca «Uso audífonos» si los tienes)') : 'Contando los acordes que tocas', p ? '' : 'on');
  }
  const micState = (t, c) => { $('#micLabel').textContent = t; $('#micState').className = 'mic-state ' + c; };
  const listener = chords.length ? createListener({
    candidates: chords, // solo los acordes de esta canción
    onFrame: ({ chord, muted }) => { $('#heardNow').textContent = muted || !chord ? '' : chord.name; },
    onChord: chord => {
      const before = songStars(song).n;
      const r = recordDetection(chord.name);
      starCheck(before);
      const mini = el.querySelector(`.mini[data-c="${CSS.escape(chord.name)}"]`);
      if (mini) {
        mini.querySelector('.mini-n').textContent = r.detected + '×';
        const st = chordInfo(chord.name).status;
        mini.querySelector('.pill').className = 'pill cs-' + st;
        flash(mini);
      }
      $('#micLabel').textContent = `Escuché ${chord.name}`;
      awake.poke();
    },
  }) : null;
  if (listener) {
    const startMicNow = async () => {
      try { await listener.start(); $('#retry').hidden = true; syncPause(); }
      catch { micState('Micrófono sin permiso: permítelo en el navegador', 'off'); $('#retry').hidden = false; }
    };
    $('#retry').onclick = startMicNow;
    $('#phones')?.addEventListener('change', e => { localStorage.setItem('mi-ukulele-audifonos', e.target.checked ? '1' : '0'); syncPause(); });
    // Solo se enciende solo si ya diste permiso antes; si no, espera a que toques «Activar»
    // (así el navegador no te pregunta apenas abres una canción).
    const ask = () => { micState('Toca «Activar» para que cuente los acordes que tocas', 'off'); $('#retry').hidden = false; };
    (navigator.permissions?.query({ name: 'microphone' }) || Promise.reject())
      .then(p => { if (!alive) return; p.state === 'granted' ? startMicNow() : ask(); })
      .catch(() => { if (alive) ask(); });
  }
  api.onPlaying = p => { if (p !== videoPlaying) { videoPlaying = p; syncPause(); } };

  // ----- Sígueme: acordes + tiempo + (opcional) voz -----
  let voice = null, voiceOn = false;
  // acorde de ahora y el siguiente, en grande en el modo escenario
  const seq = lines.flatMap(l => l.chords.filter(c => !c.note && findChord(c.name)).map((c, k) => ({ line: l.idx, k, name: findChord(c.name).name })));
  let lastNow = '';
  const showNowNext = (lineIdx, ci = 0) => {
    const box = el.querySelector('#stageNow');
    if (!box || !seq.length) return;
    let i = seq.findIndex(x => x.line === lineIdx && x.k === Math.max(0, ci));
    if (i < 0) i = seq.findIndex(x => x.line >= lineIdx);
    if (i < 0) return;
    const now = seq[i], next = seq.slice(i + 1).find(x => x.name !== now.name);
    const key = now.name + '>' + (next?.name || '');
    if (key === lastNow) return;
    lastNow = key;
    const draw = (sel, name, size) => { box.querySelector(sel).innerHTML = name ? `${diagramSVG(findChord(name), size)}<b>${esc(name)}</b>` : '<b>—</b>'; };
    draw('.sn-now .sn-d', now.name, 58); draw('.sn-next .sn-d', next?.name, 40);
    const n = box.querySelector('.sn-now'); n.classList.remove('pop'); void n.offsetWidth; n.classList.add('pop');
  };
  if (lines.length) showNowNext(lines[0].idx, 0);
  const lineChordsLit = idx => {
    const names = new Set((lines.find(l => l.idx === idx)?.chords || []).map(c => c.name));
    el.querySelectorAll('.stage-chords .sc').forEach(n => n.classList.toggle('lit', names.has(n.querySelector('b').textContent)));
  };
  // Lleva la línea que suena a la parte de la pantalla que de verdad se ve: debajo de todo lo
  // que queda pegado arriba (barra de la app, barra del micrófono, video) y encima de lo de abajo.
  const visibleBand = () => {
    let top = 0, bottom = innerHeight;
    const sr = $('#sheet')?.getBoundingClientRect();
    for (const n of document.querySelectorAll('.topbar, .listen-bar, .player-wrap, .sd-dock, .tabbar')) {
      const pos = getComputedStyle(n).position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      const r = n.getBoundingClientRect();
      if (!r.height || r.bottom <= 0 || r.top >= innerHeight) continue;
      if (sr && (r.right <= sr.left || r.left >= sr.right)) continue; // está al lado, no tapa
      if (r.top < innerHeight / 2) top = Math.max(top, r.bottom); else bottom = Math.min(bottom, r.top);
    }
    return { top, bottom };
  };
  const bringIntoView = node => {
    if (!node) return;
    const { top, bottom } = visibleBand(), r = node.getBoundingClientRect();
    const room = bottom - top;
    // si ya se ve con aire, no se mueve nada; si no, queda a un tercio del espacio libre
    if (r.top >= top + room * 0.1 && r.bottom <= bottom - room * 0.25) return;
    window.scrollBy({ top: r.top - (top + room * 0.3), behavior: 'smooth' });
  };
  const showVoiceLine = idx => {
    for (const sh of [$('#sheet'), stage?.sheet].filter(Boolean)) {
      sh.querySelectorAll('.ln.playing').forEach(n => n.classList.remove('playing'));
      sh.querySelector(`.ln[data-l="${idx}"]`)?.classList.add('playing');
    }
    lineChordsLit(idx); showNowNext(idx, 0); el.querySelector('#stageNow')?.classList.remove('paused');
    if (stage?.isOpen()) return stage.follow(idx, true);
    const n = $('#sheet').querySelector(`.ln[data-l="${idx}"]`);
    bringIntoView(n);
  };
  const paintVoice = () => {
    $('#voiceBtn') && ($('#voiceBtn').className = 'btn' + (voiceOn ? ' primary' : ''), $('#voiceBtn').innerHTML = icon(voiceOn ? 'pausa' : 'mic') + (voiceOn ? ' Dejar de seguir' : ' Seguir mi voz'));
    $('#sVoice')?.classList.toggle('primary', voiceOn);
  };
  const setVoiceState = t => { if ($('#voiceState')) $('#voiceState').textContent = t || 'Canta y la letra te sigue. Si se pierde, toca la línea donde vas.'; };
  let listenerWas = false;
  const toggleVoice = async () => {
    if (!voice) voice = createVoiceFollower({
      lines, lang: guessLang(song.sheet), onLine: showVoiceLine,
      onLevel: v => {
        // escala en decibeles, sensible: aun un micrófono muy bajito se ve moverse
        const pct = Math.max(0, Math.min(100, (20 * Math.log10(v || 1e-7) + 72) * 1.5));
        for (const n of el.querySelectorAll('.vu i')) n.style.width = pct + '%';
      },
      onSpeed: ms => { if ($('#voiceSpeed')) $('#voiceSpeed').textContent = (ms / 1000).toFixed(1) + ' s'; },
      onHeard: t => { for (const n of el.querySelectorAll('.heard-voice')) n.textContent = t ? `«${t}»` : ''; },
      onState: (t, c) => { setVoiceState(t); if (c === 'off') { voiceOn = false; paintVoice(); } },
    });
    voiceOn = !voiceOn; paintVoice();
    for (const n of el.querySelectorAll('.vu')) { n.hidden = !voiceOn; n.querySelector('i').style.width = '0%'; }
    if ($('#voiceReplay')) $('#voiceReplay').hidden = !voiceOn;
    if ($('#voiceSpeed')) $('#voiceSpeed').textContent = '';
    // en Android el contador de acordes también ocupa el micrófono: se apaga mientras te sigue la voz
    const android = /Android/i.test(navigator.userAgent);
    if (voiceOn) {
      api.player?.pauseVideo?.();
      if (android && listener?.running) { listenerWas = true; listener.stop(); micState('En pausa mientras te sigue la voz', ''); }
      await voice.start();
    } else {
      voice.stop(); setVoiceState(); for (const n of el.querySelectorAll('.heard-voice')) n.textContent = '';
      if (listenerWas) { listenerWas = false; listener.start().then(syncPause).catch(() => { }); }
    }
  };
  $('#voiceBtn')?.addEventListener('click', toggleVoice);
  $('#voiceReplay')?.addEventListener('click', () => {
    const a = voice?.lastAudio?.();
    if (!a) { setVoiceState('Todavía no le he mandado nada al reconocedor: habla o canta unos segundos.'); return; }
    const ac = new AudioContext(), b = ac.createBuffer(1, a.length, 16000);
    b.copyToChannel(a, 0); const s = ac.createBufferSource(); s.buffer = b; s.connect(ac.destination); s.start();
    s.onended = () => ac.close();
  });
  $('#sVoice')?.addEventListener('click', toggleVoice);
  // tocar una línea mientras te sigue = "voy por aquí"
  const onVoiceClick = e => { const w = e.target.closest('[data-l]'); if (voiceOn && w) { voice.setPos(+w.dataset.l); showVoiceLine(+w.dataset.l); } };
  $('#sheet').addEventListener('click', onVoiceClick);
  stage?.sheet.addEventListener('click', onVoiceClick);

  const mq = matchMedia(WIDE); const onMq = () => { if (!stage?.isOpen()) redraw(); };
  mq.addEventListener('change', onMq);
  const cleanupBase = () => {
    // cada paso por separado: si uno falla, los demás igual apagan micrófono, voz y video
    for (const f of [awake, endStrum, () => stage?.close(), () => listener?.stop(), () => voice?.stop(), releaseVoice, () => mq.removeEventListener('change', onMq)]) { try { f(); } catch (e) { console.error(e); } }
    alive = false;
  };
  if (!vid) return cleanupBase;

  let player = null, timer = 0, marking = false, markIdx = 0, aligning = false, lastTick = '';
  const off = () => song.offset || 0;
  const sheet = $('#sheet');

  createPlayer($('#player'), vid, onVideoError).then(p => {
    if (!alive) { try { p.destroy(); } catch { } return; } // saliste antes de que cargara el video
    player = p; api.player = p; timer = setInterval(tick, 200);
  });

  // ¿En qué segundo empieza una línea? Si no tiene tiempo, se estima entre vecinas.
  function timeOf(idx) {
    if (song.times[idx] != null) return song.times[idx];
    let prev = null, next = null;
    for (let k = idx - 1; k >= 0; k--) if (song.times[k] != null) { prev = k; break; }
    for (let k = idx + 1; k < lines.length; k++) if (song.times[k] != null) { next = k; break; }
    if (prev != null && next != null) return song.times[prev] + (song.times[next] - song.times[prev]) * (idx - prev) / (next - prev);
    return null;
  }

  const onSheetClick = e => {
    const w = e.target.closest('[data-l]');
    if (!w || !player || voiceOn) return;
    const idx = +w.dataset.l;
    if (marking) { markIdx = idx; paintMark(); return; }
    const t = timeOf(idx);
    if (aligning) {
      aligning = false; $('#align').classList.remove('primary');
      if (t == null) return toast('Elige una línea que ya tenga tiempo.');
      song.offset = +(player.getCurrentTime() - t).toFixed(1); save();
      $('#off').textContent = song.offset.toFixed(1) + ' s';
      return toast(`Cuadrado: desfase ${song.offset.toFixed(1)} s`);
    }
    if (t == null) { toast('Esta línea aún no está sincronizada. Abre Ajustes → «¿La letra no va a tiempo?».'); return; }
    player.seekTo(Math.max(0, t + off() - 0.6), true);
    player.playVideo();
  };
  sheet.addEventListener('click', onSheetClick);
  stage?.sheet.addEventListener('click', onSheetClick);
  // tocar una línea muestra sus acordes en «Ahora / Luego», haya video o no
  const onLineTap = e => { const w = e.target.closest('[data-l]'); if (w) { lastNow = ''; showNowNext(+w.dataset.l, 0); } };
  sheet.addEventListener('click', onLineTap);
  stage?.sheet.addEventListener('click', onLineTap);

  function tick() {
    if (!player?.getCurrentTime) return;
    const now = player.getCurrentTime() - off();
    let cur = -1;
    // la línea con el tiempo más reciente (el cifrado puede tener otro orden que la canción)
    let curT = -Infinity;
    for (const ln of lines) { const t = song.times[ln.idx]; if (t != null && t <= now && t >= curT) { cur = ln.idx; curT = t; } }
    const sheets = stage ? [sheet, stage.sheet] : [sheet];
    const playing = player.getPlayerState() === 1;
    if (playing) awake.poke();
    if (voiceOn && !playing) { stage?.setPlaying(false); api.onPlaying?.(false); lastTick = ''; return; }
    // acorde aproximado dentro de la línea, según el avance hacia la siguiente
    let ci = -1, start = 0, nextT = null;
    if (cur >= 0) {
      start = song.times[cur];
      nextT = timeOf(cur + 1);
      if (nextT == null || nextT <= start) { nextT = null; for (const v of Object.values(song.times)) if (v > start && (nextT == null || v < nextT)) nextT = v; }
      const ln = lines[cur];
      if (ln.chords.length) {
        const frac = nextT != null && nextT > start ? Math.min(1, (now - start) / (nextT - start)) : 0;
        const col = frac * ln.lyric.length;
        const rc = ln.chords.filter(c => !c.note); ci = rc.length ? 0 : -1; rc.forEach((c, k) => { if (c.col <= col) ci = k; });
      }
    }
    // solo se toca la pantalla cuando algo cambió (antes era 5 veces por segundo, y no dejaba subir a mirar)
    const key = `${cur}:${ci}:${playing}:${voiceOn}:${stage?.isOpen()}`;
    if (key === lastTick) return;
    const lineChanged = lastTick.split(':')[0] !== String(cur);
    lastTick = key;
    for (const sh of sheets) {
      sh.querySelectorAll('.ln.playing').forEach(n => n.classList.remove('playing'));
      sh.querySelectorAll('.ch.lit').forEach(n => n.classList.remove('lit'));
    }
    stage?.setPlaying(player.getPlayerState() === 1);
    api.onPlaying?.(player.getPlayerState() === 1);
    el.querySelector('#stageNow')?.classList.toggle('paused', player.getPlayerState() !== 1 && !voiceOn);
    if (cur < 0 || !playing) return;
    lineChordsLit(cur);
    for (const sh of sheets) {
      const n = sh.querySelector(`.ln[data-l="${cur}"]`);
      if (!n) continue;
      n.classList.add('playing');
      if (ci >= 0) n.querySelectorAll('.ch:not(.note)')[ci]?.classList.add('lit');
    }
    showNowNext(cur, ci);
    if (!lineChanged) return; // la pantalla solo se mueve al cambiar de línea
    if (stage?.isOpen()) { stage.follow(cur); return; }
    const node = sheet.querySelector(`.ln[data-l="${cur}"]`);
    if (node && $('#follow').checked && !marking) bringIntoView(node);
  }

  el.querySelectorAll('[data-off]').forEach(b => b.onclick = () => {
    song.offset = +(off() + +b.dataset.off).toFixed(1); save(); $('#off').textContent = song.offset.toFixed(1) + ' s';
  });
  $('#mini').onclick = () => $('#playerBox').classList.toggle('mini');
  if (!song.sheet) return () => { cleanupBase(); clearInterval(timer); player?.destroy?.(); };
  const syncState = () => {
    const n = Object.keys(song.times).length;
    $('#syncState').innerHTML = n
      ? `${icon('check')} La letra sigue al video. Toca cualquier palabra para escuchar desde ahí.`
      : `Esta letra todavía no está sincronizada con el video.`;
  };
  syncState();
  $('#align').onclick = () => {
    aligning = !aligning; $('#align').classList.toggle('primary', aligning);
    if (aligning) { player?.playVideo(); toast('Cuando empiece a cantar una línea, tócala.', 5000); }
  };

  // Busca solo los tiempos de cada línea (en LRCLIB, una base libre de letras sincronizadas).
  async function autoTimes(manual) {
    $('#syncState').textContent = 'Sincronizando la letra con el video…';
    try {
      if (!player) await new Promise(r => { const w = setInterval(() => { if (player || !alive) { clearInterval(w); r(); } }, 200); setTimeout(() => { clearInterval(w); r(); }, 6000); });
      const ytTitle = player?.getVideoData?.().title || '', ytDur = player?.getDuration?.() || 0;
      const found = await fetchSyncedAll(song.title, song.artists[0] || '', ytTitle);
      // la versión que más líneas empareja; si empatan, la de duración más parecida al video
      let times = {}, bestN = 0, bestD = Infinity;
      for (const f of found) {
        const t = alignTimes(lines, f.lrc), n = Object.keys(t).length, d = ytDur ? Math.abs(f.duration - ytDur) : 0;
        if (n > bestN * 1.1 || (n >= bestN * 0.9 && d < bestD)) { times = t; bestN = n; bestD = d; }
      }
      const n = Object.keys(times).length;
      if (!n) {
        song.timesTried = true; save();
        if (!alive) return;
        syncState();
        $('#syncState').textContent = 'No encontré la letra sincronizada de esta canción.';
        if (manual) $('#sdSettings').open = true;
        return;
      }
      song.times = { ...song.times, ...times }; save();
      if (!alive) return;
      const html = renderSheet(blocks, song.times);
      sheet.innerHTML = html; if (stage) stage.sheet.innerHTML = html;
      syncState();
      if (manual) toast(`Listo: ${n} de ${lines.length} líneas sincronizadas.`);
    } catch { if (alive) $('#syncState').textContent = 'Sin internet: no pude sincronizar la letra.'; }
  }
  $('#lrc').onclick = () => autoTimes(true);
  if (!Object.keys(song.times).length && !song.timesTried) autoTimes(false);

  // ----- Modo marcar tiempos -----
  const paintMark = () => {
    sheet.querySelectorAll('.next-to-mark').forEach(n => n.classList.remove('next-to-mark'));
    const n = sheet.querySelector(`.ln[data-l="${markIdx}"]`);
    if (n) { n.classList.add('next-to-mark'); n.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  };
  const history = [];
  const stamp = () => {
    if (!player || markIdx >= lines.length) return;
    history.push([markIdx, song.times[markIdx]]);
    song.times[markIdx] = +(player.getCurrentTime() - off()).toFixed(2);
    const n = sheet.querySelector(`.ln[data-l="${markIdx}"]`);
    if (n) { n.classList.add('timed'); n.querySelector('.tm').textContent = fmt(song.times[markIdx]); }
    markIdx++; save(); paintMark();
    if (markIdx >= lines.length) toast('¡Todas las líneas marcadas!');
  };
  const onKey = e => { if (marking && e.code === 'Space') { e.preventDefault(); stamp(); } };
  document.addEventListener('keydown', onKey);
  $('#mark').onclick = () => {
    marking = true; $('#markbar').hidden = false;
    markIdx = lines.findIndex(l => song.times[l.idx] == null); if (markIdx < 0) markIdx = 0;
    paintMark(); player?.playVideo();
  };
  $('#stamp').onclick = stamp;
  $('#undo').onclick = () => {
    const h = history.pop(); if (!h) return;
    markIdx = h[0]; if (h[1] == null) delete song.times[h[0]]; else song.times[h[0]] = h[1];
    save(); paintMark();
  };
  $('#endmark').onclick = () => { marking = false; redraw(); };

  return () => { cleanupBase(); clearInterval(timer); document.removeEventListener('keydown', onKey); try { player?.destroy(); } catch { } };
}

// ================= Editor =================
export function renderEditor(el, id) {
  const isNew = id === 'nueva';
  const song = isNew ? { id: '', title: '', artists: [], status: 'por-comenzar', youtube: '', tabUrl: '', sheet: '', times: {}, offset: 0, notes: '', lastPlayed: null, playCount: 0 } : structuredClone(getSong(id));
  if (!song) { el.innerHTML = '<p>No encontré esa canción.</p>'; return; }

  el.innerHTML = `
    <a href="${isNew ? '#/canciones' : '#/cancion/' + song.id}" class="small">${icon('volver')} Volver</a>
    <h2>${isNew ? 'Nueva canción' : 'Editar · ' + esc(song.title)}</h2>
    <div class="yt-first ${isNew ? 'card' : ''}">
      <label for="yt">${isNew ? 'Pega el enlace de YouTube y lleno lo demás yo' : 'Enlace de YouTube'}</label>
      <input type="url" id="yt" placeholder="https://www.youtube.com/watch?v=…" value="${esc(song.youtube)}">
      <div class="small muted" id="ytMsg"></div>
    </div>
    <div class="grid two">
      <div><label>Nombre</label><input type="text" id="title" value="${esc(song.title)}"></div>
      <div><label>Artista(s), separados por coma</label><input type="text" id="artists" value="${esc(song.artists.join(', '))}"></div>
      <div><label>Estado</label><select id="status">${STATUSES.map(s => `<option value="${s.id}" ${s.id === song.status ? 'selected' : ''}>${s.label}</option>`).join('')}</select></div>
      <div><label>Enlace del cifrado original (opcional)</label><input type="url" id="tab" placeholder="https://www.ukulele-tabs.com/…" value="${esc(song.tabUrl || '')}"></div>
    </div>
    <div class="sheet-head"><label for="sheet">Cifrado: pega los acordes encima de la letra, tal como vienen. Usa [Coro], [Verso]… para las secciones.</label>
      <button class="btn small" id="tidy" type="button" title="Arregla tildes, secciones, nombres de acordes y la letra (la compara con LRCLIB)">✨ Ordenar</button></div>
    <p class="muted small" id="tidyMsg" hidden></p>
    <div class="grid two">
      <textarea id="sheet" spellcheck="false" placeholder="F                    C&#10;Quédate un poquito más">${esc(song.sheet)}</textarea>
      <div class="card sheet" id="preview" style="margin:0;max-height:520px;overflow:auto"></div>
    </div>
    <div class="grid two">
      <div><label>Rasgueo (D abajo · U arriba · X golpe · - silencio)</label><input type="text" id="strum" placeholder="D-DU-UDU" value="${esc(song.strum || '')}"></div>
      <div><label>Tempo (pulsos por minuto)</label><div class="tab-link"><input type="text" inputmode="numeric" id="bpmE" value="${song.bpm || 90}"><button class="btn" type="button" id="bpmFind" title="Buscar el tempo de la canción en Deezer">Calcular</button></div><p class="small muted" id="bpmMsg" style="margin:4px 0 0">${song.bpmFrom === 'deezer' ? 'El de la canción (Deezer).' : ''}</p></div>
    </div>
    <label>Notas (capo, partes difíciles…)</label>
    <textarea id="notes" style="min-height:80px;font-family:inherit">${esc(song.notes)}</textarea>
    <div class="row" style="margin-top:14px">
      <button class="btn primary" id="save">Guardar</button>
      ${isNew ? '' : '<span class="spacer"></span><button class="btn" id="del" style="color:var(--bad)">Borrar canción</button>'}
    </div>
    ${!isNew && Object.keys(song.times).length ? '<p class="small muted">Si cambias las líneas de la letra, los tiempos marcados pueden quedar corridos: vuelve a buscarlos o marcarlos.</p>' : ''}`;

  const $ = s => el.querySelector(s);
  const prev = () => { $('#preview').innerHTML = renderSheet(parseSheet($('#sheet').value)) || '<p class="muted">Vista previa</p>'; };
  $('#sheet').oninput = prev; prev();

  // Con el enlace de YouTube: nombre, artista y cifrado automáticos
  let lastId = isNew ? null : videoId(song.youtube);
  async function fromYoutube() {
    const id = videoId($('#yt').value);
    if (!id || id === lastId) return;
    lastId = id;
    const msg = $('#ytMsg');
    msg.innerHTML = `${icon('buscar')} Buscando el nombre de la canción…`;
    try {
      const info = await songFromVideo(id);
      if (!$('#title').value.trim() || isNew) $('#title').value = info.title;
      if (!$('#artists').value.trim() || isNew) $('#artists').value = info.artists.join(', ');
      if (!song.bpm || song.bpmFrom !== 'tuyo') getTempo(true);
      if ($('#sheet').value.trim() && !isNew) { msg.textContent = `Es «${info.title}» de ${info.artists.join(', ')}.`; return; }
      msg.innerHTML = `Es <b>${esc(info.title)}</b> de ${esc(info.artists.join(', '))}. Buscando el cifrado en ukulele-tabs…`;
      const r = await findSheet({ title: info.title, artists: info.artists, tabUrl: $('#tab').value.trim() }, { onStep: n => { if (n) msg.innerHTML = `Es <b>${esc(info.title)}</b>. El primer cifrado estaba incompleto; reviso otro…`; } });
      if (r.text) {
        $('#sheet').value = r.text; $('#tab').value = r.url; prev();
        fetched = { text: r.text, check: { ok: r.quality.ok, reasons: r.quality.reasons }, alts: r.alts };
        msg.innerHTML = r.quality.ok
          ? `${icon('check')} Listo: <b>${esc(info.title)}</b> de ${esc(info.artists.join(', '))}, con su cifrado ordenado y revisado. Dale a <b>Guardar</b>.`
          : `Es <b>${esc(info.title)}</b>. ⚠️ El mejor cifrado que encontré está incompleto: ${esc(r.quality.reasons.join(', '))}. Puedes guardarlo y cambiarlo después en Ajustes → Cifrado, o pegar otro abajo.`;
      } else if (r.candidates.length) {
        msg.innerHTML = `Es <b>${esc(info.title)}</b>. No estoy segura de cuál cifrado es; elige uno: ` + r.candidates.map(c => `<button class="btn small" data-pick="${esc(c.url)}">${esc(c.title)} · ${esc(c.artist)}</button>`).join(' ');
        msg.querySelectorAll('[data-pick]').forEach(b => b.onclick = async () => {
          msg.textContent = 'Trayendo el cifrado…';
          const t = await findSheet({ title: info.title, artists: info.artists, tabUrl: b.dataset.pick }); $('#sheet').value = t.text; $('#tab').value = b.dataset.pick; prev();
          fetched = { text: t.text, check: { ok: t.quality.ok, reasons: t.quality.reasons } };
          msg.innerHTML = t.quality.ok ? `${icon('check')} Listo, ordenado y revisado. Dale a <b>Guardar</b>.` : `⚠️ Este cifrado está incompleto: ${esc(t.quality.reasons.join(', '))}.`;
        });
      } else msg.innerHTML = `Es <b>${esc(info.title)}</b>. No encontré su cifrado en ukulele-tabs: pégalo abajo si lo tienes.`;
    } catch (e) {
      lastId = null;
      if (e.message === 'sin-servidor' && $('#title').value.trim()) msg.innerHTML = `Es <b>${esc($('#title').value)}</b>. Aquí no puedo buscar el cifrado solo: cópialo de la página donde lo tengas y pégalo abajo.`;
      else msg.textContent = 'No pude leer ese video. Revisa el enlace o llena los datos a mano.';
    }
  }
  let beforeTidy = null, fetched = null, bpmFound = null;
  async function getTempo(quiet) {
    const t = $('#title').value.trim(); if (!t) return quiet || toast('Primero ponle nombre a la canción');
    $('#bpmMsg').textContent = 'Buscando el tempo…';
    try {
      const r = await findTempo(t, $('#artists').value.split(',')[0].trim());
      if (!r) { $('#bpmMsg').textContent = 'No encontré su tempo: ponlo tú.'; return; }
      bpmFound = r.bpm; $('#bpmE').value = r.bpm;
      $('#bpmMsg').textContent = r.raw !== r.bpm ? `${r.bpm} pulsos (Deezer da ${Math.round(r.raw)}, a doble tiempo: uso la mitad, más fácil para tocar).` : `${r.bpm} pulsos, el de la canción (Deezer).`;
    } catch { $('#bpmMsg').textContent = 'No pude buscar el tempo (¿sin internet?).'; }
  }
  $('#bpmFind').onclick = () => getTempo(false);
  $('#tidy').onclick = async () => {
    const b = $('#tidy'), m = $('#tidyMsg');
    if (beforeTidy != null) { $('#sheet').value = beforeTidy; beforeTidy = null; prev(); b.textContent = '✨ Ordenar'; m.hidden = true; return; }
    if (!$('#sheet').value.trim()) return toast('Primero pega un cifrado');
    b.disabled = true; m.hidden = false; m.textContent = 'Ordenando…';
    const old = $('#sheet').value;
    const t = await tidySheet(old, $('#title').value.trim(), $('#artists').value.split(',')[0].trim());
    b.disabled = false; m.textContent = t.msg;
    if (t.changed) { beforeTidy = old; $('#sheet').value = t.text; prev(); b.textContent = '↩ Deshacer'; }
  };
  $('#sheet').addEventListener('input', () => { if (beforeTidy != null) { beforeTidy = null; $('#tidy').textContent = '✨ Ordenar'; } });
  $('#yt').addEventListener('input', fromYoutube);
  // llegó compartido desde otra app
  const shared = isNew && sessionStorage.getItem('mi-ukulele-compartido');
  if (shared) {
    sessionStorage.removeItem('mi-ukulele-compartido');
    if (videoId(shared)) { $('#yt').value = shared; setTimeout(fromYoutube, 0); }
    else if (/ukulele-tabs\.com/.test(shared)) $('#tab').value = shared;
  }
  $('#yt').addEventListener('paste', () => setTimeout(fromYoutube, 0));
  $('#save').onclick = () => {
    const title = $('#title').value.trim();
    if (!title) return toast('Ponle nombre a la canción');
    song.title = title;
    song.artists = $('#artists').value.split(',').map(x => x.trim()).filter(Boolean);
    song.status = $('#status').value;
    song.youtube = $('#yt').value.trim();
    if (song.youtube && !videoId(song.youtube)) return toast('Ese enlace de YouTube no lo reconozco');
    song.tabUrl = $('#tab').value.trim();
    // otra letra (cambió el número de líneas): hay que sincronizarla de nuevo; si solo corregiste algo, se queda
    if (lyricLines(parseSheet(song.sheet || '')).length !== lyricLines(parseSheet($('#sheet').value)).length) { song.times = {}; song.timesTried = false; }
    song.sheet = $('#sheet').value;
    if (fetched && fetched.text === song.sheet) { song.sheetCheck = fetched.check; if (fetched.alts) song.tabAlts = fetched.alts; }
    else if (fetched || !song.sheet) delete song.sheetCheck; // lo cambiaste tú: ya no aplica el aviso
    song.notes = $('#notes').value;
    song.strum = $('#strum').value.trim();
    const newBpm = Math.min(220, Math.max(40, parseInt($('#bpmE').value) || 90));
    if (newBpm !== song.bpm) song.bpmFrom = bpmFound === newBpm ? 'deezer' : 'tuyo';
    song.bpm = newBpm;
    if (isNew) {
      let base = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cancion';
      let sid = base, n = 2; while (getSong(sid)) sid = `${base}-${n++}`;
      song.id = sid;
    }
    upsertSong(song);
    toast('Guardada');
    location.hash = '#/cancion/' + song.id;
  };
  $('#del')?.addEventListener('click', () => {
    if (!confirm(`¿Borrar «${song.title}»? No se puede deshacer (salvo con un respaldo).`)) return;
    deleteSong(song.id); location.hash = '#/canciones';
  });
}

// ================= Modo escenario =================
// "Toda": la canción entera en pantalla, en columnas, con la letra al tamaño máximo que quepa.
// "Desplazar": una columna grande que sigue al video (o baja sola a la velocidad que elijas).
function setupStage(el, api) {
  const st = el.querySelector('#stage'), sh = st.querySelector('#stageSheet');
  const $ = s => st.querySelector(s);
  const LS = (k, d) => localStorage.getItem('mi-ukulele-escenario-' + k) ?? d;
  const SET = (k, v) => localStorage.setItem('mi-ukulele-escenario-' + k, v);
  let want = LS('modo', 'fit'), mode = want, size = +LS('letra', matchMedia('(max-width: 600px)').matches ? 18 : 22), speed = +LS('velocidad', 22);
  let open = false, auto = false, raf = 0, lastT = 0, wake = null, playing = false, warned = false;

  const MIN = 13; // por debajo de esto ya no se lee tocando
  const fits = px => { sh.style.fontSize = px + 'px'; return sh.scrollWidth <= sh.clientWidth + 1 && sh.scrollHeight <= sh.clientHeight + 1; };
  const paint = () => {
    sh.className = 'stage-sheet sheet ' + mode;
    st.querySelectorAll('[data-sm]').forEach(b => b.classList.toggle('on', b.dataset.sm === mode));
    $('#sSpeedBox').hidden = mode !== 'scroll' || api.hasTimes();
    $('#sMinus').hidden = $('#sPlus').hidden = mode === 'fit';
  };
  const layout = () => {
    mode = auto ? 'scroll' : want;
    paint();
    if (mode === 'fit') {
      sh.scrollTop = 0;
      if (fits(MIN)) {
        let lo = MIN, hi = 56;
        for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
        fits(lo); return;
      }
      // no cabe entera (pasa en teléfonos en vertical): se desplaza, y si giras el teléfono vuelve a "Toda"
      mode = 'scroll'; paint();
      if (!warned && !localStorage.getItem('mi-ukulele-aviso-girar')) { warned = true; localStorage.setItem('mi-ukulele-aviso-girar', '1'); toast('La canción no cabe entera en esta pantalla: la voy desplazando. Gira el teléfono para verla toda.', 5000); }
    }
    // tu tamaño elegido; las líneas largas bajan de renglón con su acorde (solo se achica si un trozo no cabe)
    let px = size; sh.style.fontSize = px + 'px';
    while (px > 12 && sh.scrollWidth > sh.clientWidth + 1) { px -= 1; sh.style.fontSize = px + 'px'; }
  };
  const paintPlay = on => { $('#sPlay').innerHTML = icon(on ? 'pausa' : 'play'); };
  const loop = t => {
    raf = requestAnimationFrame(loop);
    if (lastT) sh.scrollTop += speed * (t - lastT) / 1000;
    lastT = t;
    if (sh.scrollTop + sh.clientHeight >= sh.scrollHeight - 1) { stopAuto(); api.onEnd?.(); }
  };
  const startAuto = () => { auto = true; layout(); lastT = 0; raf = requestAnimationFrame(loop); paintPlay(true); };
  const stopAuto = () => { auto = false; cancelAnimationFrame(raf); paintPlay(false); };

  st.querySelectorAll('[data-sm]').forEach(b => b.onclick = () => { want = b.dataset.sm; SET('modo', want); stopAuto(); layout(); });
  $('#sMinus').onclick = () => { size = Math.max(14, size - 2); SET('letra', size); layout(); };
  $('#sPlus').onclick = () => { size = Math.min(60, size + 2); SET('letra', size); layout(); };
  $('#sSpeed').value = speed;
  $('#sSpeed').oninput = e => { speed = +e.target.value; SET('velocidad', speed); };
  const togglePlay = () => {
    if (api.player && api.hasTimes()) {
      if (playing) return api.player.pauseVideo();
      api.player.playVideo();
      // los celulares no dejan que un botón de afuera arranque el video la primera vez
      setTimeout(() => { if (open && ![1, 3].includes(api.player.getPlayerState?.())) toast('Toca el video una vez para que empiece (el celular lo pide). Después este botón lo controla.', 6000); }, 1200);
      return;
    }
    auto ? stopAuto() : startAuto();
  };
  $('#sPlay').onclick = togglePlay;
  $('#sVid') && ($('#sVid').onclick = () => document.body.classList.toggle('stage-novid'));
  $('#sClose').onclick = () => close();
  const onKey = e => { if (open && e.code === 'Space' && !e.target.closest('input,select,textarea')) { e.preventDefault(); togglePlay(); } if (open && e.key === 'Escape') close(); };
  const onResize = () => { if (open) layout(); };

  async function openStage() {
    open = true; st.hidden = false; document.body.classList.add('staging'); api.onOpen?.();
    layout(); paintPlay(false);
    document.addEventListener('keydown', onKey); addEventListener('resize', onResize);
    try { await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }); } catch { }
    wake = keepAwake(); // que la pantalla no se apague (y se vuelve a pedir si sales y vuelves)
    setTimeout(onResize, 300);
  }
  function close() {
    if (!open) return;
    open = false; api.onClose?.(); stopAuto(); st.hidden = true; document.body.classList.remove('staging', 'stage-novid');
    document.removeEventListener('keydown', onKey); removeEventListener('resize', onResize);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => { });
    wake?.(); wake = null;
  }
  return {
    sheet: sh, open: openStage, close, isOpen: () => open,
    setPlaying: p => { if (p !== playing) { playing = p; if (open && api.hasTimes()) paintPlay(p); } },
    follow(idx) {
      api.onReach?.(idx);
      if (mode !== 'scroll') return;
      const n = sh.querySelector(`.ln[data-l="${idx}"]`);
      // posición real dentro de la hoja (antes se contaba también la barra de arriba, y en el
      // teléfono, donde la barra es alta, la línea de ahora quedaba escondida arriba)
      if (n) sh.scrollTo({ top: sh.scrollTop + n.getBoundingClientRect().top - sh.getBoundingClientRect().top - sh.clientHeight * 0.28, behavior: 'smooth' });
    },
  };
}
