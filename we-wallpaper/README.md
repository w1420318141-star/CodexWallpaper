# we-wallpaper · Wallpaper Engine for Codex

把 DSH 的 `dsh-plugin-wallpaper-engine` 能力移植成 Codex 可安装的本地插件：读取本机 Wallpaper Engine 库（Steam app 431960），在 Codex 内选图，并把动态壁纸设为 Codex 软件背景。

## Codex 版是什么

Codex 没有 DSH/Cordis 的 DOM 注入位，不能把壁纸直接铺在聊天区背后，也不应伪造这一点。插件使用 Codex 真正支持的扩展面：

- **插件市场 + MCP**：18 个 `we_*` 工具。
- **Codex 侧栏入口**：左侧标准导航栏中的 Wallpaper Engine 图标，点击后直接在 Codex 内全屏打开。
- **内嵌缩略图桥**：Codex WebView 不访问 localhost 图片；面板通过 MCP 工具桥读取压缩缩略图，避免黑图和私网限制。
- **本地面板**：搜索、筛选、预览、详情、播放、还原和自动轮播。
- **Codex 原生背景窗口**：Wallpaper Engine 独立无边框 Pop-out 放在半透明 Codex 后方，桌面壁纸保持不变。
- **独立播放窗口**：本地 HTTP 服务 + 无边框 Edge 应用窗口，可单独浏览 video/web。
- **Windows Terminal 背景**：改写 `profiles.defaults.backgroundImage`，原文件先做快照。
- **Windows 桌面壁纸**：`SystemParametersInfo`，先记录原桌面图片供还原。

## 功能

| 能力 | 状态 |
|---|---|
| 扫描 Workshop 431960、`myprojects`、`defaultprojects` | ✅ |
| 解析 `project.json` 标题、类型、标签、分级、预览、配色 | ✅ |
| 控制面板：搜索/类型筛选/详情/上一张/下一张/随机 | ✅ |
| Codex 全局侧栏按钮 | ✅ 点击图标直接在 Codex 内打开 |
| Codex 动态背景 | ✅ Wallpaper Engine 原生渲染 + Codex 半透明 |
| video 壁纸循环播放（mp4/webm，HTTP Range） | ✅ |
| web 壁纸加载（工程内 HTML/JS/CSS/资源） | ✅ |
| scene 壁纸 | ✅ 面板使用预览图；设为 Codex 背景时由 Wallpaper Engine 原生渲染 `scene.pkg` |
| 自动轮播 | ✅ 10 秒–24 小时；可限制 scene/video/web |
| 播放窗口快捷键 | ✅ 暂停、静音、上一张/下一张、全屏 |
| Windows Terminal 背景 / 还原 | ✅ 原始设置字节级还原 |
| Windows 桌面壁纸 / 还原 | ✅ 记录原桌面图片 |
| 嵌入 Codex 聊天区 DOM | ❌ Codex 桌面端没有这个扩展点 |

当前机器已扫描到 88 张壁纸：scene 53、video 33、web 2，其中 35 张可动态/网页播放。

## 安装

```powershell
cd .\we-wallpaper
node install.mjs
```

安装脚本会：

1. 在 `~/.codex/plugins/local-marketplaces/we-local/` 建立本地市场；
2. 运行 `codex plugin marketplace add`；
3. 运行 `codex plugin add we-wallpaper@we-local`，启用插件；
4. 移除早期草稿遗留的独立 `we_wallpaper` MCP 注册，避免重复工具；
5. 扫描 Wallpaper Engine 库并报告数量。

安装后**重启 Codex**，使插件和 MCP server 重新加载。卸载：

```powershell
node install.mjs --uninstall
```

## 使用

重启后，Codex 左侧导航栏会出现 Wallpaper Engine 图标，点击即可直接打开控制面板。也可以直接用自然语言让 Codex 调用工具，例如：

- “打开 Wallpaper Engine 控制面板”
- “把当前壁纸设为 Codex 动态背景”
- “列出视频壁纸，随机换一张”
- “把当前壁纸铺到 Codex 后面的动态窗口”
- “设为 Windows Terminal 背景，透明度 30%”
- “每 10 分钟自动换一张视频壁纸”
- “还原终端背景 / 还原桌面壁纸”

也可以手动启动：

```powershell
node scripts/serve.cjs --panel
```

面板由本地服务提供，默认 `http://127.0.0.1:47821/panel`；端口被占用时自动向后递增。

## Codex 动态背景

在面板中选中任意壁纸，然后点击 **设为 Codex 背景**：

1. 插件通过 Wallpaper Engine 原生命令行在无边框 Pop-out 中播放所选壁纸；
2. Pop-out 被贴到 Codex 主窗口后方，Codex 主窗口切换为半透明；
3. Windows 桌面壁纸不会被修改，Wallpaper Engine 当前桌面壁纸选择也不会被切换；
4. 点击 **关闭 Codex 背景** 会恢复 Codex 窗口样式并隐藏 Pop-out；
5. 不透明度可在 55%–98% 之间调整，默认 82%。

这是一种 Windows 桌面合成方案，不修改 Codex 安装文件。Codex 升级后窗口类名若发生变化，插件会提示找不到主窗口，而不是继续修改错误窗口。

## MCP 工具

| 工具 | 作用 |
|---|---|
| `we_doctor` | 检查 Steam、WE、终端、Edge、服务和当前选择 |
| `we_list` | 按类型/关键词列壁纸 |
| `we_get` | 按 ID 取完整信息 |
| `we_select` | 设为当前壁纸 |
| `we_play` | 启动服务并打开动态播放窗口 |
| `we_random` | 随机壁纸 |
| `we_navigate` | 上一张/下一张/随机，播放窗口自动跟随 |
| `we_panel` | Codex 侧栏图标使用的 MCP App 入口 |
| `we_panel_api` | Codex 内嵌面板通过宿主桥读取数据、执行操作 |
| `we_open_panel` | 用 Edge 外部打开控制面板 |
| `we_codex_background` | 设为 Codex 动态背景 / 关闭 / 状态 |
| `we_terminal_background` | 设置 Windows Terminal 背景 |
| `we_restore_terminal` | 原样还原终端设置 |
| `we_desktop_wallpaper` | 设置 Windows 桌面壁纸 |
| `we_restore_desktop` | 还原桌面壁纸 |
| `we_rotation` | 自动轮播 start/stop/status |
| `we_server` | 渲染服务 start/stop/status |
| `we_rescan` | 重新扫描壁纸库 |

## 播放窗口

| 按键 | 功能 |
|---|---|
| `Space` | 暂停/继续视频 |
| `M` | 静音/开启声音 |
| `←` / `→` | 上一张 / 下一张 |
| `F` / 双击 | 全屏 |
| `H` | 显示/隐藏控制条 |

浏览器自动播放策略要求视频首次加载时静音；需要声音时在窗口内按 `M`。

## 目录

```text
we-wallpaper/
├─ .codex-plugin/plugin.json   # Codex 插件清单
├─ .mcp.json                   # MCP server 声明
├─ install.mjs                 # 本地市场注册与安装
├─ mcp/server.cjs              # 18 个 MCP 工具与 MCP App 资源
├─ lib/
│  ├─ steam.cjs                # Steam 库发现
│  ├─ scan.cjs                 # Workshop/本地工程扫描
│  ├─ serve.cjs                # HTTP API、Range、轮播
│  ├─ web-ui.cjs               # 控制面板与播放器 UI
│  ├─ shell.cjs                # Edge/终端/桌面/Codex 窗口集成
│  ├─ codex-background.cjs     # Codex 动态背景控制
│  └─ state.cjs                # 持久状态与备份记录
├─ skills/wallpaper-engine/    # Codex skill
└─ tests/                      # MCP、HTTP、终端补丁测试
```

## 验证

```powershell
cd .\we-wallpaper
npm test
npm run test:ui   # 可选：无头 Edge 验证 MCP 桥缩略图
node mcp/server.cjs --selftest
```

## 已知限制

- Codex 背景依赖 Wallpaper Engine 的 `Wallpaper Pop-out` 窗口；首次切换时 Wallpaper Engine 需要先启动。
- 面板中的 scene 缩略图仍是静态预览；设为 Codex 背景后由 Wallpaper Engine 原生渲染 `scene.pkg`。
- Codex 窗口移动或缩放后，若壁纸窗口未跟随，重新点击“设为 Codex 背景”即可重新贴合。
- Windows Terminal 只能显示静态图片；动态壁纸使用播放窗口。
- Edge 播放窗口是普通无边框应用窗口，与 Codex 背景窗口相互独立。
- 本插件只面向 Windows。
