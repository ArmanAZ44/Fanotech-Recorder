/*
 * Fanotech Class Recorder (Firefox edition) — background event page
 *
 * Firefox does not provide the tabCapture or offscreen APIs, so the recording itself runs in a
 * dedicated extension window (recorder.html). This event page keeps the recording state in
 * chrome.storage.session, opens/focuses the recorder window, sets the toolbar badge and opens
 * the download page when a recording is finished.
 */

const F = globalThis.Fanotech;
const STATE_KEY = 'recState';
const LAST_ERROR_KEY = 'lastError';
const RECORDER_KEY = 'recorderWin';
const PENDING_KEY = 'pendingStart';
const DEFAULT_TITLE = 'Fanotech Class Recorder';

/* ----------------------------- session storage helpers ----------------------------- */

async function getSession(key, fallback) {
  try {
    const data = await chrome.storage.session.get(key);
    return data && data[key] !== undefined ? data[key] : fallback;
  } catch (e) {
    return fallback;
  }
}

async function setSession(key, value) {
  try { await chrome.storage.session.set({ [key]: value }); } catch (e) {}
}

async function removeSession(key) {
  try { await chrome.storage.session.remove(key); } catch (e) {}
}

async function getState() {
  return getSession(STATE_KEY, { status: 'idle' });
}

async function setState(state) {
  await setSession(STATE_KEY, state);
  broadcast({ to: 'ui', type: 'STATE_CHANGED', state: state });
}

function broadcast(message) {
  try {
    const p = chrome.runtime.sendMessage(message);
    if (p && typeof p.catch === 'function') p.catch(function () {});
  } catch (e) {}
}

async function setLastError(text) {
  try {
    if (text) await chrome.storage.session.set({ [LAST_ERROR_KEY]: text });
    else await chrome.storage.session.remove(LAST_ERROR_KEY);
  } catch (e) {}
}

function errText(err) {
  return String((err && err.message) || err || 'خطای ناشناخته');
}

/* ----------------------------- badge helpers ----------------------------- */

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

/* ----------------------------- recorder window ----------------------------- */

async function findRecorder() {
  const info = await getSession(RECORDER_KEY, null);
  if (!info || !info.windowId) return null;
  try {
    await chrome.windows.get(info.windowId);
    return info;
  } catch (e) {
    await removeSession(RECORDER_KEY);
    return null;
  }
}

async function openRecorderWindow(pending) {
  await setSession(PENDING_KEY, pending);
  const existing = await findRecorder();
  if (existing) {
    try { await chrome.windows.update(existing.windowId, { focused: true }); } catch (e) {}
    return existing;
  }
  const win = await chrome.windows.create({
    url: chrome.runtime.getURL('recorder.html'),
    type: 'popup',
    width: 470,
    height: 760,
    focused: true,
  });
  let tabId = win && win.tabs && win.tabs[0] ? win.tabs[0].id : null;
  if (tabId === null || tabId === undefined) {
    try {
      const tabs = await chrome.tabs.query({ windowId: win.id });
      tabId = tabs && tabs[0] ? tabs[0].id : null;
    } catch (e) {}
  }
  const info = { windowId: win.id, tabId: tabId };
  await setSession(RECORDER_KEY, info);
  return info;
}

async function closeRecorderWindow() {
  const info = await getSession(RECORDER_KEY, null);
  await removeSession(RECORDER_KEY);
  await removeSession(PENDING_KEY);
  if (info && info.windowId) {
    try { await chrome.windows.remove(info.windowId); } catch (e) {}
  }
}

/* ----------------------------- recording lifecycle ----------------------------- */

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
  const raw = msg.settings || {};
  const quality = F.getQuality(raw.quality) ? String(raw.quality) : F.DEFAULT_SETTINGS.quality;
  const bitrate = F.getBitrate(raw.bitrate) ? String(raw.bitrate) : F.DEFAULT_SETTINGS.bitrate;
  const pending = {
    quality: quality,
    bitrate: bitrate,
    format: 'webm', // Firefox MediaRecorder supports WebM (VP8/Opus) only
    tabId: msg.tabId,
    tabTitle: msg.tabTitle || '',
    createdAt: Date.now(),
  };
  try {
    await openRecorderWindow(pending);
  } catch (err) {
    return { ok: false, error: 'باز کردن پنجره ضبط ناموفق بود: ' + errText(err) };
  }
  return { ok: true, pending: true };
}

async function handleRecorderState(recState) {
  if (!recState || typeof recState !== 'object') return { ok: false, error: 'وضعیت نامعتبر' };
  const pending = await getSession(PENDING_KEY, null);
  const state = Object.assign({}, recState, {
    tabId: pending && pending.tabId !== undefined ? pending.tabId : recState.tabId,
    tabTitle: (pending && pending.tabTitle) || recState.tabTitle || '',
  });
  await setState(state);
  if (state.status === 'recording') {
    await setBadge(state.tabId, 'REC', '#e5484d', 'Fanotech Recorder — در حال ضبط');
  } else if (state.status === 'paused') {
    await setBadge(state.tabId, 'II', '#f59e0b', 'Fanotech Recorder — ضبط موقتاً متوقف است');
  }
  return { ok: true, state: state };
}

async function relayToRecorder(type) {
  const cur = await getState();
  if (type === 'stop') {
    if (cur.status !== 'recording' && cur.status !== 'paused') return { ok: true, state: cur };
    // Mark as "saving" before telling the recorder to stop so the UI switches immediately.
    const saving = Object.assign({}, cur, { status: 'saving' });
    await setState(saving);
    await setBadge(cur.tabId, 'REC', '#f59e0b', 'Fanotech Recorder — در حال ذخیره‌سازی فایل');
    try {
      await chrome.runtime.sendMessage({ to: 'recorder', type: 'stop' });
    } catch (e) {
      await setState({ status: 'idle' });
      await setBadge(cur.tabId, '', '#000000', DEFAULT_TITLE);
      await setLastError('پنجره ضبط در دسترس نیست؛ ضبط متوقف شد.');
      return { ok: false, error: 'پنجره ضبط در دسترس نیست؛ ضبط متوقف شد.' };
    }
    return { ok: true, state: saving };
  }
  if (type === 'pause') {
    if (cur.status !== 'recording') return { ok: false, error: 'ضبط فعالی وجود ندارد.' };
  } else if (type === 'resume') {
    if (cur.status !== 'paused') return { ok: false, error: 'ضبط موقتاً متوقفی وجود ندارد.' };
  } else {
    return { ok: false, error: 'فرمان ناشناخته: ' + type };
  }
  try {
    const res = await chrome.runtime.sendMessage({ to: 'recorder', type: type });
    if (res && res.ok) return { ok: true, state: res.state || cur };
    return { ok: true, state: cur };
  } catch (e) {
    return { ok: false, error: 'پنجره ضبط در دسترس نیست.' };
  }
}

async function handleRecorderClosed() {
  const cur = await getState();
  await removeSession(RECORDER_KEY);
  await removeSession(PENDING_KEY);
  if (cur.status === 'recording' || cur.status === 'paused' || cur.status === 'saving') {
    await setBadge(cur.tabId, '', '#000000', DEFAULT_TITLE);
    await setState({ status: 'idle' });
    await setLastError('پنجره ضبط بسته شد؛ ضبط ناتمام ماند.');
  }
  return { ok: true };
}

async function findNormalWindowId() {
  try {
    const wins = await chrome.windows.getAll({ windowTypes: ['normal'] });
    const normal = (wins || []).filter(function (w) { return w.type === 'normal'; });
    if (normal.length) return normal[0].id;
  } catch (e) {}
  try {
    const w = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
    if (w && w.id !== undefined && w.id !== null) return w.id;
  } catch (e) {}
  return undefined;
}

// Opens the download page in a normal browser window. Creating the tab without a windowId
// would put it inside the recorder popup window, which closes right after saving.
async function openDownloadTab(url, classTabId) {
  let windowId;
  if (classTabId !== undefined && classTabId !== null) {
    try {
      const tab = await chrome.tabs.get(classTabId);
      if (tab && tab.windowId !== undefined) windowId = tab.windowId;
    } catch (e) {}
  }
  if (windowId === undefined || windowId === null) windowId = await findNormalWindowId();
  try {
    if (windowId !== undefined && windowId !== null) {
      await chrome.tabs.create({ url: url, active: true, windowId: windowId });
      try { await chrome.windows.update(windowId, { focused: true }); } catch (e) {}
      return;
    }
  } catch (e) {}
  try { await chrome.tabs.create({ url: url, active: true }); } catch (e) {}
}

async function handleRecordingReady(meta) {
  const cur = await getState();
  const classTabId = cur.tabId;
  if (cur.tabId !== undefined && cur.tabId !== null) {
    await setBadge(cur.tabId, '', '#000000', DEFAULT_TITLE);
  }
  await removeSession(RECORDER_KEY);
  await removeSession(PENDING_KEY);
  await setState({ status: 'idle' });

  const hasData = meta && meta.id && meta.size > 0;
  if (meta && meta.error && !hasData) {
    await setLastError('ضبط با خطا متوقف شد: ' + meta.error);
    broadcast({ to: 'ui', type: 'TOAST', level: 'error', text: 'ضبط با خطا متوقف شد: ' + meta.error });
    return { ok: true };
  }
  if (!hasData) {
    await setLastError('هیچ داده‌ای ضبط نشد.');
    return { ok: true };
  }
  if (meta.error) {
    await setLastError('ضبط با خطا متوقف شد، اما بخشی از آن ذخیره شد: ' + meta.error);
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
  await openDownloadTab(url, classTabId);
  return { ok: true };
}

/* ----------------------------- message router ----------------------------- */

async function handleBackground(msg, sender) {
  switch (msg.type) {
    case 'GET_STATE': {
      let state = await getState();
      if (state.status !== 'idle') {
        const recorder = await findRecorder();
        if (!recorder) {
          if (state.tabId !== undefined && state.tabId !== null) {
            await setBadge(state.tabId, '', '#000000', DEFAULT_TITLE);
          }
          state = { status: 'idle' };
          await setState(state);
        }
      }
      const lastError = await getSession(LAST_ERROR_KEY, null);
      return { ok: true, state: state, lastError: lastError };
    }
    case 'CLEAR_ERROR': {
      await removeSession(LAST_ERROR_KEY);
      return { ok: true };
    }
    case 'START_RECORDING':
      return startRecording(msg);
    case 'STOP_RECORDING':
      return relayToRecorder('stop');
    case 'PAUSE_RECORDING':
      return relayToRecorder('pause');
    case 'RESUME_RECORDING':
      return relayToRecorder('resume');
    case 'RECORDER_STATE':
      return handleRecorderState(msg.state);
    case 'RECORDER_CLOSED':
      return handleRecorderClosed();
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

/* ----------------------------- tab / install listeners ----------------------------- */

chrome.tabs.onUpdated.addListener(async function (tabId, changeInfo) {
  if (changeInfo.status !== 'loading') return;
  try {
    const cur = await getState();
    if (cur.status !== 'idle' && cur.tabId === tabId) return; // keep the REC badge
    await chrome.action.setBadgeText({ tabId: tabId, text: '' });
    await chrome.action.setTitle({ tabId: tabId, title: DEFAULT_TITLE });
  } catch (e) {}
});

chrome.tabs.onRemoved.addListener(async function (tabId) {
  try {
    const info = await getSession(RECORDER_KEY, null);
    if (info && info.tabId === tabId) {
      await handleRecorderClosed();
    }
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
