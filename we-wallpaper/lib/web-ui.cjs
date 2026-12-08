'use strict';
/** Self-contained browser UI for the local Wallpaper Engine plugin server. */

const PANEL_HTML = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Wallpaper Engine · Codex</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #080b11;
      --panel: rgba(15, 20, 30, .88);
      --line: rgba(139, 164, 204, .15);
      --line-strong: rgba(104, 158, 255, .38);
      --text: #edf3ff;
      --muted: #8794aa;
      --blue: #5d9cff;
      --green: #62d9a3;
      --danger: #ff7f93;
      --shadow: 0 24px 70px rgba(0, 0, 0, .38);
    }
    * { box-sizing: border-box; }
    html, body { margin: 0; min-height: 100%; }
    body {
      background: radial-gradient(circle at 12% -10%, rgba(51, 123, 255, .19), transparent 34%), radial-gradient(circle at 90% 20%, rgba(45, 203, 222, .10), transparent 30%), linear-gradient(145deg, #070a10 0%, #0a0f19 58%, #080c13 100%);
      color: var(--text);
      font: 14px/1.45 Inter, "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif;
      overflow: auto;
      overscroll-behavior: auto;
    }
    button, input, select { font: inherit; }
    button { color: inherit; }
    .app { display: grid; grid-template-columns: 214px minmax(0, 1fr) 322px; min-height: 100vh; height: auto; align-items: start; }
    .rail { padding: 22px 16px 18px; background: linear-gradient(180deg, rgba(13, 18, 27, .96), rgba(8, 12, 19, .84)); border-right: 1px solid var(--line); display: flex; flex-direction: column; min-width: 0; height: 100vh; position: sticky; top: 0; }
    .brand { display: flex; gap: 11px; align-items: center; margin: 0 4px 22px; }
    .brand-mark { width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; background: linear-gradient(140deg, #2a75ff, #53d9ef); box-shadow: 0 8px 28px rgba(52, 132, 255, .35), inset 0 1px 0 rgba(255,255,255,.35); font-weight: 800; letter-spacing: -.5px; color: #03111e; }
    .brand b { display: block; font-size: 14px; letter-spacing: .2px; }
    .brand small { display: block; color: var(--muted); font-size: 11px; margin-top: 1px; }
    .stat-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 17px; }
    .stat { border: 1px solid var(--line); background: rgba(255,255,255,.025); border-radius: 11px; padding: 10px 11px; }
    .stat b { display: block; font-size: 18px; line-height: 1.1; font-variant-numeric: tabular-nums; }
    .stat small { display: block; margin-top: 4px; color: var(--muted); font-size: 10px; }
    .nav-label { margin: 7px 8px 8px; color: #67758c; font-size: 10px; letter-spacing: .12em; text-transform: uppercase; }
    .nav { display: grid; gap: 4px; }
    .nav button { border: 0; background: transparent; text-align: left; cursor: pointer; padding: 9px 11px; border-radius: 9px; color: #aab6ca; display: flex; justify-content: space-between; align-items: center; }
    .nav button:hover { background: rgba(255,255,255,.045); color: #fff; }
    .nav button.active { background: linear-gradient(90deg, rgba(75,142,255,.22), rgba(71,209,228,.07)); color: #fff; box-shadow: inset 2px 0 0 var(--blue); }
    .nav em { color: #6f7d93; font-size: 10px; font-style: normal; }
    .rail-spacer { flex: 1; min-height: 20px; }
    .rail-card { border: 1px solid var(--line); border-radius: 13px; padding: 12px; background: linear-gradient(150deg, rgba(91,157,255,.09), rgba(255,255,255,.018)); margin-bottom: 12px; }
    .rail-card .eyebrow { color: var(--muted); font-size: 10px; text-transform: uppercase; letter-spacing: .1em; }
    .rail-card b { display: block; margin: 5px 0 10px; font-size: 12px; }
    .switch-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
    .switch { position: relative; width: 38px; height: 22px; flex: 0 0 auto; }
    .switch input { position: absolute; opacity: 0; pointer-events: none; }
    .switch span { position: absolute; inset: 0; border-radius: 99px; background: #273246; cursor: pointer; transition: .2s; }
    .switch span::after { content: ""; position: absolute; width: 16px; height: 16px; left: 3px; top: 3px; border-radius: 50%; background: #9aabc2; transition: .2s; }
    .switch input:checked + span { background: rgba(67, 151, 255, .78); }
    .switch input:checked + span::after { left: 19px; background: white; }
    .server-line { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: 10px; padding: 0 4px; white-space: nowrap; overflow: hidden; }
    .dot { width: 7px; height: 7px; border-radius: 50%; background: var(--green); box-shadow: 0 0 12px rgba(98,217,163,.65); flex: 0 0 auto; }
    .main { min-width: 0; min-height: 100vh; display: flex; flex-direction: column; }
    .topbar { position: sticky; top: 0; z-index: 9; min-height: 72px; padding: 16px 20px; display: flex; align-items: center; gap: 11px; border-bottom: 1px solid var(--line); background: rgba(8, 12, 19, .88); backdrop-filter: blur(18px); }
    .search { flex: 1; min-width: 150px; max-width: 520px; position: relative; }
    .search input { width: 100%; height: 38px; border-radius: 10px; border: 1px solid var(--line); background: rgba(255,255,255,.035); color: var(--text); padding: 0 13px 0 36px; outline: none; }
    .search input:focus { border-color: var(--line-strong); background: rgba(255,255,255,.05); box-shadow: 0 0 0 3px rgba(76,142,255,.10); }
    .search svg { position: absolute; width: 16px; height: 16px; left: 12px; top: 11px; color: #6f7f97; }
    .tool { height: 38px; border: 1px solid var(--line); border-radius: 10px; background: rgba(255,255,255,.035); padding: 0 12px; cursor: pointer; color: #c2cde0; white-space: nowrap; }
    .tool:hover { border-color: var(--line-strong); background: rgba(255,255,255,.06); color: #fff; }
    .tool.icon { width: 38px; padding: 0; display: grid; place-items: center; }
    .tool.primary { border-color: transparent; background: linear-gradient(135deg, #347cff, #45b9dc); color: #04111e; font-weight: 700; }
    .tool.danger { color: var(--danger); }
    .content { flex: 1; min-height: 0; overflow: visible; padding: 18px 20px 60px; scrollbar-color: #33415a transparent; }
    .section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 14px; margin: 2px 2px 12px; }
    .section-head h2 { font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #aab8ce; margin: 0; }
    .section-head span { color: var(--muted); font-size: 11px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(224px, 1fr)); gap: 12px; }
    .card { position: relative; border: 1px solid var(--line); border-radius: 13px; overflow: hidden; background: #10151f; cursor: pointer; outline: none; transition: transform .16s, border-color .16s, box-shadow .16s; }
    .card:hover { transform: translateY(-2px); border-color: rgba(112,161,241,.42); box-shadow: 0 15px 35px rgba(0,0,0,.25); }
    .card:focus-visible { box-shadow: 0 0 0 3px rgba(93,156,255,.22); }
    .card.selected { border-color: var(--blue); box-shadow: 0 0 0 1px var(--blue), 0 14px 38px rgba(15,78,181,.22); }
    .thumb { position: relative; display: block; aspect-ratio: 16/9; overflow: hidden; background: radial-gradient(circle at 25% 15%, #1b304c, #0e141e 68%); }
    .thumb img { width: 100%; height: 100%; display: block; object-fit: cover; opacity: 0; transition: opacity .2s, transform .35s; }
    .thumb img.loaded { opacity: 1; }
    .card:hover .thumb img { transform: scale(1.025); }
    .thumb .fallback { position: absolute; inset: 0; display: grid; place-items: center; color: #586a84; font-size: 11px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; }
    .badge { position: absolute; left: 8px; top: 8px; padding: 3px 7px; border-radius: 6px; background: rgba(7,11,18,.72); border: 1px solid rgba(255,255,255,.12); backdrop-filter: blur(7px); font-size: 9px; letter-spacing: .05em; text-transform: uppercase; }
    .play-dot { position: absolute; right: 9px; bottom: 8px; width: 25px; height: 25px; border-radius: 50%; background: rgba(7,11,18,.7); border: 1px solid rgba(255,255,255,.16); display: grid; place-items: center; backdrop-filter: blur(7px); }
    .play-dot::after { content: ""; width: 0; height: 0; border-top: 4px solid transparent; border-bottom: 4px solid transparent; border-left: 6px solid #fff; margin-left: 2px; }
    .meta { padding: 9px 11px 10px; }
    .meta b { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; font-weight: 600; }
    .meta small { display: flex; justify-content: space-between; gap: 8px; margin-top: 3px; color: #728198; font-size: 9px; }
    .empty { grid-column: 1 / -1; padding: 60px 20px; text-align: center; color: var(--muted); border: 1px dashed var(--line); border-radius: 14px; }
    .inspector { border-left: 1px solid var(--line); background: linear-gradient(180deg, rgba(15,20,30,.9), rgba(9,13,21,.96)); overflow: auto; min-width: 0; padding-bottom: 24px; height: 100vh; position: sticky; top: 0; }
    .preview { aspect-ratio: 16/10; background-color: #0a0f17; background-size: cover; background-position: center; position: relative; }
    .preview::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 42%, rgba(9,13,21,.94)); }
    .preview .preview-label { position: absolute; left: 16px; bottom: 12px; z-index: 1; font-size: 10px; color: #c4d0e4; letter-spacing: .1em; text-transform: uppercase; }
    .inspect-body { padding: 17px 17px 0; }
    .inspect-title { font-size: 16px; line-height: 1.35; font-weight: 650; margin: 0 0 6px; overflow-wrap: anywhere; }
    .inspect-id { color: var(--muted); font: 10px ui-monospace, SFMono-Regular, Consolas, monospace; }
    .tag-list { display: flex; flex-wrap: wrap; gap: 5px; margin: 12px 0; min-height: 20px; }
    .tag { padding: 3px 7px; border-radius: 6px; background: rgba(98,217,163,.07); border: 1px solid rgba(98,217,163,.16); color: #91d7b7; font-size: 9px; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; margin: 14px 0 17px; }
    .actions .wide { grid-column: 1 / -1; height: 42px; }
    .detail { border-top: 1px solid var(--line); padding: 13px 0; }
    .detail h3 { margin: 0 0 10px; font-size: 10px; color: #738198; text-transform: uppercase; letter-spacing: .12em; }
    .kv { display: grid; grid-template-columns: 82px minmax(0, 1fr); gap: 7px; margin: 6px 0; font-size: 10px; }
    .kv span { color: #65748b; }
    .kv b { text-align: right; font-weight: 500; color: #aebace; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .range-line { display: grid; grid-template-columns: 1fr 42px; gap: 9px; align-items: center; margin: 7px 0 10px; }
    input[type=range] { accent-color: var(--blue); width: 100%; }
    .mini-select { width: 100%; height: 32px; border: 1px solid var(--line); border-radius: 8px; background: #111722; color: #b9c5d8; padding: 0 8px; outline: none; }
    .note { border-radius: 9px; border: 1px solid rgba(255,188,88,.16); background: rgba(255,178,67,.055); color: #c7a46d; padding: 9px 10px; font-size: 10px; line-height: 1.5; }
    .toast { position: fixed; left: 50%; bottom: 24px; transform: translate(-50%, 20px); opacity: 0; pointer-events: none; max-width: min(560px, calc(100vw - 32px)); padding: 10px 14px; border-radius: 10px; z-index: 50; background: rgba(12,19,30,.96); border: 1px solid rgba(111,168,255,.35); box-shadow: var(--shadow); color: #dbe7f9; font-size: 12px; transition: .2s; }
    .toast.show { opacity: 1; transform: translate(-50%, 0); }
    .toast.error { border-color: rgba(255,127,147,.42); color: #ffb4c0; }
    @media (max-width: 1120px) { .app { grid-template-columns: 190px minmax(0, 1fr) 292px; } .grid { grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); } }
    @media (max-width: 860px) { body { overflow: auto; } .app { height: auto; min-height: 100vh; grid-template-columns: 1fr; } .rail { display: none; } .topbar { position: sticky; top: 0; z-index: 10; } .inspector { border-left: 0; border-top: 1px solid var(--line); } .preview { max-height: 250px; } }
  </style>
</head>
<body>
<div class="app">
  <aside class="rail">
    <div class="brand"><div class="brand-mark">WE</div><div><b>Wallpaper Engine</b><small>Codex control surface</small></div></div>
    <div class="stat-row"><div class="stat"><b id="statTotal">—</b><small>壁纸总数</small></div><div class="stat"><b id="statPlayable">—</b><small>可直接播放</small></div></div>
    <div class="nav-label">Library</div>
    <div class="nav" id="typeNav">
      <button class="active" data-filter="all">全部 <em id="countAll">0</em></button>
      <button data-filter="video">视频 <em id="countVideo">0</em></button>
      <button data-filter="scene">场景 <em id="countScene">0</em></button>
      <button data-filter="web">网页 <em id="countWeb">0</em></button>
    </div>
    <div class="rail-spacer"></div>
    <div class="rail-card">
      <div class="switch-line"><div><div class="eyebrow">Playback</div><b>自动轮播</b></div><label class="switch"><input id="rotationToggle" type="checkbox"><span></span></label></div>
      <select id="rotationInterval" class="mini-select"><option value="60">每 1 分钟</option><option value="300" selected>每 5 分钟</option><option value="900">每 15 分钟</option><option value="1800">每 30 分钟</option><option value="3600">每 1 小时</option></select>
    </div>
    <button class="tool primary" id="openPlayer" style="height:42px;margin-bottom:10px">打开动态壁纸窗口</button>
    <div class="server-line"><i class="dot"></i><span id="serverLine">本地渲染服务已连接</span></div>
  </aside>
  <main class="main">
    <header class="topbar">
      <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg><input id="search" type="search" placeholder="搜索标题、ID 或标签…" autocomplete="off"></label>
      <button class="tool icon" id="prev" title="上一张">‹</button><button class="tool" id="random">随机</button><button class="tool icon" id="next" title="下一张">›</button><button class="tool icon" id="refresh" title="重新扫描">↻</button>
    </header>
    <section class="content"><div class="section-head"><h2>Wallpapers</h2><span id="resultCount">加载中…</span></div><div class="grid" id="grid"><div class="empty">正在读取 Wallpaper Engine 库…</div></div></section>
  </main>
  <aside class="inspector">
    <div class="preview" id="selectedPreview"><span class="preview-label">Preview</span></div>
    <div class="inspect-body">
      <h2 class="inspect-title" id="selectedTitle">选择一张壁纸</h2><div class="inspect-id" id="selectedId">—</div><div class="tag-list" id="selectedTags"></div>
      <div class="actions">
        <button class="tool primary wide" id="applyCodexBackground">设为 Codex 背景</button>
        <button class="tool" id="playSelected">播放窗口</button><button class="tool" id="openExternal">外部打开</button><button class="tool" id="applyTerminal">终端背景</button>
        <button class="tool" id="restoreCodexBackground">关闭 Codex 背景</button><button class="tool" id="restoreTerminal">还原终端</button>
        <button class="tool" id="applyDesktop">设为 Windows 桌面</button><button class="tool" id="restoreDesktop">还原桌面</button>
      </div>
      <div class="detail"><h3>Codex background</h3><div class="range-line"><input id="codexOpacity" type="range" min="0.55" max="0.98" step="0.01" value="0.82"><span id="codexOpacityValue">82%</span></div><div class="kv"><span>状态</span><b id="codexBackgroundStatus">未启用</b></div></div>
      <div class="detail"><h3>Terminal opacity</h3><div class="range-line"><input id="terminalOpacity" type="range" min="0.05" max="0.9" step="0.05" value="0.35"><span id="opacityValue">35%</span></div></div>
      <div class="detail"><h3>Details</h3><div class="kv"><span>类型</span><b id="detailType">—</b></div><div class="kv"><span>来源</span><b id="detailSource">—</b></div><div class="kv"><span>分级</span><b id="detailRating">—</b></div><div class="kv"><span>文件大小</span><b id="detailSize">—</b></div><div class="kv"><span>播放方式</span><b id="detailMode">—</b></div></div>
      <div class="detail"><h3>Rotation</h3><select id="rotationType" class="mini-select"><option value="">全部类型</option><option value="video">仅视频</option><option value="scene">仅场景</option><option value="web">仅网页</option></select></div>
      <div class="note" id="modeNote">视频壁纸会循环播放；场景壁纸用预览图做缓慢运镜。</div>
    </div>
  </aside>
</div>
<div class="toast" id="toast"></div>
<script>
(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const bridgeRequests = new Map();
  const bridgeAvailable = Boolean(window.parent && window.parent !== window);
  let bridgeRequestId = 1;
  let data = { wallpapers: [], counts: {}, selectedId: null, rotation: {} };
  let filter = 'all';
  let query = '';
  let selectedId = null;
  let toastTimer = 0;
  let inspectorPreviewToken = 0;
  const previewCache = new Map();
  const previewPending = new Map();
  const previewTargets = new WeakMap();
  const previewObserver = bridgeAvailable && typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          previewObserver.unobserve(entry.target);
          const item = previewTargets.get(entry.target);
          if (item) showCardPreview(entry.target, item);
        }
      }, { rootMargin: '320px' })
    : null;

  function escapeText(value) { return String(value == null ? '' : value); }
  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (!value) return '—';
    const units = ['B', 'KB', 'MB', 'GB'];
    const index = Math.min(units.length - 1, Math.floor(Math.log(value) / Math.log(1024)));
    return (value / Math.pow(1024, index)).toFixed(index > 1 ? 1 : 0) + ' ' + units[index];
  }
  function typeName(type) { return ({ video: '视频', scene: '场景', web: '网页', application: '应用' })[type] || type || '未知'; }
  function currentItem() { return data.wallpapers.find((item) => item.id === selectedId) || null; }
  function resolveUrl(url) {
    const base = window.__WE_API_BASE__ || '';
    return base && url && url.charAt(0) === '/' ? base.replace(/\/$/, '') + url : url;
  }
  function toast(message, isError) {
    const element = $('#toast'); element.textContent = String(message || ''); element.classList.toggle('error', Boolean(isError)); element.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => element.classList.remove('show'), 3600);
  }
  function previewFor(item) {
    if (!item?.previewUrl) return Promise.resolve('');
    if (!bridgeAvailable) return Promise.resolve(item.previewUrl);
    const id = String(item.id);
    if (previewCache.has(id)) return Promise.resolve(previewCache.get(id));
    if (!previewPending.has(id)) {
      const request = bridgeCallTool('we_panel_api', { action: 'preview', id })
        .then((result) => {
          if (!result?.dataUrl) throw new Error('preview data missing');
          previewCache.set(id, result.dataUrl);
          return result.dataUrl;
        })
        .catch((error) => { previewCache.delete(id); throw error; })
        .finally(() => previewPending.delete(id));
      previewPending.set(id, request);
    }
    return previewPending.get(id);
  }
  async function showCardPreview(image, item) {
    try {
      const source = await previewFor(item);
      if (!image.isConnected || !source) return;
      image.src = source;
    } catch {
      image.remove();
    }
  }
  function attachCardPreview(image, item) {
    image.addEventListener('load', () => {
      image.classList.add('loaded');
      const fallback = image.parentElement?.querySelector('.fallback');
      if (fallback) fallback.style.display = 'none';
    }, { once: true });
    image.addEventListener('error', () => image.remove(), { once: true });
    image.decoding = 'async';
    if (!bridgeAvailable) {
      image.src = item.previewUrl;
      return;
    }
    previewTargets.set(image, item);
    if (previewObserver) previewObserver.observe(image); else showCardPreview(image, item);
  }
  function bridgeRequest(method, params) {
    if (!bridgeAvailable) return Promise.reject(new Error('MCP App bridge unavailable'));
    const id = bridgeRequestId++;
    window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { bridgeRequests.delete(id); reject(new Error('MCP App bridge timeout')); }, 15000);
      bridgeRequests.set(id, { resolve, reject, timer });
    });
  }
  window.addEventListener('message', (event) => {
    if (event.source !== window.parent) return;
    const message = event.data;
    if (!message || message.jsonrpc !== '2.0') return;
    if (message.id !== undefined && bridgeRequests.has(message.id)) {
      const pending = bridgeRequests.get(message.id); bridgeRequests.delete(message.id); clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(message.error.message || String(message.error))); else pending.resolve(message.result);
    }
  }, { passive: true });
  async function bridgeCallTool(name, args) {
    const response = await bridgeRequest('tools/call', { name, arguments: args || {} });
    const text = response?.content?.find?.((item) => item.type === 'text')?.text;
    const parsed = response?.structuredContent || (text ? JSON.parse(text) : {});
    if (response?.isError || parsed?.error) throw new Error(parsed?.error || 'MCP tool call failed');
    return parsed;
  }
  async function getJson(url) {
    const path = url.split('?')[0];
    if (bridgeAvailable) {
      const action = ({ '/api/inventory': 'inventory', '/api/current': 'current', '/api/state': 'state', '/api/health': 'health' })[path];
      if (action) return bridgeCallTool('we_panel_api', { action });
    }
    url = resolveUrl(url);
    const token = window.__WE_TOKEN__ || '';
    if (token) url += (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token);
    const response = await fetch(url, { cache: 'no-store' });
    const body = await response.json().catch(() => ({}));
    if (!response.ok || body.error) throw new Error(body.error || ('HTTP ' + response.status));
    return body;
  }
  async function post(url, body) {
    const path = url.split('?')[0];
    if (bridgeAvailable) {
      const action = ({ '/api/select': 'select', '/api/navigate': 'navigate', '/api/random': 'random', '/api/play': 'play', '/api/terminal': 'terminal', '/api/restore-terminal': 'restore-terminal', '/api/desktop': 'desktop', '/api/restore-desktop': 'restore-desktop', '/api/codex-background': 'codex-background', '/api/restore-codex-background': 'restore-codex-background', '/api/rotation': 'rotation', '/api/rescan': 'rescan' })[path];
      if (action) {
        const args = action === 'rotation' ? { action, rotationAction: body.action, intervalSec: body.intervalSec, order: body.order, type: body.type } : { action, ...(body || {}) };
        return bridgeCallTool('we_panel_api', args);
      }
    }
    url = resolveUrl(url);
    const token = window.__WE_TOKEN__ || '';
    if (token) url += (url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token);
    const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) throw new Error(payload.error || ('HTTP ' + response.status));
    return payload;
  }
  function visibleItems() {
    const needle = query.trim().toLowerCase();
    return data.wallpapers.filter((item) => {
      if (filter !== 'all' && item.type !== filter) return false;
      if (!needle) return true;
      return item.title.toLowerCase().includes(needle) || item.id.includes(needle) || (item.tags || []).some((tag) => String(tag).toLowerCase().includes(needle));
    });
  }
  function renderGrid() {
    const items = visibleItems();
    $('#resultCount').textContent = items.length + ' 张';
    const grid = $('#grid'); grid.innerHTML = '';
    if (!items.length) { const empty = document.createElement('div'); empty.className = 'empty'; empty.textContent = '没有符合条件的壁纸'; grid.appendChild(empty); return; }
    const fragment = document.createDocumentFragment();
    for (const item of items) {
      const card = document.createElement('article'); card.className = 'card' + (item.id === selectedId ? ' selected' : ''); card.tabIndex = 0; card.dataset.id = item.id;
      const thumb = document.createElement('span'); thumb.className = 'thumb';
      const fallback = document.createElement('span'); fallback.className = 'fallback'; fallback.textContent = 'WE'; thumb.appendChild(fallback);
      if (item.previewUrl) { const image = document.createElement('img'); image.loading = 'lazy'; image.alt = ''; thumb.appendChild(image); attachCardPreview(image, item); }
      const badge = document.createElement('span'); badge.className = 'badge'; badge.textContent = typeName(item.type); thumb.appendChild(badge);
      if (item.playable) { const play = document.createElement('span'); play.className = 'play-dot'; thumb.appendChild(play); }
      const meta = document.createElement('div'); meta.className = 'meta';
      const title = document.createElement('b'); title.textContent = item.title;
      const sub = document.createElement('small'); const source = document.createElement('span'); source.textContent = item.source; const id = document.createElement('span'); id.textContent = '#' + item.id; sub.append(source, id);
      meta.append(title, sub); card.append(thumb, meta);
      card.addEventListener('click', () => select(item.id)); card.addEventListener('dblclick', () => play(item.id));
      card.addEventListener('keydown', (event) => { if (event.key === 'Enter') select(item.id); if (event.key === ' ') { event.preventDefault(); play(item.id); } });
      fragment.appendChild(card);
    }
    grid.appendChild(fragment);
  }
  function renderInspector() {
    const item = currentItem(); const preview = $('#selectedPreview');
    const token = ++inspectorPreviewToken;
    if (!item) { $('#selectedTitle').textContent = '选择一张壁纸'; $('#selectedId').textContent = '—'; preview.style.backgroundImage = ''; return; }
    $('#selectedTitle').textContent = item.title; $('#selectedId').textContent = '#' + item.id;
    preview.style.backgroundImage = 'linear-gradient(135deg,#17243a,#0d121b)';
    if (item.previewUrl) {
      previewFor(item).then((source) => {
        if (source && token === inspectorPreviewToken && selectedId === item.id) preview.style.backgroundImage = 'url("' + source + '")';
      }).catch(() => {});
    }
    const tags = $('#selectedTags'); tags.innerHTML = '';
    for (const tag of item.tags || []) { const element = document.createElement('span'); element.className = 'tag'; element.textContent = escapeText(tag); tags.appendChild(element); }
    $('#detailType').textContent = typeName(item.type); $('#detailSource').textContent = item.source || '—'; $('#detailRating').textContent = item.contentrating || '—'; $('#detailSize').textContent = formatBytes(item.bytes);
    $('#detailMode').textContent = item.playMode === 'video' ? '视频循环' : item.playMode === 'web' ? '网页 iframe' : '预览运镜';
    $('#modeNote').textContent = item.playMode === 'preview' ? '场景缩略图仅用于浏览。点击“设为 Codex 背景”后，scene.pkg 会由 Wallpaper Engine 原生渲染为动态背景。' : item.playMode === 'web' ? '网页壁纸由本地 HTTP 服务托管；设为 Codex 背景时由 Wallpaper Engine 原生渲染。' : '视频壁纸可循环播放；设为 Codex 背景后会显示在 Codex 窗口后方。';
  }
  function renderAll() {
    $('#statTotal').textContent = data.total || 0; $('#statPlayable').textContent = data.portableCount || 0; $('#countAll').textContent = data.total || 0; $('#countVideo').textContent = data.counts.video || 0; $('#countScene').textContent = data.counts.scene || 0; $('#countWeb').textContent = data.counts.web || 0;
    renderGrid(); renderInspector();
    const rotation = data.rotation || {}; $('#rotationToggle').checked = Boolean(rotation.enabled);
    if (rotation.intervalSec) $('#rotationInterval').value = String(rotation.intervalSec);
    if (rotation.type) $('#rotationType').value = rotation.type;
    const codex = data.codexBackground || {};
    $('#codexBackgroundStatus').textContent = codex.enabled ? '已启用 · ' + (codex.title || codex.itemId) : '未启用';
    if (codex.opacity) { $('#codexOpacity').value = String(codex.opacity); $('#codexOpacityValue').textContent = Math.round(Number(codex.opacity) * 100) + '%'; }
    $('#serverLine').textContent = '本地服务 · 127.0.0.1 已连接';
  }
  async function load() {
    data = await getJson('/api/inventory');
    for (const item of data.wallpapers) {
      item.previewUrl = resolveUrl(item.previewUrl);
      item.playUrl = resolveUrl(item.playUrl);
      item.liveUrl = resolveUrl(item.liveUrl);
      item.mediaUrl = resolveUrl(item.mediaUrl);
      item.webUrl = resolveUrl(item.webUrl);
    }
    if (!selectedId || !data.wallpapers.some((item) => item.id === selectedId)) selectedId = data.selectedId;
    if (!selectedId && data.wallpapers.length) selectedId = data.wallpapers[0].id;
    renderAll();
  }
  async function select(id) { selectedId = id; renderGrid(); renderInspector(); try { await post('/api/select', { id }); } catch (error) { toast(error.message, true); } }
  async function play(id) { try { toast('正在打开动态壁纸窗口…'); const result = await post('/api/play', { id: id || selectedId, open: true }); toast(result.opened ? '已打开：' + result.wallpaper.title : '渲染地址：' + result.url); } catch (error) { toast(error.message, true); } }
  async function navigate(direction) { try { const result = await post('/api/navigate', { direction, type: filter === 'all' ? null : filter, currentId: selectedId }); if (result.item) { selectedId = result.item.id; renderGrid(); renderInspector(); } } catch (error) { toast(error.message, true); } }
  async function applyTerminal() { const item = currentItem(); if (!item) return; try { const opacity = Number($('#terminalOpacity').value); const result = await post('/api/terminal', { id: item.id, opacity }); toast(result.hint || '终端背景已写入'); } catch (error) { toast(error.message, true); } }
  async function applyDesktop() { const item = currentItem(); if (!item) return; try { await post('/api/desktop', { id: item.id }); toast('Windows 桌面壁纸已更新，可用“还原桌面”恢复原图'); } catch (error) { toast(error.message, true); } }
  async function applyCodexBackground() { const item = currentItem(); if (!item) return; try { toast('正在设置 Codex 动态背景…'); const result = await post('/api/codex-background', { id: item.id, opacity: Number($('#codexOpacity').value) }); data.codexBackground = { enabled: true, itemId: item.id, title: item.title, opacity: result.opacity }; renderAll(); toast('已设为 Codex 背景：' + item.title); } catch (error) { toast(error.message, true); } }
  async function restoreCodexBackground() { try { await post('/api/restore-codex-background', {}); data.codexBackground = { enabled: false }; renderAll(); toast('Codex 背景已关闭，窗口透明度已恢复，桌面壁纸未改变'); } catch (error) { toast(error.message, true); } }
  async function openExternalPanel() { try { if (bridgeAvailable) await bridgeCallTool('we_open_panel', { open: true }); else window.open(resolveUrl('/panel'), '_blank'); toast('已在独立窗口打开控制面板'); } catch (error) { toast(error.message, true); } }
  async function updateRotation() {
    try {
      const enabled = $('#rotationToggle').checked;
      const result = await post('/api/rotation', { action: enabled ? 'start' : 'stop', intervalSec: Number($('#rotationInterval').value), order: 'shuffle', type: $('#rotationType').value || null });
      data.rotation = result.rotation || {}; toast(enabled ? '自动轮播已开启' : '自动轮播已停止'); renderAll();
    } catch (error) { toast(error.message, true); }
  }
  $('#search').addEventListener('input', (event) => { query = event.target.value; renderGrid(); });
  $('#typeNav').addEventListener('click', (event) => { const button = event.target.closest('button[data-filter]'); if (!button) return; filter = button.dataset.filter; for (const item of $('#typeNav').querySelectorAll('button')) item.classList.toggle('active', item === button); renderGrid(); });
  $('#prev').addEventListener('click', () => navigate('prev')); $('#next').addEventListener('click', () => navigate('next'));
  $('#random').addEventListener('click', async () => { try { const result = await post('/api/random', { type: filter === 'all' ? null : filter }); if (result.item) { selectedId = result.item.id; renderGrid(); renderInspector(); } } catch (error) { toast(error.message, true); } });
  $('#refresh').addEventListener('click', async () => { try { await post('/api/rescan', {}); await load(); toast('壁纸库已重新扫描'); } catch (error) { toast(error.message, true); } });
  $('#openPlayer').addEventListener('click', () => play(selectedId)); $('#playSelected').addEventListener('click', () => play(selectedId));
  $('#openExternal').addEventListener('click', openExternalPanel);
  $('#applyTerminal').addEventListener('click', applyTerminal); $('#applyDesktop').addEventListener('click', applyDesktop);
  $('#applyCodexBackground').addEventListener('click', applyCodexBackground); $('#restoreCodexBackground').addEventListener('click', restoreCodexBackground);
  $('#restoreTerminal').addEventListener('click', async () => { try { const result = await post('/api/restore-terminal', {}); toast(result.ok ? 'Windows Terminal 背景已恢复' : result.error); } catch (error) { toast(error.message, true); } });
  $('#restoreDesktop').addEventListener('click', async () => { try { await post('/api/restore-desktop', {}); toast('Windows 桌面壁纸已恢复'); } catch (error) { toast(error.message, true); } });
  $('#terminalOpacity').addEventListener('input', (event) => { $('#opacityValue').textContent = Math.round(Number(event.target.value) * 100) + '%'; });
  $('#codexOpacity').addEventListener('input', (event) => { $('#codexOpacityValue').textContent = Math.round(Number(event.target.value) * 100) + '%'; });
  $('#rotationToggle').addEventListener('change', updateRotation); $('#rotationInterval').addEventListener('change', () => { if ($('#rotationToggle').checked) updateRotation(); }); $('#rotationType').addEventListener('change', () => { if ($('#rotationToggle').checked) updateRotation(); });
  load().catch((error) => { $('#grid').innerHTML = '<div class="empty">无法读取壁纸库：' + escapeText(error.message) + '</div>'; toast(error.message, true); });
})();
</script>
</body>
</html>`;

const PLAYER_HTML = String.raw`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Wallpaper Engine</title>
  <style>
    html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: #05070b; }
    body { font: 12px/1.45 Inter, "Segoe UI", "Microsoft YaHei UI", system-ui, sans-serif; color: #d8e2f1; }
    #stage, #stage > * { position: fixed; inset: 0; width: 100%; height: 100%; }
    #stage video { object-fit: cover; background: #05070b; }
    #stage iframe { border: 0; background: #05070b; }
    .scene { background-size: cover; background-position: center; animation: kenburns 42s ease-in-out infinite alternate; }
    @keyframes kenburns { from { transform: scale(1.015) translate3d(-.5%, -.5%, 0); } to { transform: scale(1.105) translate3d(1.2%, 1.2%, 0); } }
    .loading { display: grid; place-items: center; background: radial-gradient(circle at 50% 40%, #12233a, #05070b 68%); }
    .hud { position: fixed; left: 18px; right: 18px; bottom: 16px; z-index: 5; display: flex; align-items: center; gap: 10px; padding: 9px 11px; border: 1px solid rgba(255,255,255,.12); border-radius: 12px; background: rgba(7,11,18,.55); backdrop-filter: blur(16px); box-shadow: 0 12px 42px rgba(0,0,0,.25); opacity: .24; transform: translateY(2px); transition: opacity .25s, transform .25s; pointer-events: none; }
    .hud.visible { opacity: 1; transform: translateY(0); pointer-events: auto; }
    .hud .copy { min-width: 0; flex: 1; }
    .hud b { display: block; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 12px; }
    .hud small { display: block; color: #93a2b8; font-size: 9px; margin-top: 1px; }
    .hud button { width: 30px; height: 30px; border-radius: 8px; border: 1px solid rgba(255,255,255,.11); background: rgba(255,255,255,.055); color: #e4edf9; cursor: pointer; display: grid; place-items: center; padding: 0; }
    .hud button:hover { background: rgba(255,255,255,.11); }
  </style>
</head>
<body>
  <div id="stage" class="loading"><span>Loading wallpaper…</span></div>
  <div class="hud" id="hud"><div class="copy"><b id="title">Wallpaper Engine</b><small id="subtitle">Codex live wallpaper</small></div><button id="prev" title="上一张 (←)">‹</button><button id="mute" title="静音/声音 (M)">M</button><button id="pause" title="暂停/继续 (空格)">Ⅱ</button><button id="next" title="下一张 (→)">›</button><button id="full" title="全屏 (F)">⛶</button></div>
  <script>
  (() => {
    'use strict';
    const stage = document.getElementById('stage'); const hud = document.getElementById('hud'); const title = document.getElementById('title'); const subtitle = document.getElementById('subtitle');
    let current = null; let video = null; let hideTimer = 0; let pollTimer = 0;
    function showHud() { hud.classList.add('visible'); clearTimeout(hideTimer); hideTimer = setTimeout(() => hud.classList.remove('visible'), 2600); }
    document.addEventListener('mousemove', showHud); document.addEventListener('mousedown', showHud);
    async function json(url, options) { const response = await fetch(url, options); const body = await response.json().catch(() => ({})); if (!response.ok || body.error) throw new Error(body.error || ('HTTP ' + response.status)); return body; }
    async function post(url, body) { return json(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }); }
    function setInfo(item, note) { title.textContent = item.title; subtitle.textContent = item.type + ' · #' + item.id + (note ? ' · ' + note : ''); }
    function render(item) {
      if (current && current.id === item.id && stage.firstElementChild) return;
      current = item; video = null; stage.innerHTML = ''; stage.className = '';
      if (item.playMode === 'video') {
        video = document.createElement('video'); video.src = item.mediaUrl; video.autoplay = true; video.loop = true; video.muted = true; video.playsInline = true;
        video.addEventListener('error', () => renderScene(item, '视频解码失败，已回退到预览图'));
        video.addEventListener('click', () => { if (video.paused) video.play(); else video.pause(); });
        stage.appendChild(video); setInfo(item, '视频循环 · 按 M 开启声音');
      } else if (item.playMode === 'web') {
        const frame = document.createElement('iframe'); frame.src = item.webUrl; frame.allow = 'autoplay; fullscreen; gamepad; microphone; camera'; stage.appendChild(frame); setInfo(item, '网页壁纸');
      } else { renderScene(item, '场景预览 · 设为 Codex 背景后由 Wallpaper Engine 原生渲染'); }
      showHud();
    }
    function renderScene(item, note) {
      video = null; stage.innerHTML = ''; stage.className = '';
      const layer = document.createElement('div'); layer.className = 'scene'; layer.style.backgroundImage = item.previewUrl ? 'url("' + item.previewUrl + '")' : 'linear-gradient(135deg,#13243c,#06080d)';
      stage.appendChild(layer); setInfo(item, note); showHud();
    }
    async function refresh() {
      try { const item = await json('/api/current', { cache: 'no-store' }); if (item && item.id) render(item); }
      catch (error) { stage.className = 'loading'; stage.textContent = '渲染服务不可用：' + error.message; }
    }
    async function navigate(direction) {
      try { const result = await post('/api/navigate', { direction, currentId: current && current.id }); if (result.item) render(result.item); }
      catch (error) { subtitle.textContent = error.message; }
    }
    document.getElementById('prev').addEventListener('click', () => navigate('prev')); document.getElementById('next').addEventListener('click', () => navigate('next'));
    document.getElementById('mute').addEventListener('click', () => { if (video) video.muted = !video.muted; });
    document.getElementById('pause').addEventListener('click', () => { if (video) { if (video.paused) video.play(); else video.pause(); } });
    document.getElementById('full').addEventListener('click', () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); else document.exitFullscreen().catch(() => {}); });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') navigate('prev'); else if (event.key === 'ArrowRight') navigate('next');
      else if (event.key === 'm' || event.key === 'M') { if (video) video.muted = !video.muted; }
      else if (event.code === 'Space') { event.preventDefault(); if (video) { if (video.paused) video.play(); else video.pause(); } }
      else if (event.key === 'f' || event.key === 'F') document.getElementById('full').click(); else if (event.key === 'h' || event.key === 'H') hud.classList.toggle('visible');
    });
    document.addEventListener('dblclick', () => document.getElementById('full').click());
    refresh(); pollTimer = setInterval(refresh, 1800); window.addEventListener('beforeunload', () => clearInterval(pollTimer));
  })();
  </script>
</body>
</html>`;

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function errorHtml(message) {
  return '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Wallpaper Engine</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#080b11;color:#ffb3c0;font:14px system-ui"><div style="max-width:620px;padding:30px;text-align:center">' + escapeHtml(message) + '</div></body></html>';
}

module.exports = { PANEL_HTML, PLAYER_HTML, errorHtml };
