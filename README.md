# Codex Wallpaper

在 Codex 桌面版中渲染动态壁纸、视频、GIF 和悬浮角色，并提供完整的外观与播放控制面板。

> 非官方项目。它通过 Chromium DevTools Protocol（CDP）向 Codex 渲染层注入背景，不会修改 `app.asar` 或 Codex 安装目录。

![Codex Wallpaper](docs/preview.png)

## 功能

- Codex 内动态壁纸、视频和 GIF
- 小视频分块播放，大 H.264 视频通过 FFmpeg + MediaSource 流式播放
- 悬浮角色、壁纸库、搜索、筛选、随机和自动轮播
- 主题、字体颜色、内容区/侧栏/输入框透明度、壁纸清晰度和玻璃模糊
- 外观预览图可替换
- 关于页：版本、更新检查、数据目录、诊断信息和支持作者
- 无窗口后台守护：登录自动启动壁纸版 Codex，修正普通实例和注入器掉线
- 可逆：停止注入器后恢复 Codex 原有主题和背景

## 系统要求

- Windows 10/11
- [Codex 桌面版](https://chatgpt.com/codex)
- Node.js 22 或更高版本
- FFmpeg/FFprobe（可选；大型视频流式播放需要）
- Wallpaper Engine（可选；用于读取壁纸库）

## 安装

保持以下目录结构：

```text
CodexWallpaper/
  codex-wallpaper/
  we-wallpaper/
```

双击根目录的 `install.cmd`，或运行：

```powershell
.\codex-wallpaper\install.ps1
```

默认安装到：

```text
%LOCALAPPDATA%\CodexWallpaper
```

安装器会：

- 检查 Node.js 版本
- 复制运行文件到本地应用目录
- 编译启动器、激活器和后台守护程序
- 创建桌面和开始菜单快捷方式
- 注册登录后台守护
- 启动带壁纸的 Codex

安装选项：

```powershell
.\codex-wallpaper\install.ps1 -NoShortcuts
.\codex-wallpaper\install.ps1 -NoAutostart
.\codex-wallpaper\install.ps1 -NoLaunch
.\codex-wallpaper\install.ps1 -InstallDir "D:\Apps\CodexWallpaper"
```

## 卸载

```powershell
.\codex-wallpaper\install.ps1 -Uninstall
```

同时删除安装目录：

```powershell
.\codex-wallpaper\install.ps1 -Uninstall -RemoveData
```

## 工作原理

1. 启动器以 `--remote-debugging-port=9333` 启动 Codex。
2. 注入器通过 CDP 连接 Codex 页面。
3. 壁纸和悬浮 UI 被注入当前渲染层。
4. 无窗口守护程序在后台监控 Codex 实例、CDP、注入器进程和心跳。
5. 检测到普通 Codex 或注入器掉线时自动恢复。

## 数据与日志

安装后：

- 程序：`%LOCALAPPDATA%\CodexWallpaper\app`
- 配置：`%LOCALAPPDATA%\CodexWallpaper\app\codex-wallpaper\config.json`
- 日志与运行状态：`%LOCALAPPDATA%\CodexWallpaper\app\codex-wallpaper\.runtime`

## 安全说明

CDP 调试端口拥有很高的本机权限。

- 端口只监听 `127.0.0.1`
- 不要将调试端口暴露到局域网或公网
- 不要在共享、不受信任的电脑上长期保持调试端口开启
- 默认使用固定端口 `9333`；可以在 `config.json` 中修改

更多内容见 [SECURITY.md](SECURITY.md)。

## 开发与测试

```powershell
cd codex-wallpaper
npm test
```

构建本地二进制：

```powershell
.\codex-wallpaper\build-boot.ps1
.\codex-wallpaper\build-activate.ps1
.\codex-wallpaper\build-watchdog.ps1
```

## 已知限制

- Codex 大版本更新可能改变页面结构或启动方式，注入器可能需要适配。
- 非 H.264 编码或浏览器不支持的视频会回退到预览图。
- `scene` 壁纸只显示预览图或使用 Wallpaper Engine 原生播放。
- MyDockFinder 集成属于可选的本地环境适配，不属于默认安装流程。

## 许可证

[MIT](LICENSE)

第三方组件与商标说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。