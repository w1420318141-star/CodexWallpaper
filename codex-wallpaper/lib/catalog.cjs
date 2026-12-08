'use strict';
/** Wallpaper catalog helpers shared by the injector and the in-app settings UI. */
const path = require('node:path');
const { wallpaperEngineRoot } = require('./wallpaper.cjs');

let scanner = null;
function loadScanner() {
  if (scanner) return scanner;
  const scanPath = path.join(wallpaperEngineRoot(), 'lib', 'scan.cjs');
  scanner = require(scanPath);
  return scanner;
}

function loadInventory() {
  return loadScanner().scan();
}

function publicCatalog(inventory) {
  const items = Array.isArray(inventory?.wallpapers) ? inventory.wallpapers : [];
  return {
    total: items.length,
    portableCount: Number(inventory?.portableCount) || 0,
    counts: inventory?.counts || { scene: 0, video: 0, web: 0, application: 0 },
    items: items.map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      playMode: item.playMode,
      playable: Boolean(item.playable),
      tags: Array.isArray(item.tags) ? item.tags.slice(0, 8) : [],
      contentrating: item.contentrating || null,
      bytes: Number(item.bytes) || 0,
      hasPreview: Boolean(item.preview),
      previewAnimated: /\.gif$/i.test(String(item.preview || '')),
      hasAnimatedPreview: Boolean(item.previewAnim),
      schemeColor: item.schemeColor || null,
    })),
  };
}

function findItem(inventory, id) {
  const key = String(id || '');
  const items = Array.isArray(inventory?.wallpapers) ? inventory.wallpapers : [];
  return items.find((item) => item.id === key) || null;
}

function nextItem(inventory, currentId, order = 'sequence') {
  const items = Array.isArray(inventory?.wallpapers) ? inventory.wallpapers : [];
  if (!items.length) return null;
  if (order === 'shuffle') {
    const candidates = items.filter((item) => item.id !== String(currentId || ''));
    return candidates[Math.floor(Math.random() * candidates.length)] || items[0];
  }
  const index = items.findIndex((item) => item.id === String(currentId || ''));
  return items[(index + 1 + items.length) % items.length] || items[0];
}

module.exports = { findItem, loadInventory, nextItem, publicCatalog };