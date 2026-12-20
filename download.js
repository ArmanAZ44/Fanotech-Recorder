/*
 * Fanotech Class Recorder — download page
 * Builds the final file from the chunks stored in IndexedDB and starts the browser download.
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  const $ = function (id) { return document.getElementById(id); };

  const params = new URLSearchParams(location.search);
  const id = params.get('id');
  const auto = params.get('auto') === '1';

  let meta = null;
  let objectUrl = null;
  let building = false;

  document.addEventListener('DOMContentLoaded', init);

  async function init() {
    $('btnDownload').addEventListener('click', function () { startDownload(); });
    $('btnDelete').addEventListener('click', onDelete);
    window.addEventListener('pagehide', function () {
      if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (e) {} objectUrl = null; }
    });
    try {
      const ver = $('appVersion');
      const mf = chrome.runtime.getManifest();
      if (ver && mf) ver.textContent = 'v' + mf.version;
    } catch (e) {}

    if (!id) { showError('شناسه ضبط مشخص نیست.'); return; }

    try { meta = await F.idbGetRecording(id); } catch (e) { meta = null; }
    if (!meta) {
      showError('این ضبط پیدا نشد یا قبلاً از حافظه مرورگر حذف شده است.');
      return;
    }

    renderMeta();
    $('loadingCard').hidden = true;
    $('fileCard').hidden = false;
    document.title = (meta.name || 'دانلود ضبط کلاس') + ' — Fanotech Recorder';

    if (auto) startDownload();
  }

  function renderMeta() {
    $('fileName').textContent = meta.name || 'recording';
    $('fileExt').textContent = /mp4/i.test(String(meta.mime || '')) ? 'MP4' : 'WEBM';

    const box = $('fileMeta');
    box.textContent = '';
    const b = F.getBitrate(meta.bitrate);
    const stats = [
      ['کیفیت', (meta.quality || '') + 'p'],
      ['بیتریت', b ? b.label : '—'],
      ['حجم', F.formatBytes(meta.size || 0)],
      ['مدت', F.formatDuration(meta.durationMs || 0)],
    ];
    if (meta.width && meta.height) {
      stats.splice(1, 0, ['ابعاد', F.faNum(meta.width) + '×' + F.faNum(meta.height)]);
    }
    stats.forEach(function (pair) {
      const pill = document.createElement('span');
      pill.className = 'meta-pill';
      const key = document.createElement('span');
      key.className = 'meta-key';
      key.textContent = pair[0];
      const val = document.createElement('span');
      val.className = 'meta-val';
      val.textContent = pair[1];
      pill.appendChild(key);
      pill.appendChild(val);
      box.appendChild(pill);
    });
    try {
      // Jalali date + time in Iran (Asia/Tehran) — matches the date inside the file name.
      const date = F.formatIranDateTime(meta.createdAt, { style: 'full' });
      const pill = document.createElement('span');
      pill.className = 'meta-pill meta-date';
      pill.title = 'تاریخ و ساعت ثبت ضبط به وقت ایران (تقویم شمسی)';
      pill.textContent = 'زمان ضبط: ' + date;
      box.appendChild(pill);
    } catch (e) {}
  }

  function setStatus(text, kind) {
    const el = $('downloadStatus');
    if (!text) { el.hidden = true; el.textContent = ''; return; }
    el.hidden = false;
    el.className = 'status-line' + (kind === 'error' ? ' error' : (kind === 'ok' ? ' ok' : ''));
    el.textContent = text;
  }

  async function startDownload() {
    if (building) return;
    building = true;
    setStatus('در حال آماده‌سازی فایل برای دانلود…', 'info');
    try {
      const chunks = await F.idbGetChunks(id);
      if (!chunks.length) throw new Error('داده‌های ضبط در حافظه پیدا نشد.');
      if (objectUrl) { try { URL.revokeObjectURL(objectUrl); } catch (e) {} objectUrl = null; }
      const blob = new Blob(chunks, { type: meta.mime || 'video/webm' });
      objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = meta.name || 'class-recording.webm';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { a.remove(); } catch (e) {} }, 2000);
      setStatus('دانلود آغاز شد. اگر دانلود شروع نشد، دوباره روی «دانلود فایل» بزنید. تا پایان دانلود این تب را نبندید.', 'ok');
    } catch (err) {
      setStatus('آماده‌سازی فایل ناموفق بود: ' + String((err && err.message) || err), 'error');
    }
    building = false;
  }

  async function onDelete() {
    const btn = $('btnDelete');
    if (btn.dataset.confirm !== '1') {
      btn.dataset.confirm = '1';
      btn.textContent = 'مطمئنید؟ برای حذف دوباره کلیک کنید';
      setTimeout(function () {
        if (btn.dataset.confirm === '1') {
          btn.dataset.confirm = '';
          btn.textContent = 'حذف از حافظه مرورگر';
        }
      }, 4000);
      return;
    }
    btn.disabled = true;
    try { await F.idbDeleteRecording(id); } catch (e) {}
    setStatus('ضبط از حافظه مرورگر حذف شد. فایل دانلودشده روی کامپیوتر شما دست‌نخورده باقی می‌ماند.', 'ok');
    btn.textContent = 'حذف شد';
    $('btnDownload').disabled = true;
  }

  function showError(text) {
    $('loadingCard').hidden = true;
    $('fileCard').hidden = true;
    $('errorCard').hidden = false;
    $('errorText').textContent = text;
  }
})();
