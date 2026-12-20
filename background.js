/*
 * Fanotech Class Recorder — service worker (coordinator)
 * Keeps the recording state in chrome.storage.session, creates the offscreen document,
 * sets the toolbar badge and opens the download page when a recording is finished.
 */
importScripts('shared.js');

const F = globalThis.Fanotech;
const OFFSCREEN_PATH = 'offscreen.html';
const STATE_KEY = 'recState';
const LAST_ERROR_KEY = 'lastError';
const DEFAULT_TITLE = 'Fanotech Class Recorder';

let creatingOffscreen = null;

/* ----------------------------- State helpers ----------------------------- */

async function getState() {
  try {
    const data = await chrome.storage.session.get(STATE_KEY);
    return (data && data[STATE_KEY]) || { status: 'idle' };
  } catch (e) {
    return { status: 'idle' };
  }
}

async function setState(state) {
  try { await chrome.storage.session.set({ [STATE_KEY]: state }); } catch (e) {}
  broadcast({ to: 'ui', type: 'STATE_CHANGED', state: state });
}

function broadcast(message) {
  try {
    const p = chrome.runtime.sendMessage(message);
    if (p && typeof p.catch === 'function') p.catch(function () {});
  } catch (e) {}
}

/* ----------------------------- Badge helpers ----------------------------- */

async function setBadge(tabId, text, color, title) {
  if (tabId === undefined || tabId === null) return;
  try {
    await chrome.action.setBadgeText({ tabId: tabId, text: text || '' });
    if (text) {
      await chrome.action.setBadgeBackgroundColor({ tabId: tabId, color: color || '#e5484d' });
      try { await chrome.action.setBadgeTextColor({ tabId: tabId, color: '#ffffff' }); } catch (e) {}
    }
    await chrome.action.setTitle({ tabId: tabId, title: title || DEFAULT_TITLE });
  } catch (e) { /* tab may be gone */ }
}

/* ----------------------------- Offscreen document ----------------------------- */

async function hasOffscreen() {
  try {
    if (!chrome.runtime.getContexts) return false;
    const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
    const target = chrome.runtime.getURL(OFFSCREEN_PATH);
    return contexts.some(function (c) { return c.documentUrl === target; });
  } catch (e) {
    return false;
  }
}

async function waitOffscreenReady() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await chrome.runtime.sendMessage({ to: 'offscreen', type: 'ping' });
      if (r && r.ok) return true;
    } catch (e) {}
    await new Promise(function (res) { setTimeout(res, 100); });
  }
  return false;
}

async function ensureOffscreen() {
  if (await hasOffscreen()) {
    await waitOffscreenReady();
    return;
  }
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: ['USER_MEDIA', 'AUDIO_PLAYBACK'],
      justification: 'ضبط تصویر و صدای تب کلاس و پخش هم‌زمان صدای کلاس در حین ضبط',
    }).catch(function (err) {
      const m = String((err && err.message) || err);
      if (!/single offscreen/i.test(m)) throw err;
    }).finally(function () { creatingOffscreen = null; });
  }
  await creatingOffscreen;
  await waitOffscreenReady();
}

/* ----------------------------- Recording lifecycle ----------------------------- */

async function startRecording(msg) {
  const cur = await getState();
  if (cur.status !== 'idle') {
    return {
      ok: false,
      error: cur.status === 'saving'
        ? 'فایل قبلی هنوز در حال ذخیره‌سازی است؛ چند لحظه صبر کنید.'
        : 'یک ضبط دیگر در حال اجراست.',
    };
  }
  if (!msg.streamId) return { ok: false, error: 'شناسه ضبط تب دریافت نشد.' };

  const raw = msg.settings || {};
  const quality = F.getQuality(raw.quality) ? String(raw.quality) : F.DEFAULT_SETTINGS.quality;
  const bitrate = F.getBitrate(raw.bitrate) ? String(raw.bitrate) : F.DEFAULT_SETTINGS.bitrate;
  const format = ['webm', 'mp4', 'auto'].indexOf(raw.format) !== -1 ? raw.format : F.DEFAULT_SETTINGS.format;

  await ensureOffscreen();

  let res;
  try {
    res = await chrome.runtime.sendMessage({
      to: 'offscreen',
      type: 'start',
      streamId: msg.streamId,
      settings: { quality: quality, bitrate: bitrate, format: format },
    });
  } catch (err) {
    return { ok: false, error: 'ارتباط با موتور ضبط برقرار نشد: ' + errText(err) };
  }
  if (!res || !res.ok) {
    return { ok: false, error: (res && res.error) || 'شروع ضبط ناموفق بود.' };
  }

  const state = {
    status: 'recording',
    tabId: msg.tabId,
    tabTitle: msg.tabTitle || '',
    startedAt: Date.now(),
    pausedAt: 0,
    pausedTotal: 0,
    quality: quality,
    bitrate: bitrate,
    format: format,
    mime: res.mime,
    recordingId: res.recordingId,
    name: res.name,
    width: res.width,
    height: res.height,
  };
  await setState(state);
  try { await chrome.storage.session.remove(LAST_ERROR_KEY); } catch (e) {}
  await setBadge(msg.tabId, 'REC', '#e5484d', 'Fanotech Recorder — در حال ضبط');
  return { ok: true, state: state };
}

async function stopRecording() {
  const cur = await getState();
  if (cur.status !== 'recording' && cur.status !== 'paused') {
    return { ok: true, state: cur };
  }
  // Mark as "saving" BEFORE telling the offscreen engine to stop, so a fast
  // RECORDING_READY can never be overwritten by a late "saving" state.
  const state = Object.assign({}, cur, { status: 'saving' });
  await setState(state);
  await setBadge(cur.tabId, 'REC', '#f59e0b', 'Fanotech Recorder — در حال ذخیره‌سازی فایل');
  try {
    await chrome.runtime.sendMessage({ to: 'offscreen', type: 'stop' });
  } catch (e) {
    // The recorder engine is gone; nothing is actually being saved.
    await setState({ status: 'idle' });
    await setBadge(cur.tabId, '', '#000000', DEFAULT_TITLE);
    return { ok: false, error: 'موتور ضبط در دسترس نیست؛ ضبط متوقف شد.' };
  }
  return { ok: true, state: state };
}

async function pauseRecording() {
  const cur = await getState();
  if (cur.status !== 'recording') return { ok: false, error: 'ضبط فعالی وجود ندارد.' };
  try {
    await chrome.runtime.sendMessage({ to: 'offscreen', type: 'pause' });
  } catch (e) {}
  const state = Object.assign({}, cur, { status: 'paused', pausedAt: Date.now() });
  await setState(state);
  await setBadge(cur.tabId, 'II', '#f59e0b', 'Fanotech Recorder — ضبط موقتاً متوقف است');
  return { ok: true, state: state };
}

async function resumeRecording() {
  const cur = await getState();
  if (cur.status !== 'paused') return { ok: false, error: 'ضبط موقتاً متوقفی وجود ندارد.' };
  try {
    await chrome.runtime.sendMessage({ to: 'offscreen', type: 'resume' });
  } catch (e) {}
  const now = Date.now();
  const state = Object.assign({}, cur, {
    status: 'recording',
    pausedAt: 0,
    pausedTotal: (cur.pausedTotal || 0) + Math.max(0, now - (cur.pausedAt || now)),
  });
  await setState(state);
  await setBadge(cur.tabId, 'REC', '#e5484d', 'Fanotech Recorder — در حال ضبط');
  return { ok: true, state: state };
}

async function handleRecordingReady(meta) {
  const cur = await getState();
  if (cur.tabId !== undefined && cur.tabId !== null) {
    await setBadge(cur.tabId, '', '#000000', DEFAULT_TITLE);
  }
  await setState({ status: 'idle' });

  const hasData = meta && meta.id && meta.size > 0;
  if (meta && meta.error && !hasData) {
    try { await chrome.storage.session.set({ [LAST_ERROR_KEY]: 'ضبط با خطا متوقف شد: ' + meta.error }); } catch (e) {}
    broadcast({ to: 'ui', type: 'TOAST', level: 'error', text: 'ضبط با خطا متوقف شد: ' + meta.error });
    return { ok: true };
  }
  if (!hasData) {
    try { await chrome.storage.session.set({ [LAST_ERROR_KEY]: 'هیچ داده‌ای ضبط نشد.' }); } catch (e) {}
    return { ok: true };
  }

  if (meta.error) {
    try { await chrome.storage.session.set({ [LAST_ERROR_KEY]: 'ضبط با خطا متوقف شد، اما بخشی از آن ذخیره شد: ' + meta.error }); } catch (e) {}
  }

  let auto = true;
  try {
    const stored = await chrome.storage.local.get('settings');
    const s = F.normalizeSettings(stored && stored.settings);
    auto = s.autoDownload !== false;
  } catch (e) {}

  const url = chrome.runtime.getURL(
    'download.html?id=' + encodeURIComponent(meta.id) + (auto ? '&auto=1' : '')
  );
  try { await chrome.tabs.create({ url: url, active: true }); } catch (e) {}
  return { ok: true };
}

function errText(err) {
  return String((err && err.message) || err || 'خطای ناشناخته');
}

/* ----------------------------- Message router ----------------------------- */

async function handleBackground(msg, sender) {
  switch (msg.type) {
    case 'PREPARE_OFFSCREEN': {
      await ensureOffscreen();
      return { ok: true };
    }
    case 'GET_STATE': {
      let state = await getState();
      if (state.status !== 'idle') {
        const alive = await hasOffscreen();
        if (!alive) {
          if (state.tabId !== undefined && state.tabId !== null) {
            await setBadge(state.tabId, '', '#000000', DEFAULT_TITLE);
          }
          state = { status: 'idle' };
          await setState(state);
        }
      }
      let lastError = null;
      try {
        const d = await chrome.storage.session.get(LAST_ERROR_KEY);
        lastError = (d && d[LAST_ERROR_KEY]) || null;
      } catch (e) {}
      return { ok: true, state: state, lastError: lastError };
    }
    case 'CLEAR_ERROR': {
      try { await chrome.storage.session.remove(LAST_ERROR_KEY); } catch (e) {}
      return { ok: true };
    }
    case 'START_RECORDING':
      return startRecording(msg);
    case 'STOP_RECORDING':
      return stopRecording();
    case 'PAUSE_RECORDING':
      return pauseRecording();
    case 'RESUME_RECORDING':
      return resumeRecording();
    case 'RECORDING_READY':
      return handleRecordingReady(msg.recording);
    case 'CLASS_DETECTED': {
      if (!sender.tab) return { ok: true };
      const cur = await getState();
      const isRecTab = cur.status !== 'idle' && cur.tabId === sender.tab.id;
      if (!isRecTab) {
        await setBadge(sender.tab.id, '●', '#f59e0b', 'کلاس شناسایی شد — روی آیکون Fanotech Recorder کلیک کنید');
      }
      return { ok: true };
    }
    case 'CLASS_LEFT': {
      if (!sender.tab) return { ok: true };
      const cur = await getState();
      const isRecTab = cur.status !== 'idle' && cur.tabId === sender.tab.id;
      if (!isRecTab) await setBadge(sender.tab.id, '', '#000000', DEFAULT_TITLE);
      return { ok: true };
    }
    default:
      return { ok: false, error: 'پیام ناشناخته: ' + msg.type };
  }
}

chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
  if (!msg || typeof msg !== 'object' || msg.to !== 'background') return;
  handleBackground(msg, sender)
    .then(function (res) { sendResponse(res); })
    .catch(function (err) { sendResponse({ ok: false, error: errText(err) }); });
  return true;
});

/* ----------------------------- Tab / install listeners ----------------------------- */

chrome.tabs.onUpdated.addListener(async function (tabId, changeInfo) {
  if (changeInfo.status !== 'loading') return;
  try {
    const cur = await getState();
    if (cur.status !== 'idle' && cur.tabId === tabId) return; // keep the REC badge
    await chrome.action.setBadgeText({ tabId: tabId, text: '' });
    await chrome.action.setTitle({ tabId: tabId, title: DEFAULT_TITLE });
  } catch (e) {}
});

chrome.runtime.onInstalled.addListener(async function (details) {
  try {
    const stored = await chrome.storage.local.get('settings');
    const merged = F.normalizeSettings(stored && stored.settings);
    if (!stored || !stored.settings || !Array.isArray(stored.settings.patterns)) {
      merged.patterns = F.DEFAULT_PATTERNS.slice();
    }
    await chrome.storage.local.set({ settings: merged });
  } catch (e) {}
  if (details && details.reason === 'install') {
    try { await chrome.tabs.create({ url: chrome.runtime.getURL('options.html?welcome=1') }); } catch (e) {}
  }
});
