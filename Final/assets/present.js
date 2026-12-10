/* Presentation mode for poster day.
   P or the "Present" button toggles it (also ?present in the URL). Keys: 1-4 lab presets, ← / → previous / next stop,
   A starts or stops an automatic tour, Esc leaves. The tour pauses when someone touches the page and resumes after 45 s. */
(function () {
  'use strict';
  const root = document.documentElement;
  const $ = s => document.querySelector(s);
  const STOPS = ['#top', '.lead-fig', '#intro', '#method .fig', '#cka', '#glance', '.panel.lab', '#repro', '#stress', '#placebo', '#toy-panel', '#timing', '#untrained', '#measures', '#regions', '#discussion'];
  const PRESETS = ['paper', 'vision', 'placebo', 'ppl'];
  const TOUR = [
    { go: '#top', ms: 9000, say: 'The question and our answer' },
    { go: '.panel.lab', preset: 'paper', ms: 13000, say: '① A run that supports the claim' },
    { go: '.panel.lab', preset: 'vision', ms: 11000, say: '② A run the test cannot order' },
    { go: '.panel.lab', preset: 'placebo', ms: 13000, say: '③ The wrong model still "passes"' },
    { go: '.panel.lab', preset: 'ppl', ms: 13000, say: '④ Scored by perplexity, the order flips' },
    { go: '#placebo', ms: 11000, say: 'Placebo grid: 28 of 30 wrong pairs pass' },
    { go: '#toy-panel', play: '#toy-play', ms: 12000, say: 'Why accuracy lags' },
    { go: '#timing', ms: 11000, say: 'When each curve starts to rise' },
    { go: '#untrained', play: '#u-play', ms: 14000, say: 'Untrained networks are already aligned' },
    { go: '#measures', ms: 10000, say: 'The correlation is specific to CKA' },
    { go: '#regions', ms: 10000, say: 'One regional profile for every model' },
    { go: '#discussion', ms: 12000, say: 'Our answer' },
  ];
  const IDLE_MS = 45000;
  let on = false, stop = 0, tourOn = false, tourIdx = 0, tourTimer = null, idleTimer = null, hud = null;

  function target(sel) {
    const el = $(sel); if (!el) return null;
    return el.closest('figure, .panel, header') || el;
  }
  function go(sel) {
    const el = target(sel); if (!el) return;
    const big = el.offsetHeight > window.innerHeight * 0.7 || sel === '#top' || sel === '#intro' || sel === '#discussion' || sel === '.panel.lab';
    el.scrollIntoView({ behavior: 'smooth', block: big ? 'start' : 'center' });
  }
  function preset(name) { const b = $(`[data-preset="${name}"]`); if (b) b.click(); }
  function play(sel) { const b = $(sel); if (b && /▶/.test(b.textContent)) b.click(); }

  function makeHud() {
    hud = document.createElement('div');
    hud.className = 'present-hud';
    hud.innerHTML = `<div class="hud-text"><div class="hud-status" aria-live="polite"></div>
      <div class="hud-keys"><kbd>1</kbd>–<kbd>4</kbd> presets · <kbd>←</kbd><kbd>→</kbd> move · <kbd>A</kbd> tour · <kbd>Esc</kbd> exit</div></div>
      <div class="hud-btns"><button type="button" data-a="prev" aria-label="Previous">←</button><button type="button" data-a="tour">Auto tour</button><button type="button" data-a="next" aria-label="Next">→</button><button type="button" data-a="exit">Exit</button></div>`;
    hud.addEventListener('click', e => {
      const a = e.target.dataset && e.target.dataset.a; if (!a) return;
      e.stopPropagation();
      if (a === 'prev') move(-1); else if (a === 'next') move(1); else if (a === 'tour') toggleTour(); else if (a === 'exit') setOn(false);
    });
    document.body.appendChild(hud);
  }
  function status(msg) {
    if (!hud) return;
    hud.querySelector('.hud-status').textContent = msg;
    hud.querySelector('[data-a=tour]').textContent = tourOn ? '❚❚ Pause tour' : '▶ Auto tour';
  }

  function setOn(v) {
    on = v; root.classList.toggle('present', on);
    const b = document.getElementById('present-toggle');
    if (b) b.setAttribute('aria-pressed', String(on));
    if (on) { if (!hud) makeHud(); hud.hidden = false; status('Presentation mode'); }
    else { stopTour(); if (hud) hud.hidden = true; }
  }
  function move(d) {
    stopTour(true);
    stop = Math.max(0, Math.min(STOPS.length - 1, stop + d));
    go(STOPS[stop]); status(`Stop ${stop + 1} of ${STOPS.length}`);
  }

  function runStep() {
    const s = TOUR[tourIdx % TOUR.length];
    if (s.preset) preset(s.preset);
    go(s.go);
    if (s.play) setTimeout(() => play(s.play), 900);
    status(`Auto tour · ${s.say}`);
    tourTimer = setTimeout(() => { tourIdx = (tourIdx + 1) % TOUR.length; runStep(); }, s.ms);
  }
  function startTour() { if (!on) setOn(true); tourOn = true; clearTimeout(idleTimer); clearTimeout(tourTimer); runStep(); }
  function stopTour(byUser) {
    clearTimeout(tourTimer); tourTimer = null;
    if (!byUser) { tourOn = false; clearTimeout(idleTimer); }
    status(tourOn ? 'Auto tour paused · resumes after 45 s without input' : 'Presentation mode');
  }
  function toggleTour() { if (tourOn && tourTimer) stopTour(false); else startTour(); }
  // Someone touched the page: pause the tour, and resume it once the page has been idle for a while.
  function userActivity() {
    if (!tourOn) return;
    if (tourTimer) stopTour(true);
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => { if (tourOn && on) runStep(); }, IDLE_MS);
  }

  function init() {
    const b = document.getElementById('present-toggle');
    if (b) b.addEventListener('click', () => setOn(!on));
    document.addEventListener('keydown', e => {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key;
      if (k === 'p' || k === 'P') { setOn(!on); e.preventDefault(); return; }
      if (!on) return;
      if (k >= '1' && k <= '4') { stopTour(true); userActivity(); preset(PRESETS[+k - 1]); go('.panel.lab'); stop = STOPS.indexOf('.panel.lab'); status(`Preset ${k}`); e.preventDefault(); }
      else if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') { move(1); userActivity(); e.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp') { move(-1); userActivity(); e.preventDefault(); }
      else if (k === 'a' || k === 'A') { toggleTour(); e.preventDefault(); }
      else if (k === 'Escape') setOn(false);
    });
    ['pointerdown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, e => { if (hud && hud.contains(e.target)) return; userActivity(); }, { passive: true }));
    const q = new URLSearchParams(location.search);
    if (q.has('present') || location.hash === '#present') { setOn(true); if (q.get('present') === 'tour') startTour(); }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
