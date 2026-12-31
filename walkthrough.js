/* DayOrbit 3D walkthrough: an original, game-like exploration layer over the
   readiness orbit. Procedural canvas scenery plus real DOM hotspot buttons,
   so every station is keyboard reachable and every value shown is mirrored
   in the info panel text. No libraries, no network, external file only
   (live CSP is script-src 'self'). Existing app state is only read from the
   DOM, never written, so capture, persistence and timers are untouched. */
(function () {
  'use strict';

  var STATIONS = [
    { id: 'core', label: 'Core', icon: '◉', angle: null, tagline: 'Your readiness core',
      blurb: 'Sleep, energy, mood, water and movement combine into one readiness score. Everything else orbits this number.' },
    { id: 'tasks', label: 'Tasks', icon: '✓', angle: 0, tagline: 'Smart-prioritised work',
      blurb: 'Tasks are scored on urgency, importance, duration and readiness, then sized into your adaptive plan.' },
    { id: 'health', label: 'Health', icon: '♥', angle: 90, tagline: 'Water, movement, fuel',
      blurb: 'Water, workouts, supplements and food logged in your sentence land here and lift your readiness.' },
    { id: 'goals', label: 'Goals', icon: '◎', angle: 180, tagline: 'Books, people, goals',
      blurb: 'Reading, people and longer goals, with a forecast ETA at your current pace and your streak.' },
    { id: 'focus', label: 'Focus', icon: '◆', angle: 270, tagline: 'One orbit at a time',
      blurb: 'A deep-work timer sized to the day you actually have. Start it from the Focus timer card below.' }
  ];
  var DEFAULT_VIEW = { yaw: -18, pitch: 52, zoom: 1, panX: 0, panY: 0 };
  var ZOOM_MIN = 0.65, ZOOM_MAX = 2.2, PITCH_MIN = 24, PITCH_MAX = 72;

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, isFinite(n) ? n : lo)); }
  function nextIndex(i, dir, total) { return ((i + dir) % total + total) % total; }
  /* Yaw that brings a ring station to the front-centre of the stage. */
  function targetYaw(angle) { return angle === null ? 0 : angle - 90; }
  /* Shortest signed turn from one yaw to another, in degrees. */
  function shortestTurn(from, to) {
    var d = ((to - from) % 360 + 540) % 360 - 180;
    return d === -180 ? 180 : d;
  }
  /* Project a world point (x right, y up, z toward viewer, ring radius 1)
     to stage pixels. Pure, so the geometry is unit-testable. */
  function projectPoint(p, view, stage) {
    var yaw = view.yaw * Math.PI / 180, pitch = view.pitch * Math.PI / 180;
    var x1 = p.x * Math.cos(yaw) + p.z * Math.sin(yaw);
    var z1 = -p.x * Math.sin(yaw) + p.z * Math.cos(yaw);
    var depth = z1 * Math.cos(pitch) + p.y * Math.sin(pitch);
    var focal = 3.2;
    var persp = focal / (focal - depth * 0.55);
    var r = Math.min(stage.w * 0.31, stage.h * 0.36) * view.zoom * persp;
    return {
      x: stage.w / 2 + view.panX + x1 * r,
      y: stage.h * 0.54 + view.panY + (z1 * Math.sin(pitch) - p.y * Math.cos(pitch)) * r,
      depth: depth,
      scale: clamp(0.92 + depth * 0.22, 0.92, 1.3) * clamp(view.zoom, 0.92, 1.25)
    };
  }
  function stationPoint(station) {
    if (station.angle === null) return { x: 0, y: 0.34, z: 0 };
    var a = station.angle * Math.PI / 180;
    return { x: Math.cos(a), y: 0.16, z: Math.sin(a) };
  }

  var api = { STATIONS: STATIONS, DEFAULT_VIEW: DEFAULT_VIEW, clamp: clamp,
    nextIndex: nextIndex, targetYaw: targetYaw, shortestTurn: shortestTurn,
    projectPoint: projectPoint, stationPoint: stationPoint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  var stage = document.getElementById('walkStage');
  if (!stage) return;
  var canvas = document.getElementById('walkCanvas');
  var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  var hotspots = {};
  STATIONS.forEach(function (s) {
    hotspots[s.id] = stage.querySelector('[data-station="' + s.id + '"]');
  });
  var els = {
    title: document.getElementById('walkPanelTitle'),
    tagline: document.getElementById('walkPanelTag'),
    metric: document.getElementById('walkMetric'),
    detail: document.getElementById('walkDetail'),
    blurb: document.getElementById('walkBlurb'),
    progress: document.getElementById('walkProgress'),
    bar: document.getElementById('walkBarFill'),
    live: document.getElementById('walkLive'),
    prev: document.getElementById('walkPrev'),
    next: document.getElementById('walkNext'),
    tour: document.getElementById('walkTour'),
    zoomIn: document.getElementById('walkZoomIn'),
    zoomOut: document.getElementById('walkZoomOut'),
    reset: document.getElementById('walkReset'),
    calm: document.getElementById('walkCalm'),
    minimap: document.getElementById('walkMinimap'),
    calmNote: document.getElementById('walkCalmNote')
  };

  var view = { yaw: DEFAULT_VIEW.yaw, pitch: DEFAULT_VIEW.pitch, zoom: 1, panX: 0, panY: 0 };
  var current = 0;
  var visited = { core: true };
  var calm = false;
  try {
    var conn = navigator.connection;
    calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      !!(conn && conn.saveData) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2);
  } catch (e) { /* capability checks are best-effort only */ }

  /* ---------- live data, read from the existing app DOM ---------- */
  function text(id) { var el = document.getElementById(id); return el ? el.textContent.trim() : ''; }
  function boxes(scopeId) {
    var scope = document.getElementById(scopeId);
    if (!scope) return { done: 0, total: 0, next: '' };
    var inputs = scope.querySelectorAll('input[type=checkbox]');
    var done = 0, next = '';
    inputs.forEach(function (input) {
      if (input.checked) done++;
      else if (!next) {
        var row = input.closest('.item');
        var span = row && row.querySelector('span');
        next = span ? span.textContent.trim() : '';
      }
    });
    return { done: done, total: inputs.length, next: next };
  }
  function liveData(id) {
    var ready = text('ready') || '0', pct = text('ringTxt') || '0%';
    if (id === 'core') return { metric: ready + ' readiness', chip: ready,
      detail: pct + ' of today complete. ' + (text('readyNote') || '') };
    if (id === 'tasks') {
      var t = boxes('tasks');
      return { metric: t.done + ' of ' + t.total + ' tasks done', chip: t.done + '/' + t.total + ' done',
        detail: t.total === 0 ? 'No tasks yet. Capture your day in one sentence above.'
          : t.next ? 'Next up: ' + t.next : 'Every task ticked off. The orbit is clear.' };
    }
    if (id === 'health') {
      var h = text('health');
      var water = (h.match(/Water\s*([\d,]+)\s*ml/) || [])[1] || '0';
      var move = (h.match(/Movement\s*([\d,]+)\s*min/) || [])[1] || '0';
      return { metric: water + ' ml water · ' + move + ' min movement', chip: water + ' ml',
        detail: 'Water goal 2000 ml. Readiness is ' + ready + ' and ' + pct + ' of today is complete.' };
    }
    if (id === 'goals') {
      var g = boxes('life');
      var fc = (text('life').match(/Goal forecast:\s*([\d]+%)/) || [])[1];
      return { metric: g.done + ' of ' + g.total + ' goal items done', chip: g.done + '/' + g.total + ' done',
        detail: (fc ? 'Goal forecast: ' + fc + ' there. ' : '') +
          (g.next ? 'Next: ' + g.next : 'Books, people and goals land here from your sentence.') };
    }
    var len = document.getElementById('tLen');
    return { metric: (text('timer') || '25:00') + ' on the timer', chip: text('timer') || '25:00',
      detail: 'Session length ' + (len ? len.value : '25') + ' minutes. ' + (text('focusNote') || '') };
  }

  /* ---------- rendering ---------- */
  function stageSize() { return { w: stage.clientWidth || 320, h: stage.clientHeight || 320 }; }
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  function drawScenery() {
    if (!ctx) return;
    var size = stageSize(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(size.w * dpr) || canvas.height !== Math.round(size.h * dpr)) {
      canvas.width = Math.round(size.w * dpr); canvas.height = Math.round(size.h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    var ring = cssVar('--chip-border') || '#7c6cc9';
    var accent = cssVar('--accent') || '#22d3ee';
    /* Deterministic starfield, denser near the top of the stage. */
    ctx.fillStyle = accent;
    for (var i = 0; i < 46; i++) {
      var sx = ((i * 137.5) % 100) / 100 * size.w;
      var sy = ((i * 89.3) % 62) / 100 * size.h;
      ctx.globalAlpha = 0.14 + ((i * 7) % 10) / 42;
      ctx.beginPath(); ctx.arc(sx, sy, i % 5 === 0 ? 1.8 : 1.1, 0, 6.284); ctx.fill();
    }
    ctx.globalAlpha = 1;
    /* Floor rings and spokes, projected through the same camera. */
    [0.45, 0.72, 1].forEach(function (radius, ri) {
      ctx.strokeStyle = ring; ctx.globalAlpha = ri === 2 ? 0.75 : 0.4;
      ctx.lineWidth = ri === 2 ? 2 : 1.25;
      ctx.setLineDash(ri === 1 ? [5, 6] : []);
      ctx.beginPath();
      for (var step = 0; step <= 56; step++) {
        var a = step / 56 * Math.PI * 2;
        var p = projectPoint({ x: Math.cos(a) * radius, y: 0, z: Math.sin(a) * radius }, view, size);
        if (step === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    });
    ctx.setLineDash([]); ctx.globalAlpha = 0.45; ctx.strokeStyle = ring; ctx.lineWidth = 1.25;
    var coreBase = projectPoint({ x: 0, y: 0, z: 0 }, view, size);
    STATIONS.slice(1).forEach(function (s) {
      var a = s.angle * Math.PI / 180;
      var p = projectPoint({ x: Math.cos(a), y: 0, z: Math.sin(a) }, view, size);
      ctx.beginPath(); ctx.moveTo(coreBase.x, coreBase.y); ctx.lineTo(p.x, p.y); ctx.stroke();
      /* Landing pad under each structure. */
      ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, 30 * p.scale, 9 * p.scale, 0, 0, 6.284); ctx.stroke();
      ctx.globalAlpha = 0.45;
    });
    ctx.globalAlpha = 1;
  }
  function render() {
    var size = stageSize();
    drawScenery();
    STATIONS.forEach(function (s) {
      var el = hotspots[s.id]; if (!el) return;
      var p = projectPoint(stationPoint(s), view, size);
      el.style.left = p.x.toFixed(1) + 'px';
      el.style.top = p.y.toFixed(1) + 'px';
      el.style.transform = 'translate(-50%,-100%) scale(' + p.scale.toFixed(3) + ')';
      el.style.zIndex = String(10 + Math.round((p.depth + 1) * 10));
      el.classList.toggle('is-active', STATIONS[current].id === s.id);
      el.setAttribute('aria-pressed', String(STATIONS[current].id === s.id));
    });
    stage.dataset.yaw = String(Math.round(view.yaw));
    stage.dataset.pitch = String(Math.round(view.pitch));
    stage.dataset.zoom = view.zoom.toFixed(2);
    stage.dataset.station = STATIONS[current].id;
  }
  var rafQueued = false;
  function queueRender() {
    if (rafQueued) return; rafQueued = true;
    requestAnimationFrame(function () { rafQueued = false; render(); });
  }

  /* ---------- station selection and panel ---------- */
  function exploredCount() { return STATIONS.filter(function (s) { return visited[s.id]; }).length; }
  function syncPanel(announce) {
    var s = STATIONS[current], data = liveData(s.id);
    if (els.title) els.title.textContent = s.icon + ' ' + s.label + ' station';
    if (els.tagline) els.tagline.textContent = s.tagline;
    if (els.metric) els.metric.textContent = data.metric;
    if (els.detail) els.detail.textContent = data.detail;
    if (els.blurb) els.blurb.textContent = s.blurb;
    var explored = exploredCount();
    if (els.progress) {
      els.progress.textContent = 'Station ' + (current + 1) + ' of ' + STATIONS.length +
        ' · Explored ' + explored + ' of ' + STATIONS.length +
        (explored === STATIONS.length ? ' · Orbit fully explored' : '');
    }
    if (els.bar) els.bar.style.width = (explored / STATIONS.length * 100) + '%';
    STATIONS.forEach(function (st) {
      var chip = hotspots[st.id] && hotspots[st.id].querySelector('.walk-value');
      if (chip) chip.textContent = liveData(st.id).chip;
      var dot = els.minimap && els.minimap.querySelector('[data-map="' + st.id + '"]');
      if (dot) {
        dot.classList.toggle('is-active', st.id === s.id);
        dot.classList.toggle('is-visited', !!visited[st.id]);
        dot.setAttribute('aria-label', 'Go to ' + st.label + ' station' +
          (visited[st.id] ? ', explored' : ''));
      }
    });
    if (announce && els.live) {
      els.live.textContent = s.label + ' station. ' + data.metric + '. ' + data.detail;
    }
  }
  var tween = null;
  function animateView(to, done) {
    if (tween) cancelAnimationFrame(tween);
    if (calm) { Object.assign(view, to); render(); if (done) done(); return; }
    var from = { yaw: view.yaw, pitch: view.pitch, zoom: view.zoom, panX: view.panX, panY: view.panY };
    var start = null, duration = 620;
    function frame(ts) {
      if (!start) start = ts;
      var t = clamp((ts - start) / duration, 0, 1);
      var ease = 1 - Math.pow(1 - t, 3);
      ['yaw', 'pitch', 'zoom', 'panX', 'panY'].forEach(function (k) {
        view[k] = from[k] + (to[k] - from[k]) * ease;
      });
      render();
      if (t < 1) tween = requestAnimationFrame(frame);
      else { tween = null; if (done) done(); }
    }
    tween = requestAnimationFrame(frame);
  }
  function goToStation(index, opts) {
    opts = opts || {};
    current = nextIndex(index, 0, STATIONS.length);
    var s = STATIONS[current];
    visited[s.id] = true;
    var toYaw = view.yaw + shortestTurn(view.yaw, targetYaw(s.angle));
    animateView({ yaw: s.angle === null ? view.yaw : toYaw, pitch: 52,
      zoom: s.angle === null ? 1.2 : 1.14, panX: 0, panY: 4 });
    syncPanel(opts.announce !== false);
    render();
    if (opts.focus && hotspots[s.id]) hotspots[s.id].focus({ preventScroll: true });
  }
  function resetView() {
    animateView({ yaw: DEFAULT_VIEW.yaw, pitch: DEFAULT_VIEW.pitch, zoom: 1, panX: 0, panY: 0 });
    if (els.live) els.live.textContent = 'View reset. Drag to orbit, or use Next station for the guided tour.';
  }
  function zoomBy(factor) {
    view.zoom = clamp(view.zoom * factor, ZOOM_MIN, ZOOM_MAX);
    queueRender();
  }

  /* ---------- pointer exploration: drag orbit, shift-drag pan, pinch ---------- */
  var pointers = new Map();
  var dragMoved = 0, dragEndedAt = 0, lastPinch = 0, lastMid = null;
  stage.addEventListener('pointerdown', function (e) {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    dragMoved = 0; lastPinch = 0; lastMid = null;
    if (tween) { cancelAnimationFrame(tween); tween = null; }
  });
  window.addEventListener('pointermove', function (e) {
    if (!pointers.has(e.pointerId)) return;
    var prev = pointers.get(e.pointerId);
    var dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      var pts = Array.from(pointers.values());
      var dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      var mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (lastPinch > 0) zoomBy(dist / lastPinch);
      if (lastMid) { view.panX += mid.x - lastMid.x; view.panY += mid.y - lastMid.y; }
      lastPinch = dist; lastMid = mid; dragMoved += Math.abs(dx) + Math.abs(dy);
      queueRender();
      return;
    }
    if (pointers.size !== 1) return;
    dragMoved += Math.abs(dx) + Math.abs(dy);
    if (e.shiftKey || e.button === 2) { view.panX += dx; view.panY += dy; }
    else {
      view.yaw += dx * 0.35;
      view.pitch = clamp(view.pitch + dy * 0.22, PITCH_MIN, PITCH_MAX);
    }
    view.panX = clamp(view.panX, -220, 220);
    view.panY = clamp(view.panY, -160, 160);
    queueRender();
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) dragEndedAt = Date.now();
    if (pointers.size < 2) { lastPinch = 0; lastMid = null; }
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  stage.addEventListener('contextmenu', function (e) { if (e.shiftKey) e.preventDefault(); });
  stage.addEventListener('wheel', function (e) {
    e.preventDefault();
    zoomBy(Math.exp(-e.deltaY * 0.0014));
  }, { passive: false });
  /* A drag that ends on a hotspot must not also select it. */
  stage.addEventListener('click', function (e) {
    /* Only the click fired immediately after a drag is suppressed; a later
       genuine tap on a hotspot must still select it. */
    if (dragMoved > 7 && Date.now() - dragEndedAt < 350) {
      e.preventDefault(); e.stopPropagation();
    }
    dragMoved = 0;
  }, true);

  STATIONS.forEach(function (s, i) {
    var el = hotspots[s.id];
    if (el) el.addEventListener('click', function () { goToStation(i); });
    var dot = els.minimap && els.minimap.querySelector('[data-map="' + s.id + '"]');
    if (dot) dot.addEventListener('click', function () { goToStation(i); });
  });
  if (els.prev) els.prev.addEventListener('click', function () { goToStation(current - 1); });
  if (els.next) els.next.addEventListener('click', function () { goToStation(current + 1); });
  if (els.tour) els.tour.addEventListener('click', function () { goToStation(0); });
  if (els.zoomIn) els.zoomIn.addEventListener('click', function () { zoomBy(1.22); });
  if (els.zoomOut) els.zoomOut.addEventListener('click', function () { zoomBy(1 / 1.22); });
  if (els.reset) els.reset.addEventListener('click', resetView);

  function applyCalm() {
    stage.classList.toggle('walk-calm', calm);
    if (els.calm) {
      els.calm.setAttribute('aria-pressed', String(calm));
      els.calm.textContent = calm ? 'Calm mode on' : 'Calm mode';
    }
    if (els.calmNote) {
      els.calmNote.textContent = calm
        ? 'Calm mode: transitions and pulsing are off. Every station, control and value still works.'
        : '';
    }
    render();
  }
  if (els.calm) els.calm.addEventListener('click', function () { calm = !calm; applyCalm(); });

  /* Keyboard: WASD and arrows move between stations, + and - zoom, 0 resets.
     Scoped to the stage and its hotspots so typing elsewhere is untouched. */
  stage.addEventListener('keydown', function (e) {
    var key = e.key.toLowerCase();
    var next = ['arrowright', 'arrowdown', 'd', 's'].indexOf(key) !== -1;
    var prev = ['arrowleft', 'arrowup', 'a', 'w'].indexOf(key) !== -1;
    if (next || prev) {
      e.preventDefault();
      goToStation(current + (next ? 1 : -1), { focus: true });
    } else if (key === '+' || key === '=') { e.preventDefault(); zoomBy(1.22); }
    else if (key === '-' || key === '_') { e.preventDefault(); zoomBy(1 / 1.22); }
    else if (key === '0') { e.preventDefault(); resetView(); }
    else if (key === 'home') { e.preventDefault(); goToStation(0, { focus: true }); }
    else if (key === 'end') { e.preventDefault(); goToStation(STATIONS.length - 1, { focus: true }); }
  });

  /* Stay in sync with the live app: sliders, ticking, capture, timer, theme. */
  if ('MutationObserver' in window) {
    var mo = new MutationObserver(function () { syncPanel(false); queueRender(); });
    ['ready', 'ringTxt', 'tasks', 'health', 'life', 'timer', 'focusNote'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) mo.observe(el, { childList: true, characterData: true, subtree: true });
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }
  if ('ResizeObserver' in window) new ResizeObserver(queueRender).observe(stage);
  window.addEventListener('resize', queueRender);

  applyCalm();
  syncPanel(false);
  render();
})();
