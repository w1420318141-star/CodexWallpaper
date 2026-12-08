#!/usr/bin/env node
/**
 * Install we-wallpaper as a real Codex plugin.
 * Creates a local marketplace, registers it with the Codex CLI, and installs/enables
 * we-wallpaper@we-local. A legacy standalone MCP registration is removed to avoid
 * duplicate tool namespaces.
 *
 * Usage: node install.mjs [--uninstall] [--keep-legacy]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOME = os.homedir();
const CODEX_HOME = process.env.CODEX_HOME || path.join(HOME, '.codex');
const MARKETPLACE_ID = 'we-local';
const PLUGIN_NAME = 'we-wallpaper';
const PLUGIN_ID = `${PLUGIN_NAME}@${MARKETPLACE_ID}`;
const MARKETPLACE_DIR = path.join(CODEX_HOME, 'plugins', 'local-marketplaces', MARKETPLACE_ID);
const MARKETPLACE_MANIFEST = path.join(MARKETPLACE_DIR, '.agents', 'plugins', 'marketplace.json');
const PLUGIN_LINK = path.join(MARKETPLACE_DIR, 'plugins', PLUGIN_NAME);
const CLI_ENV = { ...process.env, HOME, USERPROFILE: HOME, CODEX_HOME };
const log = (message) => process.stdout.write(message + '\n');

function findCodex() {
  const binRoot = path.join(process.env.LOCALAPPDATA || '', 'OpenAI', 'Codex', 'bin');
  const candidates = [];
  try {
    for (const entry of fs.readdirSync(binRoot, { withFileTypes: true })) {
      if (entry.isDirectory()) candidates.push(path.join(binRoot, entry.name, 'codex.exe'));
    }
  } catch { /* ignore */ }
  const existing = candidates.find((candidate) => fs.existsSync(candidate));
  if (existing) return existing;
  const found = spawnSync('where', ['codex'], { encoding: 'utf8', windowsHide: true, env: CLI_ENV });
  return String(found.stdout || '').split(/\r?\n/).map((line) => line.trim()).find((line) => line && fs.existsSync(line)) || null;
}

function runCodex(codex, args) {
  const result = spawnSync(codex, args, { encoding: 'utf8', windowsHide: true, env: CLI_ENV, timeout: 120000 });
  return { ok: result.status === 0, status: result.status, stdout: String(result.stdout || '').trim(), stderr: String(result.stderr || '').trim() };
}

function writeMarketplace() {
  fs.mkdirSync(path.dirname(MARKETPLACE_MANIFEST), { recursive: true });
  fs.mkdirSync(path.dirname(PLUGIN_LINK), { recursive: true });
  const manifest = {
    name: MARKETPLACE_ID,
    interface: { displayName: 'Local · Wallpaper' },
    plugins: [{
      name: PLUGIN_NAME,
      source: { source: 'local', path: `./plugins/${PLUGIN_NAME}` },
      policy: { authentication: 'ON_USE', installation: 'AVAILABLE' },
      category: 'Appearance',
    }],
  };
  fs.writeFileSync(MARKETPLACE_MANIFEST, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  if (fs.existsSync(PLUGIN_LINK)) {
    let target = null;
    try { target = fs.realpathSync(PLUGIN_LINK); } catch { /* ignore */ }
    if (target && path.resolve(target).toLowerCase() !== path.resolve(HERE).toLowerCase()) {
      fs.rmSync(PLUGIN_LINK, { recursive: true, force: true });
    }
  }
  if (!fs.existsSync(PLUGIN_LINK)) {
    try { fs.symlinkSync(HERE, PLUGIN_LINK, 'junction'); }
    catch { fs.cpSync(HERE, PLUGIN_LINK, { recursive: true }); }
  }
}

function removeOurLink() {
  if (!fs.existsSync(PLUGIN_LINK)) return;
  const resolved = path.resolve(PLUGIN_LINK);
  if (!resolved.startsWith(path.resolve(MARKETPLACE_DIR) + path.sep)) throw new Error(`refusing to remove unsafe path: ${resolved}`);
  fs.rmSync(resolved, { recursive: true, force: true });
}

function uninstall(codex) {
  if (codex) {
    const removed = runCodex(codex, ['plugin', 'remove', PLUGIN_ID, '--json']);
    log(`plugin remove: ${removed.ok ? 'ok' : (removed.stderr || removed.stdout || 'failed')}`);
    const marketRemoved = runCodex(codex, ['plugin', 'marketplace', 'remove', MARKETPLACE_ID]);
    log(`marketplace remove: ${marketRemoved.ok ? 'ok' : (marketRemoved.stderr || marketRemoved.stdout || 'failed')}`);
  }
  removeOurLink();
  log('uninstalled we-wallpaper; source files were kept in place');
}

function main() {
  const args = process.argv.slice(2);
  const codex = findCodex();
  log(`source : ${HERE}`);
  log(`codex  : ${codex || 'NOT FOUND'}`);
  if (!codex) {
    log('找不到 Codex CLI。请在 Codex 桌面端插件目录中手动导入本目录。');
    process.exitCode = 1;
    return;
  }
  if (args.includes('--uninstall')) { uninstall(codex); return; }

  if (!fs.existsSync(path.join(HERE, 'mcp', 'server.cjs'))) {
    log('安装失败：mcp/server.cjs 不存在');
    process.exitCode = 1;
    return;
  }

  writeMarketplace();
  log(`marketplace manifest -> ${MARKETPLACE_MANIFEST}`);

  const market = runCodex(codex, ['plugin', 'marketplace', 'add', MARKETPLACE_DIR, '--json']);
  log(`marketplace add: ${market.ok ? 'ok' : (market.stderr || market.stdout || 'failed')}`);
  if (!market.ok) { process.exitCode = 1; return; }

  const desiredVersion = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version;
  const before = runCodex(codex, ['plugin', 'list']);
  const existingLine = before.stdout.split(/\r?\n/).find((line) => line.includes(PLUGIN_ID)) || '';
  const currentVersion = (existingLine.match(/installed, enabled\s+(\S+)/) || [])[1];
  if (existingLine.includes('installed, enabled') && currentVersion === desiredVersion) {
    log(`plugin add: skipped (${desiredVersion} already installed)`);
  } else {
    const installed = runCodex(codex, ['plugin', 'add', PLUGIN_ID, '--json']);
    log(`plugin add: ${installed.ok ? 'ok' : (installed.stderr || installed.stdout || 'failed')}`);
    if (!installed.ok) { process.exitCode = 1; return; }
  }

  const list = runCodex(codex, ['plugin', 'list']);
  const listed = list.stdout.split(/\r?\n/).find((line) => line.includes(PLUGIN_ID)) || '(not listed)';
  log(`plugin list: ${listed.trim()}`);

  if (!args.includes('--keep-legacy')) {
    const mcp = runCodex(codex, ['mcp', 'list']);
    if (/\bwe_wallpaper\b/.test(mcp.stdout)) {
      const removed = runCodex(codex, ['mcp', 'remove', 'we_wallpaper']);
      log(`legacy mcp remove: ${removed.ok ? 'ok' : (removed.stderr || removed.stdout || 'skipped')}`);
    }
  }

  try {
    const { scan } = require('./lib/scan.cjs');
    const inv = scan();
    log(`scan: total=${inv.total}, portable=${inv.portableCount}, scene=${inv.counts.scene}, video=${inv.counts.video}, web=${inv.counts.web}`);
  } catch (error) {
    log(`scan check failed: ${error.message}`);
  }

  log('安装完成。重启 Codex 后，左侧导航栏会出现 Wallpaper Engine 图标，点击即可打开控制面板。');
}

main();
