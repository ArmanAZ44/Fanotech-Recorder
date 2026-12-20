/*
 * Fanotech Class Recorder — offscreen recorder engine
 *
 * Captures the tab stream (video + audio), rescales the video to the requested height
 * (144p … 1080p) and feeds it to MediaRecorder together with the tab audio track at the
 * selected bitrate preset. Chunks are persisted to IndexedDB while recording so long
 * classes do not exhaust memory.
 */
(function () {
  'use strict';

  const F = globalThis.Fanotech;
  let session = null;

  /* ----------------------------- messaging ----------------------------- */

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || typeof msg !== 'object' || msg.to !== 'offscreen') return;
    if (msg.type === 'ping') {
      sendResponse({ ok: true, active: !!session });
      return;
    }
    handleMessage(msg)
      .then(function (res) { sendResponse(res); })
      .catch(function (err) { sendResponse({ ok: false, error: errText(err) }); });
    return true;
  });

  function handleMessage(msg) {
    switch (msg.type) {
      case 'start': return startRecording(msg);
      case 'stop': return stopRecording();
      case 'pause': return pauseRecording();
      case 'resume': return resumeRecording();
      default: return Promise.resolve({ ok: false, error: 'پیام ناشناخته: ' + msg.type });
    }
  }

  function errText(err) {
    return String((err && err.message) || err || 'خطای ناشناخته');
  }

  function deferred() {
    let resolve;
    const promise = new Promise(function (r) { resolve = r; });
    return { promise: promise, resolve: resolve };
  }

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  // VideoTrackGenerator exposes ".track"; the older MediaStreamTrackGenerator IS the track.
  function genTrack(gen) {
    if (!gen) return null;
    return gen.track || gen;
  }

  /* ----------------------------- start ----------------------------- */

  async function startRecording(msg) {
    if (session) return { ok: false, error: 'ضبط دیگری در حال اجراست.' };

    const settings = msg.settings || {};
    const quality = F.getQuality(settings.quality) || F.getQuality(F.DEFAULT_SETTINGS.quality);
    const bitrate = F.getBitrate(settings.bitrate) || F.getBitrate(F.DEFAULT_SETTINGS.bitrate);
    const format = ['webm', 'mp4', 'auto'].indexOf(settings.format) !== -1 ? settings.format : 'webm';

    const videoKbps = F.getVideoBitrateKbps(quality.id, bitrate.id);
    const audioKbps = F.AUDIO_BITRATE[bitrate.id] || 128;

    const mime = F.pickMime(format);
    if (!mime) return { ok: false, error: 'مرورگر شما از ضبط ویدیو (MediaRecorder) پشتیبانی نمی‌کند.' };

    let sourceStream;
    try {
      sourceStream = await navigator.mediaDevices.getUserMedia({
        audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: msg.streamId } },
        video: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: msg.streamId } },
      });
    } catch (err) {
      return { ok: false, error: 'دسترسی به تب برقرار نشد: ' + errText(err) };
    }

    const videoTrack = sourceStream.getVideoTracks()[0] || null;
    const audioTrack = sourceStream.getAudioTracks()[0] || null;
    if (!videoTrack) {
      try { sourceStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
      return { ok: false, error: 'تصویر تب دریافت نشد. مطمئن شوید تب فعال و قابل ضبط است.' };
    }

    const recordingId = F.generateId();
    const ext = F.extFromMime(mime);
    const sess = {
      recordingId: recordingId,
      name: F.buildFileName(quality.id, bitrate.id, ext),
      mime: mime,
      qualityId: quality.id,
      bitrateId: bitrate.id,
      format: format,
      videoKbps: videoKbps,
      audioKbps: audioKbps,
      sourceStream: sourceStream,
      videoTrack: videoTrack,
      audioTrack: audioTrack,
      video: null,
      canvas: null,
      ctx: null,
      cw: 0,
      ch: 0,
      mode: null,
      proc: null,
      gen: null,
      reader: null,
      writer: null,
      firstFrame: deferred(),
      fallbackTimer: null,
      outStream: null,
      recorder: null,
      audioCtx: null,
      monitorSource: null,
      startedAt: Date.now(),
      paused: false,
      pausedAt: 0,
      pausedTotal: 0,
      seq: 0,
      totalBytes: 0,
      idbChain: Promise.resolve(),
      active: true,
      finalizing: false,
      finalized: false,
      stopTimer: null,
      error: null,
    };
    session = sess;

    try {
      /* --- hidden video element: used for dimensions + canvas fallback --- */
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.srcObject = new MediaStream([videoTrack]);
      sess.video = video;

      const meta = await waitForVideoMeta(video, 1500);
      const trackSettings = (function () { try { return videoTrack.getSettings() || {}; } catch (e) { return {}; } })();
      let vw = video.videoWidth || trackSettings.width || 1280;
      let vh = video.videoHeight || trackSettings.height || 720;
      if (meta) {
        vw = video.videoWidth || vw;
        vh = video.videoHeight || vh;
      }
      if (!vw || !vh) { vw = 1280; vh = 720; }

      const targetH = quality.height;
      const cw = Math.max(2, Math.round((targetH * vw / vh) / 2) * 2);
      const ch = targetH;
      sess.cw = cw;
      sess.ch = ch;

      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) throw new Error('Canvas 2D در دسترس نیست.');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      sess.canvas = canvas;
      sess.ctx = ctx;

      try { video.play().catch(function () {}); } catch (e) {}

      /* --- video pipeline: frame-accurate resize via TrackProcessor/Generator, or canvas fallback --- */
      const ProcessorCtor = window.MediaStreamTrackProcessor;
      const GeneratorCtor = window.VideoTrackGenerator || window.MediaStreamTrackGenerator;
      let outVideoTrack = null;

      if (ProcessorCtor && GeneratorCtor && typeof VideoFrame !== 'undefined') {
        try {
          sess.proc = new ProcessorCtor({ track: videoTrack });
          sess.gen = window.VideoTrackGenerator ? new GeneratorCtor() : new GeneratorCtor({ kind: 'video' });
          sess.reader = sess.proc.readable.getReader();
          sess.writer = sess.gen.writable.getWriter();
          outVideoTrack = genTrack(sess.gen);
          if (!outVideoTrack) throw new Error('ساخت جریان تصویر ناموفق بود.');
          sess.mode = 'frames';
          pumpFrames(sess);

          // Wait for the first frame; if nothing arrives, switch to the canvas fallback.
          const ok = await Promise.race([sess.firstFrame.promise, sleep(5000).then(function () { return false; })]);
          if (!ok && sess.active) {
            await abortFramePipeline(sess);
            outVideoTrack = null;
          }
        } catch (err) {
          console.warn('[Fanotech] frame pipeline unavailable, using canvas fallback:', err);
          await abortFramePipeline(sess);
          outVideoTrack = null;
        }
      }

      if (!outVideoTrack) {
        sess.mode = 'canvas';
        const stream = canvas.captureStream(F.FPS);
        outVideoTrack = stream.getVideoTracks()[0];
        if (!outVideoTrack) throw new Error('ساخت جریان تصویر ناموفق بود.');
        startCanvasLoop(sess);
      }

      /* --- monitor audio: the captured tab is muted by Chrome, so play its audio back --- */
      if (audioTrack) {
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          if (AudioCtx) {
            sess.audioCtx = new AudioCtx();
            sess.monitorSource = sess.audioCtx.createMediaStreamSource(new MediaStream([audioTrack]));
            sess.monitorSource.connect(sess.audioCtx.destination);
            sess.audioCtx.resume().catch(function () {});
          }
        } catch (err) {
          console.warn('[Fanotech] audio monitor failed:', err);
        }
      }

      /* --- output stream + recorder --- */
      const tracks = [outVideoTrack];
      if (audioTrack) tracks.push(audioTrack);
      sess.outStream = new MediaStream(tracks);

      let recorder = null;
      try {
        recorder = createRecorder(sess, sess.mime);
      } catch (err) {
        // Requested MP4 may be unsupported with these bitrates/tracks → fall back to WebM.
        const fb = F.pickMime('webm');
        if (fb && fb !== sess.mime) {
          sess.mime = fb;
          sess.name = F.buildFileName(sess.qualityId, sess.bitrateId, F.extFromMime(fb));
          recorder = createRecorder(sess, fb);
        } else {
          throw err;
        }
      }
      sess.recorder = recorder;

      recorder.ondataavailable = function (ev) {
        if (!ev.data || ev.data.size === 0) return;
        const seq = sess.seq++;
        sess.totalBytes += ev.data.size;
        const blob = ev.data;
        sess.idbChain = sess.idbChain
          .then(function () { return F.idbAddChunk(sess.recordingId, seq, blob); })
          .catch(function (e) { console.warn('[Fanotech] chunk persist failed:', e); });
      };
      recorder.onerror = function (ev) {
        const e = ev && ev.error;
        console.warn('[Fanotech] recorder error:', e);
        sess.error = (e && e.message) || 'خطای ضبط‌کننده';
        stopInternal(sess);
      };
      recorder.onstop = function () { finalizeSession(sess); };

      const onSourceEnded = function () {
        if (!sess.active) return;
        // Tab closed, capture stopped from Chrome UI, etc. → finish gracefully.
        stopInternal(sess);
      };
      videoTrack.addEventListener('ended', onSourceEnded);
      if (audioTrack) audioTrack.addEventListener('ended', onSourceEnded);

      recorder.start(1000);
      sess.startedAt = Date.now();

      return {
        ok: true,
        recordingId: sess.recordingId,
        name: sess.name,
        mime: sess.mime,
        width: cw,
        height: ch,
        mode: sess.mode,
        videoKbps: videoKbps,
        audioKbps: audioKbps,
      };
    } catch (err) {
      try { teardownMedia(sess); } catch (e) {}
      if (session === sess) session = null;
      return { ok: false, error: 'راه‌اندازی ضبط ناموفق بود: ' + errText(err) };
    }
  }

  function createRecorder(sess, mime) {
    return new MediaRecorder(sess.outStream, {
      mimeType: mime,
      videoBitsPerSecond: Math.round(sess.videoKbps * 1000),
      audioBitsPerSecond: Math.round(sess.audioKbps * 1000),
    });
  }

  function waitForVideoMeta(video, timeoutMs) {
    return new Promise(function (resolve) {
      let done = false;
      const finish = function (ok) {
        if (done) return;
        done = true;
        video.removeEventListener('loadedmetadata', onMeta);
        resolve(ok);
      };
      const onMeta = function () { finish(true); };
      video.addEventListener('loadedmetadata', onMeta);
      if (video.readyState >= 1) finish(true);
      setTimeout(function () { finish(false); }, timeoutMs);
    });
  }

  /* ----------------------------- video pipelines ----------------------------- */

  async function pumpFrames(sess) {
    const reader = sess.reader;
    const writer = sess.writer;
    const ctx = sess.ctx;
    const cw = sess.cw;
    const ch = sess.ch;
    const minInterval = 1000 / F.FPS;
    let lastTsMs = -Infinity;
    let resolvedFirst = false;
    const resolveFirst = function (v) {
      if (resolvedFirst) return;
      resolvedFirst = true;
      sess.firstFrame.resolve(v);
    };

    try {
      while (sess.active) {
        const result = await reader.read();
        if (result.done) { break; }
        const frame = result.value;
        if (!frame) continue;
        if (!sess.active) { frame.close(); break; }
        if (sess.paused) { frame.close(); continue; }

        const tsMs = frame.timestamp / 1000;
        if (tsMs - lastTsMs < minInterval - 1.5) { frame.close(); continue; }
        lastTsMs = tsMs;

        const ts = frame.timestamp;
        const dur = frame.duration || 0;
        try {
          ctx.drawImage(frame, 0, 0, cw, ch);
        } finally {
          frame.close();
        }

        const init = { timestamp: ts };
        if (dur > 0) init.duration = dur;
        const out = new VideoFrame(sess.canvas, init);
        try {
          await writer.write(out);
        } finally {
          out.close();
        }
        resolveFirst(true);
      }
      resolveFirst(false);
    } catch (err) {
      console.warn('[Fanotech] frame pump stopped:', err);
      resolveFirst(false);
      if (sess.active && sess.recorder && sess.recorder.state !== 'inactive') {
        sess.error = 'خطا در پردازش تصویر: ' + errText(err);
        stopInternal(sess);
      }
    }
  }

  async function abortFramePipeline(sess) {
    const r = sess.reader, w = sess.writer, g = sess.gen;
    sess.reader = null; sess.writer = null; sess.gen = null; sess.proc = null;
    try { if (r) r.cancel().catch(function () {}); } catch (e) {}
    try { if (w) w.close().catch(function () {}); } catch (e) {}
    const t = genTrack(g);
    try { if (t) t.stop(); } catch (e) {}
    await sleep(0);
  }

  function startCanvasLoop(sess) {
    const interval = 1000 / F.FPS;
    let last = 0;
    const tick = function () {
      if (!sess.active) return;
      if (sess.paused) return;
      const now = performance.now();
      if (now - last < interval - 2) return;
      last = now;
      try {
        if (sess.video && sess.video.readyState >= 2) {
          sess.ctx.drawImage(sess.video, 0, 0, sess.cw, sess.ch);
        }
      } catch (e) {}
    };
    sess.fallbackTimer = setInterval(tick, Math.max(4, Math.floor(interval / 2)));
  }

  /* ----------------------------- pause / resume / stop ----------------------------- */

  function pauseRecording() {
    const s = session;
    if (!s || !s.active || s.paused) return Promise.resolve({ ok: true });
    try { s.recorder.pause(); } catch (e) {}
    s.paused = true;
    s.pausedAt = Date.now();
    return Promise.resolve({ ok: true });
  }

  function resumeRecording() {
    const s = session;
    if (!s || !s.active || !s.paused) return Promise.resolve({ ok: true });
    s.pausedTotal += Math.max(0, Date.now() - s.pausedAt);
    s.paused = false;
    s.pausedAt = 0;
    try { s.recorder.resume(); } catch (e) {}
    return Promise.resolve({ ok: true });
  }

  function stopRecording() {
    const s = session;
    if (!s) return Promise.resolve({ ok: true });
    if (s.paused) {
      s.pausedTotal += Math.max(0, Date.now() - s.pausedAt);
      s.paused = false;
      s.pausedAt = 0;
    }
    stopInternal(s);
    return Promise.resolve({ ok: true });
  }

  function stopInternal(sess) {
    if (!sess || !sess.active) return;
    sess.active = false;
    if (!sess.stopTimer) {
      // Safety net: if the recorder never fires "stop", finalize anyway.
      sess.stopTimer = setTimeout(function () {
        try { finalizeSession(sess); } catch (e) {}
      }, 15000);
    }
    try {
      if (sess.recorder && sess.recorder.state !== 'inactive') {
        sess.recorder.stop();
      } else {
        finalizeSession(sess);
      }
    } catch (e) {
      finalizeSession(sess);
    }
  }

  async function finalizeSession(sess) {
    if (!sess || sess.finalized) return;
    sess.finalized = true;
    sess.active = false;

    teardownMedia(sess);

    try { await sess.idbChain; } catch (e) {}

    const now = Date.now();
    let activeMs = now - sess.startedAt - (sess.pausedTotal || 0);
    if (sess.paused && sess.pausedAt) activeMs -= Math.max(0, now - sess.pausedAt);
    activeMs = Math.max(0, activeMs);

    const meta = {
      id: sess.recordingId,
      name: sess.name,
      mime: sess.mime,
      size: sess.totalBytes,
      durationMs: activeMs,
      quality: sess.qualityId,
      bitrate: sess.bitrateId,
      format: sess.format,
      width: sess.cw,
      height: sess.ch,
      createdAt: sess.startedAt,
      finishedAt: now,
      error: sess.error || null,
    };

    try { await F.idbSaveRecording(meta); } catch (e) { console.warn('[Fanotech] saving metadata failed:', e); }

    if (session === sess) session = null;

    try {
      await chrome.runtime.sendMessage({ to: 'background', type: 'RECORDING_READY', recording: meta });
    } catch (e) { /* service worker will pick it up on next open */ }
  }

  function teardownMedia(sess) {
    if (sess.fallbackTimer) { clearInterval(sess.fallbackTimer); sess.fallbackTimer = null; }
    if (sess.stopTimer) { clearTimeout(sess.stopTimer); sess.stopTimer = null; }

    try { if (sess.reader) sess.reader.cancel().catch(function () {}); } catch (e) {}
    try { if (sess.writer) sess.writer.close().catch(function () {}); } catch (e) {}
    const genT = genTrack(sess.gen);
    try { if (genT) genT.stop(); } catch (e) {}
    try { if (sess.outStream) sess.outStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    try { if (sess.video) { sess.video.pause(); sess.video.srcObject = null; } } catch (e) {}
    try { if (sess.sourceStream) sess.sourceStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    try { if (sess.monitorSource) sess.monitorSource.disconnect(); } catch (e) {}
    try { if (sess.audioCtx) sess.audioCtx.close().catch(function () {}); } catch (e) {}
  }
})();
