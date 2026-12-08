'use strict';
/**
 * Steam / Wallpaper Engine discovery without third-party dependencies.
 * Registry + libraryfolders.vdf based, tolerant of missing pieces.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const WE_APPID = '431960';

function regQuery(key, value) {
  try {
    const out = execFileSync('reg', ['query', key, '/v', value], {
      encoding: 'latin1',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const m = out.match(new RegExp(value + '\\s+REG_[A-Z_]+\\s+(.+)', 'i'));
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

function clean(p) {
  return p ? path.win32.normalize(p.replace(/\//g, '\\')) : null;
}

function readVdfPaths(file) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return [...text.matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1].replace(/\\\\/g, '\\'));
  } catch {
    return [];
  }
}

function steamRoots() {
  const roots = [];
  const reg = regQuery('HKCU\\Software\\Valve\\Steam', 'SteamPath');
  if (reg) roots.push(clean(reg));
  const reg32 = regQuery('HKLM\\SOFTWARE\\WOW6432Node\\Valve\\Steam', 'InstallPath');
  if (reg32) roots.push(clean(reg32));
  for (const guess of [
    'C:\\Program Files (x86)\\Steam',
    'C:\\Program Files\\Steam',
    'D:\\Steam',
    'D:\\Program Files (x86)\\Steam',
    'E:\\Steam',
  ]) {
    if (fs.existsSync(guess)) roots.push(guess);
  }
  const seen = new Set();
  return roots.filter((r) => {
    if (!r) return false;
    const key = r.toLowerCase();
    if (seen.has(key) || !fs.existsSync(r)) return false;
    seen.add(key);
    return true;
  });
}

function steamLibraries() {
  const libs = [];
  const seen = new Set();
  for (const root of steamRoots()) {
    const candidates = [root, ...readVdfPaths(path.join(root, 'steamapps', 'libraryfolders.vdf'))];
    for (const c of candidates) {
      const lib = clean(c);
      if (!lib) continue;
      const key = lib.toLowerCase();
      if (seen.has(key) || !fs.existsSync(path.join(lib, 'steamapps'))) continue;
      seen.add(key);
      libs.push(lib);
    }
  }
  return libs;
}

function findChildDir(parent, name) {
  try {
    const target = name.toLowerCase();
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.toLowerCase() === target) return path.join(parent, entry.name);
    }
  } catch {
    /* ignore */
  }
  return null;
}

function wallpaperEngineDir(libs) {
  for (const lib of libs ?? steamLibraries()) {
    const we = findChildDir(path.join(lib, 'steamapps', 'common'), 'wallpaper_engine');
    if (we && fs.existsSync(path.join(we, 'projects'))) return we;
  }
  return null;
}

function workshopRoots(libs) {
  const out = [];
  for (const lib of libs ?? steamLibraries()) {
    const dir = path.join(lib, 'steamapps', 'workshop', 'content', WE_APPID);
    if (fs.existsSync(dir)) out.push(dir);
  }
  return out;
}

function steamPathFor(absPath) {
  // steamapps/workshop/content/431960/<id>/... -> "<lib>/steamapps/..."
  const marker = path.sep + 'steamapps' + path.sep;
  const idx = absPath.toLowerCase().indexOf(marker.toLowerCase());
  return idx >= 0 ? absPath.slice(idx).replace(/\\/g, '/') : null;
}

module.exports = {
  WE_APPID,
  steamRoots,
  steamLibraries,
  wallpaperEngineDir,
  workshopRoots,
  steamPathFor,
};
