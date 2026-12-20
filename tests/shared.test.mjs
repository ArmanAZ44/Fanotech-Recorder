/*
 * Unit tests for shared.js (Iran/Jalali date-time, file naming, URL detection, helpers).
 * Run: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sandbox = {};
new Function('globalThis', fs.readFileSync(path.join(ROOT, 'shared.js'), 'utf8'))(sandbox);
const F = sandbox.Fanotech;

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const toEn = (s) => String(s).replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)));

/* ----------------------------- Iran time & Jalali ----------------------------- */

test('iranParts: known timestamp in Tehran (UTC+03:30) and Jalali calendar', () => {
  const ts = Date.parse('2026-12-20T14:12:33Z'); // 17:42:33 Tehran
  const p = F.iranParts(ts);
  assert.equal(p.jy, 1405);
  assert.equal(p.jm, 9);
  assert.equal(p.jd, 29);
  assert.equal(p.hour, 17);
  assert.equal(p.minute, 42);
  assert.equal(p.second, 33);
  assert.equal(p.weekday, 0); // Sunday
  assert.equal(p.weekdayFa, 'یکشنبه');
  assert.equal(p.monthFa, 'آذر');
  assert.equal(p.dateKey, '1405-09-29');
  assert.equal(p.timeKey, '17-42');
  assert.equal(p.timeKeyFull, '17-42-33');
});

test('iranParts: Tehran midnight and end of day do not roll over wrongly', () => {
  // 2026-12-20T20:30:00Z = 2026-12-21 00:00 Tehran
  const midnight = F.iranParts(Date.parse('2026-12-20T20:30:00Z'));
  assert.equal(midnight.hour, 0);
  assert.equal(midnight.minute, 0);
  assert.equal(midnight.jy, 1405);
  assert.equal(midnight.jm, 9);
  assert.equal(midnight.jd, 30);
  assert.equal(midnight.dateKey, '1405-09-30');
  assert.equal(midnight.timeKey, '00-00');

  // 2026-12-20T20:29:59Z = 2026-12-20 23:59:59 Tehran
  const late = F.iranParts(Date.parse('2026-12-20T20:29:59Z'));
  assert.equal(late.hour, 23);
  assert.equal(late.minute, 59);
  assert.equal(late.second, 59);
  assert.equal(late.dateKey, '1405-09-29');
});

test('iranParts: Nowruz boundaries match the Persian calendar', () => {
  // 1403 is a leap year: 2025-03-20 is 1403-12-30 and Nowruz 1404 is 2025-03-21
  assert.equal(F.iranParts(Date.parse('2025-03-20T08:30:00Z')).dateKey, '1403-12-30');
  assert.equal(F.iranParts(Date.parse('2025-03-21T08:30:00Z')).dateKey, '1404-01-01');
  // Last day of 1404 + Nowruz 1405: 2026-03-21
  assert.equal(F.iranParts(Date.parse('2026-03-20T08:30:00Z')).dateKey, '1404-12-29');
  assert.equal(F.iranParts(Date.parse('2026-03-21T08:30:00Z')).dateKey, '1405-01-01');
  // Nowruz 1406: 2027-03-21
  assert.equal(F.iranParts(Date.parse('2027-03-21T08:30:00Z')).dateKey, '1406-01-01');
});

test('gregorianToJalali fallback agrees with Intl Persian calendar for 2020–2032', () => {
  const fmt = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  const gfmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  let checked = 0;
  for (let t = Date.parse('2020-01-01T00:00:00Z'); t <= Date.parse('2032-12-31T23:00:00Z'); t += 7 * 3600 * 1000) {
    const parts = {};
    fmt.formatToParts(new Date(t)).forEach((p) => { if (p.type !== 'literal') parts[p.type] = p.value; });
    const g = {};
    gfmt.formatToParts(new Date(t)).forEach((p) => { if (p.type !== 'literal') g[p.type] = p.value; });
    const j = F.gregorianToJalali(Number(g.year), Number(g.month), Number(g.day));
    assert.deepEqual(
      [j.jy, j.jm, j.jd],
      [Number(parts.year), Number(parts.month), Number(parts.day)],
      `mismatch at ${new Date(t).toISOString()}`
    );
    checked++;
  }
  assert.ok(checked > 10000, 'sweep should cover many samples');
});

test('formatIranDateTime: Persian digits, weekday, month names and Iran label', () => {
  const ts = Date.parse('2026-12-20T14:12:33Z');
  assert.equal(F.formatIranDateTime(ts), 'یکشنبه ۲۹ آذر ۱۴۰۵، ساعت ۱۷:۴۲ (به وقت ایران)');
  assert.equal(F.formatIranDateTime(ts, { style: 'full' }), 'یکشنبه ۲۹ آذر ۱۴۰۵، ساعت ۱۷:۴۲ (به وقت ایران)');
  assert.equal(F.formatIranDateTime(ts, { style: 'short' }), '۲۹ آذر ۱۴۰۵، ۱۷:۴۲');
  assert.equal(F.formatIranDateTime(ts, { style: 'date' }), '۲۹ آذر ۱۴۰۵');
  assert.equal(F.formatIranDateTime(ts, { style: 'dateFull' }), 'یکشنبه ۲۹ آذر ۱۴۰۵');
  assert.equal(F.formatIranDateTime(ts, { style: 'time' }), '۱۷:۴۲');
  assert.equal(F.formatIranDateTime(ts, { style: 'timeSec' }), '۱۷:۴۲:۳۳');
  assert.equal(F.formatIranDateTime(ts, { style: 'date', latinDigits: true }), '29 آذر 1405');
});

test('formatIranDateTime: all 12 Jalali month names are mapped', () => {
  const seen = new Set();
  for (let t = Date.parse('2026-03-21T08:30:00Z'); t < Date.parse('2027-03-21T08:30:00Z'); t += 86400 * 1000) {
    seen.add(F.iranParts(t).monthFa);
  }
  assert.deepEqual([...seen], ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']);
});

/* ----------------------------- File naming ----------------------------- */

test('buildFileName: Jalali date + Iran time + quality/bitrate', () => {
  const ts = Date.parse('2026-12-20T14:12:33Z');
  assert.equal(F.buildFileName('720', 'medium', 'webm', ts), 'class_1405-09-29_17-42_720p_medium.webm');
  assert.equal(F.buildFileName('1080', 'high', 'mp4', ts), 'class_1405-09-29_17-42_1080p_high.mp4');
});

test('buildFileName: near Tehran midnight uses the new Jalali day and 00-xx time', () => {
  const ts = Date.parse('2026-12-20T21:05:00Z'); // 00:35 Tehran, 30 Azar
  assert.equal(F.buildFileName('480', 'low', 'webm', ts), 'class_1405-09-30_00-35_480p_low.webm');
});

test('buildFileName: filename is independent of the machine timezone', () => {
  const ts = Date.parse('2026-12-20T14:12:33Z');
  const a = F.buildFileName('360', 'medium', 'webm', ts);
  const oldTz = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const b = F.buildFileName('360', 'medium', 'webm', ts);
    assert.equal(a, b);
  } finally {
    if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz;
  }
});

/* ----------------------------- URL detection ----------------------------- */

test('isFanotechClassUrl: recognizes class links only', () => {
  const yes = [
    'https://fanotech.ir/5b9v5',
    'https://fanotech.ir/5b9v5?foo=1',
    'https://www.fanotech.ir/AbC123',
    'https://conference.fanotech.ir/5b9v5',
    'https://fanotech.ir/fa/5b9v5',
    'https://fanotech.ir/en/class-42',
  ];
  const no = [
    'https://fanotech.ir/',
    'https://fanotech.ir/login',
    'https://fanotech.ir/blog',
    'https://fanotech.ir/5b9v5/extra',
    'https://conference.fanotech.ir/',
    'https://conference.fanotech.ir/5b9v5/room',
    'https://example.com/5b9v5',
    'not a url',
    '',
  ];
  for (const u of yes) assert.equal(F.isFanotechClassUrl(u), true, u);
  for (const u of no) assert.equal(F.isFanotechClassUrl(u), false, u);
});

test('urlMatches: fanotech links + default patterns', () => {
  assert.equal(F.urlMatches('https://fanotech.ir/5b9v5', F.DEFAULT_PATTERNS), true);
  assert.equal(F.urlMatches('http://localhost:8765/demo/demo-class.html', F.DEFAULT_PATTERNS), true);
  assert.equal(F.urlMatches('https://meet.google.com/abc-defg-hij', F.DEFAULT_PATTERNS), true);
  assert.equal(F.urlMatches('https://us02web.zoom.us/wc/123456/join', F.DEFAULT_PATTERNS), true);
  assert.equal(F.urlMatches('https://example.com/page', F.DEFAULT_PATTERNS), false);
  assert.equal(F.urlMatches('', F.DEFAULT_PATTERNS), false);
  assert.equal(F.urlMatches('https://example.com/my-class', ['*://example.com/*class*']), true);
});

/* ----------------------------- Bitrates / formatting ----------------------------- */

test('bitrate table and size estimate', () => {
  assert.equal(F.getVideoBitrateKbps('720', 'medium'), 1800);
  assert.equal(F.getVideoBitrateKbps('1080', 'high'), 6000);
  assert.equal(F.getVideoBitrateKbps('unknown', 'low'), 1800);
  assert.equal(F.AUDIO_BITRATE.low, 64);
  assert.equal(F.AUDIO_BITRATE.medium, 128);
  assert.equal(F.AUDIO_BITRATE.high, 192);
  const mb = F.estimateMBPerHour('720', 'medium');
  assert.ok(Math.abs(mb - ((1800 + 128) * 1000 / 8 * 3600) / (1024 * 1024)) < 1e-6);
});

test('formatDuration and formatBytes produce Persian output', () => {
  assert.equal(F.formatDuration(0), '۰۰:۰۰');
  assert.equal(F.formatDuration(65000), '۰۱:۰۵');
  assert.equal(F.formatDuration(3725000), '۰۱:۰۲:۰۵');
  assert.equal(F.formatBytes(0), '۰ بایت');
  assert.match(F.formatBytes(1536), /کیلوبایت/);
  assert.match(F.formatBytes(5 * 1024 * 1024), /مگابایت/);
  assert.equal(F.toFaDigits('1405-09-29'), '۱۴۰۵-۰۹-۲۹');
});

test('normalizeSettings falls back to safe defaults', () => {
  const s = F.normalizeSettings(null);
  assert.equal(s.quality, '720');
  assert.equal(s.bitrate, 'medium');
  assert.equal(s.format, 'webm');
  assert.equal(s.autoDownload, true);
  assert.ok(Array.isArray(s.patterns) && s.patterns.length > 0);
  const bad = F.normalizeSettings({ quality: '999', bitrate: 'ultra', format: 'mkv', patterns: 'x', autoDownload: false });
  assert.equal(bad.quality, '720');
  assert.equal(bad.bitrate, 'medium');
  assert.equal(bad.format, 'webm');
  assert.equal(bad.autoDownload, false);
  assert.ok(Array.isArray(bad.patterns));
});

test('pickMime / extFromMime', () => {
  assert.equal(F.extFromMime('video/mp4;codecs=avc1'), 'mp4');
  assert.equal(F.extFromMime('video/webm;codecs=vp8,opus'), 'webm');

  const original = globalThis.MediaRecorder;
  try {
    globalThis.MediaRecorder = { isTypeSupported: (m) => m === 'video/webm;codecs=vp8,opus' };
    assert.equal(F.pickMime('webm'), 'video/webm;codecs=vp8,opus'); // Firefox-like
    assert.equal(F.pickMime('mp4'), 'video/webm;codecs=vp8,opus'); // falls back to WebM

    globalThis.MediaRecorder = {
      isTypeSupported: (m) => m === 'video/webm;codecs=vp9,opus' || m === 'video/mp4;codecs=avc1.640028,mp4a.40.2',
    };
    assert.equal(F.pickMime('webm'), 'video/webm;codecs=vp9,opus');
    assert.equal(F.pickMime('mp4'), 'video/mp4;codecs=avc1.640028,mp4a.40.2');
    assert.equal(F.pickMime('auto'), 'video/mp4;codecs=avc1.640028,mp4a.40.2');

    globalThis.MediaRecorder = { isTypeSupported: () => false };
    assert.equal(F.pickMime('webm'), null);
  } finally {
    if (original === undefined) delete globalThis.MediaRecorder; else globalThis.MediaRecorder = original;
  }
});

test('social links point to the Telegram channel and GitHub repository', () => {
  assert.equal(F.LINKS.telegram, 'https://t.me/ArmanAZPC');
  assert.equal(F.LINKS.github, 'https://github.com/ArmanAZ44/Fanotech-Recorder');
  assert.equal(F.LINKS.issues, 'https://github.com/ArmanAZ44/Fanotech-Recorder/issues');
  assert.equal(F.LINKS.releases, 'https://github.com/ArmanAZ44/Fanotech-Recorder/releases/latest');
});
