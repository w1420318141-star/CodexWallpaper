'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { CdpClient } = require('./lib/cdp.cjs');

const port = 9333;
const logPath = path.join(__dirname, '.runtime', 'open-panel.log');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function log(message) {
  fs.mkdirSync(path.dirname(logPath), { recursive: true });
  fs.appendFileSync(logPath, `${new Date().toISOString()} ${message}\n`);
}

(async () => {
  log('waiting for Codex wallpaper UI');
  const deadline = Date.now() + 120000;
  let lastError = '';
  while (Date.now() < deadline) {
    const client = new CdpClient(port);
    try {
      const target = await client.findTarget(1500);
      await client.connect(target);
      for (let attempt = 0; attempt < 30; attempt += 1) {
        const state = await client.evaluate(`(() => {
          const ui = window.__codexWallpaperUi;
          if (!ui || typeof ui.open !== 'function') return { ready: false };
          ui.open();
          const overlay = document.querySelector('.cwui-overlay');
          return {
            ready: true,
            opened: overlay?.classList.contains('is-open') === true,
            hidden: overlay?.getAttribute('aria-hidden')
          };
        })()`);
        if (state?.ready) {
          log(`panel opened=${state.opened} aria-hidden=${state.hidden}`);
          client.close();
          process.exit(state.opened ? 0 : 1);
        }
        await sleep(500);
      }
    } catch (error) {
      lastError = error.message;
      client.close();
      await sleep(1000);
    }
  }
  log(`timed out: ${lastError}`);
  process.exit(1);
})().catch((error) => {
  log(`fatal: ${error.stack || error}`);
  process.exit(1);
});