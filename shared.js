/*
 * Fanotech Class Recorder — shared constants & helpers
 * Loaded in: service worker (importScripts), offscreen document, popup, options, download page, content script.
 */
(function (root) {
  'use strict';

  // Firefox exposes the promise-based "browser" namespace. Alias it to "chrome" so the
  // shared UI code (popup, options, download page, content script) works identically there.
  if (typeof root.browser !== 'undefined' && root.browser && root.browser.runtime) {
    root.chrome = root.browser;
  }

  /* ----------------------------- Links ----------------------------- */

  const LINKS = {
    telegram: 'https://t.me/ArmanAZPC',
    github: 'https://github.com/ArmanAZ44/Fanotech-Recorder',
    issues: 'https://github.com/ArmanAZ44/Fanotech-Recorder/issues',
    releases: 'https://github.com/ArmanAZ44/Fanotech-Recorder/releases/latest',
  };

  /* ----------------------------- Quality / bitrate ----------------------------- */

  const QUALITIES = [
    { id: '144', height: 144, label: '144p' },
    { id: '240', height: 240, label: '240p' },
    { id: '360', height: 360, label: '360p' },
    { id: '480', height: 480, label: '480p' },
    { id: '720', height: 720, label: '720p' },
    { id: '1080', height: 1080, label: '1080p' },
  ];

  const BITRATES = [
    { id: 'low', label: 'ضعیف' },
    { id: 'medium', label: 'متوسط' },
    { id: 'high', label: 'قوی' },
  ];

  // Video bitrate in kbps for each quality / bitrate preset.
  const VIDEO_BITRATE = {
    '144': { low: 120, medium: 250, high: 450 },
    '240': { low: 200, medium: 400, high: 700 },
    '360': { low: 350, medium: 700, high: 1200 },
    '480': { low: 500, medium: 1000, high: 1800 },
    '720': { low: 900, medium: 1800, high: 3200 },
    '1080': { low: 1800, medium: 3500, high: 6000 },
  };

  // Audio bitrate in kbps.
  const AUDIO_BITRATE = { low: 64, medium: 128, high: 192 };

  const FPS = 30;

  function getQuality(id) {
    return QUALITIES.find(function (q) { return q.id === String(id); }) || null;
  }
  function getBitrate(id) {
    return BITRATES.find(function (b) { return b.id === id; }) || null;
  }
  function getVideoBitrateKbps(qualityId, bitrateId) {
    const row = VIDEO_BITRATE[String(qualityId)];
    if (!row) return 1800;
    return row[bitrateId] || row.medium;
  }
  function estimateMBPerHour(qualityId, bitrateId) {
    const totalKbps = getVideoBitrateKbps(qualityId, bitrateId) + (AUDIO_BITRATE[bitrateId] || 128);
    // kbps -> bytes/hour -> MiB/hour
    return (totalKbps * 1000 / 8 * 3600) / (1024 * 1024);
  }

  /* ----------------------------- URL detection ----------------------------- */

  // Paths on fanotech.ir that are NOT class links.
  const FANOTECH_RESERVED = new Set([
    'login', 'logout', 'register', 'signup', 'signin', 'panel', 'dashboard', 'admin', 'api',
    '_next', 'static', 'public', 'assets', 'courses', 'course', 'classes', 'class', 'about',
    'contact', 'blog', 'support', 'faq', 'terms', 'privacy', 'profile', 'wallet', 'payments',
    'payment', 'tickets', 'ticket', 'auth', 'user', 'users', 'settings', 'search', 'store',
    'shop', 'download', 'downloads', 'app', 'landing', 'index', 'home', 'en', 'fa', 'ar',
    'meeting', 'webinar', 'webinars', 'sessions', 'session', 'live', 'record', 'recordings',
  ]);

  /**
   * Fanotech class links look like:
   *   https://fanotech.ir/5b9v5            (class code = single path segment, usually 5 chars)
   *   https://conference.fanotech.ir/5b9v5 (embedded conference app, opened directly)
   */
  function isFanotechClassUrl(url) {
    let u;
    try { u = new URL(url); } catch (e) { return false; }
    const host = u.hostname.toLowerCase();
    if (host !== 'fanotech.ir' && !host.endsWith('.fanotech.ir')) return false;

    const segs = u.pathname.split('/').filter(Boolean);
    const codeRe = /^[A-Za-z0-9_-]{4,64}$/;

    if (host.startsWith('conference.')) {
      return segs.length === 1 && codeRe.test(segs[0]);
    }
    if (segs.length === 1) {
      return codeRe.test(segs[0]) && !FANOTECH_RESERVED.has(segs[0].toLowerCase());
    }
    if (segs.length === 2 && (segs[0].toLowerCase() === 'fa' || segs[0].toLowerCase() === 'en')) {
      return codeRe.test(segs[1]) && !FANOTECH_RESERVED.has(segs[1].toLowerCase());
    }
    return false;
  }

  // Extra patterns (glob: "*" matches anything, matched against the whole URL, case-insensitive).
  const DEFAULT_PATTERNS = [
    '*://meet.google.com/*',
    '*://*.zoom.us/wc/*',
    '*://*.zoom.us/j/*',
    '*://*.webex.com/*',
    '*://*.skyroom.online/*',
    '*://*.skyroom.com/*',
    '*://*.adobeconnect.com/*',
    '*://*/html5client/*',
    '*localhost*class*',
    '*demo-class.html*',
  ];

  const regexCache = new Map();
  function globToRegex(glob) {
    const g = String(glob || '').trim();
    if (!g) return null;
    if (regexCache.has(g)) return regexCache.get(g);
    const escaped = g
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    let re = null;
    try { re = new RegExp('^' + escaped + '$', 'i'); } catch (e) { re = null; }
    regexCache.set(g, re);
    return re;
  }

  function urlMatches(url, patterns) {
    if (!url) return false;
    if (isFanotechClassUrl(url)) return true;
    const list = Array.isArray(patterns) ? patterns : DEFAULT_PATTERNS;
    for (let i = 0; i < list.length; i++) {
      const re = globToRegex(list[i]);
      if (re && re.test(url)) return true;
    }
    return false;
  }

  /* ----------------------------- Settings ----------------------------- */

  const DEFAULT_SETTINGS = {
    quality: '720',
    bitrate: 'medium',
    format: 'webm',
    patterns: DEFAULT_PATTERNS.slice(),
    autoDownload: true,
  };

  function normalizeSettings(raw) {
    const s = Object.assign({}, DEFAULT_SETTINGS, raw || {});
    if (!getQuality(s.quality)) s.quality = DEFAULT_SETTINGS.quality;
    if (!getBitrate(s.bitrate)) s.bitrate = DEFAULT_SETTINGS.bitrate;
    if (['webm', 'mp4', 'auto'].indexOf(s.format) === -1) s.format = 'webm';
    if (!Array.isArray(s.patterns)) s.patterns = DEFAULT_PATTERNS.slice();
    s.autoDownload = s.autoDownload !== false;
    return s;
  }

  /* ----------------------------- MIME helpers ----------------------------- */

  const WEBM_MIMES = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const MP4_MIMES = [
    'video/mp4;codecs=avc1.640028,mp4a.40.2',
    'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];

  function firstSupported(list) {
    if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return null;
    for (let i = 0; i < list.length; i++) {
      try { if (MediaRecorder.isTypeSupported(list[i])) return list[i]; } catch (e) {}
    }
    return null;
  }

  /**
   * Pick the recording MIME type.
   *  - 'webm' : VP9/VP8 + Opus (most reliable)
   *  - 'mp4'  : H.264 + AAC if the browser supports it, otherwise falls back to WebM
   *  - 'auto' : MP4 when available, else WebM
   */
  function pickMime(format) {
    if (typeof MediaRecorder === 'undefined') return null;
    if (format === 'mp4' || format === 'auto') {
      const mp4 = firstSupported(MP4_MIMES);
      if (mp4) return mp4;
    }
    return firstSupported(WEBM_MIMES);
  }

  function extFromMime(mime) {
    return /mp4/i.test(String(mime || '')) ? 'mp4' : 'webm';
  }

  /* ----------------------------- Formatting ----------------------------- */

  function faNum(n) {
    try { return Number(n).toLocaleString('fa-IR'); } catch (e) { return String(n); }
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function toFaDigits(str) {
    return String(str).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'[Number(d)]; });
  }

  function formatDuration(ms) {
    const total = Math.max(0, Math.floor((ms || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const parts = h > 0 ? [toFaDigits(pad2(h)), toFaDigits(pad2(m)), toFaDigits(pad2(s))]
      : [toFaDigits(pad2(m)), toFaDigits(pad2(s))];
    return parts.join(':');
  }

  function formatBytes(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return faNum(Math.round(b)) + ' بایت';
    const units = ['کیلوبایت', 'مگابایت', 'گیگابایت', 'ترابایت'];
    let value = b / 1024;
    let i = 0;
    while (value >= 1024 && i < units.length - 1) { value /= 1024; i++; }
    const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
    return faNum(rounded) + ' ' + units[i];
  }

  function buildFileName(qualityId, bitrateId, ext, ts) {
    // File name carries the Jalali (Shamsi) date and the time in Iran (Asia/Tehran, UTC+03:30):
    //   class_1405-09-29_17-45_720p_medium.webm
    const p = iranParts(ts);
    return 'class_' + p.dateKey + '_' + p.timeKey + '_' + qualityId + 'p_' + bitrateId + '.' + (ext || 'webm');
  }

  /* ----------------------------- Iran time & Jalali (Shamsi) date ----------------------------- */

  const IRAN_TZ = 'Asia/Tehran';
  const IRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000; // Iran is UTC+03:30 (no DST since 2022)
  const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
  const JALALI_MONTHS_SHORT = ['فرو', 'ارد', 'خرد', 'تیر', 'مرد', 'شهر', 'مهر', 'آبا', 'آذر', 'دی', 'بهم', 'اسف'];
  // Indexed by JS Date#getDay(): 0 = Sunday … 6 = Saturday.
  const WEEKDAYS_FA = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

  // Gregorian → Jalali conversion (fallback when Intl has no Persian calendar).
  function gregorianToJalali(gy, gm, gd) {
    const gDays = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    let jy = gy <= 1600 ? 0 : 979;
    gy -= gy <= 1600 ? 621 : 1600;
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) +
      Math.floor((gy2 + 399) / 400) - 80 + gd + gDays[gm - 1];
    jy += 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) {
      jy += Math.floor((days - 1) / 365);
      days = (days - 1) % 365;
    }
    const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return { jy: jy, jm: jm, jd: jd };
  }

  let iranFormatter;
  function getIranFormatter() {
    if (iranFormatter !== undefined) return iranFormatter;
    try {
      iranFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
        timeZone: IRAN_TZ,
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hourCycle: 'h23', weekday: 'short',
      });
    } catch (e) {
      iranFormatter = null;
    }
    return iranFormatter;
  }

  function toEnDigits(str) {
    return String(str)
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
  }

  /**
   * Jalali date + clock for a timestamp, evaluated in Iran Standard Time (Asia/Tehran).
   * Returns { jy, jm, jd, hour, minute, second, weekday, weekdayFa, monthFa, monthShortFa,
   *           dateKey: "1405-09-29", timeKey: "17-45", timeKeyFull: "17-45-30" }
   */
  function iranParts(ts) {
    const date = ts instanceof Date ? ts : new Date(ts === undefined || ts === null ? Date.now() : ts);
    let jy, jm, jd, hour, minute, second, weekday = -1;
    const fmt = getIranFormatter();
    let ok = false;
    if (fmt) {
      try {
        const p = {};
        fmt.formatToParts(date).forEach(function (part) {
          if (part.type !== 'literal') p[part.type] = part.value;
        });
        jy = parseInt(toEnDigits(p.year), 10);
        jm = parseInt(toEnDigits(p.month), 10);
        jd = parseInt(toEnDigits(p.day), 10);
        hour = parseInt(toEnDigits(p.hour), 10) % 24;
        minute = parseInt(toEnDigits(p.minute), 10);
        second = parseInt(toEnDigits(p.second), 10);
        const wd = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[String(p.weekday || '').slice(0, 3)];
        if (typeof wd === 'number') weekday = wd;
        ok = jy > 0 && jm >= 1 && jm <= 12 && jd >= 1 && jd <= 31 &&
          isFinite(hour) && isFinite(minute) && isFinite(second);
      } catch (e) { ok = false; }
    }
    if (!ok) {
      const shifted = new Date(date.getTime() + IRAN_OFFSET_MS);
      const j = gregorianToJalali(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate());
      jy = j.jy; jm = j.jm; jd = j.jd;
      hour = shifted.getUTCHours();
      minute = shifted.getUTCMinutes();
      second = shifted.getUTCSeconds();
      weekday = shifted.getUTCDay();
    }
    if (weekday < 0) weekday = new Date(date.getTime() + IRAN_OFFSET_MS).getUTCDay();

    return {
      jy: jy, jm: jm, jd: jd,
      hour: hour, minute: minute, second: second,
      weekday: weekday,
      weekdayFa: WEEKDAYS_FA[weekday] || '',
      monthFa: JALALI_MONTHS[jm - 1] || '',
      monthShortFa: JALALI_MONTHS_SHORT[jm - 1] || '',
      dateKey: jy + '-' + pad2(jm) + '-' + pad2(jd),
      timeKey: pad2(hour) + '-' + pad2(minute),
      timeKeyFull: pad2(hour) + '-' + pad2(minute) + '-' + pad2(second),
    };
  }

  /**
   * Human readable Jalali date/time in Iran.
   *   style: 'full' (default) → "شنبه ۲۹ آذر ۱۴۰۵، ساعت ۱۷:۴۵ (به وقت ایران)"
   *          'short' → "۲۹ آذر ۱۴۰۵، ۱۷:۴۵" | 'date' → "۲۹ آذر ۱۴۰۵"
   *          'dateFull' → "شنبه ۲۹ آذر ۱۴۰۵" | 'time' → "۱۷:۴۵" | 'timeSec' → "۱۷:۴۵:۳۰"
   *   opts.latinDigits: keep Latin digits (۰۱۲۳ → 0123)
   */
  function formatIranDateTime(ts, opts) {
    const p = iranParts(ts);
    const o = opts || {};
    const dg = function (v) { return o.latinDigits ? String(v) : toFaDigits(String(v)); };
    const date = dg(p.jd) + ' ' + p.monthFa + ' ' + dg(p.jy);
    const time = dg(pad2(p.hour)) + ':' + dg(pad2(p.minute));
    const timeSec = time + ':' + dg(pad2(p.second));
    switch (o.style) {
      case 'date': return date;
      case 'dateFull': return p.weekdayFa + ' ' + date;
      case 'time': return time;
      case 'timeSec': return timeSec;
      case 'short': return date + '، ' + time;
      case 'full':
      default:
        return p.weekdayFa + ' ' + date + '، ساعت ' + time + ' (به وقت ایران)';
    }
  }

  function generateId() {
    try { if (root.crypto && root.crypto.randomUUID) return root.crypto.randomUUID(); } catch (e) {}
    return 'r-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  /* ----------------------------- IndexedDB storage ----------------------------- */
  /* DB: fanotech-class-recorder
   *  - chunks     : { key: "<recordingId>:<seq padded>", recordingId, seq, blob }
   *  - recordings : { id, name, mime, size, durationMs, quality, bitrate, format, createdAt, finishedAt, width, height, error }
   */

  const DB_NAME = 'fanotech-class-recorder';
  const DB_VERSION = 1;
  let dbPromise = null;

  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB unavailable')); return; }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains('chunks')) {
          const store = db.createObjectStore('chunks', { keyPath: 'key' });
          store.createIndex('recordingId', 'recordingId', { unique: false });
        }
        if (!db.objectStoreNames.contains('recordings')) {
          db.createObjectStore('recordings', { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { dbPromise = null; reject(req.error || new Error('IDB open failed')); };
    });
    return dbPromise;
  }

  function txDone(tx) {
    return new Promise(function (resolve, reject) {
      tx.oncomplete = function () { resolve(); };
      tx.onerror = function () { reject(tx.error || new Error('IDB tx error')); };
      tx.onabort = function () { reject(tx.error || new Error('IDB tx aborted')); };
    });
  }
  function reqProm(req) {
    return new Promise(function (resolve, reject) {
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('IDB request error')); };
    });
  }

  async function idbAddChunk(recordingId, seq, blob) {
    const db = await openDB();
    const tx = db.transaction('chunks', 'readwrite');
    tx.objectStore('chunks').put({
      key: recordingId + ':' + String(seq).padStart(6, '0'),
      recordingId: recordingId,
      seq: seq,
      blob: blob,
    });
    await txDone(tx);
  }

  async function idbGetChunks(recordingId) {
    const db = await openDB();
    const tx = db.transaction('chunks', 'readonly');
    const idx = tx.objectStore('chunks').index('recordingId');
    const rows = await reqProm(idx.getAll(IDBKeyRange.only(recordingId)));
    rows.sort(function (a, b) { return a.seq - b.seq; });
    return rows.map(function (r) { return r.blob; });
  }

  async function idbSaveRecording(meta) {
    const db = await openDB();
    const tx = db.transaction('recordings', 'readwrite');
    tx.objectStore('recordings').put(meta);
    await txDone(tx);
  }

  async function idbGetRecording(id) {
    const db = await openDB();
    const tx = db.transaction('recordings', 'readonly');
    return reqProm(tx.objectStore('recordings').get(id));
  }

  async function idbListRecordings() {
    const db = await openDB();
    const tx = db.transaction('recordings', 'readonly');
    const all = await reqProm(tx.objectStore('recordings').getAll());
    return all.sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
  }

  async function idbDeleteRecording(id) {
    const db = await openDB();
    // collect keys first (separate transaction), then delete them
    const txRead = db.transaction('chunks', 'readonly');
    const idx = txRead.objectStore('chunks').index('recordingId');
    const keys = await reqProm(idx.getAllKeys(IDBKeyRange.only(id)));
    if (keys.length) {
      const txDel = db.transaction('chunks', 'readwrite');
      const store = txDel.objectStore('chunks');
      keys.forEach(function (k) { store.delete(k); });
      await txDone(txDel);
    }
    const txMeta = db.transaction('recordings', 'readwrite');
    txMeta.objectStore('recordings').delete(id);
    await txDone(txMeta);
  }

  /* ----------------------------- Export ----------------------------- */

  root.Fanotech = {
    LINKS: LINKS,
    QUALITIES: QUALITIES,
    BITRATES: BITRATES,
    VIDEO_BITRATE: VIDEO_BITRATE,
    AUDIO_BITRATE: AUDIO_BITRATE,
    FPS: FPS,
    DEFAULT_PATTERNS: DEFAULT_PATTERNS,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    getQuality: getQuality,
    getBitrate: getBitrate,
    getVideoBitrateKbps: getVideoBitrateKbps,
    estimateMBPerHour: estimateMBPerHour,
    isFanotechClassUrl: isFanotechClassUrl,
    urlMatches: urlMatches,
    normalizeSettings: normalizeSettings,
    pickMime: pickMime,
    extFromMime: extFromMime,
    faNum: faNum,
    toFaDigits: toFaDigits,
    formatDuration: formatDuration,
    formatBytes: formatBytes,
    buildFileName: buildFileName,
    iranParts: iranParts,
    formatIranDateTime: formatIranDateTime,
    gregorianToJalali: gregorianToJalali,
    generateId: generateId,
    idbAddChunk: idbAddChunk,
    idbGetChunks: idbGetChunks,
    idbSaveRecording: idbSaveRecording,
    idbGetRecording: idbGetRecording,
    idbListRecordings: idbListRecordings,
    idbDeleteRecording: idbDeleteRecording,
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
