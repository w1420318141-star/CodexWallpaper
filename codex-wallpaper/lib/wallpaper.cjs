'use strict';
/** Resolve a Wallpaper Engine item into a renderer-safe background descriptor. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_CONFIG = {
  configVersion: 1,
  enabled: true,
  wallpaperId: '3547304572',
  filePath: null,
  followWallpaperEngineSelection: false,
  theme: 'dark',
  fontColor: '#1a1c1f',
  artImagePath: null,
  autoCheckUpdates: false,
  updateManifestUrl: '',
  panelOpacity: 0.22,
  sidebarOpacity: 0.34,
  composerOpacity: 0.46,
  blurPx: 0,
  wallpaperClarity: 100,
  rotationEnabled: false,
  rotationIntervalSec: 300,
  rotationOrder: 'sequence',
  videoMaxBytes: 256 * 1024 * 1024,
  port: 9333,
};

const IMAGE_MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
  '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml',
};
const VIDEO_MIME = {
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
};

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch { return fallback; }
}

function loadConfig(file) {
  return { ...DEFAULT_CONFIG, ...readJson(file, {}) };
}

function wallpaperEngineRoot() {
  return process.env.CODEX_WALLPAPER_WEWALL_ROOT || path.resolve(__dirname, '..', '..', 'we-wallpaper');
}

function loadWallpaperEngine() {
  const root = wallpaperEngineRoot();
  const scanPath = path.join(root, 'lib', 'scan.cjs');
  if (!fs.existsSync(scanPath)) throw new Error(`wallpaper-engine scanner not found: ${scanPath}`);
  const { scan, findById } = require(scanPath);
  return { scan, findById };
}

function selectedWallpaperId() {
  const file = path.join(os.homedir(), '.we-codex', 'state.json');
  return readJson(file, {}).selectedId || null;
}

function dataUrl(file) {
  const ext = path.extname(file).toLowerCase();
  const mime = IMAGE_MIME[ext] || 'application/octet-stream';
  return `data:${mime};base64,${fs.readFileSync(file).toString('base64')}`;
}

function directFileDescriptor(file) {
  const absolute = path.resolve(file);
  if (!fs.existsSync(absolute)) throw new Error(`wallpaper file not found: ${absolute}`);
  const ext = path.extname(absolute).toLowerCase();
  if (VIDEO_MIME[ext]) {
    return {
      id: null,
      title: path.basename(absolute),
      type: 'video',
      kind: 'video',
      file: absolute,
      bytes: fs.statSync(absolute).size,
      mime: VIDEO_MIME[ext],
      posterDataUrl: null,
      source: 'file',
    };
  }
  if (IMAGE_MIME[ext]) {
    return {
      id: null,
      title: path.basename(absolute),
      type: ext === '.gif' ? 'animated' : 'image',
      kind: ext === '.gif' ? 'gif' : 'image',
      file: absolute,
      bytes: fs.statSync(absolute).size,
      mime: IMAGE_MIME[ext],
      dataUrl: dataUrl(absolute),
      source: 'file',
    };
  }
  throw new Error(`unsupported wallpaper file type: ${ext || '(none)'}`);
}

function resolveWallpaper({ id = null, file = null, config = DEFAULT_CONFIG } = {}) {
  if (file) return directFileDescriptor(file);

  const { scan, findById } = loadWallpaperEngine();
  const inventory = scan();
  let wanted = id || config.wallpaperId || null;
  if (!wanted && config.followWallpaperEngineSelection) wanted = selectedWallpaperId();
  if (!wanted) wanted = inventory.wallpapers.find((item) => item.preview)?.id || null;
  const item = wanted ? findById(inventory, wanted) : null;
  if (!item) throw new Error(`wallpaper not found: ${wanted || '(none)'}`);

  const preview = item.preview && fs.existsSync(item.preview) ? item.preview : null;
  const posterDataUrl = preview ? dataUrl(preview) : null;
  const videoFile = item.playMode === 'video' && item.file && fs.existsSync(item.file) ? item.file : null;
  const videoBytes = videoFile ? fs.statSync(videoFile).size : 0;

  if (videoFile && videoBytes <= Number(config.videoMaxBytes || DEFAULT_CONFIG.videoMaxBytes)) {
    return {
      id: item.id,
      title: item.title,
      type: item.type,
      kind: 'video',
      file: videoFile,
      bytes: videoBytes,
      mime: VIDEO_MIME[path.extname(videoFile).toLowerCase()] || 'video/mp4',
      posterDataUrl,
      source: item.source,
      mediaKind: 'video',
      streamFile: null,
      streamBytes: 0,
    };
  }

  if (!posterDataUrl) throw new Error(`wallpaper has no usable video or preview: ${item.title}`);
  const previewExt = path.extname(preview).toLowerCase();
  return {
    id: item.id,
    title: item.title,
    type: item.type,
    kind: previewExt === '.gif' ? 'gif' : 'image',
    file: preview,
    bytes: fs.statSync(preview).size,
    mime: IMAGE_MIME[previewExt] || 'application/octet-stream',
    dataUrl: posterDataUrl,
    source: item.source,
    mediaKind: videoFile ? 'video' : (previewExt === '.gif' ? 'gif' : 'image'),
    streamFile: videoFile,
    streamBytes: videoBytes,
    note: videoFile ? `video is ${videoBytes} bytes; using MSE streaming above videoMaxBytes` : null,
  };
}

module.exports = {
  DEFAULT_CONFIG,
  IMAGE_MIME,
  VIDEO_MIME,
  dataUrl,
  directFileDescriptor,
  loadConfig,
  resolveWallpaper,
  selectedWallpaperId,
  wallpaperEngineRoot,
};
