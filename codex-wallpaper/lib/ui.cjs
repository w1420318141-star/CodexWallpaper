'use strict';
/** Serializable in-page mascot and settings surface. */
function installWallpaperUi(spec) {
  const UI_VERSION = String(spec.uiVersion || 1);
  const ROOT_ID = '__codex_wallpaper_ui_v1';
  const STYLE_ID = '__codex_wallpaper_ui_style_v1';
  if (window.__codexWallpaperUi?.version === UI_VERSION) {
    window.__codexWallpaperUi.update(spec);
    return true;
  }
  window.__codexWallpaperUi?.cleanup?.();
  document.getElementById(ROOT_ID)?.remove();
  document.getElementById(STYLE_ID)?.remove();

  const root = document.createElement('div');
  root.id = ROOT_ID;
  root.innerHTML = `
    <button class="cwui-avatar" type="button" aria-label="打开 Wallpaper Engine 设置" title="Wallpaper Engine">
      <span class="cwui-avatar-ring"></span>
      <img class="cwui-avatar-image" alt="" draggable="false">
      <span class="cwui-avatar-dot"></span>
      <span class="cwui-avatar-tip">Wallpaper Engine</span>
    </button>
    <div class="cwui-overlay" role="dialog" aria-modal="true" aria-label="Wallpaper Engine 设置" aria-hidden="true">
      <div class="cwui-backdrop"></div>
      <section class="cwui-panel">
        <header class="cwui-header">
          <div class="cwui-brand">
            <img class="cwui-brand-image" alt="">
            <div><span class="cwui-eyebrow">CODEX LIVE SURFACE</span><h1>Wallpaper Engine</h1><p>壁纸、外观与播放控制</p></div>
          </div>
          <div class="cwui-header-actions">
            <button class="cwui-button" data-action="refresh" type="button">刷新</button>
            <button class="cwui-button cwui-close" data-action="close" type="button" title="关闭">×</button>
          </div>
        </header>
        <nav class="cwui-tabs">
          <button class="cwui-tab is-active" data-tab="library" type="button">壁纸</button>
          <button class="cwui-tab" data-tab="appearance" type="button">外观</button>
          <button class="cwui-tab" data-tab="playback" type="button">播放</button>
          <button class="cwui-tab" data-tab="about" type="button">关于</button>
        </nav>
        <div class="cwui-content">
          <section class="cwui-view cwui-library-view" data-view="library">
            <aside class="cwui-filter">
              <div class="cwui-caption">LIBRARY</div>
              <button class="cwui-filter-button is-active" data-filter="all" type="button">全部 <span data-count="all">0</span></button>
              <button class="cwui-filter-button" data-filter="video" type="button">视频 <span data-count="video">0</span></button>
              <button class="cwui-filter-button" data-filter="scene" type="button">场景 <span data-count="scene">0</span></button>
              <button class="cwui-filter-button" data-filter="web" type="button">网页 <span data-count="web">0</span></button>
              <div class="cwui-filter-note"><strong data-library-total>0</strong><span>张壁纸可用</span></div>
            </aside>
            <div class="cwui-library">
              <div class="cwui-search-row">
                <label class="cwui-search"><span>⌕</span><input type="search" placeholder="搜索标题、ID 或标签..." autocomplete="off"></label>
                <button class="cwui-button" data-action="random" type="button">随机</button>
              </div>
              <div class="cwui-grid"></div>
              <button class="cwui-load-more" type="button">加载更多</button>
            </div>
            <aside class="cwui-details">
              <div class="cwui-detail-preview"><img class="cwui-detail-image" alt=""><div class="cwui-placeholder">WALLPAPER</div><span class="cwui-detail-type">未选择</span></div>
              <h2 class="cwui-detail-title">选择一张壁纸</h2>
              <p class="cwui-detail-id">从左侧壁纸库开始浏览</p>
              <div class="cwui-tags"></div>
              <button class="cwui-primary cwui-apply" type="button">设为 Codex 背景</button>
              <button class="cwui-button cwui-native" type="button" hidden>用 Wallpaper Engine 播放</button>
              <dl class="cwui-meta">
                <div><dt>类型</dt><dd data-meta="type">—</dd></div>
                <div><dt>播放</dt><dd data-meta="play">—</dd></div>
                <div><dt>大小</dt><dd data-meta="size">—</dd></div>
                <div><dt>来源</dt><dd>Wallpaper Engine</dd></div>
              </dl>
            </aside>
          </section>
          <section class="cwui-view cwui-appearance" data-view="appearance" hidden>
            <div class="cwui-art-card">
              <img class="cwui-art-image" alt=""><div class="cwui-art-shade"></div>
              <div class="cwui-art-actions">
                <label class="cwui-button cwui-art-upload">更换图案<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" data-art-file hidden></label>
                <button class="cwui-button" data-action="reset-art" type="button">恢复默认</button>
              </div>
              <div class="cwui-art-copy"><span>GLASS SURFACE</span><strong>让 Codex 与壁纸融在一起</strong><p>透明度越低，壁纸越明显；过低会影响文字可读性。</p></div>
            </div>
            <div class="cwui-settings-card">
              <div class="cwui-heading"><div><span class="cwui-eyebrow">APPEARANCE</span><h2>外观</h2></div><button class="cwui-button" data-action="reset-style" type="button">恢复默认</button></div>
              <label class="cwui-field"><span>主题</span><select data-setting="theme"><option value="dark">深色</option><option value="light">浅色</option><option value="current">跟随 Codex</option></select></label>
              <label class="cwui-field"><span>字体颜色</span><div class="cwui-color-row"><input type="color" data-setting="fontColor" value="#1a1c1f"><output data-output="fontColor">#1a1c1f</output></div></label>
              <label class="cwui-range"><span>内容区透明度 <output data-output="panelOpacity">22%</output></span><input type="range" min="5" max="95" step="1" data-setting="panelOpacity"></label>
              <label class="cwui-range"><span>侧栏透明度 <output data-output="sidebarOpacity">34%</output></span><input type="range" min="8" max="95" step="1" data-setting="sidebarOpacity"></label>
              <label class="cwui-range"><span>输入框透明度 <output data-output="composerOpacity">46%</output></span><input type="range" min="15" max="98" step="1" data-setting="composerOpacity"></label>
              <label class="cwui-range"><span>背景清晰度 <output data-output="wallpaperClarity">100%</output></span><input type="range" min="0" max="100" step="1" data-setting="wallpaperClarity"></label>
              <label class="cwui-range"><span>玻璃模糊 <output data-output="blurPx">0px</output></span><input type="range" min="0" max="40" step="1" data-setting="blurPx"></label>
            </div>
          </section>
          <section class="cwui-view cwui-playback" data-view="playback" hidden>
            <div class="cwui-now-playing">
              <div class="cwui-now-art"><img class="cwui-now-image" alt=""><div class="cwui-placeholder">NOW PLAYING</div></div>
              <div><span class="cwui-eyebrow">NOW PLAYING</span><h2 data-current-title>背景未启用</h2><p data-current-subtitle>选择一张壁纸并设为 Codex 背景</p></div>
              <div class="cwui-now-actions"><button class="cwui-button" data-action="native-stop" type="button">停止原生播放</button><button class="cwui-button" data-action="toggle-play" type="button">暂停播放</button><button class="cwui-primary" data-action="toggle-background" type="button">关闭背景</button></div>
            </div>
            <div class="cwui-playback-grid">
              <div class="cwui-settings-card">
                <div class="cwui-heading"><div><span class="cwui-eyebrow">ROTATION</span><h2>自动轮播</h2></div></div>
                <label class="cwui-switch-row"><span><strong>启用轮播</strong><small>每隔一段时间自动切换壁纸</small></span><input type="checkbox" data-playback-setting="rotationEnabled"></label>
                <label class="cwui-field"><span>切换间隔</span><select data-playback-setting="rotationIntervalSec"><option value="30">30 秒</option><option value="60">1 分钟</option><option value="300">5 分钟</option><option value="600">10 分钟</option><option value="1800">30 分钟</option></select></label>
                <label class="cwui-field"><span>切换顺序</span><select data-playback-setting="rotationOrder"><option value="sequence">按顺序</option><option value="shuffle">随机</option></select></label>
              </div>
              <div class="cwui-settings-card">
                <div class="cwui-heading"><div><span class="cwui-eyebrow">CONTROL</span><h2>控制</h2></div></div>
                <p class="cwui-help">壁纸在当前 Codex 渲染层中显示，不会修改 Windows 桌面壁纸。</p>
                <button class="cwui-button cwui-full" data-action="refresh" type="button">重新扫描壁纸库</button>
                <button class="cwui-danger cwui-full" data-action="toggle-background" type="button">关闭 Codex 背景</button>
              </div>
            </div>
          </section>
          <section class="cwui-view cwui-about" data-view="about" hidden>
            <div class="cwui-about-wrap">
              <div class="cwui-about-card">
                <div class="cwui-about-brand">
                  <img class="cwui-about-logo" alt="">
                  <div><span class="cwui-eyebrow">CODEX LIVE SURFACE</span><h2>Codex Wallpaper</h2><p>Codex 内动态壁纸、悬浮角色与外观控制</p></div>
                </div>
                <div class="cwui-version-line">
                  <strong>版本 <span data-about-version>—</span></strong>
                  <span data-about-build></span>
                  <button class="cwui-button" data-action="check-update" type="button">检查更新</button>
                  <label class="cwui-about-auto"><input type="checkbox" data-about-setting="autoCheckUpdates"><span>自动检查更新</span></label>
                </div>
                <p class="cwui-about-status" data-about-status>点击“检查更新”查看版本状态</p>
                <div class="cwui-about-actions">
                  <button class="cwui-button" data-action="open-data-dir" type="button">打开本地数据目录</button>
                  <button class="cwui-button" data-action="diagnostics" type="button">复制诊断信息</button>
                </div>
              </div>
              <div class="cwui-about-card cwui-support-card">
                <div class="cwui-support-head">
                  <div><span class="cwui-eyebrow">SUPPORT</span><h2>请作者喝杯咖啡</h2><p>如果这个项目让 Codex 更好用，欢迎支持它继续维护。</p></div>
                  <img class="cwui-support-mascot" alt="">
                </div>
                <button class="cwui-primary cwui-full" data-action="toggle-support" type="button">请喝咖啡 · 支持作者</button>
                <div class="cwui-support-qrs" hidden>
                  <figure><img class="cwui-qr-wechat" alt="微信支付二维码"><figcaption>微信支付</figcaption></figure>
                  <figure><img class="cwui-qr-alipay" alt="支付宝二维码"><figcaption>支付宝</figcaption></figure>
                  <button class="cwui-button cwui-support-back" data-action="hide-support" type="button">返回</button>
                </div>
                <p class="cwui-support-note">完全自愿 · 感谢每一份支持 · 不影响功能使用</p>
              </div>
            </div>
          </section>
        </div>
        <footer class="cwui-footer">
          <div class="cwui-status"><span class="cwui-status-dot"></span><span data-status-text>正在连接壁纸服务...</span></div>
          <div class="cwui-footer-actions"><button class="cwui-button" data-action="toggle-background" type="button">关闭背景</button><button class="cwui-button" data-action="close" type="button">收起</button></div>
        </footer>
      </section>
    </div>
    <div class="cwui-toast" role="status"></div>
  `;  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${ROOT_ID}, #${ROOT_ID} * { box-sizing: border-box; }
    #${ROOT_ID} { position: fixed; inset: 0; z-index: 2147483000; pointer-events: none; color: #eef6ff; font-family: "Segoe UI Variable","Microsoft YaHei UI","Microsoft YaHei",system-ui,sans-serif; -webkit-font-smoothing: antialiased; }
    #${ROOT_ID} button, #${ROOT_ID} input, #${ROOT_ID} select { font: inherit; }
    #${ROOT_ID} button { cursor: pointer; }
    .cwui-avatar { position:absolute; top:14px; right:126px; width:66px; height:66px; padding:3px; pointer-events:auto; border:1px solid rgba(205,236,255,.54); border-radius:50%; background:linear-gradient(145deg,rgba(226,247,255,.9),rgba(142,187,255,.24)); box-shadow:0 10px 32px rgba(5,12,34,.42),0 0 0 5px rgba(132,216,255,.07); transition:transform .2s,box-shadow .2s; animation:cwui-bob 4.8s ease-in-out infinite; touch-action:none; user-select:none; }
    .cwui-avatar:hover { transform:translateY(-3px) scale(1.06); box-shadow:0 14px 38px rgba(5,12,34,.5),0 0 0 7px rgba(132,216,255,.12); }
    .cwui-avatar-image,.cwui-brand-image,.cwui-art-image { display:block; object-fit:cover; }
    .cwui-avatar-image { width:100%; height:100%; border-radius:50%; }
    .cwui-avatar-ring { position:absolute; inset:-5px; border:1px solid rgba(147,222,255,.32); border-radius:50%; }
    .cwui-avatar-dot { position:absolute; right:2px; bottom:4px; width:13px; height:13px; border:2px solid #0b1324; border-radius:50%; background:#72e5b2; box-shadow:0 0 10px rgba(114,229,178,.9); }
    .cwui-avatar-tip { position:absolute; right:0; top:calc(100% + 8px); white-space:nowrap; padding:6px 9px; border:1px solid rgba(255,255,255,.12); border-radius:8px; background:rgba(8,13,25,.9); color:#dbeaff; font-size:11px; opacity:0; transform:translateY(-3px); transition:.18s; pointer-events:none; }
    .cwui-avatar:hover .cwui-avatar-tip { opacity:1; transform:none; }
    @keyframes cwui-bob { 0%,100% { margin-top:0; } 50% { margin-top:-3px; } }
    .cwui-overlay { position:absolute; inset:0; display:none; pointer-events:auto; }
    .cwui-overlay.is-open { display:block; }
    .cwui-backdrop { position:absolute; inset:0; background:radial-gradient(circle at 78% 18%,rgba(59,125,255,.18),transparent 35%),rgba(3,7,16,.64); backdrop-filter:blur(18px) saturate(1.18); }
    .cwui-panel { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); width:min(1240px,calc(100vw - 40px)); height:min(820px,calc(100vh - 40px)); display:flex; flex-direction:column; overflow:hidden; border:1px solid rgba(173,214,255,.16); border-radius:26px; background:linear-gradient(135deg,rgba(10,16,31,.97),rgba(18,27,49,.91) 54%,rgba(19,17,37,.95)); box-shadow:0 32px 100px rgba(0,0,0,.58),inset 0 1px rgba(255,255,255,.06); }
    .cwui-header { display:flex; align-items:center; justify-content:space-between; gap:18px; padding:19px 22px 13px; border-bottom:1px solid rgba(255,255,255,.07); }
    .cwui-brand { display:flex; align-items:center; gap:14px; min-width:0; }
    .cwui-brand-image { width:56px; height:56px; border-radius:18px; border:1px solid rgba(192,227,255,.3); box-shadow:0 10px 28px rgba(28,77,160,.35); }
    .cwui-eyebrow,.cwui-caption { display:block; color:#84cfff; font-size:9px; font-weight:800; letter-spacing:.2em; text-transform:uppercase; }
    .cwui-brand h1 { margin:3px 0 2px; font-size:23px; line-height:1.1; letter-spacing:-.02em; }
    .cwui-brand p { margin:0; color:#94a5be; font-size:12px; }
    .cwui-header-actions,.cwui-footer-actions,.cwui-now-actions { display:flex; align-items:center; gap:8px; }
    .cwui-button,.cwui-primary,.cwui-danger,.cwui-load-more { border:1px solid rgba(166,198,240,.2); border-radius:11px; padding:9px 13px; color:#dceaff; background:rgba(255,255,255,.055); transition:.18s; }
    .cwui-button:hover,.cwui-load-more:hover { background:rgba(255,255,255,.11); border-color:rgba(166,198,240,.34); }
    .cwui-close { width:38px; height:38px; padding:0; font-size:22px; line-height:1; }
    .cwui-primary { color:#071323; border-color:rgba(138,217,255,.65); background:linear-gradient(135deg,#8ee2ff,#80b5ff); font-weight:700; }
    .cwui-primary:hover { filter:brightness(1.08); transform:translateY(-1px); }
    .cwui-danger { color:#ffd7db; border-color:rgba(255,114,128,.24); background:rgba(210,53,79,.13); }
    .cwui-danger:hover { background:rgba(210,53,79,.22); }
    .cwui-tabs { display:flex; gap:4px; padding:10px 20px 0; }
    .cwui-tab { position:relative; border:0; padding:10px 16px 12px; color:#8fa5c4; background:transparent; font-size:13px; font-weight:600; }
    .cwui-tab::after { content:""; position:absolute; left:15px; right:15px; bottom:0; height:2px; border-radius:2px; background:transparent; }
    .cwui-tab:hover { color:#e9f5ff; }
    .cwui-tab.is-active { color:#e9f7ff; }
    .cwui-tab.is-active::after { background:linear-gradient(90deg,#78dfff,#a987ff); box-shadow:0 0 12px rgba(120,223,255,.5); }
    .cwui-content { flex:1; min-height:0; display:flex; padding:16px 20px 14px; }
    .cwui-view { width:100%; height:100%; min-height:0; }
    .cwui-library-view { display:grid; grid-template-columns:150px minmax(0,1fr) 268px; gap:16px; }
    .cwui-filter { padding:6px 2px; }
    .cwui-caption { margin:4px 8px 10px; }
    .cwui-filter-button { width:100%; display:flex; align-items:center; justify-content:space-between; border:0; border-radius:10px; padding:10px 11px; color:#9eb0c8; background:transparent; font-size:12px; text-align:left; }
    .cwui-filter-button span { color:#71849e; font-size:11px; }
    .cwui-filter-button:hover { background:rgba(255,255,255,.055); color:#e8f4ff; }
    .cwui-filter-button.is-active { color:#e9f8ff; background:linear-gradient(90deg,rgba(91,181,255,.2),rgba(154,116,255,.12)); box-shadow:inset 2px 0 #7adfff; }
    .cwui-filter-note { margin:22px 8px 0; padding-top:16px; border-top:1px solid rgba(255,255,255,.08); color:#71849e; font-size:11px; }
    .cwui-filter-note strong { display:block; color:#d8edff; font-size:22px; line-height:1.1; }
    .cwui-library { min-width:0; display:flex; flex-direction:column; gap:12px; min-height:0; }
    .cwui-search-row { display:flex; gap:8px; }
    .cwui-search { flex:1; display:flex; align-items:center; gap:8px; padding:0 12px; border:1px solid rgba(159,193,232,.17); border-radius:11px; background:rgba(255,255,255,.045); }
    .cwui-search span { color:#83a6ca; font-size:17px; }
    .cwui-search input { width:100%; height:38px; border:0; outline:0; color:#eaf6ff; background:transparent; font-size:12px; }
    .cwui-search input::placeholder { color:#6f829a; }
    .cwui-grid { flex:1; min-height:0; overflow-y:auto!important; overflow-x:hidden!important; display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); grid-auto-rows:max-content; align-content:start; align-items:start; gap:11px; padding:2px 8px 16px 2px; overscroll-behavior:contain; scrollbar-gutter:stable; scrollbar-width:thin; scrollbar-color:rgba(127,205,255,.45) rgba(255,255,255,.04); }
    .cwui-grid::-webkit-scrollbar { width:9px; }
    .cwui-grid::-webkit-scrollbar-track { background:rgba(255,255,255,.035); border-radius:8px; }
    .cwui-grid::-webkit-scrollbar-thumb { border:2px solid transparent; border-radius:8px; background:rgba(127,205,255,.45); background-clip:padding-box; }
    .cwui-grid::-webkit-scrollbar-thumb:hover { background:rgba(151,224,255,.7); background-clip:padding-box; }
    .cwui-card { min-width:0; min-height:0; align-self:start; padding:0; overflow:hidden; border:1px solid rgba(255,255,255,.07); border-radius:12px; background:rgba(255,255,255,.035); color:#e8f4ff; text-align:left; transition:.18s; }
    .cwui-card:hover { transform:translateY(-2px); border-color:rgba(131,215,255,.45); box-shadow:0 10px 24px rgba(0,0,0,.25); }
    .cwui-card.is-selected { border-color:#82dfff; box-shadow:0 0 0 1px rgba(130,223,255,.55),0 10px 24px rgba(0,0,0,.28); }
    .cwui-card-art { position:relative; aspect-ratio:16/9; overflow:hidden; background:linear-gradient(135deg,#2c496f,#33294e); background-position:center; background-size:cover; }
    .cwui-card-art::after { content:""; position:absolute; inset:50% 0 0; background:linear-gradient(transparent,rgba(0,0,0,.62)); }
    .cwui-card-type,.cwui-detail-type { position:absolute; z-index:1; padding:3px 6px; border-radius:5px; background:rgba(4,10,21,.68); color:#aeeaff; font-size:9px; font-weight:700; backdrop-filter:blur(7px); }
    .cwui-card-type { left:7px; top:7px; }
    .cwui-card-current { position:absolute; right:7px; top:7px; z-index:1; width:8px; height:8px; border:1px solid rgba(255,255,255,.7); border-radius:50%; background:#75e7b5; box-shadow:0 0 8px #75e7b5; }
    .cwui-card-info { padding:8px 9px 9px; }
    .cwui-card-title { display:block; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; font-size:11px; line-height:1.35; }
    .cwui-card-meta { display:block; margin-top:3px; color:#7e92ad; font-size:9px; }
    .cwui-load-more { margin:2px auto 0; padding:8px 18px; color:#a7c6e7; font-size:11px; }
    .cwui-details { min-width:0; padding:1px 2px; overflow:auto; scrollbar-width:thin; scrollbar-color:rgba(127,205,255,.3) transparent; }
    .cwui-detail-preview { position:relative; aspect-ratio:16/10; overflow:hidden; border:1px solid rgba(255,255,255,.1); border-radius:15px; background:linear-gradient(135deg,#1f3557,#30254a); }
    .cwui-detail-image { display:none; width:100%; height:100%; object-fit:cover; }
    .cwui-placeholder { position:absolute; inset:0; display:grid; place-items:center; color:rgba(214,236,255,.45); font-size:10px; letter-spacing:.18em; }
    .cwui-detail-type { left:10px; top:10px; }
    .cwui-detail-title { margin:14px 0 4px; font-size:15px; line-height:1.35; }
    .cwui-detail-id { margin:0; color:#78a0c5; font-size:10px; }
    .cwui-tags { display:flex; flex-wrap:wrap; gap:5px; min-height:20px; margin:12px 0 14px; }
    .cwui-tag { padding:3px 6px; border:1px solid rgba(157,195,233,.14); border-radius:5px; color:#99b4cf; font-size:9px; }
    .cwui-apply { width:100%; padding:11px 12px; }
    .cwui-native { width:100%; margin-top:8px; }
    .cwui-native[hidden] { display:none; }
    .cwui-meta { margin:16px 0 0; padding-top:13px; border-top:1px solid rgba(255,255,255,.08); }
    .cwui-meta div { display:flex; justify-content:space-between; gap:12px; margin:8px 0; font-size:10px; }
    .cwui-meta dt { color:#71849c; } .cwui-meta dd { margin:0; color:#c1d8ed; text-align:right; }
    .cwui-appearance { display:grid; grid-template-columns:minmax(0,1fr) 430px; gap:18px; }
    .cwui-art-card { position:relative; overflow:hidden; border:1px solid rgba(255,255,255,.1); border-radius:22px; min-height:0; }
    .cwui-art-actions { position:absolute; top:16px; right:16px; z-index:3; display:flex; gap:8px; }
    .cwui-art-actions .cwui-button { background:rgba(7,12,24,.72); backdrop-filter:blur(10px); }
    .cwui-art-upload { display:inline-flex; align-items:center; justify-content:center; }
    .cwui-art-image { width:100%; height:100%; filter:saturate(.9) brightness(.72); transform:scale(1.02); }
    .cwui-art-shade { position:absolute; inset:0; background:linear-gradient(180deg,transparent 30%,rgba(5,10,21,.88)); }
    .cwui-art-copy { position:absolute; left:28px; right:28px; bottom:28px; }
    .cwui-art-copy span { color:#8ce6ff; font-size:9px; font-weight:800; letter-spacing:.2em; }
    .cwui-art-copy strong { display:block; max-width:520px; margin:8px 0; font-size:30px; line-height:1.12; letter-spacing:-.03em; }
    .cwui-art-copy p { max-width:470px; margin:0; color:#a9bfd8; font-size:12px; line-height:1.7; }
    .cwui-settings-card { padding:20px; border:1px solid rgba(255,255,255,.09); border-radius:20px; background:rgba(255,255,255,.045); overflow:auto; }
    .cwui-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:12px; margin-bottom:18px; }
    .cwui-heading h2 { margin:4px 0 0; font-size:20px; }
    .cwui-field,.cwui-range { display:flex; flex-direction:column; gap:9px; margin:16px 0; color:#b7cce3; font-size:12px; }
    .cwui-field select { width:100%; height:38px; padding:0 11px; border:1px solid rgba(159,193,232,.18); border-radius:10px; outline:0; color:#e9f5ff; background:rgba(7,12,24,.55); }
    .cwui-color-row { display:flex; align-items:center; gap:10px; }
    .cwui-color-row input[type="color"] { width:52px; height:38px; padding:3px; border:1px solid rgba(159,193,232,.18); border-radius:10px; background:rgba(7,12,24,.55); cursor:pointer; }
    .cwui-color-row output { color:#87dfff; font-variant-numeric:tabular-nums; }
    .cwui-range span { display:flex; align-items:center; justify-content:space-between; gap:12px; }
    .cwui-range output { color:#87dfff; font-variant-numeric:tabular-nums; }
    .cwui-range input { width:100%; accent-color:#8ee2ff; }
    .cwui-playback { display:flex; flex-direction:column; gap:18px; overflow:auto; }
    .cwui-now-playing { display:grid; grid-template-columns:180px minmax(0,1fr) auto; align-items:center; gap:20px; padding:18px; border:1px solid rgba(255,255,255,.09); border-radius:20px; background:linear-gradient(115deg,rgba(62,126,211,.16),rgba(255,255,255,.035)); }
    .cwui-now-art { position:relative; aspect-ratio:16/10; overflow:hidden; border-radius:13px; background:linear-gradient(135deg,#263d61,#3a2d5d); }
    .cwui-now-art img { display:none; width:100%; height:100%; object-fit:cover; }
    .cwui-now-playing h2 { margin:5px 0; font-size:22px; } .cwui-now-playing p { margin:0; color:#91a7c0; font-size:12px; }
    .cwui-playback-grid { display:grid; grid-template-columns:1fr 1fr; gap:18px; }
    .cwui-switch-row { display:flex; align-items:center; justify-content:space-between; gap:16px; margin:18px 0; padding:14px; border-radius:13px; background:rgba(255,255,255,.04); color:#d7e9fa; font-size:12px; }
    .cwui-switch-row strong,.cwui-switch-row small { display:block; } .cwui-switch-row small { margin-top:4px; color:#8197b0; font-size:10px; }
    .cwui-switch-row input { appearance:none!important; -webkit-appearance:none!important; position:relative!important; display:inline-block!important; flex:0 0 auto; width:44px!important; height:24px!important; margin:0!important; padding:0!important; border:1px solid rgba(157,213,255,.34)!important; border-radius:999px!important; background:rgba(255,255,255,.15)!important; opacity:1!important; box-shadow:none!important; cursor:pointer; transition:.18s; }
    .cwui-switch-row input::before { content:""; position:absolute; left:2px; top:2px; width:18px; height:18px; border-radius:50%; background:#f4fbff; box-shadow:0 2px 7px rgba(0,0,0,.35); transition:.18s; }
    .cwui-switch-row input:checked { border-color:rgba(111,227,255,.7)!important; background:#79dfff!important; }
    .cwui-switch-row input:checked::before { transform:translateX(20px); background:#071626; }
    .cwui-help { color:#8fa6c0; font-size:12px; line-height:1.7; } .cwui-full { display:block; width:100%; margin-top:12px; }
    .cwui-about { overflow:auto; }
    .cwui-about-wrap { width:min(860px,100%); margin:auto; display:flex; flex-direction:column; gap:18px; padding-bottom:12px; }
    .cwui-about-card { padding:22px; border:1px solid rgba(255,255,255,.09); border-radius:20px; background:linear-gradient(145deg,rgba(255,255,255,.07),rgba(255,255,255,.025)); }
    .cwui-about-brand { display:flex; align-items:center; gap:16px; }
    .cwui-about-logo { width:68px; height:68px; border-radius:18px; object-fit:cover; border:1px solid rgba(157,220,255,.24); }
    .cwui-about-brand h2 { margin:4px 0; font-size:24px; }
    .cwui-about-brand p,.cwui-support-head p { margin:0; color:#91a7c0; font-size:12px; line-height:1.65; }
    .cwui-version-line { display:flex; align-items:center; flex-wrap:wrap; gap:12px; margin-top:20px; color:#c5d8ea; font-size:12px; }
    .cwui-version-line strong { color:#eaf7ff; }
    .cwui-about-auto { display:inline-flex; align-items:center; gap:7px; color:#91a7c0; }
    .cwui-about-auto input { accent-color:#8ee2ff; }
    .cwui-about-status { min-height:20px; margin:14px 0 4px; color:#8fa6c0; font-size:12px; }
    .cwui-about-actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:14px; }
    .cwui-support-card { background:linear-gradient(135deg,rgba(126,98,208,.26),rgba(54,116,192,.12)); }
    .cwui-support-head { display:flex; align-items:center; justify-content:space-between; gap:20px; }
    .cwui-support-head h2 { margin:5px 0 7px; font-size:24px; }
    .cwui-support-mascot { width:150px; height:120px; object-fit:contain; filter:drop-shadow(0 12px 24px rgba(0,0,0,.28)); }
    .cwui-support-qrs { display:grid; grid-template-columns:1fr 1fr; gap:18px; margin-top:18px; }
    .cwui-support-qrs[hidden] { display:none; }
    .cwui-support-qrs figure { margin:0; padding:14px; border-radius:16px; background:rgba(255,255,255,.94); color:#1a1c1f; text-align:center; }
    .cwui-support-qrs img { width:100%; max-width:220px; aspect-ratio:1; object-fit:contain; display:block; margin:auto; }
    .cwui-support-qrs figcaption { margin-top:8px; font-size:12px; color:#4e5b6d; }
    .cwui-support-back { grid-column:1/-1; justify-self:center; }
    .cwui-support-note { margin:14px 0 0; color:#8396ac; font-size:11px; }
    .cwui-footer { display:flex; align-items:center; justify-content:space-between; gap:16px; padding:12px 20px 14px; border-top:1px solid rgba(255,255,255,.07); }
    .cwui-status { display:flex; align-items:center; gap:8px; color:#8fa4bd; font-size:10px; }
    .cwui-status-dot { width:7px; height:7px; border-radius:50%; background:#75e7b5; box-shadow:0 0 9px rgba(117,231,181,.8); }
    .cwui-status-dot.is-off { background:#ff8c9a; box-shadow:0 0 9px rgba(255,140,154,.65); }
    .cwui-footer .cwui-button { padding:7px 12px; font-size:10px; }
    .cwui-toast { position:absolute; left:50%; bottom:28px; max-width:min(520px,calc(100vw - 40px)); transform:translate(-50%,12px); padding:10px 15px; border:1px solid rgba(157,220,255,.25); border-radius:12px; background:rgba(7,13,26,.94); color:#e8f7ff; font-size:12px; opacity:0; pointer-events:none; transition:.24s; }
    .cwui-toast.is-visible { opacity:1; transform:translate(-50%,0); }
    .cwui-empty { grid-column:1/-1; padding:50px 20px; color:#8095ae; text-align:center; font-size:12px; }
    @media (max-width:1000px) { .cwui-library-view { grid-template-columns:122px minmax(0,1fr); } .cwui-details{display:none} .cwui-grid{grid-template-columns:repeat(3,minmax(0,1fr))} .cwui-appearance{grid-template-columns:1fr} .cwui-art-card{display:none} }
    @media (max-width:720px) { .cwui-avatar{top:10px;right:78px;width:56px;height:56px} .cwui-panel{width:calc(100vw - 20px);height:calc(100vh - 20px);border-radius:18px} .cwui-filter{display:none} .cwui-library-view{grid-template-columns:1fr} .cwui-playback-grid{grid-template-columns:1fr} .cwui-now-playing{grid-template-columns:100px minmax(0,1fr)} .cwui-now-actions{grid-column:1/-1} .cwui-grid{grid-template-columns:repeat(2,minmax(0,1fr))} }
  `;
  document.head.appendChild(style);
  document.body.appendChild(root);  const state = {
    version: UI_VERSION,
    catalog: [], counts: { scene: 0, video: 0, web: 0, application: 0 },
    total: 0, portableCount: 0, currentId: spec.currentId || null,
    currentTitle: spec.currentTitle || '', currentKind: spec.currentKind || '',
    selectedId: spec.currentId || null, filter: 'all', query: '', limit: 16,
    thumbs: Object.create(null), pendingThumbs: new Set(), failedThumbs: new Set(),
    anim: Object.create(null), pendingAnim: new Set(), failedAnim: new Set(), nativeId: null,
    enabled: spec.enabled !== false, paused: false, tab: 'library',
    rotationEnabled: Boolean(spec.rotationEnabled),
    rotationIntervalSec: Number(spec.rotationIntervalSec || 300),
    rotationOrder: spec.rotationOrder || 'sequence',
  };
  const avatar = root.querySelector('.cwui-avatar');
  const avatarImage = root.querySelector('.cwui-avatar-image');
  const brandImage = root.querySelector('.cwui-brand-image');
  const artImage = root.querySelector('.cwui-art-image');
  const aboutLogo = root.querySelector('.cwui-about-logo');
  const aboutVersion = root.querySelector('[data-about-version]');
  const aboutBuild = root.querySelector('[data-about-build]');
  const aboutStatus = root.querySelector('[data-about-status]');
  const autoUpdate = root.querySelector('[data-about-setting="autoCheckUpdates"]');
  const supportMascot = root.querySelector('.cwui-support-mascot');
  const supportQrs = root.querySelector('.cwui-support-qrs');
  const wechatQr = root.querySelector('.cwui-qr-wechat');
  const alipayQr = root.querySelector('.cwui-qr-alipay');
  const overlay = root.querySelector('.cwui-overlay');
  const grid = root.querySelector('.cwui-grid');
  const search = root.querySelector('.cwui-search input');
  const loadMore = root.querySelector('.cwui-load-more');
  const toastEl = root.querySelector('.cwui-toast');
  let toastTimer = 0;
  let styleTimer = 0;
  let drag = null;
  let suppressClick = false;
  if (spec.mascotDataUrl) {
    avatarImage.src = spec.mascotDataUrl;
    brandImage.src = spec.mascotDataUrl;
  }
  artImage.src = spec.artDataUrl || spec.mascotDataUrl || '';
  const about = spec.about || {};
  aboutLogo.src = spec.artDataUrl || spec.mascotDataUrl || '';
  supportMascot.src = spec.mascotDataUrl || '';
  aboutVersion.textContent = 'v' + (about.version || '0.0.0');
  aboutBuild.textContent = about.buildDate ? '构建 ' + about.buildDate : '';
  autoUpdate.checked = Boolean(about.autoCheckUpdates);
  if (about.wechatQr) wechatQr.src = about.wechatQr;
  if (about.alipayQr) alipayQr.src = about.alipayQr;

  function send(action) {
    const bridge = window.__codexWallpaperAction;
    if (typeof bridge !== 'function') {
      showToast('控制通道尚未连接，请稍后重试');
      return false;
    }
    bridge(JSON.stringify(action));
    return true;
  }
  function showToast(message) {
    toastEl.textContent = String(message || '');
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2600);
  }
  function typeLabel(item) {
    if (!item) return '—';
    return ({ video: '视频', scene: '场景', web: '网页', application: '应用' })[item.type] || item.type || '壁纸';
  }
  function bytesLabel(bytes) {
    const value = Number(bytes) || 0;
    if (!value) return '—';
    if (value >= 1024 ** 3) return `${(value / 1024 ** 3).toFixed(1)} GB`;
    if (value >= 1024 ** 2) return `${(value / 1024 ** 2).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(value / 1024))} KB`;
  }
  function selectedItem() { return state.catalog.find((item) => item.id === state.selectedId) || null; }
  function currentItem() { return state.catalog.find((item) => item.id === state.currentId) || null; }
  function filteredItems() {
    const query = state.query.trim().toLowerCase();
    return state.catalog.filter((item) => {
      if (state.filter !== 'all' && item.type !== state.filter) return false;
      if (!query) return true;
      return `${item.title} ${item.id} ${(item.tags || []).join(' ')}`.toLowerCase().includes(query);
    });
  }
  function requestThumbs(ids) {
    const missing = [];
    for (const id of ids) {
      if (!id || state.thumbs[id] || state.pendingThumbs.has(id) || state.failedThumbs.has(id)) continue;
      state.pendingThumbs.add(id);
      missing.push(id);
      if (missing.length >= 12) break;
    }
    if (missing.length) send({ type: 'thumbnails', ids: missing });
  }
  function requestAnimated(id) {
    if (!id || state.anim[id] || state.pendingAnim.has(id) || state.failedAnim.has(id)) return;
    state.pendingAnim.add(id);
    send({ type: 'animated-preview', id });
  }
  function nativePlay(item) {
    if (!item) return;
    send({ type: 'native-play', id: item.id });
    showToast(`正在用 Wallpaper Engine 渲染：${item.title}`);
  }
  function updateStatus() {
    root.querySelectorAll('[data-action="toggle-background"]').forEach((button) => {
      button.textContent = state.enabled ? '关闭背景' : '启用背景';
    });
    root.querySelector('.cwui-status-dot').classList.toggle('is-off', !state.enabled);
    root.querySelector('[data-status-text]').textContent = state.enabled
      ? `背景已启用 · ${state.currentTitle || 'Wallpaper Engine'}`
      : 'Codex 背景已关闭';
  }
  function renderPlayback() {
    const item = currentItem();
    root.querySelector('[data-current-title]').textContent = state.currentTitle || (state.enabled ? '等待壁纸' : '背景未启用');
    root.querySelector('[data-current-subtitle]').textContent = item
      ? `${typeLabel(item)} · #${item.id} · ${state.enabled ? '显示中' : '背景已暂停'}`
      : (state.enabled ? '壁纸正在载入' : '点击悬浮人物可重新打开设置');
    const image = root.querySelector('.cwui-now-image');
    const placeholder = root.querySelector('.cwui-now-art .cwui-placeholder');
    const thumb = state.currentId && state.thumbs[state.currentId];
    if (thumb) {
      image.src = thumb;
      image.style.display = 'block';
      placeholder.style.display = 'none';
    } else {
      image.removeAttribute('src');
      image.style.display = 'none';
      placeholder.style.display = 'grid';
      if (state.currentId) requestThumbs([state.currentId]);
    }
    const play = root.querySelector('[data-action="toggle-play"]');
    play.disabled = !state.enabled || state.currentKind !== 'video';
    play.textContent = state.paused ? '继续播放' : '暂停播放';
    const nativeStop = root.querySelector('[data-action="native-stop"]');
    if (nativeStop) nativeStop.disabled = !state.nativeId;
  }
  function renderDetails() {
    const item = selectedItem();
    const image = root.querySelector('.cwui-detail-image');
    const placeholder = root.querySelector('.cwui-detail-preview .cwui-placeholder');
    const title = root.querySelector('.cwui-detail-title');
    const id = root.querySelector('.cwui-detail-id');
    const type = root.querySelector('.cwui-detail-type');
    const tags = root.querySelector('.cwui-tags');
    const apply = root.querySelector('.cwui-apply');
    const nativeButton = root.querySelector('.cwui-native');
    if (!item) {
      nativeButton.hidden = true;
      title.textContent = '选择一张壁纸';
      id.textContent = '从壁纸库开始浏览';
      type.textContent = '未选择';
      tags.replaceChildren();
      image.style.display = 'none';
      placeholder.style.display = 'grid';
      apply.disabled = true;
      return;
    }
    const thumb = state.thumbs[item.id];
    if (thumb) {
      image.src = thumb;
      image.style.display = 'block';
      placeholder.style.display = 'none';
    } else {
      image.removeAttribute('src');
      image.style.display = 'none';
      placeholder.style.display = 'grid';
      requestThumbs([item.id]);
    }
    const animatedPreview = Boolean((item.previewAnimated || item.hasAnimatedPreview) && !item.playable);
    if (animatedPreview) requestAnimated(item.id);
    if (state.anim[item.id]) {
      image.src = state.anim[item.id];
      image.style.display = 'block';
      placeholder.style.display = 'none';
    }
    title.textContent = item.title;
    id.textContent = `#${item.id} · ${item.playable ? '可直接播放' : animatedPreview ? '动态预览' : 'WE 原生渲染'}`;
    type.textContent = typeLabel(item);
    tags.replaceChildren(...(item.tags || []).slice(0, 6).map((tag) => {
      const el = document.createElement('span');
      el.className = 'cwui-tag';
      el.textContent = tag;
      return el;
    }));
    apply.disabled = state.currentId === item.id && state.enabled;
    apply.textContent = state.currentId === item.id && state.enabled ? '当前壁纸' : '设为 Codex 背景';
    root.querySelector('[data-meta="type"]').textContent = typeLabel(item);
    root.querySelector('[data-meta="play"]').textContent = item.playable ? '可播放' : animatedPreview ? '动态预览' : 'WE 渲染';
    const nativeCapable = item.type === 'scene' || item.type === 'application';
    nativeButton.hidden = !nativeCapable;
    nativeButton.textContent = state.nativeId === item.id ? '停止原生播放' : '用 Wallpaper Engine 播放';
    root.querySelector('[data-meta="size"]').textContent = bytesLabel(item.bytes);
  }
  function makeCard(item) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'cwui-card';
    if (item.id === state.selectedId) card.classList.add('is-selected');
    card.dataset.id = item.id;
    const art = document.createElement('div');
    art.className = 'cwui-card-art';
    const thumb = state.thumbs[item.id];
    if (thumb) art.style.backgroundImage = `url("${thumb}")`;
    else {
      const hue = (Number(String(item.id).slice(-4)) || 120) % 360;
      art.style.backgroundImage = `linear-gradient(135deg,hsl(${hue} 38% 28%),hsl(${(hue + 55) % 360} 32% 18%))`;
    }
    const type = document.createElement('span');
    type.className = 'cwui-card-type';
    type.textContent = typeLabel(item);
    art.appendChild(type);
    if (item.id === state.currentId) {
      const dot = document.createElement('span');
      dot.className = 'cwui-card-current';
      dot.title = '当前壁纸';
      art.appendChild(dot);
    }
    const info = document.createElement('div');
    info.className = 'cwui-card-info';
    const title = document.createElement('span');
    title.className = 'cwui-card-title';
    title.textContent = item.title;
    const meta = document.createElement('span');
    meta.className = 'cwui-card-meta';
    meta.textContent = `#${item.id} · ${bytesLabel(item.bytes)}`;
    info.append(title, meta);
    card.append(art, info);
    card.addEventListener('click', () => {
      state.selectedId = item.id;
      renderLibrary();
      renderDetails();
    });
    card.addEventListener('dblclick', () => {
      if (item.type !== 'scene' && item.type !== 'application') return;
      state.selectedId = item.id;
      renderLibrary();
      nativePlay(item);
    });
    return card;
  }
  function renderGrid() {
    const items = filteredItems();
    const visible = items.slice(0, state.limit);
    const oldScroll = grid.scrollTop;
    grid.replaceChildren(...visible.map(makeCard));
    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'cwui-empty';
      empty.textContent = state.catalog.length ? '没有符合筛选条件的壁纸' : '壁纸库尚未载入';
      grid.appendChild(empty);
    }
    grid.scrollTop = oldScroll;
    loadMore.hidden = visible.length >= items.length;
    loadMore.textContent = `加载更多 · ${Math.max(0, items.length - visible.length)} 张`;
    requestThumbs(visible.map((item) => item.id));
  }
  function renderCounts() {
    const counts = { all: state.catalog.length, ...state.counts };
    root.querySelectorAll('[data-count]').forEach((el) => { el.textContent = counts[el.dataset.count] ?? 0; });
    root.querySelector('[data-library-total]').textContent = state.total || state.catalog.length;
    root.querySelectorAll('[data-filter]').forEach((button) => button.classList.toggle('is-active', button.dataset.filter === state.filter));
  }
  function renderLibrary() { renderCounts(); renderGrid(); renderDetails(); }
  function formatSettingValue(key, value) {
    if (key === 'blurPx') return value + 'px';
    if (key === 'fontColor') return String(value);
    return value + '%';
  }
  function renderState() {
    const appearance = {
      theme: spec.config?.theme || 'dark',
      fontColor: spec.config?.fontColor || '#1a1c1f',
      panelOpacity: Math.round(Number(spec.config?.panelOpacity ?? 0.22) * 100),
      sidebarOpacity: Math.round(Number(spec.config?.sidebarOpacity ?? 0.34) * 100),
      composerOpacity: Math.round(Number(spec.config?.composerOpacity ?? 0.46) * 100),
      wallpaperClarity: Math.round(Number(spec.config?.wallpaperClarity ?? 100)),
      blurPx: Number(spec.config?.blurPx ?? 0),
    };
    for (const [key, value] of Object.entries(appearance)) {
      const field = root.querySelector(`[data-setting="${key}"]`);
      if (field && document.activeElement !== field) field.value = String(value);
      const output = root.querySelector(`[data-output="${key}"]`);
      if (output) output.textContent = formatSettingValue(key, value);
    }
    root.querySelector('[data-playback-setting="rotationEnabled"]').checked = state.rotationEnabled;
    root.querySelector('[data-playback-setting="rotationIntervalSec"]').value = String(state.rotationIntervalSec);
    root.querySelector('[data-playback-setting="rotationOrder"]').value = state.rotationOrder;
    updateStatus();
    renderPlayback();
  }
  function openPanel() {
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    state.limit = Math.max(state.limit, 16);
    renderLibrary();
    renderState();
    send({ type: 'open' });
    setTimeout(() => search.focus(), 80);
  }
  function closePanel() {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
  }
  function setTab(name) {
    state.tab = name;
    root.querySelectorAll('.cwui-tab').forEach((button) => button.classList.toggle('is-active', button.dataset.tab === name));
    root.querySelectorAll('[data-view]').forEach((view) => { view.hidden = view.dataset.view !== name; });
    if (name === 'playback') renderPlayback();
  }  function collectStylePatch() {
    const patch = {};
    for (const field of root.querySelectorAll('[data-setting]')) {
      patch[field.dataset.setting] = field.type === 'range' ? Number(field.value) : field.value;
    }
    return patch;
  }
  function applyStylePatch(patch) {
    clearTimeout(styleTimer);
    styleTimer = setTimeout(() => send({ type: 'style', patch }), 120);
  }
  function collectRotationPatch() {
    return {
      rotationEnabled: root.querySelector('[data-playback-setting="rotationEnabled"]').checked,
      rotationIntervalSec: Number(root.querySelector('[data-playback-setting="rotationIntervalSec"]').value),
      rotationOrder: root.querySelector('[data-playback-setting="rotationOrder"]').value,
    };
  }
  root.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => setTab(button.dataset.tab)));
  root.querySelectorAll('[data-action="close"]').forEach((button) => button.addEventListener('click', closePanel));
  root.querySelector('.cwui-backdrop').addEventListener('click', closePanel);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && overlay.classList.contains('is-open')) closePanel();
  });
  avatar.addEventListener('pointerdown', (event) => {
    const rect = avatar.getBoundingClientRect();
    drag = { id: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top, moved: false };
    avatar.setPointerCapture?.(event.pointerId);
  });
  avatar.addEventListener('pointermove', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    avatar.style.left = `${Math.max(6, Math.min(window.innerWidth - avatar.offsetWidth - 6, drag.left + dx))}px`;
    avatar.style.top = `${Math.max(6, Math.min(window.innerHeight - avatar.offsetHeight - 6, drag.top + dy))}px`;
    avatar.style.right = 'auto';
  });
  avatar.addEventListener('pointerup', (event) => {
    if (!drag || drag.id !== event.pointerId) return;
    if (drag.moved) {
      suppressClick = true;
      localStorage.setItem('__cw_avatar_position', JSON.stringify({ left: avatar.style.left, top: avatar.style.top }));
    }
    drag = null;
  });
  avatar.addEventListener('click', () => {
    if (suppressClick) { suppressClick = false; return; }
    if (overlay.classList.contains('is-open')) closePanel();
    else openPanel();
  });
  try {
    const saved = JSON.parse(localStorage.getItem('__cw_avatar_position') || 'null');
    if (saved?.left && saved?.top) {
      avatar.style.left = saved.left;
      avatar.style.top = saved.top;
      avatar.style.right = 'auto';
    }
  } catch { /* ignore invalid saved position */ }
  root.querySelectorAll('[data-filter]').forEach((button) => {
    button.addEventListener('click', () => {
      state.filter = button.dataset.filter;
      state.limit = 16;
      renderLibrary();
    });
  });
  search.addEventListener('input', () => {
    state.query = search.value;
    state.limit = 16;
    renderGrid();
  });
  loadMore.addEventListener('click', () => {
    state.limit += 16;
    renderGrid();
  });
  root.querySelector('.cwui-native').addEventListener('click', () => {
    const item = selectedItem();
    if (!item) return;
    if (state.nativeId === item.id) { send({ type: 'native-stop' }); return; }
    nativePlay(item);
  });
  root.querySelector('[data-action="native-stop"]').addEventListener('click', () => send({ type: 'native-stop' }));
  root.querySelector('.cwui-apply').addEventListener('click', () => {
    const item = selectedItem();
    if (!item) return;
    send({ type: 'select', id: item.id });
    state.currentId = item.id;
    state.enabled = true;
    showToast(`正在应用：${item.title}`);
    renderLibrary();
    renderState();
  });
  root.querySelector('[data-action="random"]').addEventListener('click', () => {
    const items = filteredItems();
    if (!items.length) return;
    const candidates = items.filter((item) => item.id !== state.selectedId);
    const item = candidates[Math.floor(Math.random() * candidates.length)] || items[0];
    state.selectedId = item.id;
    send({ type: 'select', id: item.id });
    showToast(`随机选择：${item.title}`);
    renderLibrary();
  });
  root.querySelectorAll('[data-action="refresh"]').forEach((button) => button.addEventListener('click', () => {
    showToast('正在重新扫描壁纸库...');
    send({ type: 'refresh' });
  }));
  root.querySelectorAll('[data-action="toggle-background"]').forEach((button) => button.addEventListener('click', () => {
    state.enabled = !state.enabled;
    send({ type: 'set-enabled', enabled: state.enabled });
    showToast(state.enabled ? '正在启用 Codex 背景...' : '正在关闭 Codex 背景...');
    renderState();
  }));
  root.querySelector('[data-action="toggle-play"]').addEventListener('click', () => send({ type: 'toggle-play' }));
  root.querySelector('[data-action="check-update"]').addEventListener('click', () => { aboutStatus.textContent = '正在检查更新...'; send({ type: 'check-update' }); });
  autoUpdate.addEventListener('change', () => send({ type: 'auto-check-update', enabled: autoUpdate.checked }));
  root.querySelector('[data-action="open-data-dir"]').addEventListener('click', () => send({ type: 'open-data-dir' }));
  root.querySelector('[data-action="diagnostics"]').addEventListener('click', () => send({ type: 'diagnostics' }));
  root.querySelector('[data-action="toggle-support"]').addEventListener('click', () => { supportQrs.hidden = false; });
  root.querySelector('[data-action="hide-support"]').addEventListener('click', () => { supportQrs.hidden = true; });
  root.querySelector('[data-art-file]').addEventListener('change', (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) { showToast('请选择 PNG、JPEG、WebP 或 GIF 图片'); return; }
    if (file.size > 12 * 1024 * 1024) { showToast('图片不能超过 12 MB'); return; }
    const reader = new FileReader();
    reader.onload = () => { artImage.src = String(reader.result); send({ type: 'art-image', dataUrl: reader.result }); showToast('正在保存外观图案...'); };
    reader.onerror = () => showToast('读取图片失败');
    reader.readAsDataURL(file);
  });
  root.querySelector('[data-action="reset-art"]').addEventListener('click', () => { artImage.src = spec.mascotDataUrl || ''; send({ type: 'reset-art' }); showToast('已恢复默认图案'); });
  root.querySelector('[data-action="reset-style"]').addEventListener('click', () => {
    for (const field of root.querySelectorAll('[data-setting]')) {
      if (field.type === 'range') {
        field.value = field.dataset.setting === 'blurPx' ? '0' : ({ panelOpacity: '22', sidebarOpacity: '34', composerOpacity: '46', wallpaperClarity: '100' }[field.dataset.setting] || field.value);
      } else if (field.dataset.setting === 'fontColor') {
        field.value = '#1a1c1f';
      } else {
        field.value = 'light';
      }
    }
    const patch = collectStylePatch();
    for (const [key, value] of Object.entries(patch)) {
      const output = root.querySelector(`[data-output="${key}"]`);
      if (output) output.textContent = formatSettingValue(key, value);
    }
    send({ type: 'style', patch });
    showToast('外观已恢复默认值');
  });
  root.querySelectorAll('[data-setting]').forEach((field) => {
    const sync = () => {
      const output = root.querySelector(`[data-output="${field.dataset.setting}"]`);
      if (output) output.textContent = formatSettingValue(field.dataset.setting, field.value);
      applyStylePatch(collectStylePatch());
    };
    field.addEventListener('input', sync);
    field.addEventListener('change', sync);
  });
  root.querySelectorAll('[data-playback-setting]').forEach((field) => {
    field.addEventListener('change', () => {
      const patch = collectRotationPatch();
      state.rotationEnabled = patch.rotationEnabled;
      state.rotationIntervalSec = patch.rotationIntervalSec;
      state.rotationOrder = patch.rotationOrder;
      send({ type: 'rotation', patch });
    });
  });
  function receive(message) {
    if (!message || typeof message !== 'object') return;
    if (message.type === 'catalog') {
      const payload = message.payload || {};
      state.catalog = Array.isArray(payload.items) ? payload.items : [];
      state.total = Number(payload.total) || state.catalog.length;
      state.portableCount = Number(payload.portableCount) || 0;
      state.counts = payload.counts || { scene: 0, video: 0, web: 0, application: 0 };
      if (payload.currentId) state.currentId = payload.currentId;
      if (!selectedItem() && state.catalog.length) state.selectedId = state.currentId || state.catalog[0].id;
      renderLibrary();
      renderPlayback();
    } else if (message.type === 'thumbnails') {
      const items = message.payload?.items || {};
      for (const id of [...state.pendingThumbs]) {
        if (!items[id]) state.failedThumbs.add(id);
        state.pendingThumbs.delete(id);
      }
      for (const [id, dataUrl] of Object.entries(items)) state.thumbs[id] = dataUrl;
      renderGrid();
      renderDetails();
      renderPlayback();
    } else if (message.type === 'state') {
      const payload = message.payload || {};
      if (typeof payload.enabled === 'boolean') state.enabled = payload.enabled;
      state.currentId = payload.currentId || state.currentId;
      state.currentTitle = payload.currentTitle || state.currentTitle;
      state.currentKind = payload.currentKind || state.currentKind;
      if (typeof payload.paused === 'boolean') state.paused = payload.paused;
      renderState();
      renderLibrary();
    } else if (message.type === 'playback') {
      state.paused = Boolean(message.payload?.paused);
      state.currentKind = message.payload?.kind || state.currentKind;
      renderPlayback();
    } else if (message.type === 'animated-preview') {
      const id = message.payload?.id;
      if (state.pendingAnim.has(id)) state.pendingAnim.delete(id);
      if (message.payload?.dataUrl) state.anim[id] = message.payload.dataUrl;
      else state.failedAnim.add(id);
      renderDetails();
    } else if (message.type === 'native-playback') {
      const payload = message.payload || {};
      state.nativeId = payload.active ? (payload.itemId || state.selectedId) : null;
      renderDetails();
      renderPlayback();
    } else if (message.type === 'about') {
      aboutStatus.textContent = message.payload?.status || aboutStatus.textContent;
    } else if (message.type === 'diagnostics') {
      const text = String(message.payload?.text || '');
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(text).then(() => showToast('诊断信息已复制')).catch(() => showToast('诊断信息已生成，但复制失败'));
      } else {
        showToast('诊断信息已生成，但当前环境不支持复制');
      }
    } else if (message.type === 'toast') {
      showToast(message.payload?.message || '');
    } else if (message.type === 'error') {
      showToast(message.payload?.message || '操作失败');
    }
  }
  function update(nextSpec) {
    if (!nextSpec) return;
    if (nextSpec.currentId !== undefined) state.currentId = nextSpec.currentId;
    if (nextSpec.currentTitle) state.currentTitle = nextSpec.currentTitle;
    if (nextSpec.currentKind) state.currentKind = nextSpec.currentKind;
    if (typeof nextSpec.enabled === 'boolean') state.enabled = nextSpec.enabled;
    if (nextSpec.config) spec.config = { ...nextSpec.config };
    if (nextSpec.artDataUrl) { artImage.src = nextSpec.artDataUrl; aboutLogo.src = nextSpec.artDataUrl; }
    if (nextSpec.aboutMeta) {
      spec.about = { ...(spec.about || {}), ...nextSpec.aboutMeta };
      aboutVersion.textContent = 'v' + (spec.about.version || '0.0.0');
      aboutBuild.textContent = spec.about.buildDate ? '构建 ' + spec.about.buildDate : '';
      autoUpdate.checked = Boolean(spec.about.autoCheckUpdates);
    }
    if (nextSpec.rotation) {
      state.rotationEnabled = Boolean(nextSpec.rotation.enabled);
      state.rotationIntervalSec = Number(nextSpec.rotation.intervalSec || state.rotationIntervalSec);
      state.rotationOrder = nextSpec.rotation.order || state.rotationOrder;
    }
    renderState();
    renderLibrary();
  }
  const ensureTimer = setInterval(() => {
    if (!root.isConnected) document.body.appendChild(root);
    if (!style.isConnected) document.head.appendChild(style);
  }, 1200);
  function cleanup() {
    clearInterval(ensureTimer);
    clearTimeout(toastTimer);
    clearTimeout(styleTimer);
    root.remove();
    style.remove();
    if (window.__codexWallpaperUi === api) delete window.__codexWallpaperUi;
  }
  const api = { version: UI_VERSION, receive, update, cleanup, open: openPanel, close: closePanel };
  window.__codexWallpaperUi = api;
  renderState();
  renderLibrary();
  if (about.autoCheckUpdates) setTimeout(() => send({ type: 'check-update', silent: true }), 900);
  return true;
}
module.exports = { installWallpaperUi };