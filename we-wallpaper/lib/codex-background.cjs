'use strict';
/** Show a Wallpaper Engine pop-out behind a translucent Codex window. */
const shell = require('./shell.cjs');
const state = require('./state.cjs');

const DEFAULT_LOCATION = 'MonitorPositionL0T0';

function normalizeLocation(value) {
  const location = String(value || DEFAULT_LOCATION);
  return /^Monitor(PositionL-?\d+T-?\d+|\d+)$/.test(location) ? location : DEFAULT_LOCATION;
}

function publicStatus() {
  const current = state.readState().codexBackground || {};
  return {
    enabled: Boolean(current.enabled),
    mode: 'popout',
    desktopWallpaperChanged: false,
    itemId: current.itemId || null,
    title: current.title || null,
    opacity: current.opacity || 0.82,
    location: current.location || DEFAULT_LOCATION,
    appliedAt: current.appliedAt || null,
  };
}

async function apply({ inventory, item, opacity = 0.82, location = DEFAULT_LOCATION } = {}) {
  if (!inventory?.installDir) return { ok: false, error: 'Wallpaper Engine installation directory not found' };
  if (!item?.file) return { ok: false, error: 'selected wallpaper has no playable file for Wallpaper Engine' };
  const current = state.readState().codexBackground || {};
  const safeOpacity = Math.max(0.35, Math.min(1, Number(opacity) || 0.82));
  const targetLocation = current.enabled ? normalizeLocation(current.location) : normalizeLocation(location);

  const popout = await shell.openWallpaperEnginePopout(inventory.installDir, item.file);
  if (!popout.ok) return popout;

  const windowResult = await shell.applyCodexWindowOpacity(safeOpacity, current.enabled ? current.window : null);
  if (!windowResult.ok) {
    await shell.closeWallpaperEnginePopout(popout.hwnd);
    return windowResult;
  }

  const windowState = { ...windowResult, backgroundHwnd: popout.hwnd, backgroundPid: popout.pid };
  const next = {
    enabled: true,
    itemId: item.id,
    title: item.title,
    file: item.file,
    location: targetLocation,
    opacity: safeOpacity,
    window: windowState,
    appliedAt: new Date().toISOString(),
  };
  state.writeState({ codexBackground: next, lastApplied: { target: 'codex-background', itemId: item.id, opacity: safeOpacity } });
  return {
    ok: true,
    mode: 'popout',
    desktopWallpaperChanged: false,
    wallpaper: { id: item.id, title: item.title, type: item.type, file: item.file },
    opacity: safeOpacity,
    wallpaperEngine: { ok: true, popout },
    codexWindow: windowState,
  };
}

async function restore() {
  const current = state.readState().codexBackground;
  if (!current?.enabled) return { ok: true, restored: false, note: 'Codex background is not enabled' };
  const windowResult = await shell.restoreCodexWindowOpacity(current.window);
  const popoutResult = await shell.closeWallpaperEnginePopout(current.window?.backgroundHwnd);
  const windowAlreadyGone = !windowResult.ok && /main window not found/i.test(String(windowResult.error || ''));
  if (!windowResult.ok && !windowAlreadyGone) {
    return { ...windowResult, restored: false, wallpaperPopout: popoutResult };
  }
  if (!popoutResult.ok) {
    return { ...popoutResult, restored: false, codexWindow: windowResult };
  }
  state.writeState({
    codexBackground: {
      enabled: false,
      itemId: null,
      title: null,
      opacity: current.opacity || 0.82,
      location: current.location || DEFAULT_LOCATION,
      window: null,
      restoredAt: new Date().toISOString(),
    },
    lastApplied: { target: 'codex-background', action: 'restore' },
  });
  return {
    ok: true,
    restored: true,
    desktopWallpaperChanged: false,
    codexWindow: windowAlreadyGone ? { ok: true, restored: false, note: 'Codex window had already closed' } : windowResult,
    wallpaperPopout: popoutResult,
  };
}

module.exports = { DEFAULT_LOCATION, apply, restore, status: publicStatus };
