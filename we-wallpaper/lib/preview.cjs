'use strict';
/** Convert local wallpaper previews into bridge-safe data URLs for the MCP App. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const state = require('./state.cjs');

const THUMB_WIDTH = 480;
const THUMB_HEIGHT = 270;
const THUMB_VERSION = 2;
const THUMB_DIR = path.join(state.STATE_DIR, 'preview-thumbs');
const memory = new Map();
const pending = new Map();
let sharpModule;
let sharpChecked = false;

function findSharp() {
  if (sharpChecked) return sharpModule;
  sharpChecked = true;
  const home = os.homedir();
  const candidates = [
    process.env.WE_WALLPAPER_SHARP,
    'sharp',
    path.join(home, '.cache', 'codex-runtimes', 'codex-primary-runtime', 'dependencies', 'node', 'node_modules', 'sharp'),
    path.join(home, '.codex', 'skills', 'pptx', 'node_modules', 'sharp'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    try {
      const loaded = require(candidate);
      if (typeof loaded === 'function') {
        sharpModule = loaded;
        break;
      }
    } catch { /* optional optimizer */ }
  }
  return sharpModule;
}

function mimeType(file) {
  const ext = path.extname(String(file || '')).toLowerCase();
  return ({
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
    '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  })[ext] || 'application/octet-stream';
}

function remember(key, value) {
  memory.set(key, value);
  if (memory.size > 96) memory.delete(memory.keys().next().value);
  return value;
}

async function buildPreview(item) {
  const file = item?.preview;
  if (!file) throw new Error('this wallpaper has no preview image');
  const stat = fs.statSync(file);
  const key = crypto.createHash('sha1')
    .update(`${path.resolve(file)}|${stat.size}|${stat.mtimeMs}|${THUMB_WIDTH}x${THUMB_HEIGHT}|${THUMB_VERSION}`)
    .digest('hex');
  if (memory.has(key)) return memory.get(key);
  if (pending.has(key)) return pending.get(key);

  const job = (async () => {
    const sharp = findSharp();
    if (sharp) {
      fs.mkdirSync(THUMB_DIR, { recursive: true });
      const cached = path.join(THUMB_DIR, `${key}.jpg`);
      if (fs.existsSync(cached)) {
        const bytes = fs.readFileSync(cached);
        return remember(key, { ok: true, id: item.id, thumb: true, mimeType: 'image/jpeg', bytes: bytes.length, dataUrl: `data:image/jpeg;base64,${bytes.toString('base64')}` });
      }
      const metadata = await sharp(file, { animated: true }).metadata();
      const pages = Math.max(1, Number(metadata.pages) || 1);
      const input = pages > 1 ? { animated: true, page: Math.floor(pages / 2), pages: 1 } : { animated: false };
      const bytes = await sharp(file, input)
        .rotate()
        .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover', position: 'centre' })
        .jpeg({ quality: 78, chromaSubsampling: '4:2:0', mozjpeg: true })
        .toBuffer();
      const temporary = `${cached}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(temporary, bytes);
      try { fs.renameSync(temporary, cached); }
      catch { try { fs.rmSync(temporary, { force: true }); } catch { /* ignore */ } }
      return remember(key, { ok: true, id: item.id, thumb: true, mimeType: 'image/jpeg', bytes: bytes.length, dataUrl: `data:image/jpeg;base64,${bytes.toString('base64')}` });
    }

    const bytes = fs.readFileSync(file);
    const type = mimeType(file);
    return remember(key, { ok: true, id: item.id, thumb: false, mimeType: type, bytes: bytes.length, dataUrl: `data:${type};base64,${bytes.toString('base64')}` });
  })();
  pending.set(key, job);
  try { return await job; }
  finally { pending.delete(key); }
}

module.exports = { THUMB_HEIGHT, THUMB_WIDTH, buildPreview, findSharp, mimeType };
