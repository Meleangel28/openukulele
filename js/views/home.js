import { state, dailyPlan, streak, chordInfo, weekProgress, ACHIEVEMENTS, MAX_FREEZES, today } from '../store.js';
import { dailyPack } from '../packs.js';
import { CHORDS } from '../chords.js';
import { esc } from '../ui.js';
import { icon } from '../icons.js';
import { t, tn, num, date } from '../i18n.js';
import { ids, isDone, canOpen, doneIn, whereAmI, fingerDiagram, tabHTML } from '../course.js';
import { LESSONS, TEXTS, notesOf } from '../lessons.js';
import { strumHTML } from '../strum.js';
import { show, swap, ghost, enter } from '../shell.js';
import { handsOn } from '../hands.js';

// «Hoy» responde una sola pregunta: qué toco ahora. La isla con su lección, un repaso corto
// (máximo 3 cosas) y la semana en un renglón, todo sin bajar la página: la lista de lecciones y el
// repaso se abren en el mismo panel. Los números y los logros viven en #/progreso.
const DOT = { rusty: 'var(--coral)', learning: 'var(--i-sun)', song: 'var(--support)', game: 'var(--done)' };

// los 7 días de esta semana, de lunes a domingo
function weekDots() {
  const now = new Date(today() + 'T12:00:00'), mon = new Date(now); mon.setDate(now.getDate() - (now.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(mon); d.setDate(mon.getDate() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return `<i class="${state.days.includes(key) ? 'on' : ''} ${key === today() ? 'hoy' : ''}">${date(d, { weekday: 'narrow' })}</i>`;
  }).join('');
}

export function renderHome(el) {
  const wk = weekProgress(), reto = state.daily[today()];
  // quien empieza de cero todavía no tiene nada que repasar: solo ve su lección
  const started = isDone('1-1') || Object.keys(state.chords).length > 0;
  const review = started ? [...dailyPlan().filter(p => p.kind !== 'lesson').slice(0, 2),
    { kind: 'game', done: !!reto, href: '#/juego/reto', text: reto ? t('home.dailyDone', { score: num(reto.score) }) : t('home.daily', { pack: esc(dailyPack(today()).name) }) }] : [];
  const at = whereAmI(), here = `${at.stage}-${at.lesson}`;
  const todo = review.filter(p => !p.done).length;
  const reviews = `<div class="review">${review.map(p => `<a href="${p.href}" class="${p.done ? 'done' : ''}"><i style="--c:${DOT[p.kind]}">${p.done ? icon('check') : ''}</i><span>${p.text}</span>${icon('flecha')}</a>`).join('')}</div>`;
  const linkTo = id => canOpen(id) ? `href="#/leccion/${id}"` : `role="link" aria-disabled="true" title="${t('course.locked')}"`;
  const lessons = k => `<ol class="stops-list">${Array.from({ length: 6 }, (_, i) => { const id = `${k}-${i + 1}`, done = isDone(id), now = !done && id === here; return `<li class="${done ? 'done' : now ? 'now' : canOpen(id) ? '' : 'cerrada'}"><a ${linkTo(id)}><b>${done ? icon('check') : i + 1}</b><span>${TEXTS[id].n}<em>${TEXTS[id].r}</em></span>${done ? `<small>${t('course.lesson.again')}</small>` : now ? `<small>${t('course.now')}</small>` : icon(canOpen(id) ? 'flecha' : 'candado')}</a></li>`; }).join('')}</ol>`;
  let hands = null; // todo «Hoy» se maneja también con el ukulele
  return show(el, { dir: -1, parts: p => [...p.querySelectorAll('#stage > *, .quick > *, .week, .wide-review > *')], draw: (panel, world) => {
  panel.innerHTML = `<div class="front"><div class="stop-info" id="stage" aria-live="polite"></div>
    <div class="quick"><button data-sub="lessons">${t('home.lessons')}<b></b></button>${review.length ? `<button data-sub="review">${t('home.reviewBtn')}<b>${todo || icon('check')}</b></button>` : ''}<a class="quick-prog" href="#/progreso" aria-label="${t('home.progress')}" title="${t('home.progress')}">${icon('diana')}</a></div>
    <a class="week" href="#/progreso"><span class="week-dots" aria-hidden="true">${weekDots()}</span><span class="week-text">${wk.earned ? t('home.goalDone') : t('home.goalProgress', { n: Math.min(wk.days, wk.goal), goal: wk.goal })}</span><b>${t('home.progress')}</b></a>
    ${review.length ? `<div class="wide-review"><h3 class="island-h">${t('home.review')}</h3>${reviews}</div>` : ''}</div><div class="sub" hidden></div>`;
  const $1 = q => el.querySelector(q), $a = q => [...el.querySelectorAll(q)];
  const start = () => hands ||= handsOn({
    seed: at.stage * 5 + at.lesson, label: 'hands.open', map: panel.parentElement,
    host: () => sub.hidden ? $1('#stage') : $1('.sub-head'),
    // en la lista de lecciones abren la que sigue; el repaso se abre con la mano
    main: () => sub.hidden ? $1('#stage .go-btn') : $1('.sub .now a'),
  });
  const front = panel.querySelector('.front'), sub = panel.querySelector('.sub');
  // el pensum: las 36 lecciones en orden, con lo que se aprende en cada una. Se abre junto con el mapa
  const pensum = () => `<div class="pensum-list" tabindex="0" role="region" aria-label="${t('course.syllabus')}">${[1, 2, 3, 4, 5, 6].map(k => `<section><h3><button data-isle="${k}">${t('course.isle', { n: k, name: t(`course.isle.${k}`) })}</button><small>${doneIn(k)}/6</small></h3>
    <ol>${ids.filter(id => +id[0] === k).map(id => { const done = isDone(id), now = !done && id === here; return `<li class="${done ? 'done' : now ? 'now' : canOpen(id) ? '' : 'cerrada'}"><a ${linkTo(id)}><b>${done ? icon('check') : id[2]}</b><span><strong>${TEXTS[id].n}</strong>${TEXTS[id].r}</span>${canOpen(id) ? '' : icon('candado')}</a></li>`; }).join('')}</ol></section>`).join('')}</div>`;
  let isle = at.stage;
  const flip = kind => swap(panel, () => {
    front.hidden = !!kind; sub.hidden = !kind;
    if (kind === 'pensum') { sub.innerHTML = `<div class="sub-head"><h2>${t('course.syllabus')}</h2><p>${t('course.syllabusCount', { n: ids.filter(isDone).length, total: ids.length, pct: Math.round(100 * ids.filter(isDone).length / ids.length) })}</p></div>${pensum()}`; const box = sub.querySelector('.pensum-list'), row = box.querySelector('.now'); row?.closest('section').scrollIntoView({ block: 'start' }); row?.scrollIntoView({ block: 'nearest' }); }
    else if (kind) sub.innerHTML = `<div class="sub-head"><button class="les-ic" aria-label="${t('home.back')}">${icon('volver')}</button><h2>${kind === 'review' ? t('home.review') : t('home.lessonsTitle')}</h2></div>${kind === 'review' ? reviews : lessons(isle)}`;
  }, () => kind === 'pensum' ? [sub] : kind ? sub.querySelectorAll('.sub-head, li, .review > a') : front.querySelectorAll('#stage > *, .quick > *, .week'), kind ? 1 : -1);
  const flipTo = kind => { flip(kind); hands?.arm(); };
  panel.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => {
    flipTo(b.dataset.sub); const back = sub.querySelector('.les-ic'); back.onclick = () => { flipTo(''); b.focus({ preventScroll: true }); }; back.focus({ preventScroll: true });
  });

  // el panel cuenta la lección que sigue en la isla que estás mirando, o la que tocaste si tiene candado
  const showStage = (n, dir, pick) => {
    const box = panel.querySelector('#stage'), mine = ids.filter(id => +id[0] === n), full = !pick && mine.every(isDone);
    const id = pick || (n === at.stage && !at.all ? here : mine.find(x => !isDone(x)) || mine[5]), k = id[2], open = canOpen(id), face = LESSONS[id].face;
    isle = n; if ((dir || pick) && !sub.hidden) { front.hidden = false; sub.hidden = true; }
    if (dir) ghost(box, dir);
    const btn = panel.querySelector('[data-sub="lessons"]'); btn.querySelector('b').textContent = `${doneIn(n)}/6`; btn.setAttribute('aria-label', t('course.lessonsOf', { done: doneIn(n), n: 6 }));
    box.innerHTML = `<div class="stage-top"><div><h2>${full ? t('course.isleDone') : TEXTS[id].n}</h2><p>${full ? TEXTS[id].e : open ? TEXTS[id].d : `${icon('candado')} ${t('course.locked')}`}</p><a class="go-btn" href="#/leccion/${open ? id : here}">${t(!open ? 'course.toMine' : full ? 'course.lesson.redo' : 'course.lesson.go', { n: k })}</a></div>
      <div class="face f${face.length}">${face[0] === '~' ? strumHTML(face.slice(1)) : face[0] === '#' ? tabHTML(notesOf(face.slice(1)), 4) : fingerDiagram(face)}</div></div>`;
    if (hands) hands.arm(); else start();
    if (dir) enter(box.children, dir, 90);
  };
  const spots = ids.map(id => { const st = isDone(id) ? 'done' : id === here ? 'now' : 'soon'; return { stage: +id[0], n: +id[2], state: canOpen(id) ? st : 'soon cerrada', href: canOpen(id) ? `#/leccion/${id}` : '', label: esc(`${t('course.lessonN', { n: id[2] })}: ${TEXTS[id].n}${canOpen(id) ? '' : `. ${t('course.locked')}`}`), tag: esc(TEXTS[id].k) }; });
  const onMap = on => { panel.parentElement.classList.toggle('pensum', on); if (!on) return; flipTo('pensum'); sub.querySelectorAll('[data-isle]').forEach(b => b.onclick = () => world.look(+b.dataset.isle)); };
  const map = el.querySelector('.spots'), peek = e => { const x = e.target.closest('.spot.cerrada'); if (x) { e.preventDefault(); showStage(+x.dataset.in, 0, x.dataset.id); } };
  map.onclick = peek; map.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') peek(e); };
  world.home({ at, spots, onStage: showStage, onMap });
  return () => hands?.stop();
  } });
}

// ================= Mi progreso =================
export function renderProgress(el) {
  const n = streak(), wk = weekProgress();
  const st = CHORDS.map(c => chordInfo(c.name).status), count = s => st.filter(x => x === s).length;
  const learned = state.songs.filter(s => s.status === 'aprendida').length;
  const got = ACHIEVEMENTS.filter(a => state.achievements[a.id]).sort((a, b) => state.achievements[b.id] - state.achievements[a.id]);
  const left = ACHIEVEMENTS.filter(a => !state.achievements[a.id]);
  const ach = a => { const at = state.achievements[a.id]; return `<li class="${at ? 'got' : ''}"><span>${at ? a.icon : '🔒'}</span><div><b>${esc(a.title)}</b><small>${esc(a.text)}${at ? ` (${date(at)})` : ''}</small></div></li>`; };
  show(el, { close: true, parts: p => [...p.querySelectorAll('.prog > :not(.prog-nums, .prog-ach), .prog-nums > div, .prog-ach > li')], draw: (panel, world) => {
  panel.innerHTML = `<div class="prog">
    <a href="#/inicio" class="prog-back">${icon('volver')} ${t('app.tab.home')}</a>
    <h2 class="prog-h">${n ? tn('home.streak', n) : t('home.noStreak')}</h2>
    <div class="week big"><span class="week-dots" aria-hidden="true">${weekDots()}</span><span>${wk.earned ? t('home.goalDone') : t('home.goalProgress', { n: Math.min(wk.days, wk.goal), goal: wk.goal })}</span></div>
    <p class="prog-p">${t('home.goalTitle', { n: wk.goal })} ${t('home.shields', { n: state.freezes, max: MAX_FREEZES })}</p>
    <dl class="prog-nums">
      <div><dt>${t('home.stat.learned')}</dt><dd>${learned} / ${state.songs.length}</dd></div>
      <div><dt>${t('home.stat.mastered')}</dt><dd>${count('mastered')} / ${CHORDS.length}</dd></div>
      <div><dt>${t('home.stat.rusty')}</dt><dd>${count('rusty')}</dd></div>
    </dl>
    <h3 class="island-h">${t('home.achs')} ${t('home.achCount', { n: got.length, total: ACHIEVEMENTS.length })}</h3>
    <ul class="prog-ach">${[...got, ...left.slice(0, 4)].map(ach).join('')}</ul>
    ${left.length > 4 ? `<button class="les-skip" id="achMore">${t('home.achMore', { n: ACHIEVEMENTS.length })}</button>` : ''}</div>`;
  el.querySelector('#achMore')?.addEventListener('click', e => { el.querySelector('.prog-ach').innerHTML = [...got, ...left].map(ach).join(''); e.currentTarget.remove(); });
  world.close();
  } });
}
