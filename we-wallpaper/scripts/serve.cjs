#!/usr/bin/env node
'use strict';
/** Standalone runner: serve the library UI and open the selected wallpaper. */
const { scan } = require('../lib/scan.cjs');
const { startServer } = require('../lib/serve.cjs');
const shell = require('../lib/shell.cjs');
const state = require('../lib/state.cjs');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

(async () => {
  const inventory = scan();
  if (!inventory.total) {
    process.stderr.write('没有找到 Wallpaper Engine 壁纸：检查 Steam 是否安装 WE（app 431960）\n');
    process.exit(1);
  }
  const rt = await startServer({ port: Number(flag('port', state.readState().port || 47821)), inventory });
  const selected = flag('id', state.readState().selectedId);
  process.stdout.write(`panel  : ${rt.url}/panel\n`);
  process.stdout.write(`player : ${rt.url}/live\n`);
  if (!args.includes('--no-open')) {
    const target = args.includes('--panel') || !selected ? `${rt.url}/panel` : `${rt.url}/live`;
    const launch = target.endsWith('/panel') ? shell.openPanel : shell.openPlayer;
    launch(target, { width: Number(flag('width', 1600)), height: Number(flag('height', 900)) });
  }
})();
