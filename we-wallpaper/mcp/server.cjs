#!/usr/bin/env node
'use strict';
/** MCP stdio server: Wallpaper Engine control surface for Codex. */
const os = require('node:os');
const { scan, findById, search } = require('../lib/scan.cjs');
const { startServer } = require('../lib/serve.cjs');
const { PANEL_HTML } = require('../lib/web-ui.cjs');
const { buildPreview } = require('../lib/preview.cjs');
const codexBackground = require('../lib/codex-background.cjs');
const shell = require('../lib/shell.cjs');
const state = require('../lib/state.cjs');

const SERVER_NAME = 'we-wallpaper';
const SERVER_VERSION = '0.6.1';
const PANEL_RESOURCE_URI = 'ui://we-wallpaper/panel-v11';
let cache = null;
let runtime = null;
let pending = Promise.resolve();

function inventory({ refresh = false } = {}) {
  if (!cache || refresh) cache = scan();
  return cache;
}
async function ensureServer({ refresh = false } = {}) {
  if (runtime) return runtime;
  cache = inventory({ refresh });
  runtime = await startServer({ port: state.readState().port || 47821, inventory: cache });
  return runtime;
}
function encodePath(value) {
  return String(value || '').split('/').filter(Boolean).map(encodeURIComponent).join('/');
}
function describe(item, base) {
  if (!item) return null;
  return {
    id: item.id, title: item.title, type: item.type, playMode: item.playMode, playable: item.playable,
    source: item.source, tags: item.tags, contentrating: item.contentrating, bytes: item.bytes,
    previewUrl: base && item.preview ? `${base}/preview/${encodeURIComponent(item.id)}` : null,
    playUrl: base ? `${base}/play/${encodeURIComponent(item.id)}` : null,
    liveUrl: base ? `${base}/live` : null,
    mediaUrl: base && item.playMode === 'video' ? `${base}/media/${encodeURIComponent(item.id)}` : null,
    webUrl: base && item.playMode === 'web' ? `${base}/web/${encodeURIComponent(item.id)}/${encodePath(item.entry || 'index.html')}` : null,
    dir: item.dir,
  };
}
function remember(item) {
  const current = state.readState();
  const history = Array.isArray(current.history) ? current.history : [];
  state.writeState({ selectedId: item.id, history: [...history, item.id].slice(-100) });
  return item;
}
function choose(direction, { type = null, currentId = null } = {}) {
  const want = type ? String(type).toLowerCase() : null;
  const list = want ? inventory().wallpapers.filter((item) => item.type === want || item.playMode === want) : inventory().wallpapers;
  if (!list.length) return null;
  if (direction === 'random') {
    const excluded = currentId || state.readState().selectedId;
    const candidates = list.filter((item) => item.id !== excluded);
    return candidates[Math.floor(Math.random() * candidates.length)] || list[0];
  }
  const id = String(currentId || state.readState().selectedId || '');
  let index = list.findIndex((item) => item.id === id);
  if (index < 0) index = 0;
  else index = (index + (direction === 'prev' ? -1 : 1) + list.length) % list.length;
  return list[index];
}
function defaultItem() {
  const inv = inventory();
  return findById(inv, state.readState().selectedId) || inv.wallpapers[0] || null;
}

async function callPanelApi(action, args = {}) {
  if (action === 'preview') {
    const item = findById(inventory(), args.id);
    if (!item) throw new Error('wallpaper not found');
    return buildPreview(item);
  }
  const rt = await ensureServer();
  const routes = {
    inventory: ['GET', '/api/inventory'],
    current: ['GET', '/api/current'],
    state: ['GET', '/api/state'],
    health: ['GET', '/api/health'],
    select: ['POST', '/api/select', { id: args.id }],
    navigate: ['POST', '/api/navigate', { direction: args.direction, type: args.type || null, currentId: args.currentId || null }],
    random: ['POST', '/api/random', { type: args.type || null }],
    play: ['POST', '/api/play', { id: args.id, open: args.open !== false, width: args.width, height: args.height }],
    terminal: ['POST', '/api/terminal', { id: args.id, opacity: args.opacity }],
    'restore-terminal': ['POST', '/api/restore-terminal', {}],
    desktop: ['POST', '/api/desktop', { id: args.id }],
    'restore-desktop': ['POST', '/api/restore-desktop', {}],
    'codex-background': ['POST', '/api/codex-background', { id: args.id, opacity: args.opacity, location: args.location }],
    'restore-codex-background': ['POST', '/api/restore-codex-background', {}],
    rotation: ['POST', '/api/rotation', { action: args.rotationAction || args.action, intervalSec: args.intervalSec, order: args.order, type: args.type || null }],
    rescan: ['POST', '/api/rescan', {}],
  };
  if (action === 'open-panel') {
    const url = `${rt.url}/panel`;
    return { ok: true, opened: shell.openPanel(url, { width: 1280, height: 840 }), url };
  }
  const route = routes[action];
  if (!route) throw new Error(`unknown panel action: ${action}`);
  const [method, endpoint, body] = route;
  const response = await fetch(`${rt.url}${endpoint}`, {
    method,
    headers: method === 'POST' ? { 'content-type': 'application/json' } : undefined,
    body: method === 'POST' ? JSON.stringify(body || {}) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.error) throw new Error(data.error || `HTTP ${response.status}`);
  if (action === 'rescan') {
    cache = scan();
    rt.setInventory(cache);
  }
  return data;
}

function panelResourceMeta(base) {
  return {
    ui: {
      prefersBorder: false,
      csp: { connectDomains: [base], resourceDomains: [base] },
      availableDisplayModes: ['fullscreen'],
    },
    'openai/ui': { availableDisplayModes: ['fullscreen'] },
    'openai/widgetDescription': 'Wallpaper Engine 本地控制面板',
    'openai/widgetPrefersBorder': false,
    'openai/widgetCSP': { connect_domains: [base], resource_domains: [base] },
  };
}

function panelAppHtml(base, token) {
  const injection = `<script>window.__WE_API_BASE__=${JSON.stringify(base)};window.__WE_TOKEN__=${JSON.stringify(token)};</script>`;
  const marker = '<div class="toast" id="toast"></div>';
  return PANEL_HTML.includes(marker) ? PANEL_HTML.replace(marker, marker + injection) : PANEL_HTML;
}
const tools = [
  {
    name: 'we_doctor', description: '检查 Steam 库、Wallpaper Engine 安装、壁纸数量、渲染服务、终端与桌面集成状态。首次使用先运行。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      const inv = inventory(); const selected = findById(inv, state.readState().selectedId);
      return {
        installDir: inv.installDir, libraries: inv.libraries, workshopRoots: inv.workshopRoots,
        total: inv.total, portableCount: inv.portableCount, counts: inv.counts,
        selected: selected ? { id: selected.id, title: selected.title, type: selected.type } : null,
        codexBackground: codexBackground.status(),
        server: runtime ? { running: true, url: runtime.url, panelUrl: `${runtime.url}/panel`, liveUrl: `${runtime.url}/live`, rotation: runtime.rotation.status() } : { running: false },
        stateFile: state.STATE_FILE,
        shell: { edge: shell.edgeExecutable(), terminalSettings: shell.terminalSettingsPath() },
        support: {
          video: true,
          web: true,
          scene: 'Wallpaper Engine native rendering through the pop-out background',
          codexBackground: 'Wallpaper Engine pop-out behind a translucent Codex window; desktop wallpaper is not changed',
          terminal: Boolean(shell.terminalSettingsPath()),
          desktop: true,
        },
      };
    },
  },
  {
    name: 'we_list', description: '列出本地 Wallpaper Engine 壁纸。可按 scene / video / web / application 过滤，支持标题、ID、标签搜索。',
    inputSchema: {
      type: 'object', properties: {
        type: { type: 'string', enum: ['scene', 'video', 'web', 'application'], description: '壁纸类型' },
        query: { type: 'string', description: '标题、ID 或标签的子串' },
        limit: { type: 'integer', minimum: 1, maximum: 200, description: '返回数量，默认 50' },
      }, additionalProperties: false,
    },
    async handler(args = {}) {
      const inv = inventory(); const { matched, items } = search(inv, args); const base = runtime?.url;
      return { matched, returned: items.length, total: inv.total, items: items.map((item) => describe(item, base)) };
    },
  },
  {
    name: 'we_get', description: '按 ID 获取一张壁纸的完整信息，包括预览、播放、媒体和工程目录。',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    async handler({ id }) {
      const item = findById(inventory(), id);
      return item ? describe(item, runtime?.url) : { error: `wallpaper ${id} not found` };
    },
  },
  {
    name: 'we_select', description: '把一张壁纸设为当前选择。已打开的 /live 播放窗口会在下一次轮询时切换。',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    async handler({ id }) {
      const item = findById(inventory(), id);
      if (!item) return { error: `wallpaper ${id} not found` };
      remember(item);
      return { ok: true, selectedId: item.id, title: item.title, type: item.type };
    },
  },
  {
    name: 'we_play', description: '启动本地渲染服务并打开无边框 Edge 应用窗口播放当前/指定壁纸；open=false 时只启动服务。',
    inputSchema: {
      type: 'object', properties: {
        id: { type: 'string', description: '壁纸 ID；省略则使用当前选择/第一张' },
        open: { type: 'boolean', description: '是否打开窗口，默认 true' },
        width: { type: 'integer', minimum: 320, maximum: 7680, description: '窗口宽，默认 1600' },
        height: { type: 'integer', minimum: 240, maximum: 4320, description: '窗口高，默认 900' },
      }, additionalProperties: false,
    },
    async handler(args = {}) {
      const rt = await ensureServer();
      const item = args.id ? findById(inventory(), args.id) : defaultItem();
      if (!item) return { error: 'wallpaper not found' };
      remember(item);
      const url = `${rt.url}/live`;
      const opened = args.open === false ? null : shell.openPlayer(url, { width: args.width, height: args.height });
      return { ok: true, opened, url, panelUrl: `${rt.url}/panel`, wallpaper: describe(item, rt.url) };
    },
  },
  {
    name: 'we_random', description: '随机选择一张壁纸；可按类型限制。',
    inputSchema: { type: 'object', properties: { type: { type: 'string', enum: ['scene', 'video', 'web', 'application'] } }, additionalProperties: false },
    async handler({ type } = {}) {
      const item = choose('random', { type });
      if (!item) return { error: 'no wallpaper matched this filter' };
      remember(item);
      const rt = await ensureServer();
      return { ok: true, wallpaper: describe(item, rt.url) };
    },
  },
  {
    name: 'we_navigate', description: '切换到上一张、下一张或随机壁纸；已打开的播放窗口会自动跟随。',
    inputSchema: {
      type: 'object', properties: {
        direction: { type: 'string', enum: ['prev', 'next', 'random'] },
        type: { type: 'string', enum: ['scene', 'video', 'web', 'application'] },
        currentId: { type: 'string' },
      }, required: ['direction'], additionalProperties: false,
    },
    async handler({ direction = 'next', type = null, currentId = null } = {}) {
      const item = choose(direction, { type, currentId });
      if (!item) return { error: 'no wallpaper matched this filter' };
      remember(item);
      const rt = await ensureServer();
      return { ok: true, direction, wallpaper: describe(item, rt.url) };
    },
  },
  {
    name: 'we_panel',
    title: 'Wallpaper Engine 面板',
    description: '在 Codex 左侧栏打开 Wallpaper Engine 控制面板。这个工具是全局侧栏入口，不需要打开外部浏览器。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: {
      ui: { resourceUri: PANEL_RESOURCE_URI },
      'openai/outputTemplate': PANEL_RESOURCE_URI,
      'openai/ui': { entrypoints: [{ type: 'global' }, { type: 'thread' }] },
    },
    async handler() {
      const rt = await ensureServer();
      return { ok: true, panelUrl: `${rt.url}/panel`, total: inventory().total, selectedId: defaultItem()?.id || null };
    },
  },
  {
    name: 'we_panel_api',
    title: 'Wallpaper Engine 面板数据',
    description: '供 Codex 内嵌壁纸面板调用：读取壁纸库并执行选择、播放、背景、终端和轮播操作。普通用户无需直接调用。',
    inputSchema: {
      type: 'object', properties: {
        action: { type: 'string', enum: ['inventory', 'preview', 'current', 'state', 'health', 'select', 'navigate', 'random', 'play', 'terminal', 'restore-terminal', 'desktop', 'restore-desktop', 'codex-background', 'restore-codex-background', 'rotation', 'rescan', 'open-panel'] },
        id: { type: 'string' }, type: { type: 'string' }, direction: { type: 'string', enum: ['prev', 'next', 'random'] },
        currentId: { type: 'string' }, opacity: { type: 'number' }, width: { type: 'integer' }, height: { type: 'integer' },
        location: { type: 'string' }, rotationAction: { type: 'string', enum: ['start', 'stop', 'status'] },
        intervalSec: { type: 'integer' }, order: { type: 'string', enum: ['shuffle', 'next'] }, open: { type: 'boolean' },
      }, required: ['action'], additionalProperties: false,
    },
    async handler(args = {}) { return callPanelApi(args.action, args); },
  },
  {
    name: 'we_open_panel', description: '打开本地壁纸控制面板：搜索、筛选、预览、播放、终端背景、桌面壁纸、自动轮播都在这里。',
    inputSchema: {
      type: 'object', properties: {
        open: { type: 'boolean', description: '是否打开浏览器窗口，默认 true' },
        width: { type: 'integer', minimum: 480, maximum: 7680 },
        height: { type: 'integer', minimum: 360, maximum: 4320 },
      }, additionalProperties: false,
    },
    async handler({ open = true, width = 1280, height = 840 } = {}) {
      const rt = await ensureServer();
      const url = `${rt.url}/panel`;
      const opened = open ? shell.openPanel(url, { width, height }) : null;
      return { ok: true, opened, url, total: inventory().total };
    },
  },
  {
    name: 'we_codex_background', description: '把 Wallpaper Engine 壁纸设为 Codex 软件背景：原生壁纸显示在 Codex 窗口后方，窗口变为半透明，且不修改 Windows 桌面壁纸。action=apply|restore|status。',
    inputSchema: {
      type: 'object', properties: {
        action: { type: 'string', enum: ['apply', 'restore', 'status'] },
        id: { type: 'string', description: 'apply 时使用的壁纸 ID；省略则使用当前选择' },
        opacity: { type: 'number', minimum: 0.35, maximum: 1, description: 'Codex 窗口不透明度，默认 0.82' },
        location: { type: 'string', description: 'Wallpaper Engine 显示器位置，默认 MonitorPositionL0T0' },
      }, required: ['action'], additionalProperties: false,
    },
    async handler({ action, id = null, opacity = 0.82, location = 'MonitorPositionL0T0' } = {}) {
      if (action === 'status') return { ok: true, codexBackground: codexBackground.status() };
      if (action === 'restore') return codexBackground.restore({ inventory: inventory() });
      const item = id ? findById(inventory(), id) : defaultItem();
      if (!item) return { error: 'wallpaper not found' };
      remember(item);
      return codexBackground.apply({ inventory: inventory(), item, opacity, location });
    },
  },
  {
    name: 'we_terminal_background', description: '把壁纸预览图设为 Windows Terminal 背景，文字会压在图上；修改前自动保存原设置。',
    inputSchema: {
      type: 'object', properties: {
        id: { type: 'string', description: '壁纸 ID；省略则使用当前选择' },
        opacity: { type: 'number', minimum: 0, maximum: 1, description: '背景不透明度，默认 0.35' },
      }, additionalProperties: false,
    },
    async handler({ id, opacity = 0.35 } = {}) {
      const item = id ? findById(inventory(), id) : defaultItem();
      if (!item) return { error: 'wallpaper not found' };
      if (!item.preview) return { error: 'this wallpaper has no preview image' };
      const result = await shell.setTerminalBackground(item.preview, { opacity });
      return result.ok ? { ...result, wallpaper: describe(item, runtime?.url) } : result;
    },
  },
  {
    name: 'we_restore_terminal', description: '把 Windows Terminal settings.json 恢复为第一次应用壁纸前的原始内容。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() { return shell.restoreTerminalBackground(); },
  },
  {
    name: 'we_desktop_wallpaper', description: '把壁纸预览图设为 Windows 桌面壁纸；会记录原桌面壁纸供还原。',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, additionalProperties: false },
    async handler({ id } = {}) {
      const item = id ? findById(inventory(), id) : defaultItem();
      if (!item) return { error: 'wallpaper not found' };
      if (!item.preview) return { error: 'this wallpaper has no preview image' };
      return shell.setDesktopWallpaper(item.preview);
    },
  },
  {
    name: 'we_restore_desktop', description: '恢复应用壁纸前记录的 Windows 桌面壁纸。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() { return shell.restoreDesktopWallpaper(); },
  },
  {
    name: 'we_rotation', description: '控制自动轮播。start 需要间隔秒数，可限制 scene/video/web；已打开的播放窗口会自动换图。',
    inputSchema: {
      type: 'object', properties: {
        action: { type: 'string', enum: ['start', 'stop', 'status'] },
        intervalSec: { type: 'integer', minimum: 10, maximum: 86400, description: '轮播间隔秒数，默认 300' },
        order: { type: 'string', enum: ['shuffle', 'next'], description: '随机或顺序，默认随机' },
        type: { type: 'string', enum: ['scene', 'video', 'web', 'application'] },
      }, required: ['action'], additionalProperties: false,
    },
    async handler({ action, intervalSec = 300, order = 'shuffle', type = null } = {}) {
      if (action === 'status' && !runtime) return { ok: true, rotation: state.readState().rotation || { enabled: false } };
      const rt = await ensureServer();
      if (action === 'start') return { ok: true, rotation: rt.rotation.start({ intervalSec, order, type }) };
      if (action === 'stop') return { ok: true, rotation: rt.rotation.stop() };
      return { ok: true, rotation: rt.rotation.status() };
    },
  },
  {
    name: 'we_server', description: '启动、停止或检查本地渲染服务。stop 会让已打开的播放窗口失联。',
    inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['start', 'stop', 'status'] } }, required: ['action'], additionalProperties: false },
    async handler({ action }) {
      if (action === 'start') {
        const rt = await ensureServer();
        return { ok: true, url: rt.url, panelUrl: `${rt.url}/panel`, liveUrl: `${rt.url}/live`, total: rt.inventory().total, rotation: rt.rotation.status() };
      }
      if (action === 'stop') {
        if (!runtime) return { ok: true, stopped: false, note: 'server was not running' };
        await runtime.close(); runtime = null;
        return { ok: true, stopped: true };
      }
      return runtime ? { running: true, url: runtime.url, port: runtime.port, panelUrl: `${runtime.url}/panel`, liveUrl: `${runtime.url}/live`, rotation: runtime.rotation.status() } : { running: false };
    },
  },
  {
    name: 'we_rescan', description: '重新扫描 Steam 库与本地 Wallpaper Engine 工程，返回最新数量。',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async handler() {
      cache = scan(); if (runtime) runtime.setInventory(cache);
      return { ok: true, total: cache.total, portableCount: cache.portableCount, counts: cache.counts };
    },
  },
];

const toolMap = new Map(tools.map((tool) => [tool.name, tool]));
function reply(id, result) { if (id != null) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n'); }
function replyError(id, code, message) { if (id != null) process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n'); }

async function handle(message) {
  const { id, method, params } = message;
  if (method === 'initialize') {
    reply(id, {
      protocolVersion: params?.protocolVersion || '2024-11-05',
      capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
      serverInfo: { name: SERVER_NAME, title: 'Wallpaper Engine for Codex', version: SERVER_VERSION },
      instructions: '用 we_doctor 检查环境，we_list/we_get 浏览，we_play/we_open_panel 打开壁纸，we_terminal_background 和 we_desktop_wallpaper 设置系统背景。',
    });
    return;
  }
  if (method === 'notifications/initialized' || method?.startsWith('notifications/')) return;
  if (method === 'ping') { reply(id, {}); return; }
  if (method === 'tools/list') {
    reply(id, {
      tools: tools.map(({ name, title, description, inputSchema, annotations, _meta }) => Object.fromEntries(
        Object.entries({ name, title, description, inputSchema, annotations, _meta }).filter(([, value]) => value !== undefined),
      )),
    });
    return;
  }
  if (method === 'tools/call') {
    const tool = toolMap.get(params?.name);
    if (!tool) { replyError(id, -32602, `unknown tool: ${params?.name}`); return; }
    try {
      const result = await tool.handler(params?.arguments || {});
      reply(id, {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        structuredContent: result && typeof result === 'object' ? result : { value: result },
        isError: Boolean(result && result.error),
      });
    } catch (error) {
      reply(id, { content: [{ type: 'text', text: JSON.stringify({ error: String(error?.message || error) }, null, 2) }], isError: true });
    }
    return;
  }
  if (method === 'resources/list') {
    const rt = await ensureServer();
    reply(id, {
      resources: [{
        uri: PANEL_RESOURCE_URI,
        name: 'Wallpaper Engine 控制面板',
        title: 'Wallpaper Engine 控制面板',
        description: '在 Codex 中浏览、播放和管理本地 Wallpaper Engine 壁纸。',
        mimeType: 'text/html;profile=mcp-app',
        _meta: panelResourceMeta(rt.url),
      }],
    });
    return;
  }
  if (method === 'resources/templates/list') { reply(id, { resourceTemplates: [] }); return; }
  if (method === 'resources/read') {
    if (params?.uri !== PANEL_RESOURCE_URI) { replyError(id, -32602, `unknown resource: ${params?.uri}`); return; }
    const rt = await ensureServer();
    reply(id, {
      contents: [{
        uri: PANEL_RESOURCE_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: panelAppHtml(rt.url, rt.token),
        _meta: panelResourceMeta(rt.url),
      }],
    });
    return;
  }
  if (method === 'prompts/list') { reply(id, { prompts: [] }); return; }
  replyError(id, -32601, `method not supported: ${method}`);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--selftest')) {
    const inv = inventory();
    process.stdout.write(JSON.stringify({ version: SERVER_VERSION, tools: tools.map((tool) => tool.name), total: inv.total, installDir: inv.installDir }, null, 2) + '\n');
    return;
  }
  if (state.readState().codexBackground?.enabled) {
    codexBackground.restore({ inventory: inventory() }).catch(() => {});
  }
  let buffer = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    buffer += chunk; let newline;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline).trim(); buffer = buffer.slice(newline + 1);
      if (!line) continue;
      let message;
      try { message = JSON.parse(line); } catch { continue; }
      pending = pending.then(() => handle(message)).catch((error) => replyError(message?.id, -32603, String(error?.message || error)));
    }
  });
  const shutdown = async () => {
    try { await codexBackground.restore({ inventory: cache || inventory() }); } catch { /* ignore */ }
    if (runtime) { try { await runtime.close(); } catch { /* ignore */ } runtime = null; }
    process.exit(0);
  };
  process.on('SIGINT', shutdown); process.on('SIGTERM', shutdown); process.stdin.on('end', shutdown);
  process.stderr.write(`[we-wallpaper] mcp server ready (pid ${process.pid}, home ${os.homedir()})\n`);
}

main();
