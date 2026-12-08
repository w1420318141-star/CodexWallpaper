#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { CdpClient } = require('./lib/cdp.cjs');
const { loadConfig } = require('./lib/wallpaper.cjs');

const args = process.argv.slice(2);
const portArg = args.includes('--port') ? Number(args[args.indexOf('--port') + 1]) : null;
const config = loadConfig(path.join(__dirname, 'config.json'));
const port = portArg || Number(config.port) || 9333;

(async () => {
  const client = new CdpClient(port, { log: () => {} });
  try {
    const target = await client.findTarget(3000);
    await client.connect(target);
    await client.evaluate('window.__codexWallpaperState?.cleanup?.(true)');
    console.log('Removed Codex wallpaper injection.');
  } catch (error) {
    console.log(`Codex injection was not attached: ${error.message}`);
  } finally {
    client.close();
  }
  const pidFile = path.join(__dirname, '.runtime', 'injector.pid');
  try {
    const pid = Number(fs.readFileSync(pidFile, 'utf8').trim());
    if (pid) process.kill(pid);
  } catch { /* injector not running */ }
  try { fs.rmSync(pidFile, { force: true }); } catch { /* ignore */ }
})();
