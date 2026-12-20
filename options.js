/*
 * Fanotech Class Recorder — options page
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  const $ = function (id) { return document.getElementById(id); };

  let settings = F.normalizeSettings(null);
  let toastTimer = null;

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    try {
      const ver = $('appVersion');
      const mf = chrome.runtime.getManifest();
      if (ver && mf) ver.textContent = 'v' + mf.version;
    } catch (e) {}

    if (new URLSearchParams(location.search).get('welcome') === '1') {
      $('welcome').hidden = false;
      try { history.replaceState(null, '', location.pathname); } catch (e) {}
    }

    try {
      const stored = await chrome.storage.local.get('settings');
      settings = F.normalizeSettings(stored && stored.settings);
    } catch (e) { settings = F.normalizeSettings(null); }

    $('patterns').value = (settings.patterns || []).join('\n');
    $('autoDownload').checked = settings.autoDownload !== false;

    $('btnSave').addEventListener('click', save);
    $('btnReset').addEventListener('click', resetPatterns);
    $('btnTest').addEventListener('click', testUrl);
    $('testUrl').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); testUrl(); }
    });
  }

  function parsePatterns() {
    const lines = $('patterns').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    const seen = new Set();
    const out = [];
    lines.forEach(function (l) { if (!seen.has(l)) { seen.add(l); out.push(l); } });
    return out;
  }

  function showToast(text) {
    const el = $('toast');
    el.textContent = text;
    el.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  async function save() {
    settings = F.normalizeSettings(Object.assign({}, settings, {
      patterns: parsePatterns(),
      autoDownload: $('autoDownload').checked,
    }));
    try {
      await chrome.storage.local.set({ settings: settings });
      showToast('تنظیمات ذخیره شد.');
    } catch (e) {
      showToast('ذخیره تنظیمات ناموفق بود.');
    }
  }

  function resetPatterns() {
    $('patterns').value = F.DEFAULT_PATTERNS.join('\n');
    showToast('الگوهای پیش‌فرض بازگردانده شد؛ برای اعمال، «ذخیره تنظیمات» را بزنید.');
  }

  function testUrl() {
    const url = $('testUrl').value.trim();
    const box = $('testResult');
    box.hidden = false;
    if (!url) {
      box.innerHTML = '<span class="chip chip-muted">آدرسی وارد نشده است</span>';
      return;
    }
    const fanotech = F.isFanotechClassUrl(url);
    const matched = F.urlMatches(url, parsePatterns());
    if (matched) {
      box.innerHTML = '<span class="chip chip-green">شناسایی می‌شود</span> ' +
        (fanotech ? '<span class="muted small">— لینک کلاس فنوتک است (شناسایی خودکار)</span>' : '<span class="muted small">— با یکی از الگوهای شما مطابقت دارد</span>');
    } else {
      box.innerHTML = '<span class="chip chip-muted">شناسایی نمی‌شود</span> ' +
        '<span class="muted small">— می‌توانید الگوی آن را به فهرست بالا اضافه کنید (البته ضبط دستی همین تب همیشه ممکن است)</span>';
    }
  }
})();
