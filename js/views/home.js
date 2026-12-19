import { state, dailyPlan, streak, chordInfo, weekProgress, ACHIEVEMENTS, MAX_FREEZES, today } from '../store.js';
import { dailyPack } from '../packs.js';
import { CHORDS } from '../chords.js';
import { esc } from '../ui.js';
import { icon, UKE } from '../icons.js';

const DOT = { rusty: 'var(--support)', learning: 'var(--warn)', new: 'var(--info)', song: 'var(--accent)', game: 'var(--good)' };

export function renderHome(el) {
  const plan = dailyPlan();
  const st = CHORDS.map(c => chordInfo(c.name).status);
  const learned = state.songs.filter(s => s.status === 'aprendida' || s.status === 'puliendo').length;
  const week = state.days.filter(d => Date.now() - new Date(d).getTime() < 7 * 86400000).length;
  const recent = [...state.songs].filter(s => s.lastPlayed).sort((a, b) => b.lastPlayed - a.lastPlayed).slice(0, 4);
  const noSheet = state.songs.filter(s => !s.sheet).length;
  const n = streak();
  const wk = weekProgress();
  const reto = state.daily[today()], retoPack = dailyPack(today());
  const got = ACHIEVEMENTS.filter(a => state.achievements[a.id]).length;
  const shields = Array.from({ length: MAX_FREEZES }, (_, i) => `<i class="${i < state.freezes ? 'on' : ''}">🛡️</i>`).join('');

  // los ganados primero (el más nuevo antes), luego los que faltan de más fácil a más difícil
  const achList = [...ACHIEVEMENTS.filter(a => state.achievements[a.id]).sort((a, b) => state.achievements[b.id] - state.achievements[a.id]),
    ...ACHIEVEMENTS.filter(a => !state.achievements[a.id])];
  const ACH_SHOWN = 8;
  el.innerHTML = `
    <section class="hero">
      <div>
        <h2>${n ? `Llevas ${n} ${n === 1 ? 'día seguido' : 'días seguidos'}` : '¿Tocamos hoy?'}</h2>
        <div>${week} de 7 días esta semana · ${plan.length} cosas en tu práctica de hoy</div>
        <div class="hero-goal" title="Cada semana que tocas ${wk.goal} días ganas un protector: si un día no tocas, cuida tu racha">
          <span class="shields">${shields}</span>
          ${wk.earned ? '<span>Meta de la semana cumplida ✓</span>'
            : `<span>Meta semanal: ${Math.min(wk.days, wk.goal)}/${wk.goal} días para ganar un protector</span><span class="goalbar"><i style="width:${Math.min(100, wk.days / wk.goal * 100)}%"></i></span>`}
        </div>
      </div>
      ${UKE}
    </section>
    <div class="stats">
      <div class="stat"><b>${learned}</b>canciones aprendidas</div>
      <div class="stat"><b>${st.filter(s => s === 'mastered').length}<small class="muted">/${CHORDS.length}</small></b>acordes dominados</div>
      <div class="stat"><b>${st.filter(s => s === 'rusty').length}</b>acordes oxidándose</div>
      <div class="stat"><b>${state.songs.length}</b>canciones en tu lista</div>
    </div>
    <a class="card daily-card ${reto ? 'done' : ''}" href="#/juego/reto">
      <span class="daily-ic">📅</span>
      <span><b>Reto del día · ${retoPack.name}</b><br>
        <span class="small muted">${reto ? `Hoy hiciste <b>${reto.score.toLocaleString('es')} puntos</b> (nivel ${reto.level}). Vuelve mañana por otro.` : 'Una sola partida cuenta. Los mismos acordes para todos.'}</span></span>
      <span class="go">${reto ? '✅' : icon('flecha')}</span>
    </a>
    <div class="card">
      <h3 style="margin-top:0">Tu práctica de hoy</h3>
      ${plan.map(p => `<a class="plan-item" href="${p.href}"><span class="dot" style="--c:${DOT[p.kind]}"></span><span>${p.text}</span><span class="go">${icon('flecha')}</span></a>`).join('')}
    </div>
    <div class="grid two">
      <a class="card plan-item" href="#/afinador">${icon('afinador')}<span><b>Afina primero</b><br><span class="small muted">Antes de tocar, 30 segundos.</span></span></a>
      ${state.songs.length ? `<a class="card plan-item" href="#/canciones">${icon('canciones')}<span><b>${state.songs.length} ${state.songs.length === 1 ? 'canción' : 'canciones'}</b><br><span class="small muted">${noSheet ? `${noSheet} todavía sin cifrado` : 'Todas con cifrado'}</span></span></a>`
        : `<a class="card plan-item" href="#/editar/nueva">${icon('mas')}<span><b>Agrega tu primera canción</b><br><span class="small muted">Pega su enlace de YouTube y yo lleno lo demás.</span></span></a>`}
    </div>
    <div class="card">
      <h3 style="margin-top:0">Logros <span class="muted small">${got} de ${ACHIEVEMENTS.length}</span></h3>
      <div class="achs">${achList.map((a, i) => { const at = state.achievements[a.id]; return `<div class="ach ${at ? 'got' : ''} ${i >= ACH_SHOWN ? 'extra' : ''}" title="${esc(a.text)}${at ? ' · ' + new Date(at).toLocaleDateString('es') : ''}"><span>${at ? a.icon : '🔒'}</span><b>${esc(a.title)}</b><small>${esc(a.text)}</small></div>`; }).join('')}</div>
      <button class="ach-more" id="achMore" aria-expanded="false">Ver todos los logros (${achList.length}) <i>▾</i></button>
    </div>
    ${recent.length ? `<div class="card"><h3 style="margin-top:0">Tocaste hace poco</h3>${recent.map(s => `<a class="btn" style="margin:3px" href="#/cancion/${s.id}">${esc(s.title)}</a>`).join('')}</div>` : ''}`;
  const more = el.querySelector('#achMore');
  more.onclick = () => {
    const open = el.querySelector('.achs').classList.toggle('all');
    more.setAttribute('aria-expanded', open);
    more.innerHTML = open ? 'Ver menos <i>▾</i>' : `Ver todos los logros (${achList.length}) <i>▾</i>`;
  };
}
