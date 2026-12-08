'use strict';
/** Durable, tiny state store for the Codex wallpaper plugin. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const STATE_DIR = process.env.WE_WALLPAPER_HOME || path.join(os.homedir(), '.we-codex');
const STATE_FILE = path.join(STATE_DIR, 'state.json');

const DEFAULTS = {
  selectedId: null,
  port: 47821,
  terminalBackup: null,
  desktopBackup: null,
  history: [],
  rotation: {
    enabled: false,
    intervalSec: 300,
    order: 'shuffle',
    type: null,
    updatedAt: null,
  },
  lastApplied: null,
  updatedAt: null,
};

function readState() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) };
  } catch {
    return { ...DEFAULTS };
  }
}

function writeState(patch) {
  const next = { ...readState(), ...patch, updatedAt: new Date().toISOString() };
  try {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(next, null, 2));
  } catch {
    /* state is best-effort */
  }
  return next;
}

module.exports = { STATE_DIR, STATE_FILE, readState, writeState };
