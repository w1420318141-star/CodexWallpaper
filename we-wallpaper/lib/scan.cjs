'use strict';
/**
 * Wallpaper Engine library scanner: Workshop 431960 + local projects.
 * Mirrors the DSH plugin's inventory fields closely enough for a Codex tool surface.
 */
const fs = require('node:fs');
const path = require('node:path');
const steam = require('./steam.cjs');

const VIDEO_EXT = /\.(mp4|webm|mov|mkv)$/i;
const IMAGE_EXT = /\.(jpe?g|png|gif|webp|bmp|avif)$/i;
const WEB_ENTRY_EXT = /\.(html?|htm)$/i;
const ANIMATED_PREVIEW_EXT = /\.(gif|apng)$/i;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function walkProjectDirs(root, depth = 0, out = []) {
  if (depth > 3) return out;
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return out;
  }
  if (entries.some((e) => e.isFile() && e.name === 'project.json')) {
    out.push(root);
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) walkProjectDirs(path.join(root, entry.name), depth + 1, out);
  }
  return out;
}

function colorFromScheme(raw) {
  const value = raw?.general?.properties?.schemecolor?.value;
  if (typeof value !== 'string') return null;
  const parts = value.trim().split(/\s+/).map(Number);
  if (parts.length < 3 || parts.some((n) => !Number.isFinite(n))) return null;
  const to255 = (n) => Math.max(0, Math.min(255, Math.round(n * 255)));
  return `rgb(${to255(parts[0])}, ${to255(parts[1])}, ${to255(parts[2])})`;
}

function pickPreview(dir, raw) {
  const declared = typeof raw?.preview === 'string' ? path.join(dir, raw.preview) : null;
  if (declared && fs.existsSync(declared) && IMAGE_EXT.test(declared)) return declared;
  for (const name of ['preview.jpg', 'preview.jpeg', 'preview.png', 'preview.gif', 'preview.webp', 'preview.avif']) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function pickAnimatedPreview(dir, raw) {
  const candidates = [];
  if (typeof raw?.preview === 'string') {
    const declared = path.basename(raw.preview);
    candidates.push(ANIMATED_PREVIEW_EXT.test(declared) ? declared : declared.replace(/\.[^.]+$/, '.gif'));
  }
  candidates.push('preview.gif', 'preview.apng');
  for (const name of candidates) {
    if (!ANIMATED_PREVIEW_EXT.test(name)) continue;
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function buildItem(dir, id, source) {
  const raw = readJson(path.join(dir, 'project.json'));
  if (!raw) return null;
  // WE 1.x default projects ship without `type`; they are scene-family assets.
  const type = String(raw.type || '').toLowerCase() || 'scene';
  let file = typeof raw.file === 'string' ? raw.file : null;
  let absFile = file ? path.join(dir, file) : null;

  if (type === 'scene' && (!absFile || !fs.existsSync(absFile))) {
    const packagedScene = path.join(dir, 'scene.pkg');
    if (fs.existsSync(packagedScene)) {
      file = 'scene.pkg';
      absFile = packagedScene;
    }
  }

  if (type === 'web' && (!absFile || !fs.existsSync(absFile))) {
    for (const fallback of ['index.html', 'index.htm']) {
      const candidate = path.join(dir, fallback);
      if (fs.existsSync(candidate)) {
        file = fallback;
        absFile = candidate;
        break;
      }
    }
  }

  let playable = false;
  let playMode = 'preview';
  if (type === 'video' && absFile && VIDEO_EXT.test(absFile) && fs.existsSync(absFile)) {
    playable = true;
    playMode = 'video';
  } else if (type === 'web' && absFile && WEB_ENTRY_EXT.test(absFile) && fs.existsSync(absFile)) {
    playable = true;
    playMode = 'web';
  }

  let bytes = 0;
  try {
    if (absFile && fs.existsSync(absFile)) bytes = fs.statSync(absFile).size;
  } catch {
    /* ignore */
  }

  const preview = pickPreview(dir, raw);
  const previewAnim = pickAnimatedPreview(dir, raw);

  return {
    id,
    title: String(raw.title || id),
    type,
    playMode,
    playable,
    contentrating: raw.contentrating || null,
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    source,
    dir,
    file: absFile && fs.existsSync(absFile) ? absFile : null,
    entry: file && absFile && fs.existsSync(absFile) ? file.replace(/\\/g, '/') : null,
    preview,
    previewAnim: previewAnim && previewAnim !== preview ? previewAnim : null,
    schemeColor: colorFromScheme(raw),
    bytes,
  };
}

function scan() {
  const libraries = steam.steamLibraries();
  const installDir = steam.wallpaperEngineDir(libraries);
  const workshopRoots = steam.workshopRoots(libraries);
  const items = [];
  const seen = new Set();

  for (const root of workshopRoots) {
    let dirs = [];
    try {
      dirs = fs.readdirSync(root, { withFileTypes: true }).filter((e) => e.isDirectory());
    } catch {
      continue;
    }
    for (const entry of dirs) {
      const dir = path.join(root, entry.name);
      if (!fs.existsSync(path.join(dir, 'project.json'))) continue;
      const item = buildItem(dir, entry.name, 'workshop');
      if (item && !seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
    }
  }

  if (installDir) {
    for (const [folder, source] of [
      ['myprojects', 'myprojects'],
      ['defaultprojects', 'defaultprojects'],
    ]) {
      const root = path.join(installDir, 'projects', folder);
      if (!fs.existsSync(root)) continue;
      for (const dir of walkProjectDirs(root)) {
        const item = buildItem(dir, path.basename(dir), source);
        if (item && !seen.has(item.id)) {
          seen.add(item.id);
          items.push(item);
        }
      }
    }
  }

  items.sort((a, b) => a.title.localeCompare(b.title, 'zh-Hans-CN'));

  return {
    installDir,
    libraries,
    workshopRoots,
    total: items.length,
    portableCount: items.filter((i) => i.playable).length,
    counts: {
      scene: items.filter((i) => i.type === 'scene').length,
      video: items.filter((i) => i.type === 'video').length,
      web: items.filter((i) => i.type === 'web').length,
      application: items.filter((i) => i.type === 'application').length,
    },
    wallpapers: items,
  };
}

function findById(inventory, id) {
  const key = String(id);
  return inventory.wallpapers.find((w) => w.id === key) || inventory.wallpapers.find((w) => w.id.toLowerCase() === key.toLowerCase()) || null;
}

function search(inventory, { type, query, limit } = {}) {
  let list = inventory.wallpapers;
  if (type) {
    const t = String(type).toLowerCase();
    list = list.filter((w) => w.type === t || w.playMode === t);
  }
  if (query) {
    const q = String(query).toLowerCase();
    list = list.filter((w) => w.title.toLowerCase().includes(q) || w.id.includes(q) || w.tags.some((tag) => String(tag).toLowerCase().includes(q)));
  }
  const max = Number.isFinite(limit) && limit > 0 ? limit : 50;
  return { matched: list.length, items: list.slice(0, max) };
}

module.exports = { scan, findById, search, buildItem, pickPreview, pickAnimatedPreview };

if (require.main === module) {
  const inv = scan();
  const brief = {
    installDir: inv.installDir,
    libraries: inv.libraries,
    workshopRoots: inv.workshopRoots,
    total: inv.total,
    portableCount: inv.portableCount,
    counts: inv.counts,
    sample: inv.wallpapers.slice(0, 3).map((w) => ({ id: w.id, title: w.title, type: w.type, playMode: w.playMode })),
  };
  process.stdout.write(JSON.stringify(brief, null, 2) + '\n');
}
