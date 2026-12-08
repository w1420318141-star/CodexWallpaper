'use strict';
/** Throwaway end-to-end probe for the MCP server (stdio JSON-RPC). */
const { spawn } = require('node:child_process');
const path = require('node:path');

const server = spawn(process.execPath, [path.join(__dirname, '..', 'mcp', 'server.cjs'), '--stdio'], {
  stdio: ['pipe', 'pipe', 'pipe'],
});

let buffer = '';
const waiters = new Map();
let nextId = 1;

server.stdout.setEncoding('utf8');
server.stdout.on('data', (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      console.log('non-json stdout:', line.slice(0, 120));
      continue;
    }
    const resolve = waiters.get(msg.id);
    if (resolve) {
      waiters.delete(msg.id);
      resolve(msg);
    }
  }
});
server.stderr.setEncoding('utf8');
server.stderr.on('data', (d) => process.stderr.write('[server] ' + d));

function rpc(method, params) {
  const id = nextId++;
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  return new Promise((resolve, reject) => {
    waiters.set(id, resolve);
    setTimeout(() => reject(new Error(`timeout on ${method}`)), 60000);
  });
}

function call(name, args) {
  return rpc('tools/call', { name, arguments: args });
}

(async () => {
  const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'probe', version: '0' } });
  console.log('initialize:', JSON.stringify(init.result.serverInfo), init.result.protocolVersion);
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized', params: {} }) + '\n');

  const list = await rpc('tools/list', {});
  console.log('tools:', list.result.tools.map((t) => t.name).join(', '));
  const panelTool = list.result.tools.find((tool) => tool.name === 'we_panel');
  const globalEntry = panelTool?._meta?.['openai/ui']?.entrypoints?.some((entry) => entry.type === 'global');
  const threadEntry = panelTool?._meta?.['openai/ui']?.entrypoints?.some((entry) => entry.type === 'thread');
  if (!panelTool || !globalEntry || !threadEntry) throw new Error('we_panel entrypoint metadata is missing');
  console.log('panel entrypoints:', panelTool._meta.ui.resourceUri, 'global=' + globalEntry, 'thread=' + threadEntry);

  const resources = await rpc('resources/list', {});
  const panelResource = resources.result.resources.find((resource) => resource.uri === panelTool._meta.ui.resourceUri);
  if (!panelResource) throw new Error('panel resource is missing');
  const resource = await rpc('resources/read', { uri: panelResource.uri });
  const panelHtml = resource.result.contents[0].text;
  const connectDomain = resource.result.contents[0]._meta?.ui?.csp?.connectDomains?.[0];
  console.log('panel resource:', panelResource.uri, 'connectDomain=' + connectDomain, 'html=' + panelHtml.length);
  const bodyOnlyHtml = panelHtml.replace(/<head>[\s\S]*?<\/head>/i, '');
  if (!bodyOnlyHtml.includes('__WE_API_BASE__') || !bodyOnlyHtml.includes('__WE_TOKEN__') || !connectDomain) throw new Error('panel resource HTML/CSP is invalid');

  const panelApi = await call('we_panel_api', { action: 'inventory' });
  const panelInventory = panelApi.result.structuredContent;
  console.log('panel bridge API:', panelInventory.total, panelInventory.wallpapers.length, 'structured=' + Boolean(panelApi.result.structuredContent));
  if (!panelInventory || panelInventory.total !== 88 || !Array.isArray(panelInventory.wallpapers)) throw new Error('panel bridge API failed');

  const preview = await call('we_panel_api', { action: 'preview', id: panelInventory.wallpapers[0].id });
  const previewPayload = preview.result.structuredContent;
  console.log('panel preview bridge:', previewPayload.thumb ? 'thumbnail' : 'original', previewPayload.mimeType, previewPayload.bytes + ' bytes');
  if (!previewPayload?.dataUrl?.startsWith('data:image/')) throw new Error('panel preview bridge failed');

  const doctor = await call('we_doctor', {});
  const doc = JSON.parse(doctor.result.content[0].text);
  console.log('doctor:', JSON.stringify({ total: doc.total, counts: doc.counts, installDir: doc.installDir }));

  const codexBackground = await call('we_codex_background', { action: 'status' });
  console.log('codex background:', codexBackground.result.content[0].text.replace(/\s+/g, ' '));

  const play = await call('we_play', { open: false });
  const played = JSON.parse(play.result.content[0].text);
  console.log('play url:', played.url, '->', played.wallpaper?.title, played.wallpaper?.playMode);

  const vids = await call('we_list', { type: 'video', limit: 2 });
  const v = JSON.parse(vids.result.content[0].text);
  console.log('video list:', v.matched, v.items.map((i) => `${i.id}:${i.title}`).join(' | '));

  const sel = await call('we_select', { id: v.items[0].id });
  console.log('select:', sel.result.content[0].text.replace(/\s+/g, ' '));

  const stop = await call('we_server', { action: 'stop' });
  console.log('stop:', stop.result.content[0].text.replace(/\s+/g, ' '));

  server.stdin.end();
  setTimeout(() => process.exit(0), 300);
})().catch((error) => {
  console.error('PROBE FAILED:', error.message);
  process.exit(1);
});

