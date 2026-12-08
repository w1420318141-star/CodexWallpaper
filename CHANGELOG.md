# Changelog

All notable changes to this project are documented here.

## [0.8.0] - 2026-12-08

### Added

- In-app wallpaper panel with library, search, filters, random and rotation
- Static images, animated GIF and video wallpapers
- FFmpeg + MediaSource streaming for large H.264 videos
- Floating mascot and draggable position persistence
- Theme, font color, panel/sidebar/composer opacity, clarity and blur controls
- Replaceable appearance illustration
- About page with version, update check, diagnostics and support entry
- Local wallpaper-engine companion module
- Unified per-user installer and uninstaller
- Silent native watchdog for login auto-start and recovery
- GitHub-ready documentation, security notes, licenses and CI

### Changed

- Launcher discovers Codex installations across WindowsApps locations
- Removed user-specific paths from active launch flow
- Background watchdog no longer creates visible PowerShell windows
- Improved compatibility with changing Codex CSS module class names

### Fixed

- Codex restart returning to a normal non-wallpaper instance
- Large videos incorrectly falling back to static previews
- White content surface in light theme
- Top fade stripe
- Composer container remaining opaque
- About tab DOM nesting