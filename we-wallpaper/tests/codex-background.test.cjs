'use strict';
/** Unit coverage for the pop-out based Codex background lifecycle. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-codex-bg-'));
process.env.WE_WALLPAPER_HOME = testHome;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}

let restoreWindowResult = { ok: true, restored: true, hwnd: '0x10' };
let closePopoutResult = { ok: true, closed: true, hwnd: '0x20' };
let closeCalls = 0;
let openCalls = 0;

const shellPath = require.resolve('../lib/shell.cjs');
require.cache[shellPath] = {
  id: shellPath,
  filename: shellPath,
  loaded: true,
  exports: {
    async openWallpaperEnginePopout() {
      openCalls += 1;
      return { ok: true, hwnd: '0x20', pid: 2020, x: 10, y: 20, width: 1200, height: 800 };
    },
    async applyCodexWindowOpacity(opacity) {
      return {
        ok: true,
        hwnd: '0x10',
        pid: 1010,
        width: 1200,
        height: 800,
        opacity,
        alpha: Math.round(opacity * 255),
        originalExStyle: '0x240100',
        wasLayered: false,
        originalAlpha: 255,
      };
    },
    async restoreCodexWindowOpacity() { return restoreWindowResult; },
    async closeWallpaperEnginePopout() {
      closeCalls += 1;
      return closePopoutResult;
    },
  },
};

const background = require('../lib/codex-background.cjs');
const state = require('../lib/state.cjs');
const inventory = { installDir: 'C:\\WallpaperEngine' };
const item = { id: 'wall-1', title: 'Test wallpaper', type: 'scene', file: 'C:\\wall.mpkg' };

(async () => {
  const applied = await background.apply({ inventory, item, opacity: 0.82 });
  check('apply succeeds', applied.ok === true, JSON.stringify(applied).slice(0, 180));
  check('apply uses pop-out mode', applied.mode === 'popout' && applied.desktopWallpaperChanged === false);
  check('apply stores enabled state', state.readState().codexBackground?.enabled === true && openCalls === 1);

  const restored = await background.restore();
  check('restore closes pop-out', restored.ok === true && closeCalls === 1, JSON.stringify(restored).slice(0, 180));
  check('restore clears enabled state', state.readState().codexBackground?.enabled === false);

  restoreWindowResult = { ok: false, error: 'Codex main window not found' };
  closePopoutResult = { ok: true, closed: false, hwnd: null };
  state.writeState({
    codexBackground: {
      enabled: true,
      itemId: item.id,
      title: item.title,
      opacity: 0.82,
      window: { hwnd: '0xdead', backgroundHwnd: '0xbeef' },
    },
  });
  const staleRestore = await background.restore();
  check('closed Codex does not block cleanup', staleRestore.ok === true && state.readState().codexBackground?.enabled === false);

  restoreWindowResult = { ok: true, restored: true, hwnd: '0x10' };
  closePopoutResult = { ok: false, error: 'pop-out close failed' };
  state.writeState({ codexBackground: { enabled: true, itemId: item.id, title: item.title, window: { hwnd: '0x10', backgroundHwnd: '0x20' } } });
  const failedRestore = await background.restore();
  check('close failure is reported', failedRestore.ok === false && state.readState().codexBackground?.enabled === true);

  console.log(failures ? `${failures} FAILED` : 'ALL PASS');
  fs.rmSync(testHome, { recursive: true, force: true });
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error.stack || error.message);
  fs.rmSync(testHome, { recursive: true, force: true });
  process.exit(1);
});
