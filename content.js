/*
 * Fanotech Class Recorder — content script
 * Watches the page URL (including SPA navigations) and tells the service worker when
 * the user is on a class page, so the toolbar icon shows a "class detected" badge.
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  if (!F) return;

  let patterns = F.DEFAULT_PATTERNS.slice();
  let matched = false;
  let started = false;
  let lastHref = location.href;

  function loadPatterns() {
    try {
      chrome.storage.local.get('settings').then(function (stored) {
        const s = F.normalizeSettings(stored && stored.settings);
        patterns = s.patterns;
        evaluate(true);
      }).catch(function () { evaluate(true); });
    } catch (e) {
      evaluate(true);
    }
  }

  function evaluate(force) {
    const now = F.urlMatches(location.href, patterns);
    if (!started) {
      started = true;
      matched = now;
      notify(now);
      return;
    }
    if (now !== matched || force) {
      const changed = now !== matched;
      matched = now;
      if (changed || force) notify(now);
    }
  }

  function notify(isMatch) {
    try {
      const p = chrome.runtime.sendMessage({
        to: 'background',
        type: isMatch ? 'CLASS_DETECTED' : 'CLASS_LEFT',
        url: location.href,
        title: document.title || '',
      });
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }

  try {
    chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
      if (msg && msg.to === 'content' && msg.type === 'PING_CLASS') {
        sendResponse({ matched: F.urlMatches(location.href, patterns), url: location.href });
      }
    });
  } catch (e) {}

  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area === 'local' && changes.settings) {
        const s = F.normalizeSettings(changes.settings.newValue);
        patterns = s.patterns;
        evaluate(false);
      }
    });
  } catch (e) {}

  // SPA navigation (history.pushState / replaceState) — poll the URL.
  setInterval(function () {
    if (location.href !== lastHref) {
      lastHref = location.href;
      evaluate(false);
    }
  }, 1000);

  window.addEventListener('popstate', function () { evaluate(false); });
  window.addEventListener('hashchange', function () { evaluate(false); });

  loadPatterns();
})();
