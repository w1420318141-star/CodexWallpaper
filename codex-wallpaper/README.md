# Codex Wallpaper Injector

用非官方但可逆的 Chromium DevTools Protocol（CDP）注入方式，把 Wallpaper Engine 壁纸直接铺到 Codex 渲染层内部，达到接近 DSH 的效果。

![Codex internal wallpaper preview](preview.png)

## 特点

- 不修改 `app.asar`，不修改 Codex 安装目录。
- 壁纸在 Codex 页面内部渲染，不再依赖窗口透明度和外部 Pop-out。
- 支持 Wallpaper Engine 视频壁纸（通过 CDP 分块传入 `blob:` URL）。
- 支持静态图片、动态 GIF，以及 scene 壁纸的预览图。
- 右上角 Q 版人物悬浮图标，可拖动并记住位置。
- 点击人物打开 Codex 内完整设置面板，不需要浏览器或 localhost iframe。
- 88 张壁纸缩略图、独立可滚动网格、搜索、类型筛选、随机和分页加载。
- 暗色玻璃面板、主题、模糊和多层透明度可实时调节。
- 视频暂停/继续、关闭/启用 Codex 背景，以及按顺序或随机自动轮播。
- 场景壁纸可调用 Wallpaper Engine 原生渲染窗口播放；带 GIF 预览的壁纸在详情页直接显示动态预览。
- 可跟随现有 Wallpaper Engine 面板的当前选择。
- 关于页提供版本信息、检查更新、数据目录、诊断信息与微信/支付宝支持作者入口。
- 关闭注入器会移除背景层和设置 UI，并恢复原主题。

## 原理

1. `launcher.ps1` 用 `--remote-debugging-port` 启动 Codex。
2. `injector.cjs` 连接 `app://-/index.html` 页面。
3. 注入固定背景层和 CSS，让主内容区、侧栏、输入框变成半透明玻璃。
4. 视频通过 CDP 分块传入渲染器，生成 `blob:` URL 后播放；这样不会触发 `app:// → http://127.0.0.1` 的 URL 安全限制。

## 使用

依赖本机 Node.js 22+，并复用同工作区 `../we-wallpaper` 的 Wallpaper Engine 扫描器。

双击：

```text
start-codex-wallpaper.cmd
```

它会完整重启 Codex，并以 CDP 模式重新打开。默认壁纸为 `3547304572`（蓝色视频壁纸）。

注意：启动器会关闭当前 Codex 并重新打开。请先运行，再从重新打开的 Codex 继续工作。

## 悬浮人物与设置面板

启动注入器后，Codex 右上角会出现当前角色的小型悬浮图标：

- 点击图标打开/收起完整壁纸设置面板。
- 按住图标可拖动位置，位置会保存在 Codex 本地存储中。
- 面板包含「壁纸」「外观」「播放」三个页面。
- 壁纸页支持搜索、视频/场景/网页筛选、随机、分页加载和直接应用。
- 外观页支持主题、面板/侧栏/输入区透明度、背景模糊。
- 播放页支持暂停/继续视频、关闭/启用背景和自动轮播。

面板直接渲染在 Codex 页面内，壁纸缩略图通过 CDP 传输，不依赖 localhost iframe，因此不会被 Codex 的 CSP 拦截。

## 当前启动入口

`CodexWallpaperBoot.exe` 是无窗口启动器，直接启动带 CDP 的 Codex：

```text
%LOCALAPPDATA%\CodexWallpaper\app\codex-wallpaper\CodexWallpaperBoot.exe
```

桌面、开始菜单和 MyDockFinder 都可以指向这个文件。旧的“先打开普通 Codex 再切换”监听方案已停用。

## 快捷方式修复

Codex 更新后如果桌面或 MyDockFinder 图标点击无反应，运行：

```powershell
.\repair-shortcuts.ps1
```

脚本会用已验证的 `shortcut-template.lnk` 重建桌面快捷方式，校准 MyDockFinder 的 ChatGPT 条目，并重启 Dock。旧的桌面链接和 Dock 配置会备份到 `backups/`。

## 自动恢复守护

安装登录计划任务后，`CodexWallpaperWatchdog.exe` 会作为无窗口后台程序检查 Codex 根实例、CDP 端口、注入器进程和心跳。任一环节失效时，会在后台恢复壁纸，不需要手动重启，也不会周期性连接 Codex 页面或抢走前台焦点。守护程序还会检查 MyDockFinder 中的「Codex 壁纸」启动图标，缺失时自动补回。

```powershell
.\install-auto-launch.ps1
```

卸载：

```powershell
.\install-auto-launch.ps1 -Uninstall
```

日志位于 `.runtime/watcher.log` 和 `.runtime/launcher.log`。

关闭注入：

```text
stop-codex-wallpaper.cmd
```

切换壁纸：

```text
set-wallpaper.cmd 3388225942
```

跟随 Wallpaper Engine 控制面板当前选择：

```text
set-wallpaper.cmd --follow
```

注入器每 2 秒检查配置，无需重启 Codex。

## 配置

编辑 `config.json`：

```json
{
  "enabled": true,
  "wallpaperId": "3547304572",
  "followWallpaperEngineSelection": false,
  "theme": "dark",
  "panelOpacity": 0.55,
  "sidebarOpacity": 0.48,
  "composerOpacity": 0.62,
  "blurPx": 8,
  "rotationEnabled": false,
  "rotationIntervalSec": 300,
  "rotationOrder": "sequence",
  "videoMaxBytes": 268435456,
  "port": 9333
}
```

- `enabled`: 是否启用 Codex 背景；关闭后悬浮人物仍保留，可重新打开。
- `theme`: `dark`、`light` 或 `current`。
- `fontColor`: Codex 正文、次级文字和输入框文字颜色。
- `autoCheckUpdates` / `updateManifestUrl`: 自动检查更新的开关与可选的远程版本清单地址。
- 外观页左侧图案支持「更换图案」，可导入不超过 12 MB 的 PNG、JPEG、WebP 或 GIF，并持久保存到 `assets/`。
- `panelOpacity` / `sidebarOpacity` / `composerOpacity`: 内容区、侧栏和输入区透明度；数值越低，壁纸越明显。
- `blurPx`: 玻璃面板模糊；设为 `0` 可获得更清晰的壁纸透视。
- `wallpaperClarity`: 壁纸清晰度，`100` 为原始清晰度，数值越低壁纸越模糊。
- `rotationEnabled` / `rotationIntervalSec` / `rotationOrder`: 自动轮播开关、间隔和顺序。
- 不超过 `videoMaxBytes` 的视频使用分块 Blob 播放。
- 超过阈值的 H.264 视频会自动通过 FFmpeg 分片和 MediaSource 边下边播，不再把整段视频读入内存。
- 非 H.264、FFmpeg 不可用或浏览器不支持的编码会回退到预览图。

## 风险与限制

- 非官方方案，Codex 更新后 DOM class、启动方式或 CDP 行为可能变化。
- 启动器需要完全关闭并重启 Codex。
- CDP 端口只监听本机，但调试接口权限很高，不要在不可信环境中长期开启。
- 视频太大或编码不受 Chromium 支持时会回退到预览图。
- 关闭 Codex 后注入自动消失；下次需要重新运行启动器。
