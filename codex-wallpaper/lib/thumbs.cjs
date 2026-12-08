'use strict';
/** Build small bridge-safe wallpaper thumbnails without relying on localhost fetches. */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { findSharp } = require(path.resolve(__dirname, '..', '..', 'we-wallpaper', 'lib', 'preview.cjs'));

const THUMB_WIDTH = 400;
const THUMB_HEIGHT = 225;
const ANIMATED_MAX_BYTES = 6 * 1024 * 1024;
const cache = new Map();

function mimeType(file) {
  return ({
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
    '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
  })[path.extname(String(file || '')).toLowerCase()] || 'application/octet-stream';
}

function remember(key, value) {
  cache.set(key, value);
  if (cache.size > 96) cache.delete(cache.keys().next().value);
  return value;
}

function animatedSource(item) {
  if (item?.previewAnim && fs.existsSync(item.previewAnim)) return item.previewAnim;
  if (item?.preview && /\.gif$/i.test(item.preview) && fs.existsSync(item.preview)) return item.preview;
  return null;
}

async function getThumbnail(item) {
  const file = item?.preview;
  if (!file || !fs.existsSync(file)) return null;
  const stat = fs.statSync(file);
  const key = crypto.createHash('sha1')
    .update(`${path.resolve(file)}|${stat.size}|${stat.mtimeMs}|${THUMB_WIDTH}x${THUMB_HEIGHT}`)
    .digest('hex');
  if (cache.has(key)) return cache.get(key);

  const sharp = findSharp();
  let bytes;
  let mime = 'image/jpeg';
  if (sharp) {
    bytes = await sharp(file, { animated: false })
      .rotate()
      .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 76, chromaSubsampling: '4:2:0', mozjpeg: true })
      .toBuffer();
  } else {
    bytes = fs.readFileSync(file);
    mime = mimeType(file);
  }
  return remember(key, {
    dataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
    bytes: bytes.length,
    mimeType: mime,
  });
}

async function getAnimatedThumbnail(item) {
  const file = animatedSource(item);
  if (!file) return null;
  const stat = fs.statSync(file);
  if (stat.size > ANIMATED_MAX_BYTES) return null;
  const key = crypto.createHash('sha1')
    .update(`anim|${path.resolve(file)}|${stat.size}|${stat.mtimeMs}`)
    .digest('hex');
  if (cache.has(key)) return cache.get(key);
  const bytes = fs.readFileSync(file);
  const mime = mimeType(file);
  return remember(key, {
    dataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
    bytes: bytes.length,
    mimeType: mime,
    animated: true,
  });
}

module.exports = { getThumbnail, getAnimatedThumbnail };