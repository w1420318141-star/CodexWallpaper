#!/usr/bin/env node
'use strict';
/** Inject an in-app animated wallpaper into the Codex renderer via CDP. */
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { CdpClient } = require('./lib/cdp.cjs');
const { installWallpaperUi } = require('./lib/ui.cjs');
const { findItem, loadInventory, nextItem, publicCatalog } = require('./lib/catalog.cjs');
const { getThumbnail, getAnimatedThumbnail } = require('./lib/thumbs.cjs');
const { dataUrl, loadConfig, resolveWallpaper, selectedWallpaperId, wallpaperEngineRoot } = require('./lib/wallpaper.cjs');

let weShellModule = null;
function weShell() {
  if (!weShellModule) weShellModule = require(path.join(wallpaperEngineRoot(), 'lib', 'shell.cjs'));
  return weShellModule;
}

const ROOT = __dirname;
const PACKAGE_INFO = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const BUILD_DATE = fs.statSync(__filename).mtime.toISOString().slice(0, 10);
const DEFAULT_CONFIG_PATH = path.join(ROOT, 'config.json');
const MASCOT_PATH = path.join(ROOT, 'assets', 'mascot.png');
const MASCOT_DATA_URL = dataUrl(MASCOT_PATH);

function assetDataUrl(relativePath) {
  const candidate = path.join(ROOT, relativePath);
  return fs.existsSync(candidate) ? dataUrl(candidate) : null;
}

function buildAboutSpec(config) {
  return {
    version: PACKAGE_INFO.version,
    buildDate: BUILD_DATE,
    autoCheckUpdates: Boolean(config.autoCheckUpdates),
    updateManifestUrl: config.updateManifestUrl || '',
    wechatQr: assetDataUrl('assets/wechat-qr.png'),
    alipayQr: assetDataUrl('assets/alipay-qr.png'),
  };
}

function resolveArtDataUrl(config) {
  if (!config.artImagePath) return MASCOT_DATA_URL;
  try {
    const candidate = path.resolve(ROOT, config.artImagePath);
    if (!candidate.startsWith(ROOT + path.sep) || !fs.existsSync(candidate)) return MASCOT_DATA_URL;
    return dataUrl(candidate);
  } catch {
    return MASCOT_DATA_URL;
  }
}
const CHUNK_BYTES = 2 * 1024 * 1024;
const STREAM_CHUNK_BYTES = 512 * 1024;
let activeVideoStream = null;
let nativePlayback = null;
const UI_VERSION = '14';
const ACTION_BINDING = '__codexWallpaperAction';
const HEARTBEAT_PATH = path.join(ROOT, '.runtime', 'injector-heartbeat.txt');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function parseArgs(argv) {
  const args = { port: null, id: null, file: null, config: DEFAULT_CONFIG_PATH, once: false, focus: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--port') args.port = Number(argv[++i]);
    else if (arg === '--id') args.id = String(argv[++i] || '');
    else if (arg === '--file') args.file = String(argv[++i] || '');
    else if (arg === '--config') args.config = path.resolve(argv[++i]);
    else if (arg === '--once') args.once = true;
    else if (arg === '--focus') args.focus = true;
  }
  return args;
}

function log(message) {
  process.stdout.write(`[${new Date().toISOString()}] ${message}\n`);
}

function writeHeartbeat() {
  try {
    fs.mkdirSync(path.dirname(HEARTBEAT_PATH), { recursive: true });
    fs.writeFileSync(HEARTBEAT_PATH, new Date().toISOString(), 'utf8');
  } catch { /* health signal is optional */ }
}

function installWallpaper(spec) {
  const STYLE_ID = '__codex_wallpaper_style_v1';
  const HOST_ID = '__codex_wallpaper_host_v1';
  const root = document.getElementById('root') || document.body;
  if (!root) return false;

  const previous = window.__codexWallpaperState;
  const originalTheme = previous?.originalTheme ?? (document.documentElement.dataset.theme || 'light');
  const previousThemeChanged = Boolean(previous?.themeChanged);
  if (previous?.cleanup) previous.cleanup(false);
  document.getElementById(STYLE_ID)?.remove();
  document.getElementById(HOST_ID)?.remove();

  const effectiveTheme = spec.theme === 'current'
    ? (document.documentElement.dataset.theme || 'light')
    : (spec.theme === 'dark' ? 'dark' : 'light');
  let themeChanged = previousThemeChanged;
  if (spec.theme !== 'current' && document.documentElement.dataset.theme !== effectiveTheme) {
    document.documentElement.dataset.theme = effectiveTheme;
    themeChanged = true;
  }

  const dark = effectiveTheme === 'dark';
  const colors = dark
    ? { panel: '15 21 32', sidebar: '11 16 25', composer: '16 22 34' }
    : { panel: '255 255 255', sidebar: '255 255 255', composer: '255 255 255' };
  const panelOpacity = Math.max(0.05, Math.min(0.95, Number(spec.config.panelOpacity) || 0.22));
  const sidebarOpacity = Math.max(0.08, Math.min(0.95, Number(spec.config.sidebarOpacity) || 0.34));
  const composerOpacity = Math.max(0.15, Math.min(0.98, Number(spec.config.composerOpacity) || 0.46));
  const blur = Math.max(0, Math.min(40, Number(spec.config.blurPx) || 0));
  const wallpaperClarity = Math.max(0, Math.min(100, Number(spec.config.wallpaperClarity ?? 100)));
  const wallpaperBlur = ((100 - wallpaperClarity) / 100) * 8;
  const fontColor = /^#[0-9a-f]{6}$/i.test(String(spec.config.fontColor || '')) ? String(spec.config.fontColor).toLowerCase() : '#1a1c1f';

  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    :root {
      --cw-panel-rgb: ${colors.panel};
      --cw-sidebar-rgb: ${colors.sidebar};
      --cw-composer-rgb: ${colors.composer};
      --cw-panel-alpha: ${panelOpacity};
      --cw-sidebar-alpha: ${sidebarOpacity};
      --cw-composer-alpha: ${composerOpacity};
      --cw-blur: ${blur}px;
      --cw-wallpaper-blur: ${wallpaperBlur}px;
      --cw-font-color: ${fontColor};
    }
    html, body, #root { color: var(--cw-font-color) !important; }
    :root {
      --color-text: ${fontColor} !important;
      --app-color-text-foreground: ${fontColor} !important;
      --app-color-text-foreground-secondary: color-mix(in srgb, ${fontColor} 93%, transparent) !important;
      --app-color-text-foreground-tertiary: color-mix(in srgb, ${fontColor} 73%, transparent) !important;
      --app-color-foreground-application-menu: ${fontColor} !important;
      --app-color-text-button-outline: ${fontColor} !important;
      --color-text-button-outline: ${fontColor} !important;
      --user-message-text-color: ${fontColor} !important;
      --wb-text-primary: ${fontColor} !important;
      --wb-text-secondary: color-mix(in srgb, ${fontColor} 65%, transparent) !important;
      --wb-text-tertiary: color-mix(in srgb, ${fontColor} 73%, transparent) !important;
      --color-codex-editor-inline-code-foreground: ${fontColor} !important;
      --color-codex-terminal-foreground: ${fontColor} !important;
    }
    div[class*="MainContentTopFade"],
    div[class*="app-shell-content-fade-height"] {
      background: transparent !important;
      background-image: none !important;
      backdrop-filter: none !important;
    }
    :root {
      --app-shell-content-fade-height: 0px !important;
    }
    html, body { background: transparent !important; }
    body { isolation: isolate; }
    #root { position: relative; z-index: 0; isolation: isolate; background: transparent !important; }
    #${HOST_ID} {
      position: fixed; inset: 0; z-index: -1; overflow: hidden; pointer-events: none;
      background: #050912;
    }
    #${HOST_ID} img, #${HOST_ID} canvas, #${HOST_ID} video {
      position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      display: block; pointer-events: none;
      filter: blur(var(--cw-wallpaper-blur)) saturate(1.06) brightness(.96);
    }
    #${HOST_ID} .cw-static { animation: cw-kenburns 30s ease-in-out infinite alternate; transform-origin: center; }
    #${HOST_ID} .cw-canvas { opacity: 0; transition: opacity .6s ease; }
    /* Codex adds opaque footer/fade strips behind the composer. Keep the wallpaper visible. */
    div[class*="footer"] > div[class*="background"][class*="surface"],
    div[class*="thread-content"] div[class*="background"][class*="fade"] {
      background: transparent !important;
      background-image: none !important;
    }
    @keyframes cw-kenburns {
      from { transform: scale(1.04) translate3d(-.6%, -.4%, 0); }
      to { transform: scale(1.13) translate3d(.7%, .5%, 0); }
    }
    main,
    main [class*="CodeSurf"],
    [class*="MainContentSurface"] {
      background: rgb(var(--cw-panel-rgb) / var(--cw-panel-alpha)) !important;
      backdrop-filter: blur(var(--cw-blur)) saturate(1.25);
    }
    aside[class*="app-shell-left-panel"],
    [class*="ConversationSidebar"] {
      background: rgb(var(--cw-sidebar-rgb) / var(--cw-sidebar-alpha)) !important;
      backdrop-filter: blur(var(--cw-blur)) saturate(1.18);
    }
    /* Codex 5.x app shell paints a 50% white wash over the whole window. */
    div[class*="app-shell-left-panel-width"] {
      background: transparent !important;
    }
    /* New right-hand opaque surface that covered the wallpaper. */
    [class*="inset-y-0"][class*="end-0"][class*="bg-surface"] {
      background: rgb(var(--cw-panel-rgb) / var(--cw-panel-alpha)) !important;
    }
    div[class*="ComposerLayoutRoot"], form[class*="ComposerLayoutRoot"] {
      background: transparent !important;
    }
    div[class*="ComposerLayoutBody"], form[class*="ComposerLayoutBody"] {
      background: rgb(var(--cw-composer-rgb) / var(--cw-composer-alpha)) !important;
      backdrop-filter: blur(calc(var(--cw-blur) * .72)) saturate(1.12);
    }
  `;
  document.head.appendChild(style);

  const host = document.createElement('div');
  host.id = HOST_ID;
  root.prepend(host);

  const state = {
    generation: spec.generation,
    originalTheme,
    themeChanged,
    host,
    style,
    raf: 0,
    video: null,
    blobUrl: null,
    chunks: [],
    ensureTimer: 0,
    themeObserver: null,
    cleanup(restoreTheme = true) {
      if (this.raf) cancelAnimationFrame(this.raf);
      if (this.ensureTimer) clearInterval(this.ensureTimer);
      this.themeObserver?.disconnect();
      if (this.video) {
        try { this.video.pause(); } catch { /* ignore */ }
        this.video.removeAttribute('src');
      }
      if (this.blobUrl) URL.revokeObjectURL(this.blobUrl);
      this.host?.remove();
      this.style?.remove();
      if (restoreTheme && this.themeChanged) {
        if (this.originalTheme) document.documentElement.dataset.theme = this.originalTheme;
        else delete document.documentElement.dataset.theme;
      }
      if (window.__codexWallpaperState === this) {
        delete window.__codexWallpaperState;
        delete window.__codexWallpaperGeneration;
      }
    },
  };
  window.__codexWallpaperState = state;

  const enforceTheme = () => {
    if (spec.theme !== 'current' && document.documentElement.dataset.theme !== effectiveTheme) {
      document.documentElement.dataset.theme = effectiveTheme;
    }
  };
  state.themeObserver = new MutationObserver(enforceTheme);
  state.themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  state.ensureTimer = setInterval(() => {
    if (!host.isConnected) root.prepend(host);
    if (!style.isConnected) document.head.appendChild(style);
    enforceTheme();
  }, 1200);

  if (spec.kind === 'video') {
    if (spec.posterDataUrl) {
      const poster = document.createElement('img');
      poster.className = 'cw-media cw-poster';
      poster.alt = '';
      poster.src = spec.posterDataUrl;
      host.appendChild(poster);
    }

    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.autoplay = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.style.cssText = 'position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0;pointer-events:none;';
    host.appendChild(video);

    const canvas = document.createElement('canvas');
    canvas.className = 'cw-media cw-canvas';
    host.appendChild(canvas);
    state.video = video;
    state.canvas = canvas;

    const context = canvas.getContext('2d', { alpha: false, desynchronized: true });
    const resize = () => {
      const scale = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(window.innerWidth * scale));
      canvas.height = Math.max(1, Math.round(window.innerHeight * scale));
    };
    resize();
    window.addEventListener('resize', resize);

    let lastFrame = 0;
    let lastPlayAttempt = 0;
    const ensurePlayback = () => {
      if (!state.pausedByUser && video.paused && video.readyState >= 2) video.play().catch(() => {});
    };
    video.addEventListener('canplay', ensurePlayback);
    video.addEventListener('loadeddata', ensurePlayback);
    window.addEventListener('focus', ensurePlayback);
    document.addEventListener('visibilitychange', ensurePlayback);
    const draw = (time) => {
      state.raf = requestAnimationFrame(draw);
      if (!state.pausedByUser && video.paused && time - lastPlayAttempt > 1500) {
        lastPlayAttempt = time;
        video.play().catch(() => {});
      }
      if (time - lastFrame < 32) return;
      lastFrame = time;
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
      const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
      const width = video.videoWidth * scale;
      const height = video.videoHeight * scale;
      context.drawImage(video, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
      canvas.style.opacity = '1';
    };
    state.raf = requestAnimationFrame(draw);

    state.setPaused = (paused) => {
      state.pausedByUser = Boolean(paused);
      if (state.pausedByUser) video.pause();
      else video.play().catch(() => {});
      return state.pausedByUser;
    };
    state.appendChunk = (base64) => {
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      state.chunks.push(bytes);
      return state.chunks.length;
    };
    state.finishVideo = () => {
      const blob = new Blob(state.chunks, { type: spec.mime || 'video/mp4' });
      state.chunks = [];
      state.blobUrl = URL.createObjectURL(blob);
      video.src = state.blobUrl;
      const started = video.play();
      if (started?.catch) started.catch(() => {});
      window.__codexWallpaperGeneration = spec.generation;
      return { bytes: blob.size, url: state.blobUrl };
    };
    return true;
  }

  const image = document.createElement('img');
  image.className = `cw-media ${spec.kind === 'gif' ? 'cw-gif' : 'cw-static'}`;
  image.alt = '';
  image.src = spec.dataUrl;
  host.appendChild(image);
  window.__codexWallpaperGeneration = spec.generation;
  return true;
}

function makeSpec(wallpaper, config, generation) {
  const mseMime = wallpaper.streamFile ? probeMseMime(wallpaper.streamFile) : null;
  const kind = wallpaper.streamFile && mseMime ? 'video' : wallpaper.kind;
  return {
    generation,
    title: wallpaper.title,
    kind,
    stream: Boolean(mseMime),
    mseMime,
    streamBytes: wallpaper.streamBytes || 0,
    dataUrl: wallpaper.dataUrl || null,
    posterDataUrl: wallpaper.posterDataUrl || null,
    mime: wallpaper.mime || null,
    theme: config.theme || 'dark',
    config: {
      panelOpacity: config.panelOpacity,
      sidebarOpacity: config.sidebarOpacity,
      composerOpacity: config.composerOpacity,
      blurPx: config.blurPx,
      wallpaperClarity: config.wallpaperClarity,
      fontColor: config.fontColor,
    },
  };
}

function makeUiSpec(config, wallpaper) {
  return {
    uiVersion: UI_VERSION,
    mascotDataUrl: MASCOT_DATA_URL,
    artDataUrl: resolveArtDataUrl(config),
    about: buildAboutSpec(config),
    enabled: config.enabled !== false,
    currentId: wallpaper?.id || config.wallpaperId || null,
    currentTitle: wallpaper?.title || '',
    currentKind: wallpaper?.streamFile ? 'video' : (wallpaper?.mediaKind || wallpaper?.kind || ''),
    config: {
      theme: config.theme || 'dark',
      panelOpacity: config.panelOpacity,
      sidebarOpacity: config.sidebarOpacity,
      composerOpacity: config.composerOpacity,
      blurPx: config.blurPx,
      wallpaperClarity: config.wallpaperClarity,
      fontColor: config.fontColor,
    },
    rotation: {
      enabled: Boolean(config.rotationEnabled),
      intervalSec: Number(config.rotationIntervalSec) || 300,
      order: config.rotationOrder || 'sequence',
    },
  };
}

async function applyUi(client, spec) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const installed = await client.evaluate(`(${installWallpaperUi.toString()})(${JSON.stringify(spec)})`, {
      awaitPromise: false,
      timeoutMs: 60000,
    });
    if (installed) return;
    await sleep(200);
  }
  throw new Error('Codex renderer was not ready for wallpaper settings UI');
}

async function sendUi(client, type, payload = {}) {
  if (!client) return;
  const message = JSON.stringify({ type, payload });
  await client.evaluate(`window.__codexWallpaperUi?.receive(${message}); true`, { timeoutMs: 30000 });
}

const videoCache = new Map();
function videoBytes(file) {
  const stat = fs.statSync(file);
  const key = `${file}|${stat.size}|${stat.mtimeMs}`;
  if (!videoCache.has(key)) videoCache.set(key, fs.readFileSync(file));
  return videoCache.get(key);
}

function findTool(name) {
  try {
    const found = spawnSync('where', [name], { encoding: 'utf8', windowsHide: true });
    const fromPath = String(found.stdout || '').split(/\r?\n/).map((line) => line.trim()).find((line) => line && fs.existsSync(line));
    if (fromPath) return fromPath;
  } catch { }
  const fallback = path.join(process.env.USERPROFILE || '', '.dsh-wallpaper-engine', 'ffmpeg', name + '.exe');
  return fs.existsSync(fallback) ? fallback : null;
}

function probeMseMime(file) {
  if (!file || !fs.existsSync(file)) return null;
  const ffprobe = findTool('ffprobe');
  if (!ffprobe) return null;
  const result = spawnSync(ffprobe, [
    '-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=codec_name,profile,level',
    '-of', 'json', file,
  ], { encoding: 'utf8', windowsHide: true, timeout: 20000 });
  if (result.status !== 0) return null;
  try {
    const stream = JSON.parse(result.stdout).streams?.[0];
    if (!stream || String(stream.codec_name).toLowerCase() !== 'h264') return null;
    const profile = String(stream.profile || 'High');
    const profileHex = profile.includes('Constrained Baseline') ? '42'
      : profile.includes('Baseline') ? '42'
        : profile.includes('Main') ? '4d'
          : profile.includes('High') ? '64' : null;
    const constraintHex = profile.includes('Constrained Baseline') ? 'e0' : profile.includes('Main') ? '40' : '00';
    const levelHex = Math.max(10, Number(stream.level) || 40).toString(16).padStart(2, '0');
    return profileHex ? 'video/mp4; codecs="avc1.' + profileHex + constraintHex + levelHex + '"' : null;
  } catch {
    return null;
  }
}

function stopActiveVideoStream() {
  if (!activeVideoStream) return;
  activeVideoStream.cancelled = true;
  try { activeVideoStream.process?.kill(); } catch { }
  activeVideoStream = null;
}

function installMseSource(spec) {
  const state = window.__codexWallpaperState;
  if (!state || !state.video) return false;
  try {
    const mediaSource = new MediaSource();
    const objectUrl = URL.createObjectURL(mediaSource);
    state.mediaSource = mediaSource;
    state.blobUrl = objectUrl;
    state.video.src = objectUrl;
    state.streamReady = new Promise((resolve, reject) => {
      const openTimer = setTimeout(() => reject(new Error('MediaSource open timeout')), 15000);
      mediaSource.addEventListener('sourceopen', () => {
        clearTimeout(openTimer);
        try {
          const sourceBuffer = mediaSource.addSourceBuffer(spec.mseMime);
          state.sourceBuffer = sourceBuffer;
          let appendChain = Promise.resolve();
          const appendNow = (bytes) => new Promise((done, fail) => {
            const appendTimer = setTimeout(() => fail(new Error('MediaSource append timeout')), 30000);
            const finish = () => { clearTimeout(appendTimer); done(); };
            const run = () => {
              if (sourceBuffer.updating) {
                sourceBuffer.addEventListener('updateend', run, { once: true });
                return;
              }
              try { sourceBuffer.appendBuffer(bytes); }
              catch (error) { clearTimeout(appendTimer); fail(error); return; }
              sourceBuffer.addEventListener('updateend', finish, { once: true });
            };
            run();
          });
          state.appendStreamChunk = (base64) => {
            let bytes;
            try { bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0)); }
            catch (error) { return Promise.reject(error); }
            const next = appendChain.then(() => appendNow(bytes));
            appendChain = next.catch(() => {});
            return next.then(() => true);
          };
          state.finishStream = () => new Promise((done) => {
            const finish = () => {
              try { if (mediaSource.readyState === 'open') mediaSource.endOfStream(); } catch { }
              done(true);
            };
            if (sourceBuffer.updating) sourceBuffer.addEventListener('updateend', finish, { once: true });
            else finish();
          });
          state.streamStatus = () => {
            const video = state.video;
            const buffered = video.buffered;
            const end = buffered.length ? buffered.end(buffered.length - 1) : 0;
            return {
              currentTime: video.currentTime,
              ahead: Math.max(0, end - video.currentTime),
              readyState: video.readyState,
              paused: video.paused,
              error: video.error ? { code: video.error.code, message: video.error.message } : null,
            };
          };
          window.__codexWallpaperGeneration = spec.generation;
          resolve(true);
        } catch (error) {
          reject(error);
        }
      }, { once: true });
    });
    state.streamReady.catch(() => {});
    return true;
  } catch {
    return false;
  }
}

async function startMseVideo(client, spec, wallpaper) {
  stopActiveVideoStream();
  const ffmpeg = findTool('ffmpeg');
  if (!ffmpeg) throw new Error('ffmpeg was not found for video streaming');
  const child = spawn(ffmpeg, [
    '-hide_banner', '-loglevel', 'error', '-re',
    '-i', wallpaper.streamFile,
    '-map', '0:v:0', '-an', '-c:v', 'copy',
    '-movflags', 'frag_keyframe+empty_moov+default_base_moof',
    '-f', 'mp4', 'pipe:1',
  ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const stream = { process: child, cancelled: false, title: spec.title };
  activeVideoStream = stream;
  let stderr = '';
  child.stderr.on('data', (data) => { stderr += data.toString(); if (stderr.length > 8000) stderr = stderr.slice(-8000); });

  await client.evaluate('window.__codexWallpaperState.streamReady', { awaitPromise: true, timeoutMs: 20000 });

  let resolved = false;
  let resolveReady;
  let rejectReady;
  const firstReady = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
  let pending = Buffer.alloc(0);
  let sent = 0;
  let lastProgress = -1;

  const append = async (buffer) => {
    await client.evaluate('window.__codexWallpaperState.appendStreamChunk(' + JSON.stringify(buffer.toString('base64')) + ')', {
      awaitPromise: true,
      timeoutMs: 60000,
    });
    sent += buffer.length;
    const status = await client.evaluate('window.__codexWallpaperState.streamStatus?.() || null');
    if (!resolved && status && status.readyState >= 2) {
      resolved = true;
      resolveReady(status);
    }
    const pct = spec.streamBytes ? Math.min(100, Math.round((sent / spec.streamBytes) * 100)) : 0;
    if (pct >= lastProgress + 10) {
      lastProgress = pct;
      log('video stream ' + pct + '% (buffered ahead ' + Math.round(status?.ahead || 0) + 's)');
    }
    return status;
  };

  (async () => {
    try {
      for await (const data of child.stdout) {
        if (stream.cancelled) break;
        pending = Buffer.concat([pending, data]);
        while (pending.length >= STREAM_CHUNK_BYTES) {
          const part = pending.subarray(0, STREAM_CHUNK_BYTES);
          pending = pending.subarray(STREAM_CHUNK_BYTES);
          await append(part);
          if (stream.cancelled) break;
        }
      }
      if (!stream.cancelled && pending.length) await append(pending);
      if (!stream.cancelled) {
        await client.evaluate('window.__codexWallpaperState.finishStream()', { awaitPromise: true, timeoutMs: 30000 });
        log('video stream complete: ' + spec.title);
      }
      if (!resolved) { resolved = true; resolveReady({ readyState: 0, ahead: 0 }); }
    } catch (error) {
      if (!resolved) { resolved = true; rejectReady(error); }
      log('video stream failed: ' + error.message);
    } finally {
      if (activeVideoStream === stream) activeVideoStream = null;
    }
  })();

  child.on('exit', (code) => {
    if (code && code !== 0 && !stream.cancelled) log('ffmpeg exited with code ' + code + (stderr ? ': ' + stderr.slice(-500) : ''));
  });

  return Promise.race([
    firstReady,
    sleep(30000).then(() => { throw new Error('video stream did not become playable'); }),
  ]);
}

async function applyWallpaper(client, spec, wallpaper) {
  stopActiveVideoStream();
  let installed = false;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    installed = await client.evaluate(`(${installWallpaper.toString()})(${JSON.stringify(spec)})`, { awaitPromise: false, timeoutMs: 60000 });
    if (installed) break;
    await sleep(200);
  }
  if (!installed) throw new Error('Codex renderer was not ready for wallpaper injection');
  if (spec.stream) {
    const sourceReady = await client.evaluate('(' + installMseSource.toString() + ')(' + JSON.stringify(spec) + ')');
    if (!sourceReady) throw new Error('MediaSource video state could not be initialized');
    await startMseVideo(client, spec, wallpaper);
    log('streaming video: ' + spec.title + ' (' + Math.round((spec.streamBytes || 0) / 1024 / 1024) + ' MB)');
    return;
  }
  if (spec.kind === 'video') {
    const ready = await client.evaluate('Boolean(window.__codexWallpaperState && window.__codexWallpaperState.appendChunk)');
    if (!ready) throw new Error('video wallpaper state was not initialized');
  }
  if (spec.kind !== 'video') {
    log(`applied ${spec.kind}: ${spec.title}`);
    return;
  }

  const bytes = videoBytes(wallpaper.file);
  let chunks = 0;
  for (let offset = 0; offset < bytes.length; offset += CHUNK_BYTES) {
    const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + CHUNK_BYTES)).toString('base64');
    await client.evaluate(`window.__codexWallpaperState.appendChunk(${JSON.stringify(chunk)})`, { timeoutMs: 60000 });
    chunks += 1;
    if (chunks === 1 || offset + CHUNK_BYTES >= bytes.length || chunks % 8 === 0) {
      log(`video transfer ${Math.min(100, Math.round(((offset + CHUNK_BYTES) / bytes.length) * 100))}%`);
    }
  }
  const result = await client.evaluate('window.__codexWallpaperState.finishVideo()', { awaitPromise: true, timeoutMs: 60000 });
  log(`applied video: ${spec.title} (${Math.round(result.bytes / 1024 / 1024)} MB)`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let config = loadConfig(args.config);
  const port = args.port || Number(config.port) || 9333;
  let configMtime = fs.existsSync(args.config) ? fs.statSync(args.config).mtimeMs : 0;
  let generation = 0;
  let appliedSignature = null;
  let uiStateSignature = null;
  let wallpaper = null;
  let selectedId = config.followWallpaperEngineSelection ? selectedWallpaperId() : null;
  let inventory = null;
  let catalog = null;
  let client = null;
  let stopping = false;
  let actionQueue = Promise.resolve();
  let lastRotationAt = Date.now();

  const getInventory = (refresh = false) => {
    if (!inventory || refresh) {
      inventory = loadInventory();
      catalog = publicCatalog(inventory);
    }
    return inventory;
  };

  const catalogPayload = () => ({
    ...(catalog || { total: 0, portableCount: 0, counts: { scene: 0, video: 0, web: 0, application: 0 }, items: [] }),
    currentId: wallpaper?.id || config.wallpaperId || null,
  });

  const writeConfig = (patch) => {
    const next = { ...loadConfig(args.config), ...patch };
    const temporary = `${args.config}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(temporary, args.config);
    config = next;
    configMtime = fs.existsSync(args.config) ? fs.statSync(args.config).mtimeMs : Date.now();
    selectedId = config.followWallpaperEngineSelection ? selectedWallpaperId() : null;
    appliedSignature = null;
    uiStateSignature = null;
    if (Object.prototype.hasOwnProperty.call(patch, 'wallpaperId')
      || Object.prototype.hasOwnProperty.call(patch, 'followWallpaperEngineSelection')
      || Object.prototype.hasOwnProperty.call(patch, 'filePath')) {
      wallpaper = null;
    }
    return next;
  };

  const emitState = async () => {
    if (!client) return;
    let paused = false;
    try {
      paused = Boolean(await client.evaluate('window.__codexWallpaperState?.video?.paused || false'));
    } catch { /* background may be disabled */ }
    await sendUi(client, 'state', {
      enabled: config.enabled !== false,
      currentId: wallpaper?.id || config.wallpaperId || null,
      currentTitle: wallpaper?.title || '',
      currentKind: wallpaper?.streamFile ? 'video' : (wallpaper?.mediaKind || wallpaper?.kind || ''),
      paused,
    });
  };

  const handleUiAction = async (action) => {
    if (!action || !action.type) return;
    if (action.type === 'open') {
      getInventory(false);
      await sendUi(client, 'catalog', catalogPayload());
      await emitState();
      return;
    }
    if (action.type === 'refresh') {
      getInventory(true);
      await sendUi(client, 'catalog', catalogPayload());
      await sendUi(client, 'toast', { message: `已重新扫描：${catalog.total} 张壁纸` });
      return;
    }
    if (action.type === 'thumbnails') {
      const ids = Array.isArray(action.ids) ? action.ids.slice(0, 16) : [];
      const items = {};
      for (const id of ids) {
        const item = findItem(getInventory(false), id);
        if (!item) continue;
        const thumb = await getThumbnail(item);
        if (thumb?.dataUrl) items[id] = thumb.dataUrl;
      }
      await sendUi(client, 'thumbnails', { items });
      return;
    }
    if (action.type === 'animated-preview') {
      const item = findItem(getInventory(false), action.id);
      const thumb = item ? await getAnimatedThumbnail(item) : null;
      await sendUi(client, 'animated-preview', { id: action.id, dataUrl: thumb?.dataUrl || null });
      return;
    }
    if (action.type === 'select') {
      const item = findItem(getInventory(false), action.id);
      if (!item) throw new Error('找不到所选壁纸');
      if (nativePlayback && nativePlayback.itemId !== item.id) await stopNativePlayback();
      writeConfig({
        enabled: true,
        wallpaperId: item.id,
        filePath: null,
        followWallpaperEngineSelection: false,
      });
      lastRotationAt = Date.now();
      await sendUi(client, 'toast', { message: `正在应用：${item.title}` });
      return;
    }
    if (action.type === 'style') {
      const patch = {};
      const source = action.patch || {};
      if (['dark', 'light', 'current'].includes(source.theme)) patch.theme = source.theme;
      for (const key of ['panelOpacity', 'sidebarOpacity', 'composerOpacity']) {
        if (source[key] !== undefined && Number.isFinite(Number(source[key]))) {
          const minimum = key === 'panelOpacity' ? 0.05 : key === 'sidebarOpacity' ? 0.08 : 0.15;
          patch[key] = Math.max(minimum, Math.min(0.98, Math.round(Number(source[key])) / 100));
        }
      }
      if (source.blurPx !== undefined && Number.isFinite(Number(source.blurPx))) {
        patch.blurPx = Math.max(0, Math.min(40, Math.round(Number(source.blurPx))));
      }
      if (source.wallpaperClarity !== undefined && Number.isFinite(Number(source.wallpaperClarity))) {
        patch.wallpaperClarity = Math.max(0, Math.min(100, Math.round(Number(source.wallpaperClarity))));
      }
      if (/^#[0-9a-f]{6}$/i.test(String(source.fontColor || ''))) {
        patch.fontColor = String(source.fontColor).toLowerCase();
      }
      writeConfig(patch);
      return;
    }
    if (action.type === 'art-image') {
      const match = /^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i.exec(String(action.dataUrl || ''));
      if (!match) throw new Error('请选择 PNG、JPEG、WebP 或 GIF 图片');
      const bytes = Buffer.from(match[2].replace(/\s/g, ''), 'base64');
      if (bytes.length > 12 * 1024 * 1024) throw new Error('图片不能超过 12 MB');
      const rawExt = match[1].toLowerCase();
      const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
      const assetDir = path.join(ROOT, 'assets');
      fs.mkdirSync(assetDir, { recursive: true });
      const target = path.join(assetDir, 'custom-art.' + ext);
      fs.writeFileSync(target, bytes);
      writeConfig({ artImagePath: path.relative(ROOT, target).replace(/\\/g, '/') });
      await sendUi(client, 'toast', { message: '外观图案已更新' });
      return;
    }
    if (action.type === 'reset-art') {
      writeConfig({ artImagePath: null });
      await sendUi(client, 'toast', { message: '已恢复默认图案' });
      return;
    }
    if (action.type === 'check-update') {
      const compareVersions = (a, b) => {
        const pa = String(a).split('.').map(Number);
        const pb = String(b).split('.').map(Number);
        for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
          const diff = (pa[i] || 0) - (pb[i] || 0);
          if (diff) return diff;
        }
        return 0;
      };
      const manifestUrl = String(config.updateManifestUrl || process.env.CODEX_WALLPAPER_UPDATE_URL || '').trim();
      let status = '当前版本 v' + PACKAGE_INFO.version + '（本地构建，未配置远程更新源）';
      let latestVersion = PACKAGE_INFO.version;
      if (manifestUrl) {
        try {
          const response = await fetch(manifestUrl, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const manifest = await response.json();
          latestVersion = String(manifest.version || manifest.latestVersion || '').trim();
          if (!latestVersion) throw new Error('更新清单缺少 version 字段');
          status = compareVersions(latestVersion, PACKAGE_INFO.version) > 0
            ? '发现新版本 v' + latestVersion + '，请前往项目目录更新'
            : '已是最新版本 v' + PACKAGE_INFO.version;
        } catch (error) {
          status = '检查更新失败：' + error.message;
        }
      }
      await sendUi(client, 'about', { status, latestVersion, checkedAt: new Date().toISOString() });
      if (!action.silent) await sendUi(client, 'toast', { message: status });
      return;
    }
    if (action.type === 'auto-check-update') {
      writeConfig({ autoCheckUpdates: Boolean(action.enabled) });
      await sendUi(client, 'toast', { message: action.enabled ? '已开启自动检查更新' : '已关闭自动检查更新' });
      return;
    }
    if (action.type === 'open-data-dir') {
      try {
        spawn('explorer.exe', [ROOT], { detached: true, stdio: 'ignore', windowsHide: false }).unref();
        await sendUi(client, 'toast', { message: '已打开本地数据目录' });
      } catch (error) {
        await sendUi(client, 'toast', { message: '打开目录失败：' + error.message });
      }
      return;
    }
    if (action.type === 'diagnostics') {
      const current = wallpaper ? wallpaper.title + ' (' + wallpaper.id + ')' : '未应用';
      const text = [
        'Codex Wallpaper v' + PACKAGE_INFO.version,
        'Build: ' + BUILD_DATE,
        'Platform: ' + process.platform + ' ' + process.arch,
        'Node: ' + process.version,
        'Theme: ' + config.theme,
        'Wallpaper: ' + current,
      ].join('\n');
      await sendUi(client, 'diagnostics', { text });
      return;
    }
    if (action.type === 'set-enabled') {
      if (!action.enabled) await stopNativePlayback();
      writeConfig({ enabled: Boolean(action.enabled) });
      lastRotationAt = Date.now();
      return;
    }
    if (action.type === 'rotation') {
      const source = action.patch || {};
      const enabled = typeof source.rotationEnabled === 'boolean'
        ? source.rotationEnabled
        : Boolean(config.rotationEnabled);
      const intervalSec = Number.isFinite(Number(source.rotationIntervalSec))
        ? Math.max(10, Math.min(86400, Math.round(Number(source.rotationIntervalSec))))
        : Number(config.rotationIntervalSec) || 300;
      const order = ['sequence', 'shuffle'].includes(source.rotationOrder)
        ? source.rotationOrder
        : (config.rotationOrder || 'sequence');
      writeConfig({ rotationEnabled: enabled, rotationIntervalSec: intervalSec, rotationOrder: order });
      lastRotationAt = Date.now();
      return;
    }
    if (action.type === 'native-play') {
      const item = findItem(getInventory(false), action.id);
      if (!item) throw new Error('找不到所选壁纸');
      if (!(item.type === 'scene' || item.type === 'application')) throw new Error('这张壁纸本身就能直接播放');
      if (!item.file) throw new Error('这张壁纸缺少可渲染文件');
      const installDir = getInventory(false).installDir;
      if (!installDir) throw new Error('未找到 Wallpaper Engine 安装目录');
      await stopNativePlayback();
      const popout = await weShell().openWallpaperEnginePopout(installDir, item.file, { target: 'free' });
      if (!popout.ok) throw new Error(popout.error || 'Wallpaper Engine 原生播放窗口打开失败');
      nativePlayback = { hwnd: popout.hwnd, itemId: item.id, title: item.title };
      await sendUi(client, 'native-playback', { active: true, itemId: item.id, title: item.title });
      await sendUi(client, 'toast', { message: 'Wallpaper Engine 原生播放：' + item.title });
      return;
    }
    if (action.type === 'native-stop') {
      const stopped = await stopNativePlayback();
      if (!stopped) {
        try { await weShell().closeWallpaperEnginePopouts(); } catch { /* no pop-out */ }
        await sendUi(client, 'native-playback', { active: false });
        await sendUi(client, 'toast', { message: '已清理 Wallpaper Engine 播放窗口' });
      }
      return;
    }
    if (action.type === 'toggle-play') {
      const paused = await client.evaluate(`(() => {
        const state = window.__codexWallpaperState;
        if (!state?.video || typeof state.setPaused !== 'function') return null;
        return state.setPaused(!state.video.paused);
      })()`);
      if (paused === null) throw new Error('当前壁纸不支持暂停');
      await sendUi(client, 'playback', { paused, kind: wallpaper?.kind || '' });
      return;
    }
    throw new Error(`未知操作：${action.type}`);
  };

  const enqueueAction = (action) => {
    actionQueue = actionQueue
      .then(() => handleUiAction(action))
      .catch(async (error) => {
        log(`UI action failed: ${error.message}`);
        try { await sendUi(client, 'error', { message: error.message }); } catch { /* ignore */ }
      });
  };

  const setupActionBridge = async () => {
    try { await client.call('Runtime.addBinding', { name: ACTION_BINDING }); } catch { /* already bound after navigation */ }
    client.onEvent((message) => {
      if (message.method !== 'Runtime.bindingCalled' || message.params?.name !== ACTION_BINDING) return;
      try { enqueueAction(JSON.parse(message.params.payload || '{}')); }
      catch (error) { log(`invalid UI action: ${error.message}`); }
    });
    await client.evaluate('true');
  };

  const cleanupBackgroundPage = async () => {
    stopActiveVideoStream();
    if (!client) return;
    try { await client.evaluate('window.__codexWallpaperState?.cleanup?.(true)'); } catch { /* ignore */ }
  };
  const cleanupUiPage = async () => {
    if (!client) return;
    try { await client.evaluate('window.__codexWallpaperUi?.cleanup?.()'); } catch { /* ignore */ }
  };
  const stopNativePlayback = async () => {
    if (!nativePlayback) return false;
    const current = nativePlayback;
    nativePlayback = null;
    try { await weShell().closeWallpaperEnginePopout(current.hwnd); }
    catch (error) { log('native playback close failed: ' + error.message); }
    if (client) { try { await sendUi(client, 'native-playback', { active: false }); } catch { /* page may be gone */ } }
    return true;
  };
  const cleanupAllPage = async () => {
    await stopNativePlayback();
    await cleanupBackgroundPage();
    await cleanupUiPage();
  };
  process.on('SIGINT', async () => { stopping = true; await cleanupAllPage(); client?.close(); process.exit(0); });
  process.on('SIGTERM', async () => { stopping = true; await cleanupAllPage(); client?.close(); process.exit(0); });

  log(`injector starting on CDP port ${port}`);
  while (!stopping) {
    try {
      const currentMtime = fs.existsSync(args.config) ? fs.statSync(args.config).mtimeMs : 0;
      if (currentMtime !== configMtime) {
        configMtime = currentMtime;
        config = loadConfig(args.config);
        appliedSignature = null;
        uiStateSignature = null;
        wallpaper = null;
        selectedId = config.followWallpaperEngineSelection ? selectedWallpaperId() : null;
      }
      if (config.followWallpaperEngineSelection && !args.id && !args.file && !config.filePath) {
        const nextSelectedId = selectedWallpaperId();
        if (nextSelectedId !== selectedId) {
          selectedId = nextSelectedId;
          appliedSignature = null;
          uiStateSignature = null;
          wallpaper = null;
        }
      }

      if (!client) {
        client = new CdpClient(port, { log });
        const target = await client.findTarget(60000);
        await client.connect(target);
        await setupActionBridge();
        log(`attached to ${target.title || 'Codex'}: ${target.url}`);
      }

      if (config.enabled !== false && config.rotationEnabled) {
        const intervalMs = Math.max(10, Number(config.rotationIntervalSec) || 300) * 1000;
        if (Date.now() - lastRotationAt >= intervalMs) {
          const item = nextItem(getInventory(false), config.wallpaperId || wallpaper?.id, config.rotationOrder);
          lastRotationAt = Date.now();
          if (item) {
            writeConfig({ enabled: true, wallpaperId: item.id, filePath: null, followWallpaperEngineSelection: false });
            await sendUi(client, 'toast', { message: `自动轮播：${item.title}` });
          }
        }
      }

      if (config.enabled !== false) {
        if (!wallpaper) {
          wallpaper = resolveWallpaper({
            id: args.id || null,
            file: args.file || config.filePath || null,
            config,
          });
          if (wallpaper.note) log(wallpaper.note);
        }
        const signature = JSON.stringify({
          enabled: true,
          id: wallpaper.id,
          kind: wallpaper.streamFile ? 'video' : wallpaper.kind,
          file: wallpaper.streamFile || wallpaper.file,
          title: wallpaper.title,
          theme: config.theme,
          panelOpacity: config.panelOpacity,
          sidebarOpacity: config.sidebarOpacity,
          composerOpacity: config.composerOpacity,
          blurPx: config.blurPx,
          wallpaperClarity: config.wallpaperClarity,
          fontColor: config.fontColor,
        });
        const pageGeneration = await client.evaluate('window.__codexWallpaperGeneration || null');
        if (signature !== appliedSignature || String(pageGeneration) !== String(generation)) {
          generation += 1;
          const spec = makeSpec(wallpaper, config, generation);
          await applyWallpaper(client, spec, wallpaper);
          appliedSignature = signature;
          await emitState();
        }
      } else if (appliedSignature !== 'disabled') {
        generation += 1;
        await cleanupBackgroundPage();
        appliedSignature = 'disabled';
        await emitState();
      }

      const uiSpec = makeUiSpec(config, wallpaper);
      const aboutMeta = {
        version: uiSpec.about.version,
        buildDate: uiSpec.about.buildDate,
        autoCheckUpdates: uiSpec.about.autoCheckUpdates,
      };
      const uiState = JSON.stringify({
        enabled: uiSpec.enabled,
        artDataUrl: uiSpec.artDataUrl,
        aboutMeta,
        currentId: uiSpec.currentId,
        currentTitle: uiSpec.currentTitle,
        currentKind: uiSpec.currentKind,
        config: uiSpec.config,
        rotation: uiSpec.rotation,
      });
      const uiVersion = await client.evaluate('window.__codexWallpaperUi?.version || null');
      if (String(uiVersion) !== UI_VERSION) {
        await applyUi(client, uiSpec);
        uiStateSignature = uiState;
      } else if (uiState !== uiStateSignature) {
        await client.evaluate(`window.__codexWallpaperUi?.update(${JSON.stringify(uiSpec)}); true`, { timeoutMs: 30000 });
        uiStateSignature = uiState;
      }

      // Keep watchdog checks off CDP. Attaching a second client every minute
      // can steal focus from whatever the user is currently doing.
      writeHeartbeat();

      if (args.focus) {
        try {
          if (client.targetId) await client.call('Target.activateTarget', { targetId: client.targetId });
          await client.call('Page.bringToFront');
        } catch { /* optional */ }
        args.focus = false;
      }
      if (args.once) break;
    } catch (error) {
      log(`retrying: ${error.message}`);
      client?.close();
      client = null;
      uiStateSignature = null;
      if (args.once) throw error;
    }
    await sleep(2000);
  }
  if (args.once) client?.close();
}
main().catch((error) => {
  log(`fatal: ${error.stack || error.message}`);
  process.exit(1);
});
