import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// walkthrough.js is a classic browser script; load its pure helpers in a
// sandbox with a CommonJS-style module object and no document.
const sandbox = { module: { exports: {} } };
vm.runInNewContext(readFileSync(new URL('../walkthrough.js', import.meta.url), 'utf8'), sandbox);
const walk = sandbox.module.exports;

// Game-like 3D walkthrough guardrails: original procedural scene, real DOM
// hotspots, guided stations, live-data panel, motion/low-power fallback and
// external script only (live CSP is script-src 'self', no CDN).
test('walkthrough stations, hotspots, panel, minimap and controls exist', () => {
  assert.equal(walk.STATIONS.map(s => s.id).join(','), 'core,tasks,health,goals,focus');
  for (const id of ['core', 'tasks', 'health', 'goals', 'focus']) {
    assert.ok(html.includes('data-station="' + id + '"'), id + ' hotspot');
    assert.ok(html.includes('data-map="' + id + '"'), id + ' minimap dot');
  }
  for (const id of ['walkStage', 'walkCanvas', 'walkPanelTitle', 'walkMetric',
    'walkDetail', 'walkProgress', 'walkBarFill', 'walkMinimap', 'walkLive',
    'walkTour', 'walkPrev', 'walkNext', 'walkZoomIn', 'walkZoomOut',
    'walkReset', 'walkCalm', 'walkHelp']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' present');
  }
  assert.match(html, /id="walkLive" aria-live="polite"/);
  assert.match(html, /Arrow keys or WASD move between stations/);
  // Existing app survives untouched alongside the walkthrough.
  for (const id of ['cap', 'add', 'theme', 'ready', 'ringTxt', 'tasks', 'health', 'life', 'timer', 'orbitScene']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' preserved');
  }
});

test('walkthrough is CSP-safe: external script, no CDN, no inline handlers', () => {
  assert.ok(existsSync(new URL('../walkthrough.js', import.meta.url)));
  assert.match(html, /<script src="walkthrough\.js" defer><\/script>/);
  const js = readFileSync(new URL('../walkthrough.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /https?:\/\//, 'no network or CDN references');
  assert.doesNotMatch(html, /<script[^>]+src="https?:/i, 'no CDN scripts');
  assert.doesNotMatch(html, /\son(?:click|input|change|submit|load)=/i);
});

test('exploration inputs: drag orbit, wheel and pinch zoom, pan, keyboard', () => {
  const js = readFileSync(new URL('../walkthrough.js', import.meta.url), 'utf8');
  for (const needle of ['pointerdown', 'pointermove', 'wheel', 'shiftKey',
    'arrowright', "'d'", "key === '+'", "key === '0'", 'goToStation',
    'MutationObserver', 'prefers-reduced-motion', 'saveData', 'walk-calm']) {
    assert.ok(js.includes(needle), needle + ' wired');
  }
  assert.match(html, /\.walk-stage\.walk-calm \.walk-hotspot\{animation:none/);
  assert.match(html, /\.walk-hotspot\{[^}]*min-height:66px/, 'hotspots exceed 44px target');
  assert.match(html, /\.walk-dot\{[^}]*width:48px;height:48px/, 'minimap targets are 48px');
});

test('station geometry: tour order, front-facing yaw, projection depth', () => {
  assert.equal(walk.nextIndex(4, 1, 5), 0, 'Next wraps to Core');
  assert.equal(walk.nextIndex(0, -1, 5), 4, 'Prev wraps to Focus');
  assert.equal(walk.targetYaw(90), 0, 'Health starts front at yaw 0');
  assert.equal(walk.targetYaw(null), 0, 'Core has no ring yaw');
  assert.equal(walk.shortestTurn(350, 10), 20);
  assert.equal(walk.shortestTurn(10, 350), -20);
  const stage = { w: 800, h: 392 };
  const view = { yaw: 0, pitch: 52, zoom: 1, panX: 0, panY: 0 };
  const front = walk.projectPoint(walk.stationPoint(walk.STATIONS[2]), view, stage);
  const back = walk.projectPoint(walk.stationPoint(walk.STATIONS[4]), view, stage);
  assert.ok(front.depth > back.depth, 'front station is nearer');
  assert.ok(front.y > back.y, 'front station sits lower on stage');
  assert.ok(front.scale >= 0.92 && back.scale >= 0.92, 'hotspots never shrink below target size');
  const zoomed = walk.projectPoint(walk.stationPoint(walk.STATIONS[1]),
    { ...view, zoom: 2 }, stage);
  const normal = walk.projectPoint(walk.stationPoint(walk.STATIONS[1]), view, stage);
  assert.ok(Math.abs(zoomed.x - 400) > Math.abs(normal.x - 400), 'zoom spreads the ring');
});
