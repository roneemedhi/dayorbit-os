/* Decorative 3D orbit scene driver.
   The scene is aria-hidden; every value it shows is mirrored in DOM text
   (#ready, #ringTxt and #orbitStatus). This file only reads existing state
   from the DOM, so app.js behaviour and local persistence are untouched. */
(function () {
  var scene = document.getElementById('orbitScene');
  if (!scene) return;
  var core = document.getElementById('orbitCore');
  var status = document.getElementById('orbitStatus');
  var readyEl = document.getElementById('ready');
  var ringEl = document.getElementById('ringTxt');

  function clamp(n) { return Math.max(0, Math.min(100, isFinite(n) ? n : 0)); }

  function sync() {
    var ready = clamp(parseInt(readyEl && readyEl.textContent, 10));
    var pct = clamp(parseInt(ringEl && ringEl.textContent, 10));
    if (core) core.textContent = String(ready);
    /* State brightens the scene: readiness drives the core glow,
       completion drives how strongly the satellites shine. */
    scene.style.setProperty('--core-glow', (0.25 + ready / 100 * 0.95).toFixed(2));
    scene.style.setProperty('--sat-glow', (0.15 + pct / 100 * 0.95).toFixed(2));
    scene.dataset.tier = ready >= 75 ? 'strong' : ready >= 50 ? 'steady' : 'low';
    if (status) {
      var note = ready >= 75 ? 'Strong orbit. Protect the big task.'
        : ready >= 50 ? 'Steady orbit. Short wins first.'
        : 'Low battery. A lighter orbit today.';
      status.textContent = 'Readiness ' + ready + ', ' + pct +
        '% of today complete. Tasks, health, goals and focus circle your core. ' + note;
    }
  }

  /* Low-power / data-saver fallback: hold a still ring instead of animating. */
  try {
    var conn = navigator.connection;
    var lowPower = (conn && conn.saveData) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) ||
      (navigator.deviceMemory && navigator.deviceMemory <= 2);
    if (lowPower) scene.classList.add('orbit-static');
  } catch (e) { /* capability checks are best-effort only */ }

  /* Pause when the scene is off-screen or the tab is hidden. */
  var onScreen = true;
  function applyPause() {
    scene.classList.toggle('orbit-paused', !onScreen || document.hidden);
  }
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[0].isIntersecting;
      applyPause();
    }, { threshold: 0.05 }).observe(scene);
  }
  document.addEventListener('visibilitychange', applyPause);

  /* Follow app.js renders (sliders, ticking items, capture, clear). */
  if ('MutationObserver' in window) {
    var mo = new MutationObserver(sync);
    [readyEl, ringEl].forEach(function (el) {
      if (el) mo.observe(el, { childList: true, characterData: true, subtree: true });
    });
  }
  sync();
  applyPause();
})();
