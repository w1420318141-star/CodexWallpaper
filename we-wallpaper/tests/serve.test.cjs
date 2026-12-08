'use strict';
/** HTTP integration test for the local panel, player, media ranges and mutations. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-serve-'));
process.env.WE_WALLPAPER_HOME = testHome;
const { startServer } = require('../lib/serve.cjs');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}
function fixture() {
  const root = path.join(testHome, 'fixtures');
  const videoDir = path.join(root, 'video');
  const webDir = path.join(root, 'web');
  const sceneDir = path.join(root, 'scene');
  fs.mkdirSync(videoDir, { recursive: true });
  fs.mkdirSync(webDir, { recursive: true });
  fs.mkdirSync(sceneDir, { recursive: true });
  const videoFile = path.join(videoDir, 'loop.mp4');
  const preview = path.join(sceneDir, 'preview.png');
  const webEntry = path.join(webDir, 'index.html');
  fs.writeFileSync(videoFile, Buffer.alloc(64, 7));
  fs.writeFileSync(preview, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=', 'base64'));
  fs.writeFileSync(webEntry, '<!doctype html><title>fixture web</title>');
  return {
    installDir: root, libraries: [root], workshopRoots: [],
    total: 3, portableCount: 2, counts: { scene: 1, video: 1, web: 1, application: 0 },
    wallpapers: [
      { id: 'video-1', title: 'Fixture Video', type: 'video', playMode: 'video', playable: true, contentrating: 'Everyone', tags: ['test'], source: 'workshop', dir: videoDir, file: videoFile, preview, schemeColor: null, bytes: 64, entry: 'loop.mp4' },
      { id: 'web-1', title: 'Fixture Web', type: 'web', playMode: 'web', playable: true, contentrating: 'Everyone', tags: [], source: 'myprojects', dir: webDir, file: webEntry, preview, schemeColor: null, bytes: 34, entry: 'index.html' },
      { id: 'scene-1', title: 'Fixture Scene', type: 'scene', playMode: 'preview', playable: false, contentrating: 'Everyone', tags: ['scene'], source: 'workshop', dir: sceneDir, file: null, preview, schemeColor: 'rgb(10, 20, 30)', bytes: 0, entry: null },
    ],
  };
}

(async () => {
  let runtime;
  try {
    runtime = await startServer({ port: 0, inventory: fixture() });
    const base = runtime.url;
    let response = await fetch(`${base}/api/inventory`);
    const inventory = await response.json();
    check('inventory endpoint', response.ok && inventory.total === 3 && inventory.wallpapers.length === 3);

    response = await fetch(`${base}/api/inventory`, { headers: { origin: 'https://sandbox.example' } });
    check('cross-origin API requires token', response.status === 403);
    response = await fetch(`${base}/api/inventory?token=${encodeURIComponent(runtime.token)}`, { headers: { origin: 'https://sandbox.example' } });
    const remoteInventory = await response.json();
    check('cross-origin API token accepted', response.ok && remoteInventory.total === 3 && response.headers.get('access-control-allow-origin') === 'https://sandbox.example');
    response = await fetch(`${base}/api/select`, { method: 'OPTIONS', headers: { origin: 'https://sandbox.example', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
    check('CORS preflight', response.status === 204 && response.headers.get('access-control-allow-origin') === 'https://sandbox.example' && response.headers.get('access-control-allow-private-network') === 'true');

    response = await fetch(`${base}/panel`);
    const panel = await response.text();
    check('panel page', response.ok && panel.includes('Wallpaper Engine') && panel.includes('/api/inventory'));
    try { new Function((panel.match(/<script>([\s\S]*?)<\/script>/) || [])[1]); check('panel script parses', true); }
    catch (error) { check('panel script parses', false, error.message); }

    response = await fetch(`${base}/live`);
    const player = await response.text();
    check('player page', response.ok && player.includes('/api/current'));
    try { new Function((player.match(/<script>([\s\S]*?)<\/script>/) || [])[1]); check('player script parses', true); }
    catch (error) { check('player script parses', false, error.message); }

    response = await fetch(`${base}/play/video-1`, { redirect: 'manual' });
    check('play redirects to live', response.status === 302 && response.headers.get('location') === '/live');

    response = await fetch(`${base}/preview/video-1`);
    const previewBytes = Buffer.from(await response.arrayBuffer());
    check('preview file', response.ok && previewBytes.length > 20);

    response = await fetch(`${base}/media/video-1`, { headers: { range: 'bytes=0-7' } });
    const mediaBytes = Buffer.from(await response.arrayBuffer());
    check('video range 206', response.status === 206 && mediaBytes.length === 8 && response.headers.get('content-range') === 'bytes 0-7/64');

    response = await fetch(`${base}/web/web-1/index.html`);
    const webText = await response.text();
    check('web wallpaper route', response.ok && webText.includes('fixture web'));

    response = await fetch(`${base}/api/select`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'video-1' }) });
    const selected = await response.json();
    check('select mutation', response.ok && selected.item.id === 'video-1');

    response = await fetch(`${base}/api/navigate`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ direction: 'next', type: 'video', currentId: 'video-1' }) });
    const navigated = await response.json();
    check('navigate mutation', response.ok && navigated.item.id === 'video-1');

    response = await fetch(`${base}/api/rotation`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'start', intervalSec: 10, order: 'next', type: 'video' }) });
    const rotation = await response.json();
    check('rotation starts', response.ok && rotation.rotation.enabled === true);
    response = await fetch(`${base}/api/rotation`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'stop' }) });
    const stopped = await response.json();
    check('rotation stops', response.ok && stopped.rotation.enabled === false);

    response = await fetch(`${base}/api/select`, { method: 'POST', body: JSON.stringify({ id: 'video-1' }) });
    check('mutation requires JSON content-type', response.status === 400);

    response = await fetch(`${base}/api/select`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ id: 'video-1' }) });
    check('cross-origin mutation rejected', response.status === 403);

    response = await fetch(`${base}/api/health`);
    const health = await response.json();
    check('health endpoint', response.ok && health.ok === true && health.total === 3);
    response = await fetch(`${base}/api/restore-codex-background`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    const codexRestore = await response.json();
    check('codex background restore no-op', response.ok && codexRestore.restored === false);
  } catch (error) {
    check('integration test completed', false, error.stack || error.message);
  } finally {
    if (runtime) await runtime.close();
    fs.rmSync(testHome, { recursive: true, force: true });
  }
  console.log(failures ? `${failures} FAILED` : 'ALL PASS');
  process.exit(failures ? 1 : 0);
})();
