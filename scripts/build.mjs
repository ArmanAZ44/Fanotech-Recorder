/*
 * Fanotech Class Recorder — build script
 *
 *   node scripts/build.mjs
 *
 * Produces two separate packages in dist/:
 *   - fanotech-recorder-chrome-edge-v<version>.zip   (Chrome, Edge, Brave, Opera, ... — Manifest V3 + offscreen)
 *   - fanotech-recorder-firefox-v<version>.zip/.xpi  (Firefox edition — background page + recorder window)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeZip } from './zip.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const CHROME_DIR = path.join(DIST, 'chromium');
const FIREFOX_DIR = path.join(DIST, 'firefox');

const CHROMIUM_FILES = [
  'manifest.json',
  'background.js',
  'offscreen.html',
  'offscreen.js',
  'shared.js',
  'content.js',
  'popup.html',
  'popup.css',
  'popup.js',
  'options.html',
  'options.js',
  'download.html',
  'download.js',
  'pages.css',
  'theme.css',
  'LICENSE',
  'README.md',
  'INSTALL.md',
  'CHANGELOG.md',
];

// Files shared with the Chromium build (same code, same UI).
const FIREFOX_SHARED_FILES = [
  'shared.js',
  'content.js',
  'popup.html',
  'popup.css',
  'options.html',
  'options.js',
  'download.html',
  'download.js',
  'pages.css',
  'theme.css',
  'LICENSE',
  'README.md',
  'INSTALL.md',
  'CHANGELOG.md',
];

// Firefox-only files from firefox/ (manifest, background event page, popup logic, recorder window).
const FIREFOX_OVERLAY_FILES = [
  'manifest.json',
  'background.js',
  'popup.js',
  'recorder.html',
  'recorder.js',
  'recorder.css',
  'README-FIREFOX.txt',
];

const ASSET_DIRS = ['icons', 'fonts'];

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name);
    const dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) copyDir(src, dest);
    else if (entry.isFile()) copyFile(src, dest);
  }
}

function collectFiles(dir, base = dir, out = []) {
  const items = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const item of items) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) collectFiles(full, base, out);
    else if (item.isFile()) out.push({ name: path.relative(base, full).replace(/\\/g, '/'), data: fs.readFileSync(full) });
  }
  return out;
}

function assertFilesExist(baseDir, files, label) {
  for (const f of files) {
    if (!fs.existsSync(path.join(baseDir, f))) throw new Error(`[${label}] missing file: ${f}`);
  }
}

function build() {
  const chromeManifest = readJson(path.join(ROOT, 'manifest.json'));
  const firefoxManifest = readJson(path.join(ROOT, 'firefox', 'manifest.json'));
  const version = chromeManifest.version;
  if (firefoxManifest.version !== version) {
    throw new Error(`Version mismatch: chromium=${version} firefox=${firefoxManifest.version}`);
  }

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(CHROME_DIR, { recursive: true });
  fs.mkdirSync(FIREFOX_DIR, { recursive: true });

  /* ---------- Chromium build ---------- */
  assertFilesExist(ROOT, CHROMIUM_FILES, 'chromium');
  for (const f of CHROMIUM_FILES) copyFile(path.join(ROOT, f), path.join(CHROME_DIR, f));
  for (const d of ASSET_DIRS) copyDir(path.join(ROOT, d), path.join(CHROME_DIR, d));

  /* ---------- Firefox build ---------- */
  assertFilesExist(ROOT, FIREFOX_SHARED_FILES, 'firefox-shared');
  assertFilesExist(path.join(ROOT, 'firefox'), FIREFOX_OVERLAY_FILES, 'firefox-overlay');
  for (const f of FIREFOX_SHARED_FILES) copyFile(path.join(ROOT, f), path.join(FIREFOX_DIR, f));
  for (const f of FIREFOX_OVERLAY_FILES) copyFile(path.join(ROOT, 'firefox', f), path.join(FIREFOX_DIR, f));
  for (const d of ASSET_DIRS) copyDir(path.join(ROOT, d), path.join(FIREFOX_DIR, d));

  // The Firefox package must never contain Chromium-only engine files.
  for (const forbidden of ['offscreen.html', 'offscreen.js']) {
    if (fs.existsSync(path.join(FIREFOX_DIR, forbidden))) throw new Error('Firefox build contains ' + forbidden);
  }

  /* ---------- archives ---------- */
  const chromeZipName = `fanotech-recorder-chrome-edge-v${version}.zip`;
  const firefoxZipName = `fanotech-recorder-firefox-v${version}.zip`;
  const firefoxXpiName = `fanotech-recorder-firefox-v${version}.xpi`;

  const chromeEntries = collectFiles(CHROME_DIR).map((e) => ({
    name: `fanotech-recorder-chrome-edge-v${version}/${e.name}`,
    data: e.data,
  }));
  writeZip(path.join(DIST, chromeZipName), chromeEntries);

  const firefoxEntries = collectFiles(FIREFOX_DIR); // manifest.json at archive root (required for .xpi)
  writeZip(path.join(DIST, firefoxZipName), firefoxEntries);
  writeZip(path.join(DIST, firefoxXpiName), firefoxEntries);

  const report = [
    ['Chromium (Chrome/Edge/Brave/Opera)', path.join(DIST, chromeZipName), chromeEntries.length],
    ['Firefox (.zip)', path.join(DIST, firefoxZipName), firefoxEntries.length],
    ['Firefox (.xpi)', path.join(DIST, firefoxXpiName), firefoxEntries.length],
  ];
  for (const [label, file, count] of report) {
    const kb = (fs.statSync(file).size / 1024).toFixed(1);
    console.log(`${label}: ${path.relative(ROOT, file)} (${count} files, ${kb} KB)`);
  }
}

build();
