// Las lecciones del curso. Los datos están en js/lessons.js; aquí hay una pantalla por tipo de paso.
// Se avanza cuando el micrófono oye lo que se pide, y siempre hay cómo seguir sin micrófono.
import { findChord, STRINGS, CHORDS } from '../chords.js';
import { createListener, app } from '../listen.js';
import { startMic, stopMic, micName, micLevel, readPitch, playTone, midiToFreq, playChord, playFanfare, hush, sameSound, toneClock, noteWatcher, hitWatcher, hearsChord } from '../audio.js';
import { fingerDiagram, fingerText, tabHTML, sayChord, nameChord, finishLesson, newChords, knownChords, isDone, canOpen } from '../course.js';
import { LESSONS, TEXTS, barsOf, notesOf } from '../lessons.js';
import { createEar, advice, tuningStrings } from '../tune.js';
import { getSound, play as ding } from '../sfx.js';
import { handHTML } from '../hand.js';
import { countIn, showBeat, hideBeat, beatSound } from '../count.js';
import { parseStrum, strumHTML } from '../strum.js';
import { state, recordDetection, songChords, markTuned } from '../store.js';
import { show, ghost, enter, petals } from '../shell.js';
import { icon } from '../icons.js';
import { esc, toast } from '../ui.js';
import { PACKS } from '../packs.js';
import { songsOf, chosen, choose, hearOf } from '../isle-songs.js';
import { createPlayer } from '../youtube.js';
import { openVerified } from '../verified.js';
import { t, tn } from '../i18n.js';
import { EAR, mic as ear, pairOf, otherPair, listenPair } from '../cue.js'; // ear.ok = ya diste el permiso: los pasos empiezan a escuchar solos


// La lección pasa dentro de la isla: la cámara se queda con tu personaje, que camina un tramo hacia
// la parada siguiente con cada paso y salta cuando el micrófono te reconoce.
// si saliste a entrenar el oído, al volver sigues en el mismo paso
export const PAUSED = 'mi-ukulele-leccion';
export function renderLesson(root, id) {
  if (!LESSONS[id] || !canOpen(id)) { location.replace('#/inicio'); return; } // tampoco se entra escribiendo la dirección
  const [stage, lesson] = id.split('-').map(Number);
  return show(root, { close: true, lesson: true, parts: p => pieces(p), draw: (panel, world) => { world.close({ stage, lesson }); return lessonIn(panel, world, id, k => world.walk({ stage, lesson }, k)); } });
}
const pieces = p => p.querySelectorAll('.les-guide > *, .les-show > *, .les-foot > *');

function lessonIn(el, world, id, walk) {
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const base = LESSONS[id].steps, isle = base.at(-1)[0] === 'song' ? id[0] : '';
  let steps = base, words = TEXTS[id], N = steps.length, tune = null;
  // la última lección sigue con los pasos de la canción que se elija
  function setTune() {
    if (!isle) return;
    tune = chosen(isle); steps = [...base, ...(hearOf(tune) ? [['listen']] : []), ...tune.steps]; N = steps.length; const title = esc(tune.title), own = TEXTS[id].own;
    words = { ...TEXTS[id], s: [...TEXTS[id].s, ...(hearOf(tune) ? [''] : []), ...(tune.own ? own : [t('lesson.song.change', { title }), [title, t('lesson.song.play')]])] };
  }
  setTune();
  let clean = () => { }, was = -1; const shownOnce = new Set(); // los rasgueos y piezas que la app ya te mostró
  // el resumen del final: cuánto tiempo estuviste (sin contar la pestaña escondida) y qué tan bien salió lo que
  // la app pudo medir. score[paso] = [aciertos, intentos] del último intento
  const score = {}, fails = {}, slowly = new Set(), clock = { ms: 0, at: performance.now() };
  const spent = () => { const now = performance.now(); if (!document.hidden) clock.ms += now - clock.at; clock.at = now; return clock.ms; };
  const hid = () => { if (document.hidden) { clock.ms += performance.now() - clock.at; } clock.at = performance.now(); }; document.addEventListener('visibilitychange', hid);
  const pct = (n, total) => Math.round(100 * n / Math.max(1, total));

  // El micrófono, siempre a la vista al lado de tu personaje: apagado (tócalo para encenderlo), oyéndote
  // (se mueve con tu sonido) o esperando a que termine de sonar la app. Queda encendido toda la lección.
  let micChanged = () => { }, over = false;
  const badge = document.createElement('button'); badge.type = 'button'; badge.className = 'les-mic';
  badge.innerHTML = `${icon('mic')}${icon('parlante')}<s></s><s></s><s></s><s></s><b>${t('lesson.micOff')}</b>`;
  badge.onclick = async () => {
    if (badge.classList.contains('on')) return;
    try { await startMic(); } catch { ear.ok = false; return toast(t('lesson.noMic')); }
    stopMicSoon(); ear.ok = true; dispatchEvent(new Event('uke-mic')); micChanged();
  };
  const stopMicSoon = () => setTimeout(stopMic, 1500); // la lección ya lo tomó: así no se cierra y se vuelve a abrir
  {
    let floor = .002, bar = 0, until = 0, held = 0, state = '';
    const bars = [...badge.querySelectorAll('s')], loop = () => {
      if (over) return;
      requestAnimationFrame(loop); world.mic(badge);
      if (ear.ok && !held) { held = 1; startMic().then(() => { if (over) stopMic(); else held = 2; }, () => { held = 0; ear.ok = false; }); }
      const v = micLevel(), now = performance.now(), wait = v != null && now < app.until;
      if (v != null) { floor = Math.min(v || floor, floor * 1.003 + 1e-7); if (!wait && v > Math.max(.004, floor * 3)) until = now + 260; bar = Math.max(Math.min(1, Math.max(0, (Math.log10(v + 1e-6) + 2.7) / 1.8)), bar * .9); }
      const is = v == null ? 'off' : wait ? 'espera' : now < until ? 'suena' : 'oye';
      if (is !== state) { badge.className = 'les-mic ' + (is === 'off' ? 'off' : 'on ' + is); if (state === '' || (state === 'off') !== (is === 'off')) { badge.ariaLabel = badge.title = t(is === 'off' ? 'lesson.micTurnOn' : 'lesson.micOn'); } state = is; world.hears(is === 'off' ? null : is === 'suena'); }
      if (v != null) bars.forEach((b, i) => b.style.scale = `1 ${Math.max(.16, Math.min(1, bar * [.75, 1.15, 1, .6][i])).toFixed(2)}`);
    }; loop();
    var closeMic = () => { over = true; badge.remove(); world.hears(null); if (held === 2) stopMic(); };
  }

  function step(p) {
    clean(); clean = () => { }; app.until = 0;
    micChanged = () => { if (['tune', 'chord', 'change', 'tab'].includes(kind)) $('#mic')?.click(); };
    const [kind, what, o = {}] = steps[p] || ['end'], own = words.s[p], tip = Array.isArray(own) ? own[1] : own;
    const next = () => step(p + 1), dir = p < was ? -1 : 1, moved = was >= 0; was = p;
    if (moved) { walk(p / N); if (kind !== 'end') document.querySelector('.petals')?.remove(); }
    const frame = (title, paras, body, foot) => {
      if (moved) { ghost($('.les-body'), dir); ghost($('.les-foot'), dir); }
      el.innerHTML = `<div class="lesson" data-paso="${kind}"><header class="les-bar"><a class="les-ic" href="#/inicio" aria-label="${t('lesson.exit')}">${icon('cerrar')}</a>
        <div class="les-steps" role="img" aria-label="${t('lesson.step', { n: Math.min(p + 1, N), total: N })}">${steps.map((_, i) => `<i class="${i <= p ? 'on' : ''} ${i === p && dir > 0 ? 'fill' : ''}"></i>`).join('')}</div>
        ${p && p < N ? `<button class="les-ic" id="back" aria-label="${t('lesson.back')}">${icon('volver')}</button>` : ''}</header>
        <div class="les-body"><div class="les-guide"><h2 tabindex="-1">${title}</h2>${paras.filter(Boolean).map(x => `<p>${x}</p>`).join('')}</div><div class="les-show">${body}</div></div>
        <footer class="les-foot">${foot}</footer></div>`;
      if ($('#back')) $('#back').onclick = () => step(p - 1);
      if ($('#next')) $('#next').onclick = next;
      if (moved) enter(pieces(el), dir, 190);
      scrollTo(0, 0); $('h2').focus({ preventScroll: true });
    };
    const say = x => { const h = $('.les-heard'); if (h && h.textContent !== x) h.textContent = x; };
    const SAY = '<p class="les-heard" role="status"></p>', HEARD = SAY;
    const count = n => `<div class="les-count" aria-hidden="true">${'<i></i>'.repeat(n)}</div>`;
    const go = (label, ic = 'mic') => `<button class="go-btn" id="mic">${icon(ic)}${label}</button>`;
    const skip = `<button class="les-skip" id="next">${t('lesson.gotIt')}</button>`;
    const MIC = go(t('lesson.listen')) + skip;
    const HOW = kind === 'play' ? 'lesson.play.hear' : 'lesson.demo', DEMO = `<button class="les-skip" id="demo">${icon('parlante')}${t(HOW)}</button>`;
    // el sonido de muestra: el mismo botón dice «Parar» mientras suena
    const demoing = on => { const b = $('#demo'); if (!b) return; b.classList.toggle('on', on); b.innerHTML = icon(on ? 'pausa' : 'parlante') + t(on ? 'lesson.demoStop' : HOW); };
    const noMic = () => say(t('lesson.noMic'));
    // los botones también se tocan: dos acordes que ya sabes, en ese orden
    const taught = () => steps.slice(0, p + 1).filter(s => s[0] === 'chord').map(s => s[1]);
    const byChords = (go, starts = false, btn = $('.les-foot .go-btn'), not = null) => {
      const now = [what].flat().filter(x => typeof x === 'string' && findChord(x)), seed = p * 3 + Number(id[2]) * 5 + Number(id[0]) + (starts ? 2 : 0), two = not ? otherPair(not, { more: taught(), seed }) : pairOf({ more: starts ? taught().filter(c => !now.includes(c)) : taught(), now, repeat: !starts && kind === 'chord', seed, basic: starts });
      if (!two || !btn) return null;
      const focus = document.activeElement === btn; let row = btn.closest('.les-sig'); if (!row) { row = document.createElement('div'); row.className = 'les-sig'; btn.replaceWith(row); row.append(btn); }
      const box = document.createElement('button'); row.append(box); row.classList.toggle('empieza', starts); row.classList.toggle('otra', !!not); if (focus) btn.focus({ preventScroll: true });
      const cue = listenPair(box, two, go, { onHit: () => world.cheer(), label: not ? 'lesson.redoChords' : starts ? 'lesson.startChords' : 'lesson.byChords', wait: two[0] === two[1] ? 1800 : 700 });
      const old = clean; clean = () => { cue.stop(); old(); };
      return Object.assign(cue, { two });
    };
    // paso logrado: «Seguir» y, si tiene sentido, «Otra vez»
    const ready = (txt, again) => {
      ding('part'); fails[p] = 0; say(txt); $('.les-foot').innerHTML = `<button class="go-btn ready" id="next">${t('lesson.next')}</button>${again ? `<button class="les-skip" id="again">${t('lesson.redo')}</button>` : ''}`;
      $('#next').onclick = next; $('#next').focus({ preventScroll: true }); if (again) $('#again').onclick = () => step(p);
      // si todavía no sabes ningún acorde (al terminar de afinar) sigue sola
      const cue = byChords(next);
      if (cue && again) byChords(() => step(p), false, $('#again'), cue.two); // con otros dos acordes
      if (!cue && ear.ok) { const x = setTimeout(next, 3500), old = clean; clean = () => { clearTimeout(x); old(); }; }
      world.cheer();
    };
    // salió muy mal: no se ofrece seguir, solo repetirlo, y más lento si ayuda. Al tercer intento fallido ya deja
    // seguir, por si el problema es el micrófono y no tú
    const retry = (txt, slower) => {
      fails[p] = (fails[p] || 0) + 1; say(txt); if (slower) slowly.add(p);
      $('.les-foot').innerHTML = `<button class="go-btn" id="again">${t(slower ? 'lesson.redoSlow' : 'lesson.redo')}</button>${fails[p] > 2 ? `<button class="les-skip" id="next">${t('lesson.next')}</button>` : ''}`;
      $('#again').onclick = () => step(p); $('#again').focus({ preventScroll: true }); if ($('#next')) $('#next').onclick = next;
      byChords(() => step(p), true);
    };
    // escucha acordes; si ya diste permiso en un paso anterior, empieza sola
    const hear = (onChord, onOpen, expect) => {
      let told = false, live = true, sound = 0, deaf = 0, seen = [], seenOf = null;
      // qué cuerda está fallando en este rasgueo (si es una sola): '' si no se sabe
      const why = (c, soft) => {
        if (seen.length < 5 || seenOf !== c) return '';
        const mid = a => a.sort((x, y) => x - y)[a.length >> 1], bad = [];
        STRINGS.forEach((s, i) => {
          const hits = seen.map(f => f[i]).filter(x => x.cents != null), wrong = seen.filter(f => f[i].bad).length > seen.length / 2, cents = hits.length > seen.length / 2 ? mid(hits.map(x => x.cents)) : null;
          if (soft ? !wrong && Math.abs(cents) > 30 : wrong) bad.push({ s: s.name, open: !c.frets[i], cents });
        });
        if (bad.length !== 1) return '';
        const { s, open, cents } = bad[0];
        if (cents == null) return t(open ? 'lesson.mute' : 'lesson.press', { s });
        return open ? t(cents > 0 ? 'lesson.sharp' : 'lesson.flat', { s }) : soft ? '' : t('lesson.fret', { s });
      };
      const l = createListener({ again: true, candidates: EAR, expect, onChord: c => { told = true; sound = -1; onChord(c, l, why); }, onFrame: f => {
        const now = performance.now();
        if (f.muted) { deaf = 0; return; }
        if (f.level > .0004) deaf = 0; else if (!deaf) deaf = now; else if (now - deaf > 2500) { told = false; return say(t('lesson.deaf', { mic: micName() || t('lesson.deafMic') })); }
        if (f.quiet) { sound = 0; seen = []; if (!told) say(t('lesson.listening')); return; }
        if (f.strings) { if (seenOf !== f.ask) seen = []; seenOf = f.ask; seen.push(f.strings); if (seen.length > 60) seen.shift(); }
        if (sound >= 0) { sound = sound || now; if (now - sound > 1100 && f.level > .006) { sound = -1; told = true; say((f.ask && why(f.ask)) || t('lesson.almost')); } }
      } });
      clean = () => { live = false; l.stop(); };
      const open = async () => { try { await l.start(); if (!live) return; ear.ok = true; $('#mic')?.remove(); onOpen?.(); } catch { ear.ok = false; if (live) noMic(); } };
      $('#mic').onclick = open; if (ear.ok && !onOpen) open();
      return l;
    };

    if (kind === 'tune') {
      frame(t('lesson.tune.title'), [t('lesson.tune.p1'), t('lesson.tune.p2')],
        `<div class="les-strings">${STRINGS.map((s, i) => `<button data-s="${i}" style="--g:${[3, 6, 4.5, 2.5][i]}px" aria-label="${t('lesson.tune.play', { s: s.name })}"><b>${s.name}</b><hr>${icon('parlante')}${icon('check')}</button>`).join('')}</div>${HEARD}`,
        `${go(t('lesson.tune.mic'))}<button class="les-skip" id="next">${t('lesson.tune.skip')}</button>`);
      const strings = tuningStrings(), cs = $$('.les-strings button'), hear4 = createEar(strings), ok = hear4.done;
      let raf = 0, open = false, gone = false, mute = 0;
      const ask4 = () => { const i = hear4.at; cs.forEach((c, j) => c.classList.toggle('on', j === i)); say(t('tuner.ask', { note: STRINGS[i].name, where: t(`tuner.where${i}`) })); };
      cs.forEach((b, i) => b.onclick = () => { b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); app.until = mute = performance.now() + 1900; playTone(midiToFreq(strings[i].midi), 1.8); if (open) { hear4.pick(i); b.classList.remove('ok'); ask4(); } });
      const stop = () => { cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } };
      clean = () => { gone = true; stop(); };
      const tune = async () => {
        try { await startMic(); } catch { return noMic(); }
        if (gone) return stopMic(); // te fuiste mientras el navegador pedía el permiso
        ear.ok = open = true; $('#mic').remove(); ask4();
        const loop = () => {
          raf = requestAnimationFrame(loop); if (performance.now() < mute) return;
          const r = hear4.feed(readPitch(strings[0].midi === 55 ? 110 : 180), performance.now()); if (!r) return;
          say(r.ready ? t('lesson.tune.ok', { s: STRINGS[r.i].name }) : `${STRINGS[r.i].name}: ${t(...advice(r))}`);
          if (r.ready) { world.cheer(); cs[r.i].classList.add('ok'); mute = performance.now() + 900; setTimeout(() => { if (!gone && ok.size < 4) ask4(); }, 900); }
          if (ok.size === 4) { stop(); markTuned(); ready(t('lesson.tune.all')); }
        }; loop();
      };
      $('#mic').onclick = tune; if (ear.ok) tune();
    }

    // los dedos y sus números, antes del primer acorde
    if (kind === 'hand') {
      frame(t('lesson.hand.title'), [tip, t('lesson.hand.thumb')], `<div class="les-mano">${handHTML()}${fingerDiagram('C')}</div>`, `<button class="go-btn" id="next">${t('lesson.hand.go')}</button>`);
      byChords(next);
    }

    if (kind === 'chord') {
      const c = findChord(what), GOAL = 3, name = sayChord(what), sym = what.replace(' (alto)', ''); let v = 0, slip = 0;
      frame(name === sym ? name : `${name} <span class="les-sym">${sym}</span>`, [fingerText(what), tip], `${fingerDiagram(what)}${DEMO}${count(GOAL)}${HEARD}`, MIC);
      say(t('lesson.times', { n: GOAL }));
      const l = hear((x, _, why) => {
        if (v >= GOAL) return;
        clearTimeout(slip); if (!sameSound(x, c)) { slip = setTimeout(() => say(why(c) || (CHORDS.includes(x) ? t('lesson.other', { c: nameChord(x.name) }) : t('lesson.almost'))), 400); return; } // al entrar las cuerdas puede parecer otro
        recordDetection(what); world.cheer(); $$('.les-count i')[v++].classList.add('on');
        if (v < GOAL) say(why(c, true) || t('lesson.again')); else { l.stop(); ready(t('lesson.did', { c: nameChord(what), n: GOAL })); }
      }, null, () => c);
      let ring = 0; const quiet = () => { clearTimeout(ring); ring = 0; demoing(false); }, stop = clean;
      clean = () => { if (ring) { clearTimeout(ring); hush(); } stop(); };
      $('#demo').onclick = () => { if (ring) { hush(); quiet(); return l.mute(350); } l.mute(2400); toneClock(); playChord(c); demoing(true); ring = setTimeout(quiet, 2300); };
    }

    const duo = S => `<div class="les-duo n${S.length}">${S.map((n, i) => `<div class="${i ? '' : 'on'}"><b>${n.replace(' (alto)', '')}</b>${fingerDiagram(n)}</div>`).join('')}</div>`;
    if (kind === 'change') {
      const S = what, GOAL = o || 8; let v = 0;
      frame(S.length === 2 ? t('lesson.change.two', { a: nameChord(S[0]), b: nameChord(S[1]) }) : t('lesson.change.many'), [t('lesson.change.p1'), tip], `${duo(S)}${count(GOAL)}${HEARD}`, MIC);
      say(t('lesson.change.goal', { n: GOAL }));
      const l = hear(c => {
        const now = S[v % S.length]; if (v >= GOAL || !sameSound(c, findChord(now))) return;
        recordDetection(now); world.cheer(); $$('.les-count i')[v++].classList.add('on');
        $$('.les-duo > div').forEach((d, i) => d.classList.toggle('on', i === v % S.length));
        if (v < GOAL) say(t('lesson.change.now', { c: nameChord(S[v % S.length]) })); else { l.stop(); ready(t('lesson.change.done', { n: GOAL })); }
      }, null, () => findChord(S[v % S.length]));
    }

    if (kind === 'race') {
      const S = what, GOAL = o, SECS = 30; let v = 0, on = false, raf = 0;
      frame(t('lesson.race.title', { a: nameChord(S[0]), b: nameChord(S[1]) }), [t('lesson.race.p1', { n: GOAL, s: SECS }), tip],
        `${duo(S)}<div class="les-race"><b>0</b><i><s></s></i><span>${SECS} s</span></div>${HEARD}`, go(t('lesson.race.go')) + skip);
      const l = hear(c => {
        if (!on || !sameSound(c, findChord(S[v % 2]))) return;
        recordDetection(S[v % 2]); v++; world.cheer(); $('.les-race b').textContent = v;
        $$('.les-duo > div').forEach((d, i) => d.classList.toggle('on', i === v % 2)); say(t('lesson.change.now', { c: nameChord(S[v % 2]) }));
      }, async () => {
        if (!await countIn(() => l.running)) return;
        const t0 = performance.now(); on = true; say(t('lesson.change.now', { c: nameChord(S[0]) }));
        const tick = () => {
          const left = SECS - (performance.now() - t0) / 1000; $('.les-race s').style.scale = `${Math.max(0, left / SECS)} 1`; $('.les-race span').textContent = `${Math.max(0, Math.ceil(left))} s`;
          if (left > 0) { raf = requestAnimationFrame(tick); return; }
          on = false; l.stop(); const best = state.course?.race?.[S.join()] || 0;
          if (v > best) { state.course = state.course || {}; (state.course.race = state.course.race || {})[S.join()] = v; }
          score[p] = [Math.min(v, GOAL), GOAL]; const txt = v >= GOAL ? tn('lesson.race.won', v) : tn('lesson.race.more', v, { goal: GOAL, pct: pct(v, GOAL) });
          if (v < GOAL / 2 && !isDone(id) && !(fails[p] > 2)) retry(txt); else ready(txt, true);
        }; tick();
      }, () => findChord(S[v % 2]));
      const stop = clean, begin = $('#mic').onclick; clean = () => { cancelAnimationFrame(raf); stop(); };
      const cue = byChords(() => $('#mic').click(), true); $('#mic').onclick = () => { cue?.leave(); begin(); };
    }

    if (kind === 'ear') {
      const S = what, GOAL = 5; let v = 0, bad = 0, now = '', busy = false, timer = 0;
      frame(t('lesson.ear.title'), [tip], `<button class="les-hear" id="demo" aria-label="${t('lesson.ear.play')}">${icon('parlante')}</button><div class="les-picks">${S.map(c => `<button data-c="${c}">${c}</button>`).join('')}</div>${count(GOAL)}${SAY}<a class="ear-more" id="more" hidden>${icon('parlante')}<span>${t('lesson.ear.practice')}</span></a>`,
        `<button class="go-btn" id="go">${icon('parlante')}${t('lesson.ear.go')}</button><button class="les-skip" id="next">${t('lesson.skip')}</button>`);
      // equivocarse no cuesta nada, pero al tercer error se ofrece el juego de oído con estos mismos acordes
      const pack = PACKS.reduce((a, p) => p.chords.filter(c => S.includes(c)).length > a.chords.filter(c => S.includes(c)).length ? p : a);
      $('#more').href = `#/juego/oido/${pack.id}`; $('#more').onclick = () => sessionStorage.setItem(PAUSED, JSON.stringify({ id, p }));
      let l = null, idle = 0, slip = 0, reps = 0, cue = null;
      const say5 = () => say(t(l?.running ? 'lesson.ear.orPlay' : 'lesson.ear.tap'));
      const sound = () => {
        const b = $('#demo'); b.classList.remove('ring'); void b.offsetWidth; b.classList.add('ring'); l?.mute(2500); toneClock(); playChord(findChord(now), { gap: .09 }); // cuerda por cuerda se distingue mejor
        clearTimeout(idle); if (l?.running && reps++ < 3) idle = setTimeout(() => { if (!busy && v < GOAL) sound(); }, 10000); // tienes las manos ocupadas: lo repite solo
      };
      const ask = () => { const old = now; do now = S[Math.floor(Math.random() * S.length)]; while (S.length > 2 && now === old); busy = false; reps = 0; $$('.les-picks button').forEach(b => b.className = ''); };
      const answer = (c, played) => {
        if (busy || v >= GOAL) return; const b = $$('.les-picks button').find(x => x.dataset.c === c); clearTimeout(timer); clearTimeout(idle);
        if (c !== now) {
          if (++bad === 3 && $('#more').hidden) { $('#more').hidden = false; enter([$('#more')], 1, 0); }
          b.className = 'no'; if (!played) { l?.mute(4000); toneClock(); playChord(findChord(c), { gap: .09 }); } timer = setTimeout(sound, 1500); return say(t('lesson.ear.no', { a: nameChord(c) }));
        }
        busy = true; b.className = 'yes'; $$('.les-count i')[v++].classList.add('on'); world.cheer();
        if (v === GOAL) { l?.stop(); score[p] = [GOAL, GOAL + bad]; return ready(t(bad < 3 ? 'lesson.ear.done' : 'lesson.ear.doneMore')); }
        say(t('lesson.ear.yes', { a: nameChord(now) })); timer = setTimeout(() => { ask(); sound(); }, played ? 1500 : 1100);
      };
      const listen = async () => {
        if (!ear.ok || l) return;
        const mine = createListener({ again: true, candidates: EAR, onChord: c => {
          const hit = S.find(x => sameSound(c, findChord(x))); if (!hit) return; clearTimeout(slip); // al entrar las cuerdas puede parecer otro
          if (hit === now) answer(hit, true); else slip = setTimeout(() => answer(hit, true), 400);
        } });
        l = mine; const old = clean; clean = () => { mine.stop(); old(); };
        try { await mine.start(); } catch { ear.ok = false; l = null; }
      };
      micChanged = async () => { if (!$('#go') && v < GOAL) { await listen(); say5(); } }; // lo encendió a mitad del ejercicio
      const begin = async () => {
        const btn = $('#go'); if (!btn) return; const row = btn.closest('.les-sig') || btn; cue?.leave(); row.remove();
        await listen(); if (!$('.les-hear')) return;
        say5(); sound();
      };
      ask(); say5(); clean = () => { clearTimeout(timer); clearTimeout(idle); clearTimeout(slip); };
      $('#demo').onclick = () => { if ($('#go')) return begin(); if (v < GOAL && !busy) { reps = 0; sound(); } };
      $$('.les-picks button').forEach(b => b.onclick = () => $('#go') ? begin() : answer(b.dataset.c));
      cue = byChords(begin, true); $('#go').onclick = begin;
    }

    // ---- ritmo: todo se programa con el reloj del audio para que no se atrase ----
    // bars = compases, each(b, s, at) toca la corchea s del compás b. Antes van «1, 2, 3», y el «¡ya!» cae en el
    // primer golpe (si count), igual en todos los compases.
    const run = ({ bars, n, bpm, six, swing, each, light, end, count = true }) => {
      const ctx = toneClock(), e = 60 / bpm / 2, beats = n === 8 ? 4 : six ? 2 : 3, per = n / beats, pre = 3 * per, t0 = ctx.currentTime + (count ? .25 + (pre - n) * e : .08 - n * e), lights = new Set();
      const at = k => t0 + (k + (swing && k % 2 ? .3 : 0)) * e; let k = count ? n - pre : n, over = false;
      const soon = (f, when) => { const x = setTimeout(() => { lights.delete(x); if (!over) f(); }, Math.max(0, (when - ctx.currentTime) * 1000)); lights.add(x); };
      const plan = () => {
        while (k <= n * (bars + 1) && at(k) < ctx.currentTime + .2) {
          if (k < n) { const c = 3 - (n - k) / per + 1, w = at(k); if ((n - k) % per === 0) { beatSound(c, w); soon(() => { showBeat(c); light(-1, 0); }, w); } k++; continue; }
          if (k === n && count) { const w = at(k); beatSound(0, w); soon(() => showBeat(0), w); }
          const s = k % n, b = Math.floor(k / n) - 1, w = at(k);
          if (b === bars) { soon(end, w); clearInterval(iv); k++; break; }
          each(b, s, w); soon(() => light(b, s), w);
          k++;
        }
      };
      const iv = setInterval(plan, 25); plan();
      return { stop() { over = true; hideBeat(); clearInterval(iv); lights.forEach(clearTimeout); }, when: (b, s) => at((b + 1) * n + s), now: () => ctx.currentTime };
    };
    // rasgueo apagado, solo ritmo: marca el patrón sin dar notas que el micrófono confunda con tus acordes
    const chuck = (k, at, vol = 1) => { if (k !== '-') [67, 60, 64, 69].forEach((m, j) => playTone(midiToFreq(m - 12), .05, .03 * vol * (k === 'U' ? .6 : 1), at + j * .008)); };
    const strumAt = (c, k, at, vol = 1) => {
      if (k === '-') return;
      const f = c.frets.map((x, i) => midiToFreq(STRINGS[i].midi + x));
      if (k === 'X') return f.forEach(x => playTone(x / 2, .05, .13, at));
      (k === 'D' ? f : f.slice(1).reverse()).forEach((x, j) => playTone(x, .9, (k === 'D' ? .17 : .11) * vol, at + j * .012));
    };
    const arrow = s => $$('.strum .st').forEach((x, i) => x.classList.toggle('now', i === s));

    if (kind === 'strum') {
      const pat = parseStrum(what), n = pat.length, hits = pat.flatMap((k, i) => k === '-' ? [] : [i]), ROUNDS = n === 8 ? 6 : 8, each = 1, bars = ROUNDS, opts = { n, bpm: o.bpm * (slowly.has(p) ? .75 : 1), // una vuelta = pasar una vez por todo el dibujo
        six: o.six, swing: o.swing };
      let band = null, raf = 0, open = false, live = true, demo = false, mine = false, tried = 0, turns = 0, cue = null;
      frame(own[0], [tip], `${strumHTML(what, true, o.six)}${DEMO}${count(ROUNDS)}${HEARD}`, go(t('lesson.strum.go')) + skip);
      const stop = () => { band?.stop(); band = null; cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } arrow(-1); if (demo) hush(); if (demo) cue?.hold(false); demo = false; demoing(false); turns++; label(); };
      // el botón nunca se bloquea: mientras es tu turno sirve para parar
      const label = on => { const b = $('#mic'); if (b) b.innerHTML = on ? icon('pausa') + t('lesson.play.stop') : icon('mic') + t(tried ? 'lesson.redo' : 'lesson.strum.go'); };
      clean = () => { live = false; stop(); };
      const showMe = bars => {
        stop(); mine = false; demo = true; demoing(true); cue?.hold(true);
        band = run({ ...opts, count: false, bars, each: (b, s, at) => strumAt(findChord('C'), pat[s], at), light: (b, s) => { say(''); arrow(s); }, end: stop });
      };
      $('#demo').onclick = () => { if (demo) { stop(); return say(''); } showMe(8); };
      const turn = async () => {
        if (mine) { mine = false; stop(); arm(); return say(''); }
        stop(); cue?.leave(); cue = null; mine = true; say(''); label(true); const my = turns; let mic = true; try { await startMic(); } catch { mic = false; }
        if (!live || my !== turns) { if (mic) stopMic(); return; } // te fuiste o paraste mientras el navegador pedía el permiso
        if (mic) ear.ok = open = true; const got = [], dots = $$('.les-count i'); dots.forEach(x => x.classList.remove('on'));
        // el rasgueo de guía sale bajito por el parlante: con los toques de la cuenta se mide cuánto de la app
        // entra al micrófono, y solo cuenta lo que suene más fuerte que eso
        let leak = 0; const watch = hitWatcher(v => { if (band && band.now() < band.when(0, 0) - .05) leak = Math.max(leak, v); return Math.max(.005, Math.min(.03, leak * 2)); });
        const loop = () => { raf = requestAnimationFrame(loop); const h = watch(); if (h) got.push(band ? band.now() - (performance.now() - h) / 1000 - .012 : 0); }; if (mic) loop();
        band = run({
          ...opts, bars, each: (b, s, at) => strumAt(findChord('C'), pat[s], at, .28), light: (b, s) => { say(b < 0 ? '' : t('lesson.round', { n: Math.floor(b / each) + 1, total: ROUNDS })); arrow(b < 0 ? -1 : s); if (b > 0 && !s && b % each === 0) dots[b / each - 1]?.classList.add('on'); }, end: () => {
            const due = Array.from({ length: bars }, (_, b) => hits.map(h => band.when(b, h))).flat(), half = 60 / opts.bpm / 4, r = mic ? timing(due, got, half) : null; tried++; mine = false; stop(); dots.forEach(x => x.classList.toggle('on', !!r));
            if (!r) { arm(); return mic ? say(t('lesson.strum.none')) : noMic(); }
            const txt = t('lesson.strum.score', { n: r.on, total: due.length, pct: pct(r.on, due.length) }); score[p] = [r.on, due.length];
            if (r.on >= due.length * .6 || tried > 3) return ready(txt, true); // al cuarto intento ya puedes seguir, para no quedarte sin salida con las manos en el ukulele
            arm();
            say(`${txt} ${t('lesson.strum.retry')}`); if (!isDone(id)) $('#next')?.remove();
            if (!$('#slow') && !slowly.has(p)) { $('.les-foot').insertAdjacentHTML('beforeend', `<button class="les-skip" id="slow">${t('lesson.play.slow')}</button>`); $('#slow').onclick = () => { slowly.add(p); step(p); }; }
          },
        });
      };
      const arm = () => { cue = byChords(turn, true); };
      $('#mic').onclick = turn; arm();
      // la primera vez suena solo, dos vueltas, para que se entienda qué hay que hacer
      if (!shownOnce.has(p)) {
        shownOnce.add(p); const at = turns, x = setTimeout(() => { const c = toneClock(); Promise.resolve(c.state === 'running' || c.resume()).then(() => { if (live && !band && !mine && turns === at) showMe(2); }, () => { }); }, 700), old = clean;
        clean = () => { clearTimeout(x); old(); };
      }
    }

    if (kind === 'tab') {
      const notes = notesOf(what), pitch = n => n.at.map(([s, f]) => STRINGS[s].midi + f), hold = o.chord, ROUNDS = 3; let i = 0, round = 0, raf = 0, open = false, live = true, timers = [], mute = 0;
      frame(own[0], [tip], `${tabHTML(notes, 8)}${hold ? `<div class="les-hold">${fingerDiagram(hold)}</div>` : ''}${DEMO}${count(ROUNDS)}${HEARD}`, go(t('lesson.tab.go')) + skip);
      // en un solo renglón si cabe con las notas de buen tamaño; si no, en renglones parejos
      const lay = () => { const fit = Math.max(notes.length > 16 ? 10 : 8, Math.floor(($('.les-show').clientWidth / (innerHeight < 600 ? .52 : .74) - 40) / 44)), per = Math.ceil(notes.length / Math.ceil(notes.length / fit)); $('.tabs').outerHTML = tabHTML(notes, per); $('.tabs').style.maxWidth = `${(40 + per * 44) * 1.15}px`; G = $$('.tabs [data-n]'); };
      let G = [], at = 0; lay(); const relay = () => { if (!$('.tabs')) return; lay(); mark(at); }; addEventListener('resize', relay);
      const mark = k => { at = k; G.forEach((g, j) => g.setAttribute('class', j < k ? 'did' : j === k ? 'now' : '')); };
      const quiet = () => { timers.forEach(clearTimeout); timers = []; demoing(false); };
      mark(0); say(t('lesson.tab.hint'));
      clean = () => { live = false; removeEventListener('resize', relay); quiet(); cancelAnimationFrame(raf); if (open) { open = false; stopMic(); } };
      $('#demo').onclick = () => {
        if (timers.length) { quiet(); hush(); app.until = mute = performance.now() + 350; return mark(i); }
        const ctx = toneClock(), u = o.u || .4; let at = .1; demoing(true);
        notes.forEach((n, j) => { const w = at; pitch(n).forEach(m => timers.push(setTimeout(() => playTone(midiToFreq(m), Math.max(.5, n.len * u * 1.1), .26, ctx.currentTime + .02), w * 1000))); timers.push(setTimeout(() => mark(j), w * 1000)); at += n.len * u; });
        app.until = mute = performance.now() + at * 1000 + 700; timers.push(setTimeout(() => { quiet(); mark(i); }, at * 1000 + 300));
      };
      const listen = async () => {
        try { await startMic(); } catch { ear.ok = false; return live && noMic(); }
        if (!live) return stopMic();
        ear.ok = open = true; $('#mic')?.remove(); say(t('lesson.tab.wait')); const heard = noteWatcher();
        const loop = () => {
          raf = requestAnimationFrame(loop); if (performance.now() < mute || !heard(pitch(notes[i]))) return;
          mark(++i); if (i % 4 === 0) world.cheer(); if (i === 1 && !round) say('');
          if (i < notes.length) return;
          $$('.les-count i')[round++].classList.add('on'); world.cheer();
          if (round < ROUNDS) { i = 0; say(t('lesson.round', { n: round + 1, total: ROUNDS })); return setTimeout(() => { if (live && i === 0) mark(0); }, 350); }
          cancelAnimationFrame(raf); open = false; stopMic(); ready(t('lesson.tab.done'), true);
        }; loop();
      };
      $('#mic').onclick = listen; if (ear.ok) listen();
    }

    if (kind === 'song') {
      const list = songsOf(isle);
      frame(t('lesson.song.title'), [tip], `<div class="les-songs" role="radiogroup" aria-label="${t('lesson.song.title')}">${list.map((q, i) => `<button role="radio" data-song="${q.id}" aria-checked="${q.id === tune.id}"><span><b>${esc(q.title)}</b>${q.artist ? `<small>${esc(q.artist)}</small>` : ''}</span>${i ? '' : `<em>${t('lesson.song.rec')}</em>`}<i>${[...new Set(barsOf(q.steps.at(-1)[1]).flat())].join(' ')}</i></button>`).join('')}</div>`,
        `<button class="go-btn" id="next">${t('lesson.song.go')}</button>`);
      byChords(next, true);
      $$('[data-song]').forEach(b => b.onclick = () => { choose(isle, b.dataset.song); setTune(); $$('[data-song]').forEach(o => o.setAttribute('aria-checked', o === b)); $('.les-steps').innerHTML = steps.map((_, i) => `<i class="${i <= p ? 'on' : ''}"></i>`).join(''); });
    }

    // Oír la canción antes de tocarla: quién la hizo, quién la canta y la grabación
    if (kind === 'listen') {
      const h = hearOf(tune), link = 'https://www.youtube.com/watch?v=' + h.ids[0]; let live = true, player = null, turn = 0, cue = null;
      frame(esc(tune.title), [t(`lesson.about.${h.key}`), t('lesson.hear.key')], `<div class="les-video"><div id="cancion"></div></div><p class="les-canta">${t('lesson.hear.by', { by: `<b>${esc(h.by)}</b>` })}</p>${SAY}`,
        `<button class="go-btn" id="next">${t('lesson.hear.go')}</button><button class="les-skip" id="otra">${t('lesson.song.other')}</button>`);
      cue = byChords(next, true); $('#otra').onclick = () => step(base.length - 1);
      // mientras suena, el micrófono no cuenta: oiría los acordes de la grabación
      const sounding = on => { app.until = on ? Infinity : 0; cue?.hold(on); };
      const old = clean; clean = () => { live = false; turn++; clearTimeout(wait); app.until = 0; try { player?.destroy(); } catch { } old(); };
      const failed = () => { if (!live) return; turn++; sounding(false); $('.les-video').innerHTML = `<a class="linkish" href="${link}" target="_blank" rel="noopener">${t('lesson.hear.open')}</a>`; };
      let wait = setTimeout(failed, 12000);
      const put = k => {
        if (!h.ids[k]) return failed();
        const my = ++turn; $('.les-video').innerHTML = '<div id="cancion"></div>';
        createPlayer($('#cancion'), h.ids[k], () => { if (live && my === turn) { sounding(false); put(k + 1); } }).then(v => {
          if (!live || my !== turn) { try { v.destroy(); } catch { } return; }
          clearTimeout(wait); player = v; v.addEventListener('onStateChange', e => { if (live && my === turn) sounding(e.data === 1 || e.data === 3); }); v.playVideo();
        });
      };
      put(0);
    }

    if (kind === 'play') {
      const bars = barsOf(what), pat = parseStrum(o.strum || ''), arp = o.arp && [...o.arp].map(Number), n = arp ? arp.length : pat.length, beats = n === 8 ? 4 : o.six ? 2 : 3, flat = bars.flat();
      let slow = slowly.has(p), band = null, cue = null, raf = 0, demo = false, live = true, turn = 0;
      const chordAt = (b, s) => bars[b][Math.floor(s * bars[b].length / n)], short = c => c.replace(' (alto)', '');
      frame(own ? own[0] : '', [tip], `<div class="les-bars ${bars.length > 8 ? 'many' : ''}">${bars.map(b => `<div class="${b.length > 1 ? 'two' : ''} ${b.some(c => c.length > 4) ? 'long' : ''}"><em>${b.map(c => `<b>${short(c)}</b>`).join('')}</em><span>${'<i></i>'.repeat(beats)}</span></div>`).join('')}</div>
        <div class="les-now"><div class="now-p">${arp ? tabHTML(arp.map(s => ({ at: [[s, 0]] })), n).replace(/<text x="\d+" y="\d+">0<\/text>/g, '') : strumHTML(o.strum, false, o.six)}</div></div>${SAY}`,
      `<button class="go-btn" id="go">${icon('play')}${t('lesson.play.go')}</button><div class="les-two">${DEMO}<button class="les-skip" id="slow" aria-pressed="${slow}">${t('lesson.play.slow')}</button><button class="les-skip" id="next">${t('lesson.next')}</button></div>`);
      const cel = $$('.les-bars > div'); let shown = '';
      // todos los acordes de la pieza, a la vista: el que toca va marcado y el que sigue, con su aviso
      const all = [...new Set(flat)]; $('.les-guide').insertAdjacentHTML('beforeend', `<div class="les-acordes n${all.length}">${all.map(c => `<div data-c="${c}"><b>${short(c)}</b>${fingerDiagram(c)}<small>${t('lesson.play.then')}</small></div>`).join('')}</div>`);
      // si todavía no te ha salido, «Seguir» no se ofrece mientras la app te está oyendo
      const mayGo = () => !ear.ok || isDone(id) || fails[p] > 2, exit = () => { const b = $('.les-two #next'); if (b) b.hidden = !mayGo(); }; exit();
      const now = (b, s) => {
        const c = chordAt(b, s), from = bars.slice(0, b).flat().length + Math.floor(s * bars[b].length / n), nx = flat.slice(from + 1).find(x => x !== c) || '', key = c + '>' + nx; if (key === shown) return; shown = key;
        $$('.les-acordes > div').forEach(d => { d.classList.toggle('on', d.dataset.c === c); d.classList.toggle('luego', d.dataset.c === nx); });
        if (arp) $$('.now-p text:not(.tab-s)').forEach(x => x.remove());
      };
      const hint = () => { $('#demo').hidden = !ear.ok; say(t(ear.ok ? 'lesson.play.you' : 'lesson.play.free')); };
      const halt = () => { band?.stop(); band = null; cancelAnimationFrame(raf); turn++; if (demo) { demo = false; hush(); demoing(false); cue?.hold(false); } };
      const idle = () => { halt(); $('#go').innerHTML = icon('play') + t('lesson.play.go'); cel.forEach(c => { c.classList.remove('on'); c.querySelectorAll('i').forEach(i => { i.className = ''; }); }); arrow(-1); $$('.now-p [data-n]').forEach(g => g.setAttribute('class', '')); hint(); now(0, 0); };
      now(0, 0); hint(); clean = () => { live = false; halt(); }; micChanged = () => { exit(); if (!band) hint(); };
      // Sin micrófono la app toca y tú la acompañas. Con micrófono lleva solo el pulso, porque su música se
      // metería en lo que oye: así cada cuadro se marca si de verdad sonó su acorde. Es una guía, nunca un
      // filtro: basta con que el acorde suene una vez dentro del cuadro, aunque llegues un poco tarde.
      const play = (loud, end, some = bars.length) => run({ count: !loud || !ear.ok,
        bars: some, n, bpm: o.bpm * (slow ? .7 : 1), six: o.six, swing: o.swing,
        each: (b, s, at) => {
          if (!loud) { if (arp) { if (s % (n / beats) === 0) playTone(s ? 900 : 1200, .05, s ? .07 : .11, at); } else chuck(pat[s], at, s ? 1 : 1.5); return; }
          const c = findChord(chordAt(b, s)); if (arp) playTone(midiToFreq(STRINGS[arp[s]].midi + c.frets[arp[s]]), 1.4, s ? .2 : .27, at); else strumAt(c, pat[s], at, s ? .85 : 1);
        },
        light: (b, s) => {
          say(''); if (b < 0) return;
          if (!s) { cel.forEach((x, i) => x.classList.toggle('on', i === b)); if (cel[b].offsetTop + cel[b].offsetHeight > innerHeight) cel[b].scrollIntoView({ block: 'nearest' }); }
          if (s % (n / beats) === 0) cel[b].querySelectorAll('i')[s / (n / beats)]?.classList.add('on');
          now(b, s); if (arp) $$('.now-p [data-n]').forEach((g, i) => g.setAttribute('class', i === s ? 'now' : '')); else arrow(s);
        }, end,
      });
      const judge = () => {
        const parts = bars.flatMap((b, i) => b.map((c, j) => ({ b: i, name: c, chord: findChord(c), from: band.when(i, j * n / b.length), to: band.when(i, (j + 1) * n / b.length), seen: 0, hits: 0, strings: new Set() }))), hit = hitWatcher(v => { if (band && band.now() < band.when(0, 0) - .05) leak = Math.max(leak, v); return Math.max(.005, Math.min(.03, leak * 2)); }); let last = 0, all = 0, leak = 0;
        // cada punto de un cuadro es un tiempo: verde si ahí sonó tu rasgueo, rojo si no
        const step8 = 60 / (o.bpm * (slow ? .7 : 1)) / 2, near = Math.min(.17, step8 * .62), got = [], dots = arp ? [] : bars.flatMap((_, b) => Array.from({ length: beats }, (_, k) => { const per = n / beats, due = pat.slice(k * per, k * per + per).flatMap((x, j) => x === '-' ? [] : [band.when(b, k * per + j)]); return { el: cel[b].querySelectorAll('i')[k], due }; })).filter(d => d.due.length);
        const mark = (d, at) => { if (d.done || at < d.due.at(-1) + near + .12) return; d.hit = d.due.filter(w => got.some(g => Math.abs(g - w - .03) < near)).length; d.done = true; d.el.classList.add(d.hit * 2 >= d.due.length ? 'si' : 'no'); }; // leak: cuánto de la app entra al micrófono
        const loop = () => {
          raf = requestAnimationFrame(loop); if (!band) return; const at = band.now(), ms = performance.now();
          const h0 = hit(); if (h0 && at > band.when(0, 0) - .2) got.push(at - (ms - h0) / 1000 - .012); dots.forEach(d => mark(d, at));
          if (h0 && at > band.when(0, 0) - .15) all++, parts.forEach(q => { if (at > q.from - .15 && at < q.to + .1) q.hits++; });
          if (ms - last < 30) return; last = ms;
          for (const q of parts) if (!q.ok && at > q.from + .05 && at < q.to + .25) {
            const h = hearsChord(q.chord); if (h?.ok) q.seen++; if (arp) h?.strings?.forEach((x, i) => { if (!x.bad) q.strings.add(i); });
            q.ok = arp ? q.strings.size > 2 : q.seen > 2 && q.hits > 0;
            if (q.ok && parts.every(x => x.b !== q.b || x.ok)) { cel[q.b].classList.add('oido'); recordDetection(q.name); }
          }
        }; loop();
        return () => {
          const good = bars.filter((_, i) => parts.every(q => q.b !== i || q.ok)).length, lost = {}; parts.forEach(q => { if (!q.ok) lost[q.name] = (lost[q.name] || 0) + 1; });
          const worst = Object.keys(lost).sort((x, y) => lost[y] - lost[x])[0];
          dots.forEach(d => mark(d, 1e9)); const due = dots.reduce((a, d) => a + d.due.length, 0), on = dots.reduce((a, d) => a + d.hit, 0);
          // la nota: los acordes pesan más que el rasgueo, porque el micrófono los oye mejor
          const chordPart = good / bars.length, total = Math.round(100 * (due ? chordPart * .65 + on / due * .35 : chordPart)); score[p] = [total, 100];
          const txt = !good ? t(all > bars.length ? 'lesson.play.other' : 'lesson.play.none') : `${good === bars.length ? t('lesson.play.all', { n: good }) : t('lesson.play.heard', { n: good, total: bars.length, c: nameChord(worst) })} ${due ? t('lesson.play.strums', { n: on, total: due }) + ' ' : ''}${t('lesson.play.total', { pct: total })}`;
          return { txt, total };
        };
      };
      $('#slow').onclick = e => { slow = !slow; slow ? slowly.add(p) : slowly.delete(p); e.currentTarget.setAttribute('aria-pressed', slow); if (band) { const was = demo; idle(); if (!was) arm(); } };
      const arm = () => { cue = byChords(() => $('#go').click(), true); };
      $('#demo').onclick = () => { if (demo) return idle(); if (band) { idle(); arm(); } demo = true; demoing(true); cue?.hold(true); band = play(true, idle); };
      $('#go').onclick = async () => {
        if (band && !demo) { idle(); return arm(); }
        if (demo) idle(); cue?.leave(); cue = null; cel.forEach(c => { c.classList.remove('oido'); c.querySelectorAll('i').forEach(i => { i.className = ''; }); }); $('.les-bars').classList.toggle('oyendo', ear.ok); const my = ++turn;
        let mic = ear.ok; if (mic) try { await startMic(); } catch { mic = false; }
        if (mic) { const old = clean; let off = false; const free = () => { if (!off) { off = true; stopMic(); } }; clean = () => { free(); old(); }; if (!live || my !== turn) return free(); }
        $('#go').innerHTML = icon('pausa') + t('lesson.play.stop'); let sum = null;
        band = play(!mic, () => { const r = sum ? sum() : null; halt(); arrow(-1); cel.forEach(x => x.classList.remove('on'));
          if (!r) return ready(tn('lesson.play.done', bars.length), true);
          if (r.total < 50 && !isDone(id) && !(fails[p] > 2)) return retry(r.txt, !slow); // muy mal: otra vez
          ready(r.txt, true); if (r.total < 75 && !slow) { $('.les-foot').insertAdjacentHTML('beforeend', `<button class="les-skip" id="slower">${t('lesson.redoSlow')}</button>`); $('#slower').onclick = () => { slowly.add(p); step(p); }; } });
        if (mic) sum = judge();
      };
      arm();
      // la primera vez suena sola, los primeros cuatro cuadros, para que se entienda qué hay que hacer
      if (!shownOnce.has(p)) {
        shownOnce.add(p); const at = turn, x = setTimeout(() => { const c = toneClock(); Promise.resolve(c.state === 'running' || c.resume()).then(() => { if (live && !band && turn === at) { demo = true; demoing(true); cue?.hold(true); band = play(true, idle, Math.min(4, bars.length)); } }, () => { }); }, 900), old = clean;
        clean = () => { clearTimeout(x); old(); };
      }
    }

    if (kind === 'end') {
      const before = knownChords(), first = !isDone(id); finishLesson(id); if (getSound() !== 'nada') playFanfare(); petals(); world.cheer(true);
      const mine = newChords(id), known = knownChords(), fits = (s, set) => { const c = songChords(s); return c.length && c.every(x => set.has(x.name || x)); };
      const song = first && mine.length ? state.songs.find(s => fits(s, known) && !fits(s, before)) : null, last = id[2] === '6';
      const strum = steps.findLast(s => s[0] === 'strum'), tab = steps.findLast(s => s[0] === 'tab');
      const secs = Math.round(spent() / 1000), rated = Object.values(score), good = rated.length ? Math.round(rated.reduce((a, [x, y]) => a + x / y, 0) / rated.length * 100) : null;
      const sum = `<dl class="les-resumen"><div><dt>${t('lesson.end.time')}</dt><dd>${secs < 60 ? t('lesson.end.secs', { s: secs }) : t('lesson.end.mins', { m: Math.floor(secs / 60), s: secs % 60 })}</dd></div>${good == null ? '' : `<div><dt>${t('lesson.end.good')}</dt><dd>${good} %</dd></div>`}</dl>`;
      frame(last ? t('lesson.end.isle') : t('lesson.end.title'), [tune ? t('lesson.song.learned', { title: `<b>${esc(tune.title)}</b>` }) : '', words.e, song ? t('lesson.end.song', { id: song.id, title: esc(song.title) }) : ''],
        sum + (mine.length ? `<div class="les-duo all n${mine.length}">${mine.map(n => `<div class="on"><b>${n.replace(' (alto)', '')}</b>${fingerDiagram(n)}</div>`).join('')}</div>`
          : strum ? strumHTML(strum[1], true, strum[2].six) : tab ? tabHTML(notesOf(tab[1]).slice(0, 8)) : ''),
        `<a class="go-btn" href="#/inicio">${t('lesson.end.map')}</a>${tune?.verified ? `<button class="les-skip" id="lyrics">${t('lesson.song.open')}</button>` : ''}<button class="les-skip" id="more">${t(tune ? 'lesson.song.other' : 'lesson.end.more')}</button>`);
      if ($('#lyrics')) $('#lyrics').onclick = async () => { try { location.hash = '#/cancion/' + await openVerified(tune.verified); } catch { toast(t('ready.offline')); } };
      $('#more').onclick = () => step(tune ? base.length - 1 : N - 1); byChords(() => { location.hash = '#/inicio'; });
    }
  }
  let from = 0; try { const x = JSON.parse(sessionStorage.getItem(PAUSED)); if (x?.id === id && x.p < N) from = x.p; sessionStorage.removeItem(PAUSED); } catch { }
  step(from);
  return () => { clean(); closeMic(); document.removeEventListener('visibilitychange', hid); };
}

// ¿Cuántos golpes cayeron a tiempo? Primero se quita el atraso parejo (el parlante, el micrófono y tu
// reacción), porque lo que se mide es que el ritmo sea regular; después cada golpe tiene su margen.
export function timing(due, got, half) {
  const near = due.map(d => got.reduce((a, g) => Math.abs(g - d) < Math.abs(a) ? g - d : a, 9)).filter(x => Math.abs(x) < Math.max(.22, half)).sort((a, b) => a - b);
  if (near.length < 3) return null;
  const lag = Math.max(-.12, Math.min(.2, near[near.length >> 1])), win = Math.min(.095, half * .6), used = new Set(); let on = 0;
  for (const d of due) { const j = got.findIndex((g, i) => !used.has(i) && Math.abs(g - lag - d) < win); if (j >= 0) { used.add(j); on++; } }
  return { on, lag };
}
