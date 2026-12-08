'use strict';
/** Local renderer and control API for Wallpaper Engine assets. */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { scan } = require('./scan.cjs');
const shell = require('./shell.cjs');
const state = require('./state.cjs');
const codexBackground = require('./codex-background.cjs');
const { PANEL_HTML, PLAYER_HTML, errorHtml } = require('./web-ui.cjs');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm',
};
const MAX_BODY_BYTES = 16 * 1024;
const TYPE_FILTERS = new Set(['video', 'scene', 'web', 'application']);

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('vary', 'Origin');
  }
  res.setHeader('access-control-allow-methods', 'GET, HEAD, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type, x-we-token');
  res.setHeader('access-control-allow-private-network', 'true');
  res.setHeader('access-control-max-age', '600');
  res.setHeader('cross-origin-resource-policy', 'cross-origin');
}

function mimeFor(file) { return MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'; }
function sendJson(res, code, body) {
  const payload = JSON.stringify(body);
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(payload) });
  res.end(payload);
}
function sendHtml(res, code, body) {
  res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-length': Buffer.byteLength(body) });
  res.end(body);
}
function sendFile(req, res, file, { cache = 'public, max-age=3600' } = {}) {
  let stat;
  try { stat = fs.statSync(file); } catch { res.writeHead(404).end('not found'); return; }
  if (!stat.isFile()) { res.writeHead(404).end('not found'); return; }
  const type = mimeFor(file);
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
    if (!match || (!match[1] && !match[2])) { res.writeHead(416, { 'content-range': `bytes */${stat.size}` }).end(); return; }
    let start;
    let end;
    if (!match[1]) {
      const suffix = Number(match[2]);
      start = Math.max(0, stat.size - suffix);
      end = stat.size - 1;
    } else {
      start = Number(match[1]);
      end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
    }
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= stat.size || start > end) {
      res.writeHead(416, { 'content-range': `bytes */${stat.size}` }).end();
      return;
    }
    res.writeHead(206, {
      'content-type': type, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${stat.size}`,
      'accept-ranges': 'bytes', 'cache-control': cache,
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
    return;
  }
  res.writeHead(200, { 'content-type': type, 'content-length': stat.size, 'accept-ranges': 'bytes', 'cache-control': cache });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '').toLowerCase();
    if (!contentType.startsWith('application/json')) { reject(new Error('content-type must be application/json')); return; }
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) { reject(new Error('request body too large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new Error('invalid JSON body')); }
    });
    req.on('error', reject);
  });
}
function itemPayload(item) {
  if (!item) return null;
  const entry = item.entry || 'index.html';
  const encodedEntry = entry.split('/').filter(Boolean).map(encodeURIComponent).join('/');
  return {
    id: item.id, title: item.title, type: item.type, playMode: item.playMode, playable: item.playable,
    source: item.source, tags: item.tags || [], contentrating: item.contentrating || null, bytes: item.bytes || 0,
    previewUrl: item.preview ? `/preview/${encodeURIComponent(item.id)}` : null,
    playUrl: `/play/${encodeURIComponent(item.id)}`, liveUrl: '/live',
    mediaUrl: item.playMode === 'video' ? `/media/${encodeURIComponent(item.id)}` : null,
    webUrl: item.playMode === 'web' ? `/web/${encodeURIComponent(item.id)}/${encodedEntry}` : null,
  };
}
function safeDecode(value) { try { return decodeURIComponent(value); } catch { return value; } }
function findItem(inv, id) {
  const key = String(id || '');
  return inv.wallpapers.find((item) => item.id === key) || inv.wallpapers.find((item) => item.id.toLowerCase() === key.toLowerCase()) || null;
}
function filteredItems(inv, type) {
  if (!type) return inv.wallpapers;
  const wanted = String(type).toLowerCase();
  return inv.wallpapers.filter((item) => item.type === wanted || item.playMode === wanted);
}
function resolveInside(root, relative) {
  const base = path.resolve(root);
  const target = path.resolve(base, relative);
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  return target;
}
function startServer({ port = 47821, inventory } = {}) {
  let inv = inventory || scan();
  let runtimeUrl = '';
  const authToken = crypto.randomBytes(24).toString('hex');
  const startedAt = new Date().toISOString();
  const rotation = { timer: null, startedAt: null, tick: 0 };

  function pickRandom(type, excludeId) {
    const list = filteredItems(inv, type);
    if (!list.length) return null;
    if (list.length === 1) return list[0];
    const candidates = excludeId ? list.filter((item) => item.id !== excludeId) : list;
    return candidates[Math.floor(Math.random() * candidates.length)] || list[0];
  }
  function navigate(direction, { type = null, currentId = null } = {}) {
    if (direction === 'random') return pickRandom(type, currentId || state.readState().selectedId);
    const list = filteredItems(inv, type);
    if (!list.length) return null;
    const id = String(currentId || state.readState().selectedId || '');
    let index = list.findIndex((item) => item.id === id);
    if (index < 0) index = 0;
    else index = (index + (direction === 'prev' ? -1 : 1) + list.length) % list.length;
    return list[index];
  }
  function remember(item) {
    if (!item) return null;
    const current = state.readState();
    const history = Array.isArray(current.history) ? current.history : [];
    state.writeState({ selectedId: item.id, history: [...history, item.id].slice(-100) });
    return item;
  }
  function selectById(id) {
    const item = findItem(inv, id);
    if (!item) throw new Error(`wallpaper ${id} not found`);
    return remember(item);
  }
  function currentItem() {
    const selected = state.readState().selectedId;
    return findItem(inv, selected) || inv.wallpapers[0] || null;
  }
  function rotationStatus() {
    const persisted = state.readState().rotation || {};
    return {
      enabled: Boolean(rotation.timer),
      intervalSec: Number(persisted.intervalSec) || 300,
      order: persisted.order || 'shuffle',
      type: persisted.type || null,
      startedAt: rotation.startedAt,
      tick: rotation.tick,
      updatedAt: persisted.updatedAt || null,
    };
  }
  function stopRotation() {
    if (rotation.timer) clearInterval(rotation.timer);
    rotation.timer = null;
    rotation.startedAt = null;
    const persisted = state.readState().rotation || {};
    state.writeState({ rotation: { ...persisted, enabled: false, updatedAt: new Date().toISOString() } });
    return rotationStatus();
  }
  function startRotation({ intervalSec = 300, order = 'shuffle', type = null } = {}) {
    if (rotation.timer) stopRotation();
    const seconds = Math.max(10, Math.min(86400, Number(intervalSec) || 300));
    const safeOrder = order === 'next' ? 'next' : 'shuffle';
    const safeType = TYPE_FILTERS.has(String(type || '').toLowerCase()) ? String(type).toLowerCase() : null;
    if (!filteredItems(inv, safeType).length) throw new Error('no wallpapers available for rotation');
    rotation.startedAt = new Date().toISOString();
    rotation.tick = 0;
    state.writeState({ rotation: { enabled: true, intervalSec: seconds, order: safeOrder, type: safeType, updatedAt: rotation.startedAt } });
    rotation.timer = setInterval(() => {
      try {
        const item = safeOrder === 'shuffle' ? pickRandom(safeType, state.readState().selectedId) : navigate('next', { type: safeType });
        if (item) remember(item);
        rotation.tick += 1;
      } catch { /* keep the rotation alive */ }
    }, seconds * 1000);
    rotation.timer.unref?.();
    return rotationStatus();
  }
  function summary() {
    return { installDir: inv.installDir, total: inv.total, portableCount: inv.portableCount, counts: inv.counts, selectedId: currentItem()?.id || null, rotation: rotationStatus(), codexBackground: codexBackground.status() };
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      const parts = url.pathname.split('/').filter(Boolean);
      applyCors(req, res);
      if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }

      if (url.pathname.startsWith('/api/')) {
        const origin = req.headers.origin;
        let externalOrigin = Boolean(origin);
        if (origin) {
          try {
            externalOrigin = new URL(origin).origin !== runtimeUrl;
          } catch { externalOrigin = true; }
        }
        const suppliedToken = url.searchParams.get('token') || req.headers['x-we-token'];
        if (externalOrigin && suppliedToken !== authToken) { sendJson(res, 403, { error: 'invalid local API token' }); return; }
      }

      if (req.method === 'POST') {
        const origin = req.headers.origin;
        if (origin) {
          let originUrl;
          try { originUrl = new URL(origin); } catch { originUrl = null; }
          if (!originUrl || !['127.0.0.1', 'localhost'].includes(originUrl.hostname)) { sendJson(res, 403, { error: 'cross-origin request rejected' }); return; }
        }
      }

      if (url.pathname === '/' || url.pathname === '/panel') { sendHtml(res, 200, PANEL_HTML); return; }
      if (url.pathname === '/live' || url.pathname === '/player') { sendHtml(res, 200, PLAYER_HTML); return; }
      if (url.pathname === '/favicon.ico') { res.writeHead(204).end(); return; }
      if (url.pathname === '/api/health') { sendJson(res, 200, { ok: true, name: 'we-wallpaper', startedAt, ...summary() }); return; }
      if (url.pathname === '/api/current') {
        const item = currentItem();
        if (!item) { sendJson(res, 404, { error: 'wallpaper library is empty' }); return; }
        sendJson(res, 200, itemPayload(item)); return;
      }
      if (url.pathname === '/api/inventory') {
        sendJson(res, 200, { ...summary(), wallpapers: inv.wallpapers.map(itemPayload) }); return;
      }
      if (url.pathname === '/api/state') {
        const st = state.readState();
        sendJson(res, 200, { selectedId: currentItem()?.id || null, history: st.history || [], rotation: rotationStatus(), lastApplied: st.lastApplied || null }); return;
      }

      if (req.method === 'POST' && url.pathname === '/api/select') {
        const body = await readJsonBody(req); const item = selectById(body.id); sendJson(res, 200, { ok: true, item: itemPayload(item) }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/navigate') {
        const body = await readJsonBody(req);
        const item = navigate(body.direction === 'prev' ? 'prev' : 'next', { type: body.type || null, currentId: body.currentId || null });
        if (!item) { sendJson(res, 404, { error: 'no wallpaper matched this filter' }); return; }
        remember(item); sendJson(res, 200, { ok: true, item: itemPayload(item) }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/random') {
        const body = await readJsonBody(req); const item = pickRandom(body.type || null, state.readState().selectedId);
        if (!item) { sendJson(res, 404, { error: 'no wallpaper matched this filter' }); return; }
        remember(item); sendJson(res, 200, { ok: true, item: itemPayload(item) }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/play') {
        const body = await readJsonBody(req);
        const item = findItem(inv, body.id || state.readState().selectedId);
        if (!item) { sendJson(res, 404, { error: 'wallpaper not found' }); return; }
        remember(item);
        const liveUrl = `${runtimeUrl}/live`;
        let opened = null;
        if (body.open !== false) opened = shell.openPlayer(liveUrl, { width: Number(body.width) || 1600, height: Number(body.height) || 900 });
        sendJson(res, 200, { ok: true, opened, url: liveUrl, wallpaper: itemPayload(item) }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/codex-background') {
        const body = await readJsonBody(req); const item = findItem(inv, body.id || state.readState().selectedId);
        if (!item) { sendJson(res, 404, { error: 'wallpaper not found' }); return; }
        remember(item);
        const result = await codexBackground.apply({ inventory: inv, item, opacity: body.opacity, location: body.location });
        sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/restore-codex-background') {
        await readJsonBody(req); const result = await codexBackground.restore({ inventory: inv }); sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/terminal') {
        const body = await readJsonBody(req); const item = findItem(inv, body.id || state.readState().selectedId);
        if (!item) { sendJson(res, 404, { error: 'wallpaper not found' }); return; }
        if (!item.preview) { sendJson(res, 400, { error: 'this wallpaper has no preview image for Windows Terminal' }); return; }
        const result = await shell.setTerminalBackground(item.preview, { opacity: body.opacity });
        sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/restore-terminal') {
        await readJsonBody(req); const result = await shell.restoreTerminalBackground(); sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/desktop') {
        const body = await readJsonBody(req); const item = findItem(inv, body.id || state.readState().selectedId);
        if (!item) { sendJson(res, 404, { error: 'wallpaper not found' }); return; }
        if (!item.preview) { sendJson(res, 400, { error: 'this wallpaper has no preview image for the desktop' }); return; }
        const result = await shell.setDesktopWallpaper(item.preview); sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/restore-desktop') {
        await readJsonBody(req); const result = await shell.restoreDesktopWallpaper(); sendJson(res, result.ok ? 200 : 400, result); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/rotation') {
        const body = await readJsonBody(req);
        let status;
        if (body.action === 'start') status = startRotation(body);
        else if (body.action === 'stop') status = stopRotation();
        else status = rotationStatus();
        sendJson(res, 200, { ok: true, rotation: status }); return;
      }
      if (req.method === 'POST' && url.pathname === '/api/rescan') {
        await readJsonBody(req); inv = scan(); sendJson(res, 200, { ok: true, ...summary() }); return;
      }
      if (parts[0] === 'play' && parts[1]) {
        const item = findItem(inv, safeDecode(parts[1]));
        if (!item) { sendHtml(res, 404, errorHtml('壁纸不存在或已被移除')); return; }
        remember(item);
        res.writeHead(302, { location: '/live', 'cache-control': 'no-store' }).end();
        return;
      }
      if (parts[0] === 'api' && parts[1] === 'item' && parts[2]) {
        const item = findItem(inv, safeDecode(parts[2]));
        sendJson(res, item ? 200 : 404, item ? itemPayload(item) : { error: 'wallpaper not found' }); return;
      }
      if (parts[0] === 'preview' && parts[1]) {
        const item = findItem(inv, safeDecode(parts[1]));
        if (!item?.preview) { res.writeHead(404).end('no preview'); return; }
        sendFile(req, res, item.preview, { cache: 'public, max-age=86400' }); return;
      }
      if (parts[0] === 'media' && parts[1]) {
        const item = findItem(inv, safeDecode(parts[1]));
        if (!item?.file || item.playMode !== 'video') { res.writeHead(404).end('no media'); return; }
        sendFile(req, res, item.file, { cache: 'public, max-age=86400' }); return;
      }
      if (parts[0] === 'web' && parts[1]) {
        const item = findItem(inv, safeDecode(parts[1]));
        if (!item || item.playMode !== 'web') { res.writeHead(404).end('unknown web wallpaper'); return; }
        const relative = parts.slice(2).map(safeDecode).join('/') || item.entry || 'index.html';
        const target = resolveInside(item.dir, relative);
        if (!target) { res.writeHead(403).end('outside project'); return; }
        sendFile(req, res, target, { cache: 'public, max-age=600' }); return;
      }

      res.writeHead(req.method === 'GET' || req.method === 'HEAD' ? 404 : 405, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      const message = String(error?.message || error);
      const clientError = /content-type|JSON body|body too large|too large|invalid JSON/.test(message);
      sendJson(res, clientError ? 400 : 500, { error: message });
    }
  });

  function close() {
    if (rotation.timer) stopRotation();
    return new Promise((resolve) => {
      if (!server.listening) { resolve(); return; }
      server.close(() => resolve());
      server.closeAllConnections?.();
    });
  }

  return new Promise((resolve, reject) => {
    let attempt = 0;
    const tryListen = (candidate) => {
      const onError = (error) => {
        if (error.code === 'EADDRINUSE' && attempt < 20) {
          attempt += 1;
          setTimeout(() => tryListen(candidate + 1), 10);
          return;
        }
        reject(error);
      };
      server.once('error', onError);
      server.listen(candidate, '127.0.0.1', () => {
        server.off('error', onError);
        const actual = server.address().port;
        runtimeUrl = `http://127.0.0.1:${actual}`;
        state.writeState({ port: actual });
        resolve({
          server, port: actual, url: runtimeUrl, startedAt, token: authToken,
          inventory: () => inv,
          setInventory: (next) => { inv = next; },
          rotation: { start: startRotation, stop: stopRotation, status: rotationStatus },
          summary, close,
        });
      });
    };
    const requestedPort = Number(port);
    tryListen(Number.isFinite(requestedPort) ? requestedPort : 47821);
  });
}

module.exports = { startServer, itemPayload };
