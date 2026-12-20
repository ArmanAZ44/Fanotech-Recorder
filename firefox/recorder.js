/*
 * Fanotech Class Recorder (Firefox edition) — recorder window engine
 *
 * Firefox has no tabCapture/offscreen APIs and its getDisplayMedia() has no audio capture, so:
 *   - video: the user picks the class tab/window/screen in the Firefox share dialog
 *            (getDisplayMedia), frames are scaled on a canvas to the requested height
 *            (144p … 1080p) and recorded with MediaRecorder (WebM · VP8/Opus).
 *   - audio: optional microphone / system input (e.g. "Stereo Mix") via getUserMedia.
 * Chunks are persisted to IndexedDB while recording (shared with the download page).
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  const $ = function (id) { return document.getElementById(id); };

  const els = {};
  let settings = F.normalizeSettings(null);
  let sess = null;
  let state = { status: 'idle' };
  let starting = false;

  document.addEventListener('DOMContentLoaded', init);

  /* ----------------------------- init ----------------------------- */

  async function init() {
    [
      'sumQuality', 'sumBitrate', 'sumEstimate', 'audioToggle',
      'readyPanel', 'activePanel', 'savingPanel', 'recMessage', 'recMessageText', 'recMessageClose',
      'btnBegin', 'btnBeginLabel', 'readyHint',
      'recStatusText', 'timer', 'recMeta', 'preview', 'recNote', 'btnPause', 'btnStop',
      'iranClockDate', 'iranClockTime',
    ].forEach(function (id) { els[id] = $(id); });

    try {
      const stored = await chrome.storage.local.get('settings');
      settings = F.normalizeSettings(stored && stored.settings);
    } catch (e) { settings = F.normalizeSettings(null); }

    let pending = null;
    try {
      const data = await chrome.storage.session.get('pendingStart');
      pending = (data && data.pendingStart) || null;
    } catch (e) { pending = null; }
    if (pending) {
      if (F.getQuality(pending.quality)) settings.quality = String(pending.quality);
      if (F.getBitrate(pending.bitrate)) settings.bitrate = String(pending.bitrate);
    }

    els.btnBegin.addEventListener('click', beginCapture);
    els.btnPause.addEventListener('click', togglePause);
    els.btnStop.addEventListener('click', stopRecording);
    els.recMessageClose.addEventListener('click', hideMessage);
    chrome.runtime.onMessage.addListener(onRuntimeMessage);
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('pagehide', notifyClosed);

    renderSummary();
    showReady();
    tickClock();
    setInterval(function () { tickClock(); updateTimer(); }, 500);
  }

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

  function errText(err) {
    return String((err && err.message) || err || 'خطای ناشناخته');
  }

  /* ----------------------------- panels & summary ----------------------------- */

  function showReady() {
    els.readyPanel.hidden = false;
    els.activePanel.hidden = true;
    els.savingPanel.hidden = true;
  }

  function showActive() {
    els.readyPanel.hidden = true;
    els.activePanel.hidden = false;
    els.savingPanel.hidden = true;
  }

  function showSaving() {
    els.readyPanel.hidden = true;
    els.activePanel.hidden = true;
    els.savingPanel.hidden = false;
  }

  function renderSummary() {
    const quality = F.getQuality(settings.quality) || F.getQuality(F.DEFAULT_SETTINGS.quality);
    const bitrate = F.getBitrate(settings.bitrate) || F.getBitrate(F.DEFAULT_SETTINGS.bitrate);
    const estBytes = F.estimateMBPerHour(quality.id, bitrate.id) * 1024 * 1024;
    const vKbps = F.getVideoBitrateKbps(quality.id, bitrate.id);
    const aKbps = F.AUDIO_BITRATE[bitrate.id] || 128;
    els.sumQuality.textContent = quality.label;
    els.sumBitrate.textContent = bitrate.label;
    els.sumEstimate.textContent = 'حدود ' + F.formatBytes(estBytes) + ' در ساعت';
    els.sumEstimate.title = 'ویدیو ' + F.faNum(vKbps) + ' + صدا ' + F.faNum(aKbps) + ' کیلوبیت بر ثانیه';
  }

  function setMessage(text) {
    if (!text) { hideMessage(); return; }
    els.recMessageText.textContent = text;
    els.recMessage.hidden = false;
  }

  function hideMessage() {
    els.recMessage.hidden = true;
    els.recMessageText.textContent = '';
  }

  function tickClock() {
    if (!els.iranClockDate || !els.iranClockTime) return;
    const now = new Date();
    els.iranClockDate.textContent = F.formatIranDateTime(now, { style: 'dateFull' });
    els.iranClockTime.textContent = F.formatIranDateTime(now, { style: 'timeSec' });
  }

  /* ----------------------------- capture & recording ----------------------------- */

  async function beginCapture() {
    if (starting || sess) return;
    starting = true;
    hideMessage();
    els.btnBegin.disabled = true;
    els.btnBeginLabel.textContent = 'در حال انتخاب تصویر…';

    let displayStream = null;
    try {
      displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: F.FPS } },
        audio: false,
      });
    } catch (err) {
      starting = false;
      els.btnBegin.disabled = false;
      els.btnBeginLabel.textContent = 'شروع ضبط (انتخاب تصویر)';
      const name = err && err.name;
      if (name === 'NotAllowedError' || name === 'AbortError') {
        setMessage('انتخاب تصویر لغو شد. برای شروع دوباره روی دکمه بزنید.');
      } else {
        setMessage('دریافت تصویر ناموفق بود: ' + errText(err));
      }
      return;
    }

    // Show the active panel first: the preview <video> must be rendered for frames to arrive.
    showActive();
    els.recStatusText.textContent = 'در حال آماده‌سازی…';
    els.recMeta.textContent = '';
    els.recNote.hidden = true;

    try {
      await startSession(displayStream);
    } catch (err) {
      try { displayStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
      if (sess) teardown(sess);
      sess = null;
      starting = false;
      state = { status: 'idle' };
      showReady();
      els.btnBegin.disabled = false;
      els.btnBeginLabel.textContent = 'شروع ضبط (انتخاب تصویر)';
      setMessage('شروع ضبط ناموفق بود: ' + errText(err));
    }
  }

  async function startSession(displayStream) {
    const vTrack = displayStream.getVideoTracks()[0];
    if (!vTrack) throw new Error('تصویر انتخابی دریافت نشد.');

    const quality = F.getQuality(settings.quality) || F.getQuality(F.DEFAULT_SETTINGS.quality);
    const bitrate = F.getBitrate(settings.bitrate) || F.getBitrate(F.DEFAULT_SETTINGS.bitrate);
    const videoKbps = F.getVideoBitrateKbps(quality.id, bitrate.id);
    const audioKbps = F.AUDIO_BITRATE[bitrate.id] || 128;

    // Preview element: gives the real source dimensions and confirms what is being recorded.
    const video = els.preview;
    video.srcObject = new MediaStream([vTrack]);
    try { const p = video.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    await waitForVideoMeta(video, 2000);
    const trackSettings = (function () { try { return vTrack.getSettings() || {}; } catch (e) { return {}; } })();
    let vw = video.videoWidth || trackSettings.width || 1280;
    let vh = video.videoHeight || trackSettings.height || 720;
    if (!vw || !vh) { vw = 1280; vh = 720; }

    const targetH = quality.height;
    const cw = Math.max(2, Math.round((targetH * vw / vh) / 2) * 2);
    const ch = targetH;

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D در دسترس نیست.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Optional audio: microphone / system input (Firefox cannot capture tab audio directly).
    let audioStream = null;
    let audioOn = false;
    let audioNote = '';
    if (els.audioToggle.checked) {
      try {
        audioStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
          video: false,
        });
        audioOn = audioStream.getAudioTracks().length > 0;
      } catch (err) {
        audioOn = false;
        audioNote = 'دسترسی به میکروفون/ورودی صوتی داده نشد؛ ضبط بدون صدا ادامه می‌یابد.';
      }
    } else {
      audioNote = 'ضبط صدا خاموش است؛ فایل خروجی فقط تصویر خواهد داشت.';
    }

    const outStream = canvas.captureStream(F.FPS);
    const outVideoTrack = outStream.getVideoTracks()[0];
    if (!outVideoTrack) throw new Error('ساخت جریان تصویر ناموفق بود.');
    if (audioOn && audioStream) {
      const at = audioStream.getAudioTracks()[0];
      if (at) outStream.addTrack(at);
    }

    // Firefox quirk: a "vp8,opus" MediaRecorder on a video-only stream never emits data or the
    // stop event, so the opus codec is only requested when an audio track is really attached.
    const mimeCandidates = audioOn
      ? ['video/webm;codecs=vp8,opus', 'video/webm']
      : ['video/webm;codecs=vp8', 'video/webm'];
    let mime = null;
    for (let i = 0; i < mimeCandidates.length; i++) {
      try {
        if (MediaRecorder.isTypeSupported(mimeCandidates[i])) { mime = mimeCandidates[i]; break; }
      } catch (e) {}
    }
    if (!mime) throw new Error('مرورگر شما از ضبط ویدیو (MediaRecorder) پشتیبانی نمی‌کند.');

    const recordingId = F.generateId();
    const ext = F.extFromMime(mime);
    const name = F.buildFileName(quality.id, bitrate.id, ext);

    let recorder;
    try {
      const recOptions = { mimeType: mime, videoBitsPerSecond: Math.round(videoKbps * 1000) };
      if (audioOn) recOptions.audioBitsPerSecond = Math.round(audioKbps * 1000);
      recorder = new MediaRecorder(outStream, recOptions);
    } catch (err) {
      recorder = new MediaRecorder(outStream, { mimeType: mime });
    }

    const s = {
      recordingId: recordingId,
      name: name,
      mime: mime,
      qualityId: quality.id,
      bitrateId: bitrate.id,
      videoKbps: videoKbps,
      audioKbps: audioKbps,
      audioOn: audioOn,
      audioNote: audioNote,
      displayStream: displayStream,
      audioStream: audioStream,
      outStream: outStream,
      canvas: canvas,
      ctx: ctx,
      cw: cw,
      ch: ch,
      video: video,
      recorder: recorder,
      startedAt: Date.now(),
      paused: false,
      pausedAt: 0,
      pausedTotal: 0,
      seq: 0,
      totalBytes: 0,
      idbChain: Promise.resolve(),
      active: true,
      finalized: false,
      drawTimer: null,
      stopTimer: null,
      error: null,
    };
    sess = s;

    recorder.ondataavailable = function (ev) {
      if (!ev.data || ev.data.size === 0) return;
      const seq = s.seq++;
      s.totalBytes += ev.data.size;
      const blob = ev.data;
      s.idbChain = s.idbChain
        .then(function () { return F.idbAddChunk(s.recordingId, seq, blob); })
        .catch(function (e) { console.warn('[Fanotech] chunk persist failed:', e); });
    };
    recorder.onerror = function (ev) {
      const e = ev && ev.error;
      console.warn('[Fanotech] recorder error:', e);
      s.error = (e && e.message) || 'خطای ضبط‌کننده';
      stopInternal(s);
    };
    recorder.onstop = function () { finalizeSession(s); };

    vTrack.addEventListener('ended', function () {
      // User pressed Firefox's "Stop sharing" button → finish and save gracefully.
      if (s.active) stopInternal(s);
    });

    // Draw loop: shared video frame → scaled canvas at ~F.FPS.
    const interval = 1000 / F.FPS;
    let last = 0;
    s.drawTimer = setInterval(function () {
      if (!s.active || s.paused) return;
      const now = performance.now();
      if (now - last < interval - 2) return;
      last = now;
      try {
        if (video.readyState >= 2) ctx.drawImage(video, 0, 0, cw, ch);
      } catch (e) {}
    }, Math.max(4, Math.floor(interval / 2)));

    recorder.start(1000);
    s.startedAt = Date.now();
    starting = false;
    state = {
      status: 'recording',
      startedAt: s.startedAt,
      pausedAt: 0,
      pausedTotal: 0,
      quality: quality.id,
      bitrate: bitrate.id,
      format: 'webm',
      mime: mime,
      recordingId: recordingId,
      name: name,
      width: cw,
      height: ch,
      audio: audioOn,
      audioNote: audioNote,
    };
    renderActive();
    sendBg({ type: 'RECORDER_STATE', state: state });
  }

  function waitForVideoMeta(video, timeoutMs) {
    return new Promise(function (resolve) {
      let done = false;
      const finish = function () {
        if (done) return;
        done = true;
        video.removeEventListener('loadedmetadata', finish);
        resolve();
      };
      video.addEventListener('loadedmetadata', finish);
      if (video.readyState >= 1) finish();
      setTimeout(finish, timeoutMs);
    });
  }

  /* ----------------------------- pause / resume / stop ----------------------------- */

  function togglePause() {
    if (!sess || !sess.active) return;
    if (state.status === 'paused') resumeRecording();
    else pauseRecording();
  }

  function pauseRecording() {
    const s = sess;
    if (!s || !s.active || s.paused) return;
    try { s.recorder.pause(); } catch (e) {}
    s.paused = true;
    s.pausedAt = Date.now();
    state = Object.assign({}, state, { status: 'paused', pausedAt: s.pausedAt, pausedTotal: s.pausedTotal });
    renderActive();
    sendBg({ type: 'RECORDER_STATE', state: state });
  }

  function resumeRecording() {
    const s = sess;
    if (!s || !s.active || !s.paused) return;
    s.pausedTotal += Math.max(0, Date.now() - s.pausedAt);
    s.paused = false;
    s.pausedAt = 0;
    try { s.recorder.resume(); } catch (e) {}
    state = Object.assign({}, state, { status: 'recording', pausedAt: 0, pausedTotal: s.pausedTotal });
    renderActive();
    sendBg({ type: 'RECORDER_STATE', state: state });
  }

  function stopRecording() {
    const s = sess;
    if (!s) return;
    if (s.paused) {
      s.pausedTotal += Math.max(0, Date.now() - s.pausedAt);
      s.paused = false;
      s.pausedAt = 0;
    }
    els.btnStop.disabled = true;
    els.btnPause.disabled = true;
    stopInternal(s);
  }

  function stopInternal(s) {
    if (!s || !s.active) return;
    s.active = false;
    if (s.drawTimer) { clearInterval(s.drawTimer); s.drawTimer = null; }
    if (!s.stopTimer) {
      // Safety net: if the recorder never fires "stop", finalize anyway.
      s.stopTimer = setTimeout(function () { try { finalizeSession(s); } catch (e) {} }, 12000);
    }
    try {
      if (s.recorder && s.recorder.state !== 'inactive') s.recorder.stop();
      else finalizeSession(s);
    } catch (e) {
      finalizeSession(s);
    }
  }

  async function finalizeSession(s) {
    if (!s || s.finalized) return;
    s.finalized = true;
    s.active = false;
    if (s.drawTimer) { clearInterval(s.drawTimer); s.drawTimer = null; }
    if (s.stopTimer) { clearTimeout(s.stopTimer); s.stopTimer = null; }

    teardown(s);
    try { await s.idbChain; } catch (e) {}

    const now = Date.now();
    let activeMs = now - s.startedAt - (s.pausedTotal || 0);
    if (s.paused && s.pausedAt) activeMs -= Math.max(0, now - s.pausedAt);
    activeMs = Math.max(0, activeMs);

    const meta = {
      id: s.recordingId,
      name: s.name,
      mime: s.mime,
      size: s.totalBytes,
      durationMs: activeMs,
      quality: s.qualityId,
      bitrate: s.bitrateId,
      format: 'webm',
      width: s.cw,
      height: s.ch,
      createdAt: s.startedAt,
      finishedAt: now,
      error: s.error || null,
      audio: s.audioOn,
      engine: 'firefox',
    };

    try { await F.idbSaveRecording(meta); } catch (e) { console.warn('[Fanotech] saving metadata failed:', e); }
    if (sess === s) sess = null;
    state = { status: 'idle' };
    showSaving();
    try { await sendBg({ type: 'RECORDING_READY', recording: meta }); } catch (e) {}
    setTimeout(function () { try { window.close(); } catch (e) {} }, 800);
  }

  function teardown(s) {
    if (!s) return;
    if (s.drawTimer) { clearInterval(s.drawTimer); s.drawTimer = null; }
    if (s.stopTimer) { clearTimeout(s.stopTimer); s.stopTimer = null; }
    try { if (s.displayStream) s.displayStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    try { if (s.audioStream) s.audioStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    try { if (s.outStream) s.outStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    try { if (s.video) { s.video.pause(); s.video.srcObject = null; } } catch (e) {}
  }

  /* ----------------------------- rendering ----------------------------- */

  function elapsedMs() {
    if (state.status !== 'recording' && state.status !== 'paused') return 0;
    const now = state.pausedAt ? state.pausedAt : Date.now();
    return Math.max(0, (now - state.startedAt) - (state.pausedTotal || 0));
  }

  function updateTimer() {
    if (!els.timer) return;
    if (state.status === 'recording' || state.status === 'paused') {
      els.timer.textContent = F.formatDuration(elapsedMs());
    }
  }

  function renderActive() {
    showActive();
    const paused = state.status === 'paused';
    els.activePanel.classList.toggle('is-paused', paused);
    els.recStatusText.textContent = paused ? 'موقتاً متوقف شده' : 'در حال ضبط';
    els.recStatusText.parentElement.classList.toggle('paused', paused);
    els.btnPause.textContent = paused ? 'ادامه ضبط' : 'توقف موقت';
    const b = F.getBitrate(state.bitrate);
    const dims = state.width && state.height ? F.faNum(state.width) + '×' + F.faNum(state.height) : ((state.quality || '') + 'p');
    els.recMeta.textContent = dims + ' · بیتریت ' + (b ? b.label : '—') + ' · WebM (VP8/Opus) · ' + (state.audio === false ? 'بدون صدا' : 'با صدا');
    if (state.audioNote) {
      els.recNote.hidden = false;
      els.recNote.textContent = state.audioNote;
    } else {
      els.recNote.hidden = true;
    }
    els.btnPause.disabled = false;
    els.btnStop.disabled = false;
    updateTimer();
  }

  /* ----------------------------- messages / unload ----------------------------- */

  function onRuntimeMessage(msg, sender, sendResponse) {
    if (!msg || typeof msg !== 'object' || msg.to !== 'recorder') return;
    if (msg.type === 'pause') {
      pauseRecording();
      sendResponse({ ok: true, state: state });
    } else if (msg.type === 'resume') {
      resumeRecording();
      sendResponse({ ok: true, state: state });
    } else if (msg.type === 'stop') {
      stopRecording();
      sendResponse({ ok: true, state: Object.assign({}, state, { status: 'saving' }) });
    } else if (msg.type === 'ping') {
      sendResponse({ ok: true, state: state });
    }
    return false;
  }

  function onBeforeUnload(ev) {
    if (sess && sess.active) {
      ev.preventDefault();
      ev.returnValue = 'ضبط در حال اجراست؛ اگر پنجره را ببندید ضبط ناتمام می‌ماند.';
      return ev.returnValue;
    }
    return undefined;
  }

  let closedSent = false;
  function notifyClosed() {
    if (closedSent) return;
    closedSent = true;
    try {
      const p = chrome.runtime.sendMessage({ to: 'background', type: 'RECORDER_CLOSED' });
      if (p && typeof p.catch === 'function') p.catch(function () {});
    } catch (e) {}
  }
})();
