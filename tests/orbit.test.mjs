import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

// 3D overhaul guardrails: decorative scene, DOM status mirror, motion and
// low-power fallbacks, external script only (live CSP is script-src 'self').
test('orbit scene is decorative with status mirrored in DOM text', () => {
  assert.match(html, /id="orbitScene" aria-hidden="true"/);
  assert.match(html, /id="orbitStatus" aria-live="polite"/);
  for (const sat of ['sat-tasks', 'sat-health', 'sat-goals', 'sat-focus']) {
    assert.ok(html.includes(sat), sat + ' satellite present');
  }
  // Existing controls, IDs and footer survive the overhaul.
  for (const id of ['cap', 'add', 'theme', 'ready', 'ring', 'ringTxt', 'sleep', 'energy', 'mood', 'tasks', 'plan', 'health', 'life', 'timer', 'weekly']) {
    assert.ok(html.includes('id="' + id + '"'), id + ' preserved');
  }
  assert.ok(html.includes('© Ronee Medhi'), 'footer preserved');
});

test('orbit motion fallbacks and external driver', () => {
  assert.match(html, /@media\(prefers-reduced-motion:reduce\)\{\.orbit-sat\{animation:none/);
  assert.match(html, /\.orbit-scene\.orbit-paused \.orbit-sat\{animation-play-state:paused\}/);
  assert.match(html, /\.orbit-scene\.orbit-static \.orbit-sat\{animation:none\}/);
  assert.ok(existsSync(new URL('../orbit.js', import.meta.url)), 'orbit.js exists');
  assert.match(html, /<script src="orbit\.js" defer><\/script>/);
  const js = readFileSync(new URL('../orbit.js', import.meta.url), 'utf8');
  assert.match(js, /IntersectionObserver/, 'pauses off-screen');
  assert.match(js, /visibilitychange/, 'pauses in hidden tab');
  assert.match(js, /saveData/, 'low-power fallback');
});
