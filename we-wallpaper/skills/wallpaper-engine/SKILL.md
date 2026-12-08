---
name: wallpaper-engine
description: 用本地 Wallpaper Engine（Steam app 431960）壁纸装饰 Codex 工作环境。当用户提到 Wallpaper Engine、壁纸、动态背景、换背景、终端背景或桌面壁纸时使用；工具来自 we_wallpaper MCP server。
---

# Wallpaper Engine（Codex 版）

Codex 没有可直接改 DOM 的公开接口，因此使用 MCP App 面板 + Wallpaper Engine 原生渲染来实现软件内壁纸：

| 面 | 工具 | 说明 |
|---|---|---|
| 侧栏控制面板 | 左侧栏 Wallpaper Engine 图标 | 点击后在 Codex 内全屏打开；工具入口是 `we_panel` |
| Codex 动态背景 | `we_codex_background action=apply` | Wallpaper Engine 原生播放壁纸，Codex 窗口半透明，壁纸透到软件后方 |
| 外部控制面板 | `we_open_panel` | 用 Edge 另开完整控制面板 |
| 动态窗口 | `we_play` | 本地 HTTP 服务 + 无边框 Edge 应用窗口 |
| 终端 | `we_terminal_background` | 写 Windows Terminal `profiles.defaults.backgroundImage` |
| 桌面 | `we_desktop_wallpaper` | 用预览图设置 Windows 桌面壁纸 |

## 推荐流程

1. 首次先 `we_doctor`，确认 Steam 库、WE 安装、数量和服务状态。
2. 用户要“把壁纸设为 Codex 背景”时，调用 `we_codex_background action=apply id=<id> opacity=0.82`；不要调用 `we_desktop_wallpaper`。
3. 关闭背景：`we_codex_background action=restore`，会恢复 Codex 窗口样式并隐藏 Pop-out；桌面壁纸和 Wallpaper Engine 当前桌面选择都不会改变。
4. 想浏览或管理：让用户点击 Codex 左侧栏的 Wallpaper Engine 图标，或调用 `we_open_panel` 外部打开。想直接换：`we_random`、`we_navigate` 或 `we_list` + `we_play`。
5. 终端背景写入后提示用户**重开标签页/窗口**；`we_restore_terminal` 按备份还原。

## 能力边界

- `we_codex_background` 使用 Wallpaper Engine 原生播放器，video、web、scene 都按 Wallpaper Engine 的能力渲染。
- `we_play` 是插件自己的独立窗口：video/web 可播放，scene 仅预览图 + Ken Burns。
- Codex 背景使用 Wallpaper Engine 独立 Pop-out 窗口，放在半透明 Codex 窗口后方；scene/video/web 都由 Wallpaper Engine 原生渲染，不会修改桌面壁纸。
- 关闭 Codex 背景或正常退出 Codex 时，插件恢复窗口透明度并隐藏 Pop-out。
- Windows Terminal 背景只接受图片；视频壁纸请用 `we_play` 窗口方案。
- 不要直接编辑 `settings.json`、注册表或壁纸工程；统一走工具。
- 壁纸 ID 先由 `we_get` / `we_list` 校验，不要猜路径。

## 常见问题

| 现象 | 处理 |
|---|---|
| `total: 0` | 检查 `we_doctor` 的 Steam 库；确认 WE app 431960 和 `libraryfolders.vdf` |
| 端口被占 | 服务会自动向后寻找端口，用 `we_server action=status` 看实际地址 |
| 窗口白屏 | 服务可能被停止；重新 `we_play` |
| 终端背景不变 | Windows Terminal 需要重开标签页或窗口 |
| 视频无声 | 浏览器自动播放默认静音；在播放窗口按 `M` 或点 `M` 按钮 |
