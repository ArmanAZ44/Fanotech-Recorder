/*
 * Static checks: manifests, HTML/JS wiring, links, syntax.
 * Run: node --test tests/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
const json = (rel) => JSON.parse(read(rel));

const TELEGRAM = 'https://t.me/ArmanAZPC';
const GITHUB = 'https://github.com/ArmanAZ44/Fanotech-Recorder';

test('Chromium manifest is valid and points to existing files', () => {
  const m = json('manifest.json');
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, '1.0.0');
  assert.ok(!/beta/i.test(String(m.version_name || '')), 'version_name must not mention beta');
  for (const p of ['tabCapture', 'offscreen', 'storage', 'activeTab']) {
    assert.ok(m.permissions.includes(p), 'missing permission ' + p);
  }
  assert.ok(exists(m.background.service_worker));
  assert.ok(exists(m.action.default_popup));
  assert.ok(exists(m.options_page));
  for (const size of Object.keys(m.icons)) assert.ok(exists(m.icons[size]), 'missing icon ' + m.icons[size]);
  for (const cs of m.content_scripts) {
    for (const js of cs.js) assert.ok(exists(js), 'missing content script ' + js);
  }
  assert.ok(m.host_permissions.includes('<all_urls>'));
});

test('Firefox manifest is a separate MV3 build without Chrome-only APIs', () => {
  const m = json('firefox/manifest.json');
  assert.equal(m.manifest_version, 3);
  assert.equal(m.version, '1.0.0');
  assert.equal(m.name, 'Fanotech Class Recorder for Firefox');
  assert.equal(m.name.toLowerCase().split('firefox').length - 1, 1, 'name may contain Firefox once');
  assert.ok(!m.name.toLowerCase().includes('mozilla'), 'name must not contain Mozilla trademark');
  assert.ok(m.name.toLowerCase().endsWith(' for firefox'), 'AMO only allows the "for Firefox" suffix');
  assert.equal(m.action.default_title, 'Fanotech Class Recorder for Firefox');
  assert.ok(m.browser_specific_settings && m.browser_specific_settings.gecko);
  assert.ok(m.browser_specific_settings.gecko.id.includes('@'));
  assert.ok(parseFloat(m.browser_specific_settings.gecko.strict_min_version) >= 140);
  assert.ok(m.browser_specific_settings.gecko_android);
  assert.ok(parseFloat(m.browser_specific_settings.gecko_android.strict_min_version) >= 142);
  assert.deepEqual(
    m.browser_specific_settings.gecko.data_collection_permissions,
    { required: ['none'] },
    'Firefox requires the data_collection_permissions manifest key (required: ["none"])'
  );
  assert.equal(
    m.browser_specific_settings.gecko.admin_install_only,
    undefined,
    'admin_install_only is reserved for enterprise-only add-ons and must not be set in the public Firefox build'
  );
  assert.equal(
    m.browser_specific_settings.gecko.update_url,
    undefined,
    'update_url is only allowed for self-hosted/enterprise add-ons'
  );
  assert.deepEqual(m.background.scripts, ['shared.js', 'background.js']);
  assert.equal(m.background.service_worker, undefined);
  for (const p of ['tabCapture', 'offscreen']) {
    assert.ok(!m.permissions.includes(p), 'Firefox build must not request ' + p);
  }
  assert.ok(m.permissions.includes('storage'));
  assert.ok(m.permissions.includes('activeTab'));
  assert.ok(exists(m.action.default_popup));
  assert.ok(exists(m.options_ui.page));
  assert.ok(exists('firefox/recorder.html'));
  assert.ok(exists('firefox/recorder.js'));
  assert.ok(exists('firefox/recorder.css'));
  for (const size of Object.keys(m.icons)) assert.ok(exists(m.icons[size]), 'missing icon ' + m.icons[size]);

  const bg = read('firefox/background.js');
  assert.ok(!/chrome\.offscreen|chrome\.tabCapture|getContexts/.test(bg), 'Firefox background must not use Chrome-only APIs');
  const popup = read('firefox/popup.js');
  assert.ok(!/getMediaStreamId|PREPARE_OFFSCREEN/.test(popup), 'Firefox popup must not use tabCapture');
  const recorder = read('firefox/recorder.js');
  assert.ok(/getDisplayMedia/.test(recorder), 'Firefox recorder should use getDisplayMedia');
  assert.ok(/getUserMedia/.test(recorder), 'Firefox recorder should support microphone audio');
});

test('popup.js element ids exist in popup.html (Chromium + Firefox)', () => {
  const html = read('popup.html');
  for (const file of ['popup.js', 'firefox/popup.js']) {
    const src = read(file);
    const block = src.match(/\[\s*'btnOptions'[\s\S]*?\]\.forEach/);
    assert.ok(block, file + ': cacheEls list not found');
    const ids = [...block[0].matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);
    assert.ok(ids.length > 15);
    for (const id of ids) {
      assert.ok(html.includes(`id="${id}"`), `${file}: #${id} missing in popup.html`);
    }
  }
});

test('recorder.js element ids exist in recorder.html', () => {
  const html = read('firefox/recorder.html');
  const src = read('firefox/recorder.js');
  const block = src.match(/\[\s*'sumQuality'[\s\S]*?\]\.forEach/);
  assert.ok(block, 'recorder init id list not found');
  const ids = [...block[0].matchAll(/'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);
  assert.ok(ids.length > 12);
  for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id} missing in recorder.html`);
});

test('options.js and download.js element ids exist in their pages', () => {
  const pairs = [
    ['options.html', ['appVersion', 'welcome', 'patterns', 'autoDownload', 'btnSave', 'btnReset', 'btnTest', 'testUrl', 'testResult', 'toast']],
    ['download.html', ['loadingCard', 'errorCard', 'errorText', 'fileCard', 'fileExt', 'fileName', 'fileMeta', 'downloadStatus', 'btnDownload', 'btnDelete', 'appVersion']],
  ];
  for (const [htmlFile, ids] of pairs) {
    const html = read(htmlFile);
    for (const id of ids) assert.ok(html.includes(`id="${id}"`), `#${id} missing in ${htmlFile}`);
  }
});

test('Telegram and GitHub buttons exist in popup, options, download pages and Firefox package', () => {
  for (const file of ['popup.html', 'options.html', 'download.html']) {
    const html = read(file);
    assert.ok(html.includes(`href="${TELEGRAM}"`), `${file}: missing Telegram link`);
    assert.ok(html.includes(`href="${GITHUB}"`), `${file}: missing GitHub link`);
  }
  const ffReadme = read('firefox/README-FIREFOX.txt');
  assert.ok(ffReadme.includes(TELEGRAM));
  assert.ok(ffReadme.includes(GITHUB));
});

test('Iran/Jalali date-time is wired into download page, popup clock and filename', () => {
  const download = read('download.js');
  assert.ok(/formatIranDateTime\(meta\.createdAt/.test(download), 'download page must show Iran/Jalali date');
  const popup = read('popup.js');
  assert.ok(/iranClockDate/.test(popup) && /formatIranDateTime/.test(popup), 'popup must show live Iran clock');
  const shared = read('shared.js');
  assert.ok(/Asia\/Tehran/.test(shared));
  assert.ok(/iranParts\(ts\)/.test(shared), 'buildFileName must use Iran/Jalali parts');
  const html = read('popup.html');
  assert.ok(html.includes('id="iranClockDate"') && html.includes('id="iranClockTime"'));
});

test('all JavaScript files pass syntax check', () => {
  const files = [
    'shared.js', 'background.js', 'offscreen.js', 'content.js', 'popup.js', 'options.js', 'download.js',
    'firefox/background.js', 'firefox/popup.js', 'firefox/recorder.js',
    'scripts/build.mjs', 'scripts/zip.mjs',
  ];
  for (const file of files) {
    const res = spawnSync(process.execPath, ['--check', path.join(ROOT, file)], { encoding: 'utf8' });
    assert.equal(res.status, 0, `${file} failed syntax check:\n${res.stderr}`);
  }
});

test('HTML pages do not load remote scripts (MV3 CSP friendly)', () => {
  for (const file of ['popup.html', 'options.html', 'download.html', 'offscreen.html', 'firefox/recorder.html']) {
    const html = read(file);
    assert.ok(!/<script[^>]+src=["']https?:/i.test(html), `${file} loads a remote script`);
    assert.ok(!/\sonclick=/i.test(html), `${file} uses inline event handlers`);
  }
});

test('docs mention v1.0.0, both editions and the social links', () => {
  const readme = read('README.md');
  assert.ok(readme.includes(TELEGRAM), 'README missing Telegram link');
  assert.ok(readme.includes(GITHUB), 'README missing GitHub link');
  assert.ok(/1\.0\.0/.test(readme), 'README missing version 1.0.0');
  assert.ok(/فایرفاکس/.test(readme), 'README missing Firefox edition');
  assert.ok(exists('INSTALL.md'), 'INSTALL.md missing');
  const install = read('INSTALL.md');
  assert.ok(install.includes(TELEGRAM) && install.includes(GITHUB));
  const changelog = read('CHANGELOG.md');
  assert.ok(/\[1\.0\.0\]/.test(changelog), 'CHANGELOG missing 1.0.0 entry');
});

test('AMO submission docs explain the enterprise admin_install_only error', () => {
  const install = read('INSTALL.md');
  assert.ok(install.includes('admin_install_only'), 'INSTALL.md missing admin_install_only guidance');
  assert.ok(install.includes('On this site') && install.includes('On your own'), 'INSTALL.md missing AMO channel guidance');
});

test('docs link to the published Firefox Add-ons (AMO) store listing', () => {
  const AMO = 'https://addons.mozilla.org/en-US/firefox/addon/fanotech-recorder/';
  for (const file of ['README.md', 'INSTALL.md', 'firefox/README-FIREFOX.txt', 'CHANGELOG.md']) {
    assert.ok(read(file).includes(AMO), `${file} missing AMO store link`);
  }
  assert.ok(exists('docs/amo-screenshots/01-hero.png'), 'store screenshots missing');
});
