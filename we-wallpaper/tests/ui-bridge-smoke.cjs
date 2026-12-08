'use strict';
/** Headless smoke test for MCP App bridge thumbnails (does not use localhost images). */
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-ui-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-edge-'));
process.env.WE_WALLPAPER_HOME = testHome;

const { PANEL_HTML } = require('../lib/web-ui.cjs');
const { scan, findById } = require('../lib/scan.cjs');
const { buildPreview } = require('../lib/preview.cjs');

const output = path.resolve(process.argv[2] || path.join(process.cwd(), 'ui-bridge-smoke.png'));
const inventory = scan();
const payload = {
  installDir: inventory.installDir,
  total: inventory.total,
  portableCount: inventory.portableCount,
  counts: inventory.counts,
  selectedId: inventory.wallpapers[0]?.id || null,
  rotation: { enabled: false, intervalSec: 300, order: 'shuffle', type: null },
  codexBackground: { enabled: false, opacity: 0.82 },
  wallpapers: inventory.wallpapers.map((item) => ({
    id: item.id,
    title: item.title,
    type: item.type,
    playMode: item.playMode,
    playable: item.playable,
    source: item.source,
    tags: item.tags || [],
    contentrating: item.contentrating || null,
    bytes: item.bytes || 0,
    previewUrl: item.preview ? `/preview/${encodeURIComponent(item.id)}` : null,
    playUrl: `/play/${encodeURIComponent(item.id)}`,
    liveUrl: '/live',
    mediaUrl: item.playMode === 'video' ? `/media/${encodeURIComponent(item.id)}` : null,
    webUrl: item.playMode === 'web' ? `/web/${encodeURIComponent(item.id)}/index.html` : null,
  })),
};

const harness = `<!doctype html><html><head><style>html,body{margin:0;width:100%;height:100%;background:#05070b;overflow:hidden}iframe{display:block;width:100%;height:100%;border:0}</style></head><body><iframe src="/panel"></iframe><script>
const INVENTORY=${JSON.stringify(payload)};
window.addEventListener('message', async (event) => {
  const message = event.data;
  if (!message || message.jsonrpc !== '2.0' || message.method !== 'tools/call' || event.source !== document.querySelector('iframe').contentWindow) return;
  const call = message.params || {};
  const args = call.arguments || {};
  let result;
  try {
    if (call.name === 'we_panel_api' && args.action === 'inventory') result = INVENTORY;
    else if (call.name === 'we_panel_api' && args.action === 'preview') result = await fetch('/api/preview?id=' + encodeURIComponent(args.id)).then((response) => response.json());
    else result = { ok: true };
    event.source.postMessage({ jsonrpc: '2.0', id: message.id, result: { structuredContent: result, content: [{ type: 'text', text: JSON.stringify(result) }] } }, '*');
  } catch (error) {
    event.source.postMessage({ jsonrpc: '2.0', id: message.id, error: { message: error.message } }, '*');
  }
});
</script></body></html>`;

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/panel') {
      response.writeHead(200, {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'none'; base-uri 'none'",
      });
      response.end(PANEL_HTML);
      return;
    }
    if (url.pathname === '/api/preview') {
      const item = findById(inventory, url.searchParams.get('id'));
      const preview = await buildPreview(item);
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(preview));
      return;
    }
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    response.end(harness);
  } catch (error) {
    response.writeHead(500, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: error.message }));
  }
});

server.listen(0, '127.0.0.1', () => {
  const port = server.address().port;
  const edge = [
    path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
  ].find((candidate) => fs.existsSync(candidate));
  if (!edge) throw new Error('Microsoft Edge not found');
  const child = spawn(edge, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    `--user-data-dir=${profile}`, '--window-size=1440,900', '--force-device-scale-factor=1',
    '--virtual-time-budget=7000', `--screenshot=${output}`, `http://127.0.0.1:${port}/`,
  ], { windowsHide: true, stdio: 'ignore' });
  child.on('exit', (code) => {
    const ok = code === 0 && fs.existsSync(output) && fs.statSync(output).size > 10000;
    console.log(`${ok ? 'PASS' : 'FAIL'}  MCP bridge panel screenshot  ${output}`);
    server.close();
    fs.rmSync(testHome, { recursive: true, force: true });
    fs.rmSync(profile, { recursive: true, force: true });
    process.exit(ok ? 0 : 1);
  });
});
