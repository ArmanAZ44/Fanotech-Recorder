/*
 * Fanotech Class Recorder — popup UI
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  const $ = function (id) { return document.getElementById(id); };

  const els = {};
  let state = { status: 'idle' };
  let activeTab = null;
  let settings = F.normalizeSettings(null);
  let recent = [];
  let restricted = false;
  let matched = false;
  let busy = false;
  let transient = null;   // { level, text } shown in the message box
  let lastError = null;
  let tickHandle = null;
  let pendingDelete = { id: null, timer: null };

  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Icons are built with DOM APIs instead of raw HTML strings so Mozilla's add-on
  // validator reports no UNSAFE_VAR_ASSIGNMENT warnings.
  function makeSvgIcon(size, strokeWidth, parts) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    parts.forEach(function (part) {
      const el = document.createElementNS(SVG_NS, part.tag);
      Object.keys(part.attrs).forEach(function (key) { el.setAttribute(key, part.attrs[key]); });
      svg.appendChild(el);
    });
    return svg;
  }

  function iconNode(kind) {
    if (kind === 'download') {
      return makeSvgIcon(15, 2, [
        { tag: 'path', attrs: { d: 'M12 3v12' } },
        { tag: 'path', attrs: { d: 'm7 10 5 5 5-5' } },
        { tag: 'path', attrs: { d: 'M5 21h14' } },
      ]);
    }
    if (kind === 'trash') {
      return makeSvgIcon(15, 2, [
        { tag: 'path', attrs: { d: 'M3 6h18' } },
        { tag: 'path', attrs: { d: 'M8 6V4h8v2' } },
        { tag: 'path', attrs: { d: 'M6 6l1 14h10l1-14' } },
      ]);
    }
    return makeSvgIcon(17, 1.9, [
      { tag: 'rect', attrs: { x: '3', y: '5', width: '13', height: '14', rx: '3' } },
      { tag: 'path', attrs: { d: 'm16 10 5-3v10l-5-3' } },
    ]);
  }

  document.addEventListener('DOMContentLoaded', init);

  /* ----------------------------- init ----------------------------- */

  async function init() {
    cacheEls();
    bindEvents();
    bindSegments();
    chrome.runtime.onMessage.addListener(onRuntimeMessage);

    try {
      const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = (tabs && tabs[0]) || null;
    } catch (e) { activeTab = null; }

    try {
      const stored = await chrome.storage.local.get('settings');
      settings = F.normalizeSettings(stored && stored.settings);
    } catch (e) { settings = F.normalizeSettings(null); }
    applySettingsToUI();

    const resp = await sendBg({ type: 'GET_STATE' });
    if (resp && resp.ok) {
      state = resp.state || { status: 'idle' };
      lastError = resp.lastError || null;
    }

    // Warm up the offscreen recorder so that "start" is instant.
    sendBg({ type: 'PREPARE_OFFSCREEN' }).catch(function () {});

    evaluatePage();
    await refreshRecordings();
    render();
    renderRecent();
    tickClock();

    tickHandle = setInterval(function () {
      updateTimer();
      tickClock();
    }, 500);
  }

  function cacheEls() {
    [
      'btnOptions', 'detectChip', 'pageTitle', 'messageBox', 'messageText', 'messageClose',
      'idlePanel', 'qualityGroup', 'bitrateGroup', 'formatGroup', 'estimate', 'estimateText',
      'btnStart', 'btnStartLabel', 'startHint',
      'activePanel', 'timer', 'recStatusText', 'recMeta', 'otherTabNote', 'btnPause', 'btnStop',
      'savingPanel', 'recentList', 'recentCount',
      'iranClockDate', 'iranClockTime', 'linkTelegram', 'linkGithub',
    ].forEach(function (id) { els[id] = $(id); });
  }

  function bindEvents() {
    els.btnStart.addEventListener('click', onStartClick);
    els.btnStop.addEventListener('click', onStopClick);
    els.btnPause.addEventListener('click', onPauseClick);
    els.btnOptions.addEventListener('click', function () {
      try { chrome.runtime.openOptionsPage(); } catch (e) {}
      window.close();
    });
    els.messageClose.addEventListener('click', onDismissMessage);
    els.recentList.addEventListener('click', onRecentClick);
    [els.linkTelegram, els.linkGithub].forEach(function (link) {
      if (!link) return;
      link.addEventListener('click', function (ev) {
        ev.preventDefault();
        openExternal(link.getAttribute('href'));
      });
    });
  }

  function openExternal(url) {
    if (!url) return;
    const fallback = function () {
      try { window.open(url, '_blank', 'noopener'); } catch (e2) {}
    };
    try {
      const p = chrome.tabs.create({ url: url });
      if (p && typeof p.catch === 'function') p.catch(fallback);
    } catch (e) {
      fallback();
    }
  }

  // Live Jalali date + Iran time in the footer.
  function tickClock() {
    if (!els.iranClockDate || !els.iranClockTime) return;
    const now = new Date();
    els.iranClockDate.textContent = F.formatIranDateTime(now, { style: 'dateFull' });
    els.iranClockTime.textContent = F.formatIranDateTime(now, { style: 'timeSec' });
  }

  /* ----------------------------- segmented settings ----------------------------- */

  function bindSegments() {
    [els.qualityGroup, els.bitrateGroup, els.formatGroup].forEach(function (group) {
      group.addEventListener('click', function (ev) {
        const btn = ev.target.closest('.seg-btn');
        if (!btn || !group.contains(btn)) return;
        if (btn.getAttribute('aria-checked') === 'true') return;
        setSegmentValue(group, btn.dataset.value);
        onSettingChange();
      });
      // RTL: ArrowLeft moves forward, ArrowRight moves backward.
      group.addEventListener('keydown', function (ev) {
        const key = ev.key;
        if (key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'ArrowUp' && key !== 'ArrowDown') return;
        const buttons = Array.prototype.slice.call(group.querySelectorAll('.seg-btn'));
        const current = buttons.findIndex(function (b) { return b.getAttribute('aria-checked') === 'true'; });
        if (current === -1) return;
        const dir = (key === 'ArrowLeft' || key === 'ArrowDown') ? 1 : -1;
        const next = buttons[(current + dir + buttons.length) % buttons.length];
        ev.preventDefault();
        next.focus();
        setSegmentValue(group, next.dataset.value);
        onSettingChange();
      });
    });
  }

  function setSegmentValue(group, value) {
    const buttons = group.querySelectorAll('.seg-btn');
    let found = false;
    buttons.forEach(function (b) {
      const on = b.dataset.value === String(value);
      if (on) found = true;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    if (!found && buttons.length) {
      buttons[0].setAttribute('aria-checked', 'true');
      buttons[0].tabIndex = 0;
    }
  }

  function getSegmentValue(group, fallback) {
    const on = group.querySelector('.seg-btn[aria-checked="true"]');
    return on ? on.dataset.value : fallback;
  }

  function applySettingsToUI() {
    setSegmentValue(els.qualityGroup, settings.quality);
    setSegmentValue(els.bitrateGroup, settings.bitrate);
    setSegmentValue(els.formatGroup, settings.format === 'mp4' ? 'mp4' : 'webm');
  }

  function currentSettings() {
    return {
      quality: getSegmentValue(els.qualityGroup, settings.quality),
      bitrate: getSegmentValue(els.bitrateGroup, settings.bitrate),
      format: getSegmentValue(els.formatGroup, settings.format === 'mp4' ? 'mp4' : 'webm'),
    };
  }

  /* ----------------------------- helpers ----------------------------- */

  function sendBg(message) {
    const payload = Object.assign({ to: 'background' }, message);
    try {
      return chrome.runtime.sendMessage(payload).catch(function (err) {
        return { ok: false, error: String((err && err.message) || err) };
      });
    } catch (err) {
      return Promise.resolve({ ok: false, error: String((err && err.message) || err) });
    }
  }

  function evaluatePage() {
    const url = (activeTab && activeTab.url) || '';
    restricted = !url ||
      !/^(https?:|file:)/i.test(url) ||
      /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore)/i.test(url);
    matched = !restricted && F.urlMatches(url, settings.patterns);
  }

  function bitrateLabel(id) {
    const b = F.getBitrate(id);
    return b ? b.label : '—';
  }

  function formatLabel(mime, format) {
    if (/mp4/i.test(String(mime || ''))) return 'MP4';
    if (/webm/i.test(String(mime || ''))) return 'WebM';
    return format === 'mp4' ? 'MP4' : 'WebM';
  }

  function elapsedMs() {
    if (state.status === 'idle' || !state.startedAt) return 0;
    const now = state.pausedAt ? state.pausedAt : Date.now();
    return Math.max(0, now - state.startedAt - (state.pausedTotal || 0));
  }

  /* ----------------------------- rendering ----------------------------- */

  function render() {
    // page card
    els.pageTitle.textContent = (activeTab && activeTab.title) || (activeTab && activeTab.url) || '—';
    els.pageTitle.title = (activeTab && activeTab.url) || '';
    setChip();

    // panels
    const status = state.status || 'idle';
    els.idlePanel.hidden = status !== 'idle';
    els.activePanel.hidden = !(status === 'recording' || status === 'paused');
    els.savingPanel.hidden = status !== 'saving';

    if (status === 'idle') {
      els.btnStart.disabled = busy || restricted;
      els.btnStartLabel.textContent = busy
        ? 'در حال شروع ضبط…'
        : (matched ? 'شروع ضبط کلاس' : 'شروع ضبط همین تب');
      if (restricted) {
        els.startHint.textContent = 'ضبط از صفحات داخلی مرورگر و فروشگاه افزونه‌ها ممکن نیست.';
      } else if (matched) {
        els.startHint.textContent = 'کلاس شناسایی شد؛ ضبط با یک کلیک آغاز می‌شود.';
      } else {
        els.startHint.textContent = 'این صفحه در الگوهای کلاس نیست؛ همین تب ضبط می‌شود.';
      }
    }

    if (status === 'recording' || status === 'paused') {
      const paused = status === 'paused';
      els.activePanel.classList.toggle('is-paused', paused);
      els.recStatusText.textContent = paused ? 'موقتاً متوقف شده' : 'در حال ضبط';
      els.recStatusText.parentElement.classList.toggle('paused', paused);
      els.btnPause.textContent = paused ? 'ادامه ضبط' : 'توقف موقت';
      const dims = state.width && state.height
        ? '\u2066' + F.faNum(state.width) + '×' + F.faNum(state.height) + '\u2069'
        : ((state.quality || '') + 'p');
      els.recMeta.textContent = dims + ' · بیتریت ' + bitrateLabel(state.bitrate) + ' · ' + formatLabel(state.mime, state.format);
      const otherTab = activeTab && state.tabId !== activeTab.id;
      els.otherTabNote.hidden = !otherTab;
      if (otherTab) els.otherTabNote.textContent = 'ضبط روی تب دیگری در حال اجراست: «' + (state.tabTitle || 'تب دیگر') + '»';
      updateTimer();
    }

    renderEstimate();
    renderMessage();
  }

  function setChip() {
    const chip = els.detectChip;
    chip.className = 'chip';
    if (state.status === 'recording' || state.status === 'paused') {
      chip.classList.add('chip-red');
      chip.textContent = state.status === 'paused' ? 'ضبط متوقف' : 'در حال ضبط';
    } else if (state.status === 'saving') {
      chip.classList.add('chip-amber');
      chip.textContent = 'در حال ذخیره';
    } else if (restricted) {
      chip.classList.add('chip-muted');
      chip.textContent = 'غیرقابل ضبط';
    } else if (matched) {
      chip.classList.add('chip-green');
      chip.textContent = 'کلاس شناسایی شد';
    } else {
      chip.classList.add('chip-muted');
      chip.textContent = 'صفحه عادی';
    }
  }

  function renderEstimate() {
    const s = currentSettings();
    const estBytes = F.estimateMBPerHour(s.quality, s.bitrate) * 1024 * 1024;
    const vKbps = F.getVideoBitrateKbps(s.quality, s.bitrate);
    const aKbps = F.AUDIO_BITRATE[s.bitrate] || 128;
    els.estimateText.textContent = 'حجم تقریبی: حدود ' + F.formatBytes(estBytes) + ' در ساعت';
    els.estimate.title = 'ویدیو ' + F.faNum(vKbps) + ' + صدا ' + F.faNum(aKbps) + ' کیلوبیت بر ثانیه';
  }

  function renderMessage() {
    const box = els.messageBox;
    let msg = transient;
    if (!msg && lastError && state.status === 'idle') msg = { level: 'error', text: lastError };
    if (!msg) { box.hidden = true; els.messageText.textContent = ''; return; }
    box.hidden = false;
    box.className = 'msg ' + (msg.level === 'error' ? 'msg-error' : 'msg-info');
    els.messageText.textContent = msg.text;
  }

  function setTransient(level, text, autoHideMs) {
    transient = text ? { level: level, text: text } : null;
    renderMessage();
    if (autoHideMs && transient) {
      const ref = transient;
      setTimeout(function () {
        if (transient === ref) { transient = null; renderMessage(); }
      }, autoHideMs);
    }
  }

  function onDismissMessage() {
    transient = null;
    lastError = null;
    sendBg({ type: 'CLEAR_ERROR' });
    renderMessage();
  }

  function updateTimer() {
    if (state.status !== 'recording' && state.status !== 'paused') return;
    els.timer.textContent = F.formatDuration(elapsedMs());
  }

  /* ----------------------------- recent recordings ----------------------------- */

  async function refreshRecordings() {
    try {
      recent = await F.idbListRecordings();
    } catch (e) {
      recent = [];
    }
  }

  function formatDate(ts) {
    try {
      return F.formatIranDateTime(ts, { style: 'short' });
    } catch (e) {
      return '';
    }
  }

  function renderRecent() {
    const list = els.recentList;
    list.replaceChildren();

    if (els.recentCount) {
      els.recentCount.hidden = !recent.length;
      els.recentCount.textContent = F.faNum(recent.length) + ' مورد';
    }

    if (!recent.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'هنوز ضبطی ذخیره نشده است.';
      list.appendChild(empty);
      return;
    }
    recent.slice(0, 6).forEach(function (rec) {
      const item = document.createElement('div');
      item.className = 'rec-item';

      const icon = document.createElement('div');
      icon.className = 'rec-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.appendChild(iconNode('video'));

      const info = document.createElement('div');
      info.className = 'rec-info';
      const name = document.createElement('div');
      name.className = 'rec-name';
      name.textContent = rec.name || 'recording';
      name.title = rec.name || '';
      const sub = document.createElement('div');
      sub.className = 'rec-sub';
      sub.textContent = [
        formatDate(rec.createdAt),
        (rec.quality || '') + 'p',
        bitrateLabel(rec.bitrate),
        F.formatBytes(rec.size || 0),
      ].filter(Boolean).join(' · ');
      info.appendChild(name);
      info.appendChild(sub);

      const actions = document.createElement('div');
      actions.className = 'rec-actions';

      const dl = document.createElement('button');
      dl.type = 'button';
      dl.className = 'icon-btn';
      dl.dataset.act = 'download';
      dl.dataset.id = rec.id;
      dl.title = 'دانلود';
      dl.setAttribute('aria-label', 'دانلود');
      dl.appendChild(iconNode('download'));

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-btn danger';
      del.dataset.act = 'delete';
      del.dataset.id = rec.id;
      del.title = 'حذف از حافظه مرورگر';
      del.setAttribute('aria-label', 'حذف');
      del.appendChild(iconNode('trash'));

      actions.appendChild(dl);
      actions.appendChild(del);

      item.appendChild(icon);
      item.appendChild(info);
      item.appendChild(actions);
      list.appendChild(item);
    });
  }

  function resetPendingDelete() {
    if (pendingDelete.timer) clearTimeout(pendingDelete.timer);
    pendingDelete.id = null;
    pendingDelete.timer = null;
    els.recentList.querySelectorAll('button.confirming').forEach(function (b) {
      b.classList.remove('confirming');
      b.replaceChildren(iconNode('trash'));
      b.title = 'حذف از حافظه مرورگر';
    });
  }

  async function onRecentClick(ev) {
    const btn = ev.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    const act = btn.dataset.act;
    if (act === 'download') {
      resetPendingDelete();
      chrome.tabs.create({ url: chrome.runtime.getURL('download.html?id=' + encodeURIComponent(id) + '&auto=1') });
      window.close();
      return;
    }
    if (act === 'delete') {
      if (pendingDelete.id !== id) {
        resetPendingDelete();
        pendingDelete.id = id;
        btn.classList.add('confirming');
        btn.textContent = 'حذف؟';
        pendingDelete.timer = setTimeout(resetPendingDelete, 3500);
        return;
      }
      resetPendingDelete();
      try { await F.idbDeleteRecording(id); } catch (e) {}
      await refreshRecordings();
      renderRecent();
      setTransient('info', 'ضبط از حافظه مرورگر حذف شد.', 3000);
    }
  }

  /* ----------------------------- actions ----------------------------- */

  function translateCaptureError(err) {
    const raw = String((err && err.message) || err || '');
    // Chrome appends "Chrome pages cannot be captured." to the "not invoked" error,
    // so this check must come before the generic capture checks.
    if (/not been invoked|activeTab permission/i.test(raw)) return 'کروم اجازه دسترسی نداد؛ روی آیکون افزونه کلیک کنید و دوباره «شروع ضبط» را بزنید.';
    if (/active stream/i.test(raw)) return 'این تب همین حالا در حال ضبط است.';
    if (/cannot be captured|cannot capture|chrome:\/\//i.test(raw)) return 'از این صفحه نمی‌توان ضبط گرفت. صفحه کلاس را باز کنید و دوباره تلاش کنید.';
    if (/permission/i.test(raw)) return 'کروم اجازه دسترسی نداد؛ روی آیکون افزونه کلیک کنید و دوباره «شروع ضبط» را بزنید.';
    if (/tab was closed|no tab/i.test(raw)) return 'تب موردنظر پیدا نشد.';
    if (/NotAllowedError/i.test(raw)) return 'دسترسی ضبط تب رد شد.';
    if (/stream id|invalid/i.test(raw)) return 'شناسه ضبط منقضی شد؛ دوباره روی «شروع ضبط» بزنید.';
    return raw || 'خطای ناشناخته';
  }

  async function onStartClick() {
    if (busy || !activeTab) return;
    if (restricted) {
      setTransient('error', 'این صفحه قابل ضبط نیست. صفحه کلاس را در یک تب معمولی باز کنید.', 5000);
      render();
      return;
    }
    busy = true;
    render();

    let streamId = null;
    try {
      // Must be called directly inside the click gesture.
      streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: activeTab.id });
    } catch (err) {
      busy = false;
      setTransient('error', translateCaptureError(err), 0);
      render();
      return;
    }

    try {
      const resp = await sendBg({
        type: 'START_RECORDING',
        streamId: streamId,
        tabId: activeTab.id,
        tabTitle: activeTab.title || '',
        settings: currentSettings(),
      });
      if (!resp || !resp.ok) throw new Error((resp && resp.error) || 'شروع ضبط ناموفق بود.');
      state = resp.state || state;
      lastError = null;
      setTransient('info', 'ضبط آغاز شد. می‌توانید این پنجره را ببندید؛ ضبط در پس‌زمینه ادامه دارد.', 5000);
    } catch (err) {
      setTransient('error', translateCaptureError(err), 0);
    }
    busy = false;
    render();
  }

  async function onStopClick() {
    if (busy) return;
    busy = true;
    els.btnStop.disabled = true;
    try {
      const resp = await sendBg({ type: 'STOP_RECORDING' });
      if (resp && resp.ok && resp.state) state = resp.state;
    } catch (e) {}
    busy = false;
    els.btnStop.disabled = false;
    render();
  }

  async function onPauseClick() {
    if (busy) return;
    busy = true;
    try {
      const type = state.status === 'paused' ? 'RESUME_RECORDING' : 'PAUSE_RECORDING';
      const resp = await sendBg({ type: type });
      if (resp && resp.ok && resp.state) state = resp.state;
      else if (resp && resp.error) setTransient('error', resp.error, 4000);
    } catch (e) {}
    busy = false;
    render();
  }

  function onSettingChange() {
    settings = F.normalizeSettings(Object.assign({}, settings, currentSettings()));
    try {
      const p = chrome.storage.local.set({ settings: settings });
      if (p && p.catch) p.catch(function () {});
    } catch (e) {}
    renderEstimate();
  }

  async function onStateChanged(newState) {
    const prev = state.status;
    state = newState || { status: 'idle' };
    if (state.status === 'idle') {
      const resp = await sendBg({ type: 'GET_STATE' });
      if (resp && resp.ok) {
        state = resp.state || state;
        lastError = resp.lastError || null;
      }
      await refreshRecordings();
      renderRecent();
      if (prev === 'saving' && !lastError) {
        setTransient('info', 'فایل با موفقیت ذخیره شد؛ صفحه دانلود باز شد.', 6000);
      }
    }
    render();
  }

  function onRuntimeMessage(msg) {
    if (!msg || typeof msg !== 'object' || msg.to !== 'ui') return;
    if (msg.type === 'STATE_CHANGED') {
      onStateChanged(msg.state).catch(function () {});
    } else if (msg.type === 'TOAST') {
      setTransient(msg.level === 'error' ? 'error' : 'info', msg.text || '', 6000);
    }
  }
})();
