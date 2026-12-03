(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement, body = document.body;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const desktop = () => innerWidth >= 1024;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
gsap.registerPlugin(ScrollTrigger);

/* ------------------------------------------------------------ content */
const D = window.AAL;
const STUDIO = new URLSearchParams(location.search).get('team') !== 'news';   // the team after Stewart & Partners' studio page (default since 1 Dec); the earlier News-style team stays behind ?team=news
if (STUDIO) studioTeam(); else for (const key of ['exec', 'board']) {
  $(`.news__list[data-group="${key}"]`).innerHTML = D.people[key].map(p => `
    <a class="news__item" href="${p.url}" target="_blank" rel="noopener">
      <img class="news__img" src="assets/people-cut/${p.img.replace(/\.jpg$/, '.png')}?v=5" alt="${esc(p.name)}" loading="lazy">
      <span class="news__head">${esc(p.name)}</span>
      <span class="news__date">${esc(p.role)}</span>
    </a>`).join('');
}
$('#acc').innerHTML = D.roadmap.map((m, i) => `
  <li class="acc__item">
    <button class="acc__head" type="button" aria-expanded="false" aria-controls="acc-${i}">
      <h3 class="acc__title h4"><small>${esc(m.year)}</small>${esc(m.title)}</h3>
      <svg class="acc__plus" viewBox="0 0 36 36" aria-hidden="true"><rect x="8" y="17.5" width="20" height="1"/><rect class="v" x="17.5" y="8" width="1" height="20"/></svg>
    </button>
    <div class="acc__body" id="acc-${i}"><div class="acc__content">
      <div class="acc__desc p1"><p>${esc(m.lead)}</p><p>${esc(m.text)}</p></div>
      <div class="acc__scope"><span class="c2-sb">In short</span><ul>${m.scope.map(s => `<li class="c2-r"><span>${esc(s)}</span></li>`).join('')}</ul></div>
    </div></div>
  </li>`).join('');

/* the statement, word by word, so it can light up as it is read */
const intro = $('#intro-text');
intro.innerHTML = intro.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span>`).join(' ');
/* letters of every swap label */
$$('.swap b').forEach(b => { b.innerHTML = [...b.textContent].map((c, i) => `<span class="ch" style="--i:${i}">${esc(c)}</span>`).join(''); });

/* ------------------------------------------------------------ smooth scroll
   Lenis eases the wheel by moving the page from a script, once per frame. That is only smooth while the browser calls
   scripts at the screen's full rate. Safari in Low Power Mode (iPhone and Mac) calls them 30 times a second, so the
   whole page then moved at half rate and felt heavy, while Safari's own scrolling stays at full rate. So the frames
   are timed all the while, and as soon as they come at half rate (or slower) Lenis is switched off for good and the
   browser scrolls by itself. Everything below goes through hold / scrollTo / onScroll, which work either way.
   The page's weight under a wheel or a trackpad is two numbers: PULL, how quickly the page follows (Lenis's own is 0.1;
   less is heavier), and REACH, how far a turn of the wheel carries it (1 is the device's own distance). The wheel-mouse
   glide further down uses the same two, so the page weighs the same either way. */
const PULL = .055, REACH = .75;
const lenis = new Lenis({ lerp: PULL, wheelMultiplier: REACH });
let smooth = true;                                   // false once the browser scrolls by itself
// Where the stylesheet turns the diagonals itself (styles.css, "The diagonal where…": the same four conditions) the
// script leaves them alone: it only remembers how far each has turned, and writes that down when the turn is its own
// again (under Lenis; and at rest under a wheel mouse, whose slides turn them meanwhile: glide.ride). Not a single
// style is then set while a finger scrolls.
const TURNS = !!(window.CSS && CSS.supports && CSS.supports('(animation-timeline:scroll()) and (view-timeline-inset:0px 100%) and (top:round(down,1cqh,1px)) and (color:color-mix(in srgb,red 20%,transparent))'));
// The first screen's turn has a stretch of the scroll of its own, longer than the way its two sentences have to rise, so
// they rise more slowly than the page (html.is-geared; hero below). Under a finger that is the only weight there is: a
// finger moves the page by its own distance, and nothing can make that heavier without taking the scrolling away from
// the browser (which is what trembled). Only where the browser can tie an animation to the scroll position: elsewhere
// a script would have to move the sentences while the browser scrolls, and they stay as they were, part of the page.
const finger = matchMedia('(hover: none) and (pointer: coarse)').matches;   // a phone or a tablet
const GEARED = TURNS;
if (GEARED) root.classList.add('is-geared');
const ownTurn = () => TURNS && !smooth && root.classList.contains('is-entered') && !root.classList.contains('is-wheel');
const turnFns = [];
const TURN = deg => ({ transform: `rotate(${deg}deg)` });   // a keyframe of a diagonal's turn
const scrollFns = [];
const onScroll = fn => { scrollFns.push(fn); lenis.on('scroll', fn); };
const lenisRaf = t => lenis.raf(t * 1000);
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add(lenisRaf);
gsap.ticker.lagSmoothing(0);
const hold = on => { root.classList.toggle('is-held', on); if (smooth) { if (on) lenis.stop(); else lenis.start(); } };   // no scrolling while an opening plays
const scrollTo = to => {
  if (smooth) { lenis.scrollTo(to, { duration: 1.4 }); return; }
  glide.finish();
  window.scrollTo({ top: typeof to === 'number' ? to : to.getBoundingClientRect().top + scrollY, behavior: reduced ? 'auto' : 'smooth' });
};
function goNative(pace) {
  if (!smooth) return;
  smooth = false; gsap.ticker.remove(lenisRaf); lenis.destroy();
  scrollFns.forEach(fn => addEventListener('scroll', fn, { passive: true }));
  root.classList.add('is-native');
  glide.watch(pace);
}
{ // the pace of the frames: the middle one of every 20 gaps; a hidden page (no frames, or one a second) is not counted
  // Phones and tablets go the same way after the first 20 frames, whatever their pace: a finger scrolls the page natively
  // anyway (Lenis only eases a wheel), at up to 120 pictures a second, and a script is called 60 times a second at most.
  // So there, what follows the scroll is left to the browser from the start (styles.css, "The diagonal where…").
  let last = 0; const gaps = [];
  const beat = t => {
    if (!smooth) return;
    const gap = t - last; last = t;
    if (gap > 0 && gap < 250 && document.visibilityState === 'visible') gaps.push(gap);
    if (gaps.length >= 20) { const mid = gaps.sort((a, b) => a - b)[10]; gaps.length = 0; if (mid > 25 || finger) { goNative(mid); return; } }
    requestAnimationFrame(beat);
  };
  requestAnimationFrame(beat);
}
/* ------------------------------------------------------------ a wheel mouse, once the browser scrolls by itself
   A trackpad or a Magic Mouse scrolls evenly on its own. A wheel mouse sends one jump per notch and Safari shows each
   jump as it comes, so the page moves in steps. Lenis used to hide that, but from a script (see above). Here the
   browser hides it itself, so Safari draws it at the screen's full rate in Low Power Mode too (filmed there, Dec 2026;
   .claude/preview/viewer/lab-wheel.html is the test bench and also holds what failed: Safari's own smooth scrolling
   lasts 0.2 s at most and pulses, slides the browser adds up run at half rate, a slide that is replaced stalls for
   two frames):
   - the page jumps at once, as it would by itself, and in the same picture is shifted back by the same distance with
     plain styles: .page by a transform, and every sticky box through its own top (or bottom), so the browser keeps
     that box where it stood;
   - slides run by the browser then pay the shift back: one on <main> for all that travels with the page, and one on
     each sticky box for the way it has to go meanwhile (none while it travels with the page, the page's own way back
     while it is pinned);
   - a running slide is never interrupted: the next one is handed over with a start a few frames ahead and begins
     exactly where the running one will be at that moment;
   - where the page looks to be follows the real scroll position the way Lenis's easing does, each notch blended in
     over a tenth of a second, so that a slide picked up a frame late makes no step.
   Everything that reads the scroll position (ScrollTrigger, the menu) asks look(), which is that place.
   Where the box that lets go of its pinned place does so between two sixtieths of a second, it is up to a quarter of
   that frame's way off for that one frame (2px at a fast spin): not seen.
   ?glide in the address switches all of this on in any browser, for testing. */
const glide = (() => {
  const EASE = 63 * PULL, N = Math.round(8.2 / EASE * 60), DUR = N / 60 * 1000, RAMP = 100;   // Lenis's pull (6.3 a second at its own lerp of 0.1); a slide's length in sixtieths of a second and in ms, long enough for the pull to arrive (78 and 1300 at 0.1); the blending-in of a notch
  const page = $('#top'), main = $('.main'), boxMain = { el: main, chain: [] };
  let lead = 66, on = false, any = false, going = false, U0 = 0, T = 0, end = 0, pend = 0, asked = false, segs = [], ramps = [], sticks = null;
  const riders = [];   // boxes that have a place or an angle of their own for every place of the page (ride below): the first screen's sentences, the two diagonals
  const docTop = el => el.getBoundingClientRect().top + scrollY;
  // every sticky box and the two places it can be held between: asked of the browser, with a top (or bottom) far out either way
  const measure = () => {
    sticks = $$('*', page).filter(el => { const cs = getComputedStyle(el); return cs.position === 'sticky' && (cs.top !== 'auto' || cs.bottom !== 'auto'); }).map(el => {
      const cs = getComputedStyle(el), side = cs.top !== 'auto' ? 'top' : 'bottom', inset = parseFloat(cs[side]) || 0;
      el.style[side] = '-1000000px'; const a = docTop(el); el.style[side] = '1000000px'; const b = docTop(el); el.style[side] = '';
      return { el, side, inset, lo: Math.min(a, b), hi: Math.max(a, b), h: el.offsetHeight, out: !main.contains(el), chain: [] };
    });
  };
  const at = (o, y) => Math.max(o.lo, Math.min(o.hi, o.side === 'top' ? y + o.inset : y + innerHeight - o.inset - o.h));   // where a sticky box stands when the page is at y
  const blend = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
  const aim = t => { let a = T; for (const r of ramps) a -= r.m * (1 - blend((t - r.at) / RAMP)); return a; };
  const where = t => {   // the place the page looks to be at, at a time on the document's clock
    for (let i = segs.length - 1; i >= 0; i--) {
      const g = segs[i]; if (t < g.at && i) continue;
      const x = Math.max(0, Math.min(N, (t - g.at) / DUR * N)), j = Math.min(N - 1, x | 0);
      return g.ys[j] + (g.ys[j + 1] - g.ys[j]) * (x - j);
    }
    return T;
  };
  const slide = (o, ys, begin, now) => {
    const a = o.el.animate(ys.map(o.frame || (y => ({ translate: `0px ${y.toFixed(2)}px` }))), Object.assign({ duration: DUR, easing: 'linear', fill: 'forwards' }, o.pseudo && { pseudoElement: o.pseudo }));
    a.startTime = begin; o.chain.push(a);
    while (o.chain.length > 2 && now > o.chain[1].startTime + 200) o.chain.shift().cancel();   // slides long since taken over
  };
  const tell = () => { ScrollTrigger.update(); scrollFns.forEach(fn => fn()); };
  const finish = quiet => {   // straight to rest: every shift and slide off
    if (!going) return;
    going = false; pend = 0;
    for (const o of [boxMain, ...sticks, ...riders]) o.chain.splice(0).forEach(a => a.cancel());
    for (const o of sticks) o.el.style[o.side] = '';
    page.style.transform = ''; segs = []; ramps = [];
    if (!quiet) tell();
    turnFns.forEach(fn => fn());   // what the slides turned and lifted is plain style again
  };
  const loop = () => {
    if (!going) return;
    const g = segs[segs.length - 1];
    if (!asked && document.timeline.currentTime > g.at + DUR + 50) { finish(); return; }
    tell(); requestAnimationFrame(loop);
  };
  const apply = () => {   // on a frame: the notches that came since the last one
    asked = false;
    if (!going) end = root.scrollHeight - innerHeight;   // taken at rest: the shift below makes the page longer while it lasts
    const now = document.timeline.currentTime, to = Math.max(0, Math.min(end, scrollY + pend)); pend = 0;
    if (Math.abs(to - scrollY) < .5) return;   // nowhere to go (the page's top or end): the slides under way run out
    if (!going) {
      if (!sticks) measure();
      going = true; U0 = T = scrollY; segs = []; ramps = []; requestAnimationFrame(loop);
    }
    const begin = now + lead, y0 = segs.length ? where(begin) : T;
    window.scrollTo({ top: to, behavior: 'instant' });
    const m = scrollY - T; T = scrollY;
    ramps = ramps.filter(r => begin < r.at + RAMP); if (m) ramps.push({ at: begin, m });
    const ys = [y0], dt = DUR / N, f = 1 - Math.exp(-EASE * dt / 1000);
    for (let i = 0; i < N; i++) ys.push(ys[i] + (aim(begin + (i + .5) * dt) - ys[i]) * f);
    ys[N] = T; segs.push({ at: begin, ys }); if (segs.length > 8) segs.shift();
    const d = T - U0;
    page.style.transform = d ? `translateY(${d}px)` : '';
    slide(boxMain, ys.map(y => U0 - y), begin, now);
    for (const o of sticks) {
      o.el.style[o.side] = (o.side === 'top' ? o.inset - d : o.inset + d) + 'px';
      const p0 = at(o, U0), way = ys.map(y => at(o, y) - p0 + (o.out ? U0 - y : 0));
      if (o.chain.length || way.some(y => Math.abs(y) > .01)) slide(o, way, begin, now);
    }
    for (const o of riders) { const way = ys.map(o.at); if (o.chain.length || way.some(y => y !== way[0])) slide(o, way, begin, now); }
  };
  // Whose wheel is it? The page takes the wheel unless it is plainly a trackpad or a Magic Mouse, which scroll evenly
  // by themselves and are best left to the browser. Those send whole pixels (or halves and quarters) of every size.
  // A wheel mouse on a Mac is counted in lines, tenths of a line and more as it is spun faster, 40px to the line, and
  // arrives as uneven fractions of a pixel (4.0002, 12.0007). So: an uneven fraction says wheel mouse; a whole, half
  // or quarter number that is no multiple of 4 says trackpad; a multiple of 4 says nothing and leaves it as it was.
  // Before anything is known it counts as a wheel mouse: a mouse that is not recognised would scroll in steps, while
  // a trackpad that is taken for a moment only loses its first touch.
  let pad = false, seen = false, taking = null;
  const judge = e => {
    const d = Math.abs(e.deltaY);
    if (any || e.deltaMode !== 0 || !d) return;
    if ((d * 4) % 1) pad = false; else if (d % 4) pad = true;
  };
  // The two boxes keep their own layers while the page takes the wheel. A layer is a group of its own for the
  // difference blending of the header and the grid lines, so <main> gets the page's ground to blend with. Only in the
  // wide layout: a shifted .page would carry the phone menu, which is fixed to the screen, along with it.
  const layers = () => {
    const wide = desktop() && seen && !pad;
    root.classList.toggle('is-wheel', wide);   // the stylesheet then leaves the diagonal's turn to the slides below (ride) and, at rest, the script (styles.css, "The diagonal where…")
    turnFns.forEach(fn => fn());
    page.style.willChange = wide ? 'transform' : ''; main.style.willChange = wide ? 'translate' : '';
    main.style.background = wide ? getComputedStyle(root).backgroundColor : '';
  };
  // one wheel listener at a time: the one that takes the wheel (the browser then waits for it at every notch), or one
  // that only looks on, so that a trackpad keeps the browser's own scrolling untouched
  const listen = () => {
    const take = on && desktop() && !pad;
    if (take === taking) return; taking = take;
    removeEventListener('wheel', take ? spot : wheel);
    addEventListener('wheel', take ? wheel : spot, { passive: !take });
  };
  const wheel = e => {
    if (e.ctrlKey || !e.cancelable) return;
    judge(e);
    if (pad) { finish(); layers(); listen(); return; }
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || root.classList.contains('is-held')) return;
    e.preventDefault();
    if (!seen) { seen = true; layers(); }
    pend += e.deltaY * REACH * (e.deltaMode === 1 ? 100 / 6 : e.deltaMode === 2 ? innerHeight : 1);   // lines and pages as Lenis counts them
    if (!asked) { asked = true; requestAnimationFrame(apply); }
  };
  const spot = e => { judge(e); if (!pad) { listen(); layers(); } };
  ScrollTrigger.addEventListener('refreshInit', () => { finish(true); sticks = null; });
  return {
    finish,
    look: () => going ? where(document.timeline.currentTime) : scrollY,
    watch(pace) {
      if (reduced || on) return; on = true;
      lead = Math.max(66, Math.round((pace || 33) * 2));
      addEventListener('scroll', () => { if (going && Math.abs(scrollY - T) > 1) finish(); }, { passive: true });   // scrolled some other way (keys, a trackpad, the scroll bar)
      document.addEventListener('visibilitychange', () => finish());
      ScrollTrigger.addEventListener('refresh', () => { layers(); listen(); if (!going && seen && !pad) measure(); });
      listen();
    },
    force() { any = true; pad = false; listen(); },
    busy: () => going,
    // at(y): the box's shift (its translate, px) when the page looks to be at y; or, with how.frame, any number that
    // how.frame turns into a keyframe (an angle); how.pseudo: the box is that pseudo-element of el
    ride(el, at, how) { riders.push(Object.assign({ el, at, chain: [] }, how)); }
  };
})();
const look = glide.look;
ScrollTrigger.scrollerProxy(window, { scrollTop(y) { if (arguments.length) { glide.finish(true); window.scrollTo(0, y); } return look(); } });
{ const test = new URLSearchParams(location.search).get('glide'); if (test != null) { goNative(33); if (test !== 'watch') glide.force(); } }   // ?glide=watch: only as in Low Power Mode, the wheel still judged

document.addEventListener('click', e => {   // one handler for every in-page link, also those the footers build later
  const a = e.target.closest('a[href^="#"]'); if (!a) return;
  const id = a.getAttribute('href'); if (id.length < 2) { e.preventDefault(); return; }
  const el = $(id); if (!el) return;
  e.preventDefault(); $('#mmenu').classList.remove('is-open');
  const mb = $('.head__menu'); mb.textContent = 'Menu'; mb.setAttribute('aria-expanded', 'false');   // the phone menu shuts on a choice, so its button says Menu again
  // the card footer is pinned behind Team, so Contact is the page's end rather than the footer's own place
  scrollTo(id === '#top' ? 0 : id === '#contact' && CFOOT ? document.documentElement.scrollHeight : el);
});

/* ------------------------------------------------------------ opening screen */
const POP = new URLSearchParams(location.search).get('intro') === 'pop';   // the Liminal-style opening, set aside (1 Dec): only behind ?intro=pop; the slide up is the default
if (POP && !reduced) body.classList.add('is-popping');   // from the start, so the header's line is hidden, not drawn out
let settled = false, lastMove = 0;   // settled: the opening has gone and the first screen has come in; lastMove: when the page last scrolled
onScroll(() => { lastMove = performance.now(); });
/* Motion the browser runs by itself. A script can move things only as often as the browser calls it, and Safari in Low
   Power Mode calls it 30 times a second. A movement or a fade handed to the browser as a finished animation is drawn at
   the screen's full rate there too (filmed in Safari 26 on a Mac in Low Power Mode, Dec 2026: transform and opacity
   yes; clip-path, masks, custom properties and the linear() easing no). So the opening and the first screen's entrance
   are written out for the browser: every move as one keyframe per sixtieth of a second read off GSAP's own easing
   curve, so it is the motion GSAP would have drawn. They also keep running while a script holds the page busy.
   bake(element, seconds, GSAP ease, start in seconds, what a keyframe looks like at eased progress p)
   Times are whole milliseconds, and the last keyframe is kept (.last) so the caller can leave it on the element as plain
   style: asked for the end state of an animation whose start is not a round number (commitStyles), Chrome hands back
   its first keyframe. */
const r3 = v => +v.toFixed(3);
const bake = (el, dur, ease, at, frame, opts) => {
  const e = gsap.parseEase(ease), n = Math.max(2, Math.round(dur * 60)), K = [];
  for (let k = 0; k <= n; k++) K.push(frame(e(k / n)));
  const a = el.animate(K, Object.assign({ duration: Math.round(dur * 1000), delay: Math.round(at * 1000), fill: 'both', easing: 'linear' }, opts));
  a.el = el; a.last = K[n];
  return a;
};
/* A move that is to run while the page's script is busy must be the browser's own from the opening's first instant.
   Safari's engine hands an animation over to be run without the page only once its delay has passed, and the hand-over
   is the script's thread's work: a move due to start while the script was held (the Projects film is built inside the
   opening) stood still until the script was free again and then jumped (filmed in the iPhone simulator, Dec 2026, the
   script held for 2.5 s; moves already running carried on). chain() therefore writes all the moves of one element as ONE
   animation without a delay: it stands on its first picture until its turn, and a later move takes over when it starts.
   chain(element, [seconds, GSAP ease, start in seconds, keyframe at eased progress p], [the next move], …) */
const chain = (el, ...moves) => {
  const end = Math.max(...moves.map(m => m[2] + m[0])), K = [];
  moves.forEach(([dur, ease, at, frame], i) => {
    const e = gsap.parseEase(ease), n = Math.max(2, Math.round(dur * 60)), next = i + 1 < moves.length ? moves[i + 1][2] : Infinity;
    if (!i && at > 0) K.push(Object.assign(frame(e(0)), { offset: 0 }));
    for (let k = 0; k <= n; k++) { const t = at + dur * k / n; if (t > next - 1e-4) break; K.push(Object.assign(frame(e(k / n)), { offset: Math.min(1, t / end) })); }
  });
  K[K.length - 1].offset = 1;   // exactly: a last keyframe short of the end would let the browser add one of its own, from the element's plain style
  return el.animate(K, { duration: Math.round(end * 1000), fill: 'both', easing: 'linear' });
};
function enter() {
  body.classList.remove('is-loading'); hold(false); ScrollTrigger.refresh();
  // Only now is the page longer than the screen, so only now has an animation tied to the scroll position anything
  // to follow. The stylesheet's turning diagonals therefore start here (html.is-entered): one that is made while the
  // opening still keeps the page one screen tall stays at its first angle in Safari for good.
  requestAnimationFrame(() => requestAnimationFrame(() => { root.classList.add('is-entered'); turnFns.forEach(fn => fn()); }));
  const d = POP && !reduced ? popWord(gsap.timeline()) : 0;
  const keep = [], lines = [];
  const T = (sel, dur, ease, at, frame, each = 0) => $$(sel).forEach((el, i) => keep.push(bake(el, dur, ease, d + at + i * each, frame)));
  if (!d) T('.hero__logo svg', 1.2, 'expo.out', 0, p => ({ transform: `translateY(${r3(105 * (1 - p))}%)` }));
  // the thin lines are drawn from the top: the two uprights grow; the diagonal's sheet slides down while its picture
  // slides up inside it by as much, so the picture stands still and is uncovered (the veil carries the same three lines)
  $$('.hero__grid').forEach(g => $$('i', g).forEach((el, i) => {
    const at = d + .1 + i * .12;
    if (i < 2) { lines.push(bake(el, 1.4, 'power3.out', at, p => ({ transform: `scaleY(${r3(p)})` }))); return; }
    lines.push(bake(el, 1.4, 'power3.out', at, p => ({ transform: `translateY(${r3(-100 * (1 - p))}%)` })),
      bake(el, 1.4, 'power3.out', at, p => ({ transform: `translateY(${r3(100 * (1 - p))}%)` }), { pseudoElement: '::before' }));
  }));
  T('.head__item', .8, 'power3.out', .3, p => ({ opacity: r3(p), transform: `translateY(${r3(8 * (1 - p))}px)` }), .06);
  T('.fx', 1, 'power3.out', .5, p => ({ opacity: r3(p), transform: `translateY(${r3(14 * (1 - p))}px)` }), .12);
  T('.hero__scroll span', .8, 'power3.out', 1, p => ({ opacity: r3(p) }));
  // at the end each element keeps its last state as plain style, and the finished animations are let go
  Promise.allSettled([...keep, ...lines].map(a => a.finished)).then(() => {
    keep.forEach(a => { Object.assign(a.el.style, a.last); a.cancel(); });
    $$('.hero__grid').forEach(g => g.classList.add('is-in')); lines.forEach(a => a.cancel());
    settled = true;
  });
}
/* AI ART LAB pops up as on Liminal (?intro=pop), after its intro code: the name stands in the middle of the dark screen,
   turned -50 degrees about its upright in 2000px of perspective at 1.2 (on a phone -52 degrees, perspective three
   screens wide, scaled to fill the width), moved sideways until its letters are centred. Our two upright strokes, the I
   and the L, play Liminal's two l's in their own places (the I blinking like a terminal cursor, alone at first, the L
   flickering on) while a mask opens from the middle onto a faint ghost of the other letters, which then flicker on from
   the middle outwards; Liminal's keyframes over its three seconds, in our own colour. Then the name turns flat and goes up into its
   place at the top, and the rest of the first screen comes in. */
function popWord(tl) {
  const NS = 'http://www.w3.org/2000/svg', holder = $('.hero__logo'), svg = $('svg', holder), text = $('text', svg), r = holder.getBoundingClientRect();
  const cells = [...text.textContent].map((ch, i) => ({ ch, b: text.getExtentOfChar(i) })).filter(k => k.ch.trim());
  const c = svg.cloneNode(false); c.classList.add('pop'); c.setAttribute('aria-hidden', 'true');
  const mk = (tag, at = {}, parent = c) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); parent.appendChild(e); return e; };
  const mid = (cells[0].b.x + cells[cells.length - 1].b.x + cells[cells.length - 1].b.width) / 2;
  const clip = mk('clipPath', { id: 'pop-clip' }, mk('defs')), mask = mk('rect', { x: -60, y: -40, width: 1120, height: 220 }, clip);
  const inner = mk('g', { 'clip-path': 'url(#pop-clip)' });
  // each letter at its natural width, scaled as the whole name is: the name is kerned as one line, and a letter squeezed
  // into its kerned slot (R and T) came out a little narrower, so it shifted when the real name took over
  const tmp = document.createElementNS(NS, 'text'); tmp.setAttribute('y', 134); svg.appendChild(tmp);
  tmp.textContent = text.textContent; const kx = (+text.getAttribute('textLength') || 1000) / tmp.getComputedTextLength();
  cells.forEach(k => { tmp.textContent = k.ch; k.w = kx * tmp.getComputedTextLength(); }); tmp.remove();
  const letter = (k, parent) => { const e = mk('text', { x: k.b.x, y: 134, textLength: k.w, lengthAdjust: 'spacingAndGlyphs', opacity: 0 }, parent); e.textContent = k.ch; return e; };
  const I = cells[1], L = cells[5];
  const els = cells.map(k => (k === I || k === L) ? null : letter(k, inner));
  const doorI = letter(I, c), doorL = letter(L, c);
  // the box Liminal turns: 84% of the screen wide, in the middle of the screen
  const cw = innerWidth * (desktop() ? .84 : .9), ch = cw * r.height / r.width;
  Object.assign(c.style, { left: (innerWidth - cw) / 2 + 'px', top: (innerHeight - ch) / 2 + 'px', width: cw + 'px', height: ch + 'px' });
  body.appendChild(c);
  const all = [doorI, doorL, ...els.filter(Boolean)];
  const seen = () => { let a = 1e9, b = -1e9; all.forEach(e => { const q = e.getBoundingClientRect(); a = Math.min(a, q.left); b = Math.max(b, q.right); }); return { center: (a + b) / 2, width: b - a }; };
  const view = innerWidth > 768 ? { P: 2000, rot: -50, fill: 0 } : { P: 3 * innerWidth, rot: -52, fill: 1 };
  const shift = s => {                                        // the sideways move that puts the letters' middle in the middle
    gsap.set(c, { transformPerspective: view.P, rotationY: view.rot, scale: s, xPercent: 0, transformOrigin: '50% 50%' });
    const c0 = seen().center; gsap.set(c, { xPercent: 10 }); const per = (seen().center - c0) / 10;
    return per ? (innerWidth / 2 - c0) / per : 0;
  };
  let s = 1.2;
  if (view.fill) {                                            // a phone: as large as fills the width
    const cap = .7 * view.P / (cw / 2 * Math.abs(Math.sin(view.rot * Math.PI / 180)));
    for (let k = 0; k < 6; k++) { gsap.set(c, { xPercent: shift(s) }); const w = seen().width; if (!(w > 0)) break; const n = Math.min(s * Math.sqrt(innerWidth * view.fill / w), cap), done = Math.abs(n - s) < .005; s = n; if (done) break; }
  }
  gsap.set(c, { transformPerspective: view.P, rotationY: view.rot, scale: s, xPercent: shift(s), transformOrigin: '50% 50%' });
  hold(true); body.classList.add('is-popping');
  // Liminal's keyframes: [percent of the three seconds, value, ease of the part that follows]
  const E = { none: 'none', in: 'power2.in', out: 'power2.out', inOut: 'power2.inOut', cubic: 'power1.inOut', holdout: 'power2.out', snap: 'power4.in', soft: 'power3.inOut' };
  const LEAD = 1.6;                                           // the I blinks alone as a terminal cursor first, then Liminal's three seconds
  const run = (el, prop, K, at = .5 + LEAD, dur = 3) => {
    gsap.set(el, { [prop]: K[0][1] });
    tl.to(el, { keyframes: K.slice(0, -1).map((k, n) => ({ [prop]: K[n + 1][1], duration: (K[n + 1][0] - k[0]) / 100 * dur, ease: E[k[2]] || 'none' })), ease: 'none' }, at);
  };
  const lit = (a, b, c2, d) => [[0, 0, 'none'], [36.75, 0, 'cubic'], [36.94, .1, 'none'], [a, .1, 'in'], [b, .5, 'cubic'], [c2, .1, 'out'], [d, 1, 'none'], [100, 1]];
  // the I is Liminal's left door, but it blinks like a terminal cursor, hard on and off, from the first moment until the name rises
  for (let at = .5, on = 1; at < LEAD + 3.9; at += .53, on = 1 - on) tl.set(doorI, { opacity: on }, at);
  tl.set(doorI, { opacity: 1 }, LEAD + 3.9);
  run(doorL, 'opacity', [[0, 0, 'none'], [10.07, 0, 'out'], [17.78, 1, 'inOut'], [18.91, 0, 'cubic'], [24.73, 1, 'cubic'], [25.78, 0, 'in'], [33.25, 1, 'none'], [36.67, 1, 'none'], [100, 1]]);
  gsap.set(mask, { svgOrigin: `${mid} 70` });
  run(mask, 'scaleX', [[0, .001, 'none'], [36.94, .001, 'holdout'], [66.63, 1, 'none'], [100, 1]]);
  // the other letters, from the middle outwards: T, R, the A of ART, the A of LAB, the A of AI, and the B, slowest
  const [A0, , A2, Rr, T, , A6, B] = els;
  run(T, 'opacity', lit(60.08, 61.07, 65.98, 66.75));
  run(Rr, 'opacity', lit(63.65, 64.43, 69.24, 70.08));
  run(A2, 'opacity', lit(66.75, 67.5, 72.59, 73.41));
  run(A6, 'opacity', lit(68.83, 69.6, 74.3, 75.08));
  run(A0, 'opacity', lit(70.92, 71.75, 76.04, 76.75));
  run(B, 'opacity', [[0, 0, 'none'], [36.75, 0, 'cubic'], [36.94, .1, 'none'], [74.37, .1, 'in'], [75.08, .5, 'inOut'], [93.59, 1, 'none'], [100, 1]]);
  // then it turns flat and goes up into its place at the top, slowly and evenly; on every frame the letters' visible middle
  // is kept on a straight line from mid-screen to the name's place, so the word never swings sideways as it untwists
  const fs = r.width / cw, dx = r.left + r.width / 2 - innerWidth / 2, dy = r.top + r.height / 2 - innerHeight / 2, rot0 = view.rot;
  const P = { p: 0 };
  tl.to(P, { p: 1, duration: 2.6, ease: 'power3.inOut', onUpdate: () => {
    const p = P.p;
    gsap.set(c, { rotationY: rot0 * (1 - p), scale: s + (fs - s) * p, x: dx * p, y: dy * p, xPercent: 0 });
    const c0 = seen().center; gsap.set(c, { xPercent: 10 }); const per = (seen().center - c0) / 10;
    gsap.set(c, { xPercent: per ? (innerWidth / 2 + dx * p - c0) / per : 0 });
  } }, LEAD + 3.9);
  // it lands and the real name takes over; the thin lines and the scroll come in
  tl.add(() => { gsap.set(svg, { y: 0 }); c.remove(); hold(false); body.classList.remove('is-popping'); }, LEAD + 6.55);
  return LEAD + 6.5;
}
function preload() {
  const pre = $('#pre'), n = { v: 0 };
  if (reduced || location.hash === '#nointro') { pre.remove(); enter(); return; }
  if (new URLSearchParams(location.search).get('load') !== 'a') { preloadB(pre); return; }   // the first version stays behind ?load=a
  pre.classList.remove('pre--b');   // the page carries the second version's first moment; the first version puts its own in its place
  pre.innerHTML = `
    <div class="pre__line pre__line--h"></div><div class="pre__line pre__line--v"></div>
    <p class="pre__text pre__text--a h4"><span>In our lab we let art think</span></p>
    <p class="pre__text pre__text--b h4"><span>with intelligence,</span></p>
    <p class="pre__text pre__text--c h4"><span>Tomorrow is imagined first</span></p>
    <p class="pre__note c2-sb">AI Art Lab<br>Based in Luxembourg</p>
    <p class="pre__count c2-sb">Loading <span id="pre-count">0</span>%</p>`;
  const count = $('#pre-count');
  hold(true);
  const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
  tl.to(n, { v: 100, duration: 2.6, ease: 'power2.inOut', onUpdate: () => { count.textContent = Math.round(n.v); } }, 0)
    .to('.pre__line--h', { scaleX: 1, duration: 1.1, ease: 'expo.out' }, 0)
    .to('.pre__line--v', { scaleY: 1, duration: 1.1, ease: 'expo.out' }, .1)
    .to('.pre__text--a span', { y: 0, duration: .9 }, .15)
    .fromTo('.pre__text--b', { x: '18vw' }, { x: 0, duration: 1.2, ease: 'expo.out' }, .55)
    .to('.pre__text--b span', { y: 0, duration: .9 }, .55)
    .to('.pre__text--a span, .pre__text--b span', { y: '-110%', duration: .6, ease: 'power3.in' }, 1.75)
    .add(() => pre.classList.add('is-dark'), 2.2)
    .to('.pre__text--c span', { y: 0, duration: .9 }, 2.3)
    .to('.pre__text--c span', { y: '-110%', duration: .5, ease: 'power3.in' }, 3.5)
    .to(pre, { clipPath: 'inset(0 0 100% 0)', duration: .9, ease: 'expo.inOut' }, 3.8)
    .add(enter, 4.1)
    .add(() => pre.remove(), 4.8);
  pre.addEventListener('click', () => tl.timeScale(4));
}

/* ------------------------------------------------------------ opening screen, second version
   The thin lines do the work. A vertical line crosses the screen as the count: it carries the number and
   writes the first sentence as it passes, then comes to rest where the page keeps its own line. Dark then
   spreads from the middle line, and the screen opens along that same line. */
function preloadB(pre) {   // its first moment is the page's own markup (index.html), so nothing changes on screen when this starts
  hold(true);
  const n = $('#preb-n', pre), a = $('.preb__t--a', pre);
  const left = a.getBoundingClientRect().left, stop = innerWidth * (desktop() ? .625 : .84)   /* on phones the count still fits right of the line */;
  /* every move eases in and out, and each one starts before the last has finished; all of them are the browser's own
     animations, every one running from the same first instant (see chain: so they go on while the script is busy). A
     later move of the same element takes over when it starts */
  const all = [];
  const T = (sel, ...moves) => $$(sel, pre).forEach(el => all.push(chain(el, ...moves)));
  const rise = p => ({ transform: `translateY(${r3(140 * (1 - p))}%)` }), leave = p => ({ transform: `translateY(${r3(-110 * p)}%)` });
  const spread = p => ({ transform: `translateY(0%) scaleY(${r3(p)})` }), fade = p => ({ opacity: r3(1 - p) });
  const part = to => p => ({ transform: `translateY(${r3(to * p)}%) scaleY(1)` });
  T('.preb__h', [1.5, 'power3.inOut', 0, p => ({ transform: `scaleX(${r3(p)})` })]);
  T('.preb__v', [2.5, 'sine.inOut', .2, p => ({ transform: `translateX(${r3(p * stop)}px)` })]);
  T('.preb__v2', [1.3, 'power3.inOut', 2.1, p => ({ transform: `scaleY(${r3(p)})` })]);
  T('.preb__t--b span', [1.3, 'power4.out', 2.5, rise], [.9, 'power3.inOut', 3.7, leave]);
  T('.preb__t--a', [.8, 'sine.inOut', 3.7, fade]);
  T('.preb__ink', [1.2, 'power4.inOut', 3.9, spread]);
  T('.preb__t--c span', [1.3, 'power4.out', 4.5, rise], [.8, 'power3.inOut', 5.6, leave]);
  T('.preb__h, .preb__v, .preb__v2', [1, 'sine.inOut', 5.8, fade]);
  const clock = pre.animate(null, { duration: 7600 });   // moves nothing: it tells the time of the whole opening
  all.push(clock);
  const t0 = document.timeline.currentTime; all.forEach(x => { x.startTime = t0; });
  /* What only a script can do follows the clock: the count and the words coming up softly behind the line (until 2.7 s),
     and the end, when the dark screen opens and the page takes over (from 5.95 s). In between the script has nothing
     to do, and that is where the Projects film is built: setting it up holds the script for a good half second, and
     for two or three on a first visit, while the opening plays on without the page. The end is started by the script
     on purpose: on a device that needs longer for the film the screen simply stays dark that much longer and then
     opens as always, instead of opening onto a first screen that cannot come in yet. */
  const sine = gsap.parseEase('sine.inOut');
  const marks = [[.05, () => { $('.preb__paper', pre).remove(); enter(); }], [1.65, () => pre.remove()]];   // seconds after the screen starts to open
  let written = false, asked = false, building = false, tail = null, rate = 1;
  const buildFilm = () => { if (filmMake) filmFetched.then(() => {
    // its files came too late to be done before the screen opens: built once the first screen is at rest, as before
    if (tail || clock.currentTime > 4500) { atRest(filmMake); return; }
    building = true; filmMake().then(() => { building = false; });
  }); };
  const open = () => {   // at 5.95 s to the millisecond when the script is free then, otherwise now
    const now = document.timeline.currentTime, due = clock.startTime + 5950 / rate, at = now - due > 60 ? now : due;
    tail = pre.animate(null, { duration: 1650 });
    [tail, bake($('.preb__ink--t', pre), 1.6, 'power4.inOut', 0, part(-100)), bake($('.preb__ink--b', pre), 1.6, 'power4.inOut', 0, part(100))]
      .forEach(x => { x.playbackRate = rate; x.startTime = at; all.push(x); });
  };
  const tick = () => {
    const t = (clock.currentTime || 0) / 1000;
    if (!written) {
      const p = sine(Math.min(1, Math.max(0, (t - .2) / 2.5)));
      n.textContent = Math.round(p * 100); a.style.setProperty('--x', (p * stop - left) + 'px');
      written = t >= 2.7;
    }
    if (!asked && t >= 2.75) { asked = true; buildFilm(); }
    if (!tail && t >= 5.949 && (!building || t >= 7.45)) open();   // (7.45: should the film's files hang, the page does not wait for them)
    if (tail) { const u = (tail.currentTime || 0) / 1000; while (marks.length && u >= marks[0][0] - .001) marks.shift()[1](); }
    if (marks.length) requestAnimationFrame(tick);
  };
  tick();
  pre.addEventListener('click', () => { rate = 4; all.forEach(x => { x.playbackRate = 4; }); });
}

/* ------------------------------------------------------------ first screens */
function hero() {
  const line = $('.hero__tagline'), tag = $('.hero__tag'), veil = $('.hero__veil'), heroEl = $('#hero');
  let rise = 0, reach = 0;
  // How far the two sentences travel until the whole tagline hangs just under the middle line (rise), and how much of
  // the scroll that takes (reach). With a wheel or a trackpad the two are the same: the sentences travel with the page
  // and then stay, their box sticky with a top of minus this distance (styles.css), so the browser moves them itself,
  // at the screen's full rate, where a script used to shift them on every frame.
  // That was over in a thumb's width of scrolling on a phone and in a few notches of a wheel. Where the page is GEARED
  // the stretch is a screen and a quarter, so the turn (its first four fifths) takes one whole screen of scrolling: the
  // box is pinned from the start, the sentences rise inside it, and the first screen is that much longer (--slack).
  // Who moves them: the browser's own animation tied to the scroll position where it scrolls by itself (styles.css,
  // "geared"); slides the browser runs while the page smooths a wheel mouse (glide.ride); this script on every frame
  // under Lenis, which calls it at the screen's full rate.
  const measure = () => {
    const top = line.getBoundingClientRect().top - tag.getBoundingClientRect().top + tag.offsetTop;   // inside the box, whatever the sentences have risen meanwhile
    const gap = parseFloat(getComputedStyle(root).fontSize) * 1.75, dpr = devicePixelRatio || 1;
    rise = Math.round(Math.max(0, top - innerHeight / 2 - gap) * dpr) / dpr;   // on a whole screen pixel, so the letters rest sharp
    reach = GEARED ? Math.max(rise, Math.round(veil.offsetHeight * 1.25)) : rise;
    heroEl.style.setProperty('--rise', rise + 'px'); heroEl.style.setProperty('--slack', (reach - rise) + 'px');
  };
  measure(); ScrollTrigger.addEventListener('refreshInit', measure);
  let turned = 0, risen = 0;
  const setAngle = () => heroEl.style.setProperty('--angle', (212 + 148 * turned).toFixed(3) + 'deg');   // the diagonal settles into the middle line
  const setLift = () => { if (GEARED) tag.style.translate = ownTurn() ? '' : `0 ${(-rise * risen).toFixed(2)}px`; };   // the script's own rise (not where the stylesheet's animation does it)
  const st = ScrollTrigger.create({
    trigger: heroEl, start: 'top top', end: () => '+=' + reach, scrub: true,
    onUpdate: s => {
      risen = s.progress; turned = Math.min(1, risen / .8);   // the diagonal is level before the tagline arrives, so the whole sentence is seen
      const sliding = settled && glide.busy();   // the browser's slides turn and lift meanwhile (glide.ride): no style is set under them
      if (!settled || (!ownTurn() && !sliding)) setAngle();   // (until the first screen has come in, the drawn diagonal is the script's everywhere)
      if (!ownTurn() && !sliding) setLift();
    }
  });
  turnFns.push(setAngle, setLift);
  if (GEARED) glide.ride(tag, y => +(-rise * Math.min(1, Math.max(0, (y - st.start) / ((st.end - st.start) || 1)))).toFixed(2));
  if (TURNS) {   // the cover and the line (styles.css, "The diagonal…"), turned by slides while the page smooths a wheel mouse
    const angleAt = y => +(212 + 148 * Math.min(1, Math.max(0, (y - st.start) / ((st.end - st.start) * .8 || 1)))).toFixed(3);
    glide.ride($('.hero__half', veil), angleAt, { frame: TURN });
    glide.ride(veil, angleAt, { frame: TURN, pseudo: '::after' });
  }
  // the same stretch of the scroll for the browser, where it turns the diagonal itself (styles.css, "The diagonal where…")
  const range = () => { heroEl.style.setProperty('--turn-a', st.start + 'px'); heroEl.style.setProperty('--turn-b', Math.max(st.start + 1, st.start + (st.end - st.start) * .8) + 'px'); heroEl.style.setProperty('--rise-b', Math.max(st.start + 1, st.end) + 'px'); };
  range(); ScrollTrigger.addEventListener('refresh', range);
  // phones and tablets: "Scroll to discover" shares the tagline's column, so it fades out in the first scroll instead of
  // running up through the sentence. Where the page is geared it leaves faster than the sentences rise and would run up
  // through the first one on wide screens too, so there it fades everywhere
  gsap.matchMedia().add(GEARED ? 'all' : '(max-width: 1023px)', () => {
    gsap.fromTo('.hero__scroll', { opacity: 1 }, { opacity: 0, ease: 'none', scrollTrigger: { trigger: heroEl, start: 'top top', end: '+=120', scrub: true } });
  });
}

/* ------------------------------------------------------------ menu: one bar per section, filled as it is read
   Who fills them is the diagonals' story over again (TURNS above): where the browser scrolls by itself its own
   animation does, over the stretch of the page this script gives each bar (styles.css, "the menu's bars"); slides the
   browser runs while the page smooths a wheel mouse (glide.ride); this script under Lenis, and at rest. A bar set from
   here on every scroll event moved at half the page's rate on a phone and in Low Power Mode. */
function menu() {
  const items = $$('.head__item[data-sec]').map(a => ({ bar: $('.head__bar', a), el: $('#' + a.dataset.sec) }));
  const topBar = $('.head__item:first-child .head__bar'), hero = $('#hero'), narrow = matchMedia('(max-width: 1023px)');
  const clamp = v => Math.min(1, Math.max(0, v));
  // every bar and its stretch: the places of the page where it starts and where it is full
  const span = () => {
    const y = look(), vh = innerHeight;
    // phones and tablets show only the first item: its bar runs the whole width and fills as the whole page is read
    if (narrow.matches) return [[topBar, 0, document.documentElement.scrollHeight - vh]];
    const out = [[topBar, 0, hero.offsetHeight - vh]];
    for (const it of items) {
      let top = it.el.getBoundingClientRect().top + y, h = it.el.offsetHeight;
      // the card footer is pinned behind Team, so its own place says nothing: it is read while Team lifts off it
      if (CFOOT && it.el.id === 'contact') { top = $('#team').getBoundingClientRect().bottom + y - vh * .5; h = vh; }
      out.push([it.bar, top - vh * .5, top - vh * .5 + h]);
    }
    return out;
  };
  const full = (s, y) => clamp((y - s[1]) / ((s[2] - s[1]) || 1));
  let spans = [];
  const range = () => {   // the stretches, kept for the slides and written down for the stylesheet
    spans = span();
    for (const [bar, a, b] of spans) {
      // phones and tablets: the stylesheet's own stretch, the whole page (a phone's window changes its height under a finger, and the stylesheet's measure does not)
      if (narrow.matches) { bar.style.setProperty('--bar-a', ''); bar.style.setProperty('--bar-b', ''); }
      else { bar.style.setProperty('--bar-a', Math.max(0, a).toFixed(1) + 'px'); bar.style.setProperty('--bar-b', Math.max(1, b).toFixed(1) + 'px'); }
    }
  };
  const tick = () => {
    if (ownTurn() || glide.busy()) return;   // the browser fills them meanwhile: its animation, or the glide's slides
    const y = look();
    for (const s of span()) s[0].style.transform = `scaleX(${full(s, y)})`;
  };
  range(); ScrollTrigger.addEventListener('refresh', range);
  [topBar, ...items.map(it => it.bar)].forEach((bar, k) => glide.ride(bar, y => spans[k] ? +full(spans[k], y).toFixed(4) : 0, { frame: p => ({ transform: `scaleX(${p})` }) }));
  turnFns.push(tick);
  onScroll(tick); addEventListener('resize', () => { range(); tick(); }); tick();
  const btn = $('.head__menu'), mm = $('#mmenu');
  btn.addEventListener('click', () => { const o = mm.classList.toggle('is-open'); btn.textContent = o ? 'Close' : 'Menu'; btn.setAttribute('aria-expanded', o); });
}

/* ------------------------------------------------------------ team, after Stewart & Partners' studio page (?team=studio):
   the photos two to a row, in black and white, beside a pinned list of every name; a photo and its
   name light up together from either side (the photo comes into colour, the name goes from grey to ink, 0.6 s); on a
   touch screen the photo crossing the middle of the screen comes into colour; on phones and tablets the list gives way
   to a name under each photo */
function studioTeam() {
  const sec = $('#team'), groups = [['exec', 'Executive team'], ['board', 'Advisory board']];
  const hq = p => `assets/people-hq/${p.img.replace(/\.jpg$/, '')}`;   // the full studio photos: 900 px, and the 1792 px original for sharp screens
  // one row per group: its photos on the left, its own names on the right, pinned only while its photos pass
  let k = 0, kk = 0;
  const block = ([g, t]) => `<div class="st__flex" data-group="${g}">
    <div class="st__left"><div class="st__grid"><h2 class="copy st__gh">${t}</h2>${D.people[g].map(p => `
      <a class="st__item" href="${p.url}" target="_blank" rel="noopener" data-k="${k++}">
        <span class="st__tile"><img class="st__img" src="${hq(p)}-900.jpg" srcset="${hq(p)}-900.jpg 900w, ${hq(p)}.jpg 1792w" sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw" alt="${esc(p.name)}" loading="lazy" decoding="async"></span>
        <span class="st__cap"><span class="copy st__cn">${esc(p.name)}</span><span class="st__cr">${esc(p.role)}</span></span>
      </a>`).join('')}</div></div>
    <div class="st__right"><div class="st__list"><h2 class="copy st__head">${t}</h2>${D.people[g].map(p => `
      <a class="st__row" href="${p.url}" target="_blank" rel="noopener" tabindex="-1" data-k="${kk++}"><span class="st__nm">${esc(p.name)}</span><span class="st__rl">${esc(p.role)}</span></a>`).join('')}</div></div>
  </div>`;
  sec.classList.add('st');
  sec.innerHTML = `<div class="sp-wrap">${groups.map(block).join('')}</div>`;
  const items = $$('.st__item', sec), names = $$('.st__row', sec);
  const light = (k, on) => { items[k].classList.toggle('is-on', on); names[k].classList.toggle('is-on', on); sec.classList.toggle('is-pointing', on); };
  // the names of the photos on screen (at least half in view) stay lit in the list; pointing at one photo leaves only its name lit
  const seen = new IntersectionObserver(es => es.forEach(e => names[+e.target.dataset.k].classList.toggle('is-seen', e.intersectionRatio >= .5)), { threshold: [0, .5, 1] });
  items.forEach(i => seen.observe(i));
  [...items, ...names].forEach(el => {
    const k = +el.dataset.k;
    el.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') light(k, true); });
    el.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') light(k, false); });
    el.addEventListener('focus', () => light(k, true));
    el.addEventListener('blur', () => light(k, false));
  });
  if (matchMedia('(hover: none)').matches) {
    const io = new IntersectionObserver(es => es.forEach(e => light(+e.target.dataset.k, e.isIntersecting)), { rootMargin: '-45% 0px -45% 0px' });
    items.forEach(i => io.observe(i));
  }
}

/* ------------------------------------------------------------ Stewart & Partners sections */
function stewart() {
  const words = $$('#intro-text .w');
  ScrollTrigger.create({
    trigger: '#intro-text', start: 'top 80%', end: 'bottom 45%', scrub: true,
    onUpdate: s => { const n = Math.round(s.progress * words.length); words.forEach((w, i) => w.classList.toggle('on', i < n)); }
  });
  // one entrance for the elements of Philosophy, Team and Road map: each wipes up from its lower edge
  // as soon as it enters the screen (the Philosophy statement keeps its word-by-word light-up)
  const els = $$('.intro__mark, #intro-text, .news__mark, .news__item, .st__gh, .st__item, .st__head, .st__row, .proc__cap, .proc__lead, .acc__item');
  gsap.set(els, { opacity: 0 });
  ScrollTrigger.batch(els, { start: 'top bottom', once: true,
    onEnter: b => {
      // Where the browser scrolls natively (Low Power Mode, slow machines) a wipe is drawn at half rate: its edge then
      // trembles against the page, which moves at the full one. A fade has no edge to tremble, so there each element
      // just fades in. (Not an animation the browser runs by itself: that moves the element into a layer of its own,
      // where Safari draws a photo a shade softer and keeps it so.)
      if (!smooth && !reduced) { gsap.to(b, { opacity: 1, duration: .55, stagger: .04, ease: 'power2.out' }); return; }
      gsap.fromTo(b,
        { opacity: 0, clipPath: 'polygon(0% 100%, 100% 100%, 100% 100%, 0% 100%)' },
        { opacity: 1, clipPath: 'polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)', duration: .55, stagger: .04, ease: 'power3.out', clearProps: 'clipPath' });
    } });
  footer();
}

/* ------------------------------------------------------------ code on hover, after Aino: a letter under the pointer runs
   through a list of code characters towards its far end and back, over one second, then returns */
const CODE = '$MBNQØW@&R8GD6S9ÖOH#ÉE5UK0ÄÅA2XP34ZC%VIF17YTJL*';
const quint = t => 1 + --t * t * t * t * t, mix = (a, b, t) => a * (1 - t) + b * t;
const codeAt = (ch, t0, dur, now) => {
  const h = quint(Math.min((now - t0) / dur, 1)), u = 1 - 2 * Math.abs(h - .5);
  const p = Math.max(0, CODE.indexOf(ch.toUpperCase())), far = p < CODE.length / 2 ? CODE.length - 1 : 0;
  return { c: CODE[Math.floor(mix(p, far, u))], done: h >= .99 };
};

function wordCode() {
  const holder = $('.hero__logo'), svg = holder && $('svg', holder), text = svg && $('text', svg);
  if (!text) return;
  const word = text.textContent;
  // every letter keeps its own cell, so a code character takes exactly the room of the letter it replaces
  const cells = [...word].map((c, i) => { const b = text.getExtentOfChar(i); return { c, x: b.x, w: b.width }; });
  text.removeAttribute('textLength');
  text.innerHTML = cells.map(k => k.c.trim() ? `<tspan x="${k.x}" textLength="${k.w}" lengthAdjust="spacingAndGlyphs">${esc(k.c)}</tspan>` : '').join('');
  const spans = [...text.children];
  cells.filter(k => k.c.trim()).forEach((k, n) => { k.el = spans[n]; });
  const live = new Map(); let timer = 0;
  const tick = () => {
    const now = Date.now();
    live.forEach((a, i) => {
      const k = cells[i], r = codeAt(k.c, a, 1000, now);
      if (r.done) { k.el.textContent = k.c; k.el.classList.remove('is-code'); live.delete(i); }
      else { k.el.textContent = r.c; k.el.classList.add('is-code'); }
    });
    timer = live.size ? setTimeout(tick, 25) : 0;
  };
  const hit = cx => {
    const r = svg.getBoundingClientRect(), x = (cx - r.left) / r.width * 1000;
    const i = cells.findIndex(k => x >= k.x && x < k.x + k.w);
    if (i < 0) return;
    for (let d = -1; d <= 1; d++) { const k = cells[i + d]; if (k && k.el && !live.has(i + d)) live.set(i + d, Date.now()); }
    if (!timer) tick();
  };
  holder.addEventListener('mousemove', e => hit(e.clientX));
  holder.addEventListener('touchmove', e => hit(e.touches[0].clientX), { passive: true });
}

function markCode() {
  const img = $('.head__mark'), link = img && img.closest('a');
  if (!link) return;
  const cv = document.createElement('canvas'); cv.className = 'head__code'; cv.setAttribute('aria-hidden', 'true'); img.after(cv);
  let cells = [], dim = null, on = false, raf = 0;
  const prep = () => {
    const w = img.offsetWidth, h = img.offsetHeight, dpr = Math.min(devicePixelRatio || 1, 3);
    const cols = Math.max(6, Math.round(w / 2.6)), rows = Math.max(4, Math.round(h / 4.2));
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    Object.assign(cv.style, { width: w + 'px', height: h + 'px', left: img.offsetLeft + 'px', top: img.offsetTop + 'px' });
    const s = document.createElement('canvas'); s.width = cols; s.height = rows;
    const sx = s.getContext('2d'); sx.drawImage(img, 0, 0, cols, rows);
    const px = sx.getImageData(0, 0, cols, rows).data;
    cells = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = px[(y * cols + x) * 4 + 3] / 255;
      if (a > .18) cells.push({ x, y, ch: CODE[Math.floor((1 - a) * (CODE.length - 1))], t0: 0 });
    }
    dim = { w, h, cols, rows, dpr };
  };
  const draw = () => {
    const { w, h, cols, rows, dpr } = dim, g = cv.getContext('2d'), now = Date.now();
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textBaseline = 'top';
    g.font = `700 ${(h / rows) * 1.05}px "JetBrains Mono", ui-monospace, monospace`;
    for (const k of cells) {
      if (now - k.t0 > 600 && Math.random() < .06) k.t0 = now;
      g.fillText(codeAt(k.ch, k.t0, 600, now).c, k.x * w / cols, k.y * h / rows);
    }
    if (on) raf = requestAnimationFrame(draw);
  };
  link.addEventListener('mouseenter', () => { if (!img.complete) return; prep(); on = true; link.classList.add('is-code'); cancelAnimationFrame(raf); draw(); });
  link.addEventListener('mouseleave', () => { on = false; link.classList.remove('is-code'); });
}

/* ------------------------------------------------------------ team portraits as a grid of plus marks, after Cleo's
   testimonial portraits: one mark per cell, its size set by the light of the photo there (a dot where faint, a thick
   cross where strong, the strongest crosses meeting into a mesh); the cut-away background stays empty; the marks grow in
   row by row; on hover they take the photo's own colours, made vivid, and the marks under the pointer swell and shrink */
const easeIO = t => t < .5 ? 2 * t * t : (4 - 2 * t) * t - 1;
const vivid = (r, g, b, dark) => {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0, l = (mx + mn) / 2;
  if (mx !== mn) {
    const dd = mx - mn; s = l > .5 ? dd / (2 - mx - mn) : dd / (mx + mn);
    h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h /= 6;
  }
  s = Math.min(1, s * 1.9 + .12); l = dark ? Math.min(.45, Math.max(.18, l * .8)) : Math.min(.8, Math.max(.45, l * 1.15));
  const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
};
function portraits() {
  const C = 4.8;   // css px per cell
  $$('.news__pic').forEach(pic => {
    const img = $('.news__img', pic), cv = $('.news__ascii', pic), g = cv.getContext('2d');
    const ink = !!pic.closest('.tcard'), base = ink ? 20 : 236;   // on a light card the marks are dark ink and grow where the photo is dark, as Cleo's
    let cells = [], grid = new Map(), cols = 0, rows = 0, w = 0, h = 0, dpr = 1, ox = 0, oy = 0, crop = null;
    let mix = ink ? 1 : 0, mixTo = mix, shown = false, t0 = 0, raf = 0;   // on the cards: photo at rest, marks on hover
    const sample = () => {
      w = pic.clientWidth; h = pic.clientHeight;
      if (!w || !h || !img.naturalWidth) return;
      dpr = Math.min(devicePixelRatio || 1, 2);
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cols = Math.floor(w / C); rows = Math.floor(h / C); ox = (w - cols * C) / 2; oy = (h - rows * C) / 2;
      const iw = img.naturalWidth, ih = img.naturalHeight, s = Math.max(w / iw, h / ih);
      const sw = w / s, sh = h / s, sx = (iw - sw) * .5, sy = (ih - sh) * .3;   // the cover crop the photo had
      crop = [sx, sy, sw, sh];
      const o = document.createElement('canvas'); o.width = cols; o.height = rows;
      const og = o.getContext('2d', { willReadFrequently: true });
      og.drawImage(img, sx, sy, sw, sh, 0, 0, cols, rows);
      const px = og.getImageData(0, 0, cols, rows).data;
      const raw = [];
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const k = (y * cols + x) * 4;
        if (px[k + 3] < 170) continue;   // half-transparent edge cells stay empty, so no pale rim
        raw.push({ x, y, r: px[k], g: px[k + 1], b: px[k + 2], lum: .21 * px[k] + .72 * px[k + 1] + .07 * px[k + 2] });
      }
      // local contrast (each cell against its neighbours), then the portrait's own spread of light, so features carry
      const L = new Float32Array(cols * rows).fill(-1);
      for (const q of raw) L[q.y * cols + q.x] = q.lum;
      for (const q of raw) {
        let sm = 0, n = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = q.x + dx, yy = q.y + dy; if (xx < 0 || yy < 0 || xx >= cols || yy >= rows) continue;
          const v = L[yy * cols + xx]; if (v >= 0) { sm += v; n++; }
        }
        q.e = q.lum + 1.2 * (q.lum - sm / n);
      }
      const ls = raw.map(q => q.e).sort((p, q) => p - q), lo = ls[Math.floor(ls.length * .05)] || 0, hi = ls[Math.floor(ls.length * .97)] || 255;
      const rank = v => { let a = 0, z = ls.length; while (a < z) { const k = (a + z) >> 1; if (ls[k] < v) a = k + 1; else z = k; } return a / Math.max(1, ls.length - 1); };
      cells = []; grid = new Map();
      for (const q of raw) {
        const lin = Math.min(1, Math.max(0, (q.e - lo) / Math.max(1, hi - lo)));
        const tone = Math.pow(.55 * rank(q.e) + .45 * lin, 1.1);
        const c = { x: q.x, y: q.y, v: ink ? 1 - tone : tone, col: vivid(q.r, q.g, q.b, ink), t0: 0 };
        cells.push(c); grid.set(q.y * cols + q.x, c);
      }
    };
    const mark = (cx, cy, v) => {   // a plus whose arms and thickness grow with v; at full strength it fills its cell
      if (v < .07) return;
      const t = C * (.13 + .3 * v), a = Math.max(t, C * (.2 + .9 * Math.pow(v, 1.1)));
      g.fillRect(cx - a / 2, cy - t / 2, a, t);
      if (a > t) g.fillRect(cx - t / 2, cy - a / 2, t, a);
    };
    const draw = () => {
      raf = 0;
      const now = performance.now();
      mix += (mixTo - mix) * .16; if (Math.abs(mixTo - mix) < .01) mix = mixTo;
      let busy = mix !== mixTo;
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      if (shown) {
        // on hover the photo itself comes in to 90%, the marks stay on top at the remaining 10%
        const full = ink ? 1 : .9;
        if (mix > 0 && crop) { g.globalAlpha = full * mix; g.drawImage(img, crop[0], crop[1], crop[2], crop[3], 0, 0, w, h); }
        g.globalAlpha = 1 - full * mix;
        const revealing = now - t0 < 1500; if (revealing) busy = true;
        for (const c of cells) {
          let v = c.v;
          if (revealing) { const tt = Math.max(0, Math.min(1, (now - t0 - c.y / rows * 550) / 900)); v *= easeIO(tt); }
          if (c.t0) {   // the pointer's ripple: strong marks shrink, faint ones swell, then all return
            const k = (now - c.t0) / 700;
            if (k < 0) busy = true; else if (k >= 1) c.t0 = 0; else { v = v + (1 - 2 * v) * .7 * Math.sin(Math.PI * k); busy = true; }
          }
          g.fillStyle = mix && !ink ? `rgb(${base + (c.col[0] - base) * mix},${base + (c.col[1] - base) * mix},${base + (c.col[2] - base) * mix})` : `rgb(${base},${base},${base})`;
          mark(ox + (c.x + .5) * C, oy + (c.y + .5) * C, v);
        }
        g.globalAlpha = 1;
      }
      if (busy) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    const ready = () => { sample(); kick(); };
    if (img.complete && img.naturalWidth) ready(); else img.addEventListener('load', ready, { once: true });
    new IntersectionObserver((es, ob) => es.forEach(e => {
      if (!e.isIntersecting) return;
      shown = true; t0 = performance.now() - (reduced ? 5000 : 0); ob.disconnect(); kick();
    }), { threshold: .15 }).observe(pic);
    pic.addEventListener('pointerenter', () => { mixTo = ink ? 0 : 1; if (ink) t0 = performance.now(); kick(); });
    pic.addEventListener('pointerleave', () => { mixTo = ink ? 1 : 0; kick(); });
    pic.addEventListener('pointermove', e => {
      const r = cv.getBoundingClientRect(), cx = Math.floor((e.clientX - r.left - ox) / C), cy = Math.floor((e.clientY - r.top - oy) / C), now = performance.now();
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (dx * dx + dy * dy > 9) continue;
        const c = grid.get((cy + dy) * cols + cx + dx); if (c && !c.t0) c.t0 = now + Math.hypot(dx, dy) * 35;
      }
      kick();
    });
    addEventListener('resize', () => { sample(); kick(); });
  });
}


/* ------------------------------------------------------------ footer: Stewart & Partners' home footer, same timings */
function footer() {
  if (CFOOT) { cardFooter(); return; }   // the black card footer at ?footer=card (no fade: Team lifts away instead)
  if (AFOOT) { ainoFooter(); fadeAbove(); return; }   // the footer after Aino replaces this one at ?footer=aino, with the same fade
  // their CustomEase "primary-ease" (0.62, 0.05, 0.01, 0.99), solved here so no extra plugin is needed
  const bez = (x1, y1, x2, y2) => t => {
    let u = t;
    for (let k = 0; k < 8; k++) {
      const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u - t;
      const dx = 3 * (1 - u) * (1 - u) * x1 + 6 * (1 - u) * u * (x2 - x1) + 3 * u * u * (1 - x2);
      if (Math.abs(x) < 1e-5 || !dx) break; u -= x / dx;
    }
    u = Math.min(1, Math.max(0, u));
    return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
  };
  const primary = bez(.62, .05, .01, .99), std = .8;

  // letter swap on hover: the first word leaves upwards letter by letter, the copy rises in behind it
  $$('[data-hi]').forEach(el => { el.innerHTML = [...el.textContent].map(c => '<span class="char">' + esc(c) + '</span>').join(''); });
  $$('[data-hx]').forEach(el => {
    const [t1, t2] = $$('[data-hi]', el), n = t1.textContent.length, amount = n * .025;
    const tl = gsap.timeline({ paused: true });
    tl.to($$('.char', t1), { yPercent: -100, opacity: 0, ease: 'power1.out', stagger: { amount } })
      .from($$('.char', t2), { yPercent: 100, opacity: 0, ease: 'power1.out', stagger: { amount } }, 0);
    el.addEventListener('mouseenter', () => tl.restart());
  });

  fadeAbove();
}

// as the footer comes up, the Team above it fades to a fifth and to grey and its names go, as Stewart & Partners' photo
// grid and titles do under their home footer (at every size; theirs is desktop only); scrubbed from the footer's top at the screen's
// foot to the page's end, their trigger for a footer as low as this one; used by both footers
function fadeAbove() {
  const team = $('#team');
  gsap.matchMedia().add('all', () => {
    // the names: the list beside the photos, or on phones and tablets the caption under each photo
    const pics = $$('.st__left', team), names = [...$$('.st__right', team), ...$$('.st__cap', team)];
    const tl = gsap.timeline({ scrollTrigger: { trigger: '#contact', start: 'top bottom', end: 'bottom bottom', scrub: true,
      onEnter: () => team.classList.add('is-faded'), onLeaveBack: () => team.classList.remove('is-faded') } });
    if (names.length) tl.to(names, { opacity: 0, duration: .4, ease: 'power1.out' });
    tl.fromTo(pics.length ? pics : $$('.sp-wrap', team), { opacity: 1, filter: 'grayscale(0)' }, { opacity: .2, filter: 'grayscale(1)', ease: 'none' }, 0);
    return () => team.classList.remove('is-faded');
  });
}

/* ------------------------------------------------------------ road map */
function roadmap() {
  $$('.acc__item').forEach(item => {
    const head = $('.acc__head', item), bodyEl = $('.acc__body', item);
    head.addEventListener('click', () => {
      const open = !item.classList.contains('is-open');
      $$('.acc__item.is-open').forEach(o => { if (o !== item) { o.classList.remove('is-open'); $('.acc__head', o).setAttribute('aria-expanded', 'false'); gsap.to($('.acc__body', o), { height: 0, duration: .6, ease: 'power3.inOut' }); } });
      item.classList.toggle('is-open', open); head.setAttribute('aria-expanded', open);
      gsap.to(bodyEl, { height: open ? 'auto' : 0, duration: .7, ease: 'power3.inOut', onComplete: () => { if (smooth) lenis.resize(); ScrollTrigger.refresh(); } });
    });
  });
}

/* ------------------------------------------------------------ Projects as the Museum Visitors film (?projects=film): the
   film made in Claude Design, held on one screen while the scroll through the section drives it (a dotted museum builds,
   its visitors walk the galleries, then every dot lifts off and re-forms as a city with crowds, which at the end a sweep
   dissolves from the top down; two project cards come and go). three.js and the film load only here. The earlier list stays behind ?projects=list. */
const FILM = new URLSearchParams(location.search).get('projects') !== 'list';   // the film is Projects (default since 1 Dec); the earlier list stays behind ?projects=list
let filmMake = null, filmFetched = Promise.resolve();
function film() {
  const sec = $('#projects');
  sec.className = 'film';
  sec.innerHTML = '<div class="film__stage"><h2 class="copy film__mark">Projects</h2></div>';
  const stage = $('.film__stage', sec);
  const THREE_SRC = 'assets/vendor/three.min.js', FILM_SRC = 'assets/film/museum-visitors.js?v=7';
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.dataset.manual = ''; s.onload = ok; s.onerror = no; body.appendChild(s); });
  // Setting the film up holds the page still for a moment (a quarter of a second on a laptop, more on a phone). It used to
  // happen as Projects came near, which is in the middle of the visitor's first scroll, and showed as a stutter. Now the
  // two files (three.js, 608 KB, and the film) are fetched with the page (the <link rel="preload"> lines in index.html)
  // but not run; they are run and the film is built while the opening screen plays, in the seconds in which the opening
  // needs no script (see preloadB; until Dec 2026 before the opening started to move, which left the page blank for as
  // long as the building took). Should they arrive too late for that, the film is built once the first screen has come
  // in and the page is at rest, and at the latest as Projects comes near, as before.
  const got = src => new Promise(ok => {   // settles when a file the page preloads has arrived
    const l = $(`link[rel="preload"][href="${src}"]`);
    if (!l || performance.getEntriesByName(l.href).some(e => e.responseEnd)) { ok(); return; }
    l.addEventListener('load', ok); l.addEventListener('error', ok);
  });
  filmFetched = Promise.all([got(THREE_SRC), got(FILM_SRC)]);
  let making = null;
  filmMake = () => making || (making = load(THREE_SRC)
    .then(() => load(FILM_SRC))
    .then(() => { window.MuseumVisitors.embed(sec, stage, { theme: 'Light' }); })
    .catch(e => console.error('film', e)));
  const near = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { near.disconnect(); filmMake(); } }, { rootMargin: '150% 0px' });
  near.observe(sec);
  ScrollTrigger.refresh();
}

/* ------------------------------------------------------------ footer after Aino (?footer=aino): the AI ART LAB wordmark
   across the width with a row of small mono capitals at its foot (Luxembourg and its time, then the site's menu in Aino's
   column places), on white. Aino's hover, from their code (theirs starts anywhere on the footer; ours only on the wordmark): the wordmark turns into code
   characters drawn from its own shape (each character one cell, its density picked from the ramp NO0A869452I3?!<>=+/:-·
   by the cell's light), and the characters within two columns and one row of the pointer run through a list of code
   characters to its far end and back over 2 s (quint out), then settle. The menu takes the top navigation's font and its
   roll-up hover (the word leaves upwards, its copy rises in).
   Desktop only (hover: hover), as theirs; the current footer stays the default. */
const AFOOT = new URLSearchParams(location.search).get('footer') === 'aino';

/* ------------------------------------------------------------ footer as a black card behind the page (?footer=card), after
   neutomni.com: Team and the footer share one box (.cwrap), the footer is pinned to the bottom of the screen behind Team, and
   Team slides up off it like a card in front. The footer mirrors the opening screen: black, the two thin lines at 12.5% and
   62.5%, one row with Contact (an email) on the left, the rights line in the middle and the logo on the right (the
   user had the menu row taken out, 1 Dec), AI ART LAB
   across the bottom edge as the opening has it across the top; while the card lifts, the opening's diagonal turns the same way (212 to 360 deg) and wipes the footer in. */
const CFOOT = !['aino', 'stewart'].includes(new URLSearchParams(location.search).get('footer'));   // the card footer is the default (1 Dec); Stewart's stays behind ?footer=stewart, Aino's behind ?footer=aino
function cardFooter() {
  const f = $('#contact'), team = $('#team'), wrap = document.createElement('div');
  wrap.className = 'cwrap'; team.before(wrap); wrap.append(team, f);
  f.className = 'cfoot';
  f.innerHTML = `<div class="cfoot__grid" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="cfoot__in">
      <div class="cfoot__info">
        <a class="cfoot__ln hover" href="mailto:fedra@aiartlab.lu"><span class="up"><b>Contact</b><b>Contact</b></span></a>
        <p class="cfoot__rights">All rights reserved ©AI Art Lab</p>
        <a class="cfoot__home" href="#top" aria-label="AI Art Lab, top of page"><img class="cfoot__mark" src="assets/img/aal-burst-white-hd.png" width="800" height="782" alt=""></a>
      </div>
      <div class="cfoot__logo"><svg viewBox="0 0 1000 137" preserveAspectRatio="none" role="img" aria-label="AI Art Lab"><text x="0" y="134" textLength="1000" lengthAdjust="spacingAndGlyphs">AI ART LAB</text></svg></div>
    </div><div class="cfoot__half"></div>`;
  codeCell(f);
  codeWordmark(f, $('.cfoot__logo', f));
  // the diagonal turns while the card lifts: from Team's foot at the screen's foot to Team's foot at the screen's top (the
  // page's end), level a little before the end so the whole footer is seen
  let lifted = 0;
  const turn = () => f.style.setProperty('--fangle', (212 + 148 * Math.min(1, lifted / .85)).toFixed(3) + 'deg');
  turn();
  const ft = ScrollTrigger.create({ trigger: team, start: 'bottom bottom', end: 'bottom top', scrub: true, onUpdate: s => { lifted = s.progress; if (!ownTurn() && !glide.busy()) turn(); } });
  turnFns.push(turn);
  if (TURNS) {   // as on the first screen: slides turn the cover and the line while the page smooths a wheel mouse
    const angleAt = y => +(212 + 148 * Math.min(1, Math.min(1, Math.max(0, (y - ft.start) / ((ft.end - ft.start) || 1))) / .85)).toFixed(3);
    glide.ride($('.cfoot__half', f), angleAt, { frame: TURN });
    glide.ride($('.cfoot__grid i:nth-child(3)', f), angleAt, { frame: TURN, pseudo: '::before' });
  }
  // (where the browser turns the diagonal itself, the stylesheet gives the same stretch: the last screen before Team's foot reaches the top; styles.css, "The diagonal where…")
}
const UP = '$MBNQØW@&R8GD6S9ÖOH#ÉE5UK0ÄÅA2XP34ZC%VIF17YTJL*', LOW = UP.toLowerCase().replace(/[0-9@&#$%()[\]{}|\\/?!;*^]/g, '');
const RAMP = 'NO0A869452I3?!<>=+/:-· ';
const codeTexts = new Set(); let codeTimer = 0;
const codeTick = () => {
  const now = Date.now();
  codeTexts.forEach(k => {
    k.live.forEach((a, i) => {
      const h = quint(Math.min((now - a.t0) / a.dur, 1)), u = 1 - 2 * Math.abs(h - .5), ramp = a.lower ? LOW : UP;
      const p = Math.max(0, ramp.indexOf(a.lower ? a.c : a.c.toUpperCase())), far = p < ramp.length / 2 ? ramp.length - 1 : 0;
      k.chars[i] = ramp[Math.floor(p * (1 - u) + far * u)];
      if (h >= .99) { k.chars[i] = a.c; k.live.delete(i); }
    });
    k.el.textContent = k.chars.join('');
    if (!k.live.size) codeTexts.delete(k);
  });
  codeTimer = codeTexts.size ? setTimeout(codeTick, 25) : 0;
};
// one text in a monospace cell grid; the cells around (col, row) start their run unless already running
const codeText = (el, text) => ({ el, chars: [...text], live: new Map(), width: text.indexOf('\n') + 1 || text.length + 1 });
const codeHit = (k, col, row, dx, dy, dur) => {
  for (let y = row - dy; y <= row + dy; y++) for (let x = col - dx; x <= col + dx; x++) {
    if (x < 0 || y < 0 || x >= k.width - 1) continue;
    const i = y * k.width + x, c = k.chars[i];
    if (c === undefined || !c.trim() || k.live.has(i) || !(UP.includes(c.toUpperCase()) || LOW.includes(c))) continue;
    k.live.set(i, { t0: Date.now(), c, dur, lower: c === c.toLowerCase() && c !== c.toUpperCase() });
  }
  if (k.live.size) { codeTexts.add(k); if (!codeTimer) codeTick(); }
};
function ainoFooter() {
  const f = $('#contact'), link = (href, t, out) => `<a class="hover" href="${href}"${out ? ' target="_blank" rel="noopener"' : ''}><span class="up"><b>${t}</b><b>${t}</b></span></a>`;
  f.className = 'afoot sp';
  f.innerHTML = `<div class="afoot__logo"><svg viewBox="0 0 1000 137" preserveAspectRatio="none" role="img" aria-label="AI Art Lab"><text x="0" y="134" textLength="1000" lengthAdjust="spacingAndGlyphs">AI ART LAB</text></svg></div>
    <div class="afoot__row">
      <div class="afoot__col afoot__loc"><span>Luxembourg</span><span class="afoot__time"></span></div>
      <div class="afoot__col afoot__wide">${link('#top', 'Home')}${link('#philosophy', 'Philosophy')}</div>
      <div class="afoot__col">${link('#projects', 'Projects')}${link('#team', 'Team')}</div>
      <div class="afoot__col">${link('#contact', 'Contact')}${link('https://www.linkedin.com/in/fedra-fateh-69838534/', 'LinkedIn', true)}</div>
    </div>`;
  codeCell(f);
  luxClock($('.afoot__time', f));
  codeWordmark(f, $('.afoot__logo', f));
}

// the code cell: about 8 px, set so a whole number of characters fills the width, as Aino's
function codeCell(f) {
  const cell = () => { const w = f.clientWidth || innerWidth; f.style.setProperty('--ach', (w / Math.round(w / 8.1)) + 'px'); };
  cell(); addEventListener('resize', cell);
}
// Luxembourg's own time, "Monday 23:33:20"
function luxClock(time) {
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Luxembourg', weekday: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const clock = () => { const p = Object.fromEntries(fmt.formatToParts(new Date()).map(x => [x.type, x.value])); time.textContent = `${p.weekday} ${p.hour}:${p.minute}:${p.second}`; };
  clock(); setInterval(clock, 500);
}
// the AI ART LAB wordmark turns into code only while the pointer is on it (pointer screens only); f holds --ach
function codeWordmark(f, logo) {
  if (!matchMedia('(hover: hover)').matches) return;
  const svg = $('svg', logo), ach = () => parseFloat(getComputedStyle(f).getPropertyValue('--ach'));
  let art = null, k = null;
  const build = () => {
    const ch = ach(), line = 2 * ch, r = logo.getBoundingClientRect();
    const cols = Math.round(r.width / ch), rows = Math.round(r.height / line);
    if (!cols || !rows) return;
    // the wordmark as its svg draws it (Switzer 600 at 188 in a 1000 x 137 box, stretched to 1000 wide, 7-unit round stroke),
    // first as an image of Aino's logo size (719 px wide), then drawn down to one pixel per cell, as Aino draws its logo image
    const big = document.createElement('canvas'), bw = 719, bh = Math.round(719 * .137);
    big.width = bw; big.height = bh;
    const bg = big.getContext('2d');
    bg.fillStyle = '#fff'; bg.fillRect(0, 0, bw, bh);
    bg.scale(bw / 1000, bh / 137);
    bg.font = '600 188px Switzer, Helvetica, Arial, sans-serif';
    const w0 = bg.measureText('AI ART LAB').width;
    bg.scale(1000 / w0, 1);
    bg.fillStyle = bg.strokeStyle = '#000'; bg.lineWidth = 7; bg.lineJoin = 'round';
    bg.fillText('AI ART LAB', 0, 134); bg.strokeText('AI ART LAB', 0, 134);
    const cv = document.createElement('canvas'); cv.width = cols; cv.height = rows;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(big, 0, 0, cols, rows);
    const px = g.getImageData(0, 0, cols, rows).data;
    let s = '';
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) { const i = (y * cols + x) * 4; s += RAMP[Math.ceil(22 * (.21 * px[i] + .72 * px[i + 1] + .07 * px[i + 2]) / 255)]; }
      if (y < rows - 1) s += '\n';
    }
    art = document.createElement('div'); art.className = 'afoot__code'; art.setAttribute('aria-hidden', 'true'); art.textContent = s;
    logo.appendChild(art); svg.style.opacity = 0;
    k = codeText(art, s);
    art.addEventListener('mousemove', e => {
      const b = art.getBoundingClientRect();
      codeHit(k, Math.floor((e.clientX - b.left) / ch), Math.floor((e.clientY - b.top) / line), 2, 1, 2000);
    });
  };
  logo.addEventListener('mouseenter', () => { if (!art) build(); });
  logo.addEventListener('mouseleave', () => { if (art) { codeTexts.delete(k); art.remove(); art = k = null; } svg.style.opacity = ''; });
}

hero(); if (FILM) film(); menu(); stewart(); roadmap();
addEventListener('load', () => { if (smooth) lenis.resize(); if (!body.classList.contains('is-loading')) ScrollTrigger.refresh(); });   // while the opening is up, enter() measures
// The opening starts as soon as the fonts are in; the film is built while it plays (preloadB). Only where no such opening
// plays (reduced motion, #nointro, the first version behind ?load=a) the film is still built first, behind the opening's
// first moment: its files get at most FILM_WAIT after the fonts; if they are later, the page goes ahead and the film is
// built once the first screen is at rest.
const FILM_WAIT = 1500, wait = ms => new Promise(ok => setTimeout(ok, ms));
const atRest = fn => { const t = () => { if (settled && performance.now() - lastMove > 400) fn(); else setTimeout(t, 200); }; t(); };
const filmFirst = filmMake && (reduced || location.hash === '#nointro' || new URLSearchParams(location.search).get('load') === 'a');
(document.fonts ? document.fonts.ready : Promise.resolve())
  .then(() => filmFirst && Promise.race([filmFetched.then(() => true), wait(FILM_WAIT)]))
  .then(inTime => { if (inTime) return Promise.race([filmMake(), wait(2500)]); if (filmFirst) filmFetched.then(() => atRest(filmMake)); })   // (the 2.5 s is only a guard)
  .then(() => {
    ScrollTrigger.refresh();
    requestAnimationFrame(() => requestAnimationFrame(preload));   // on a fresh frame, so nothing done before is counted into the opening's first step
  });
portraits();
})();
