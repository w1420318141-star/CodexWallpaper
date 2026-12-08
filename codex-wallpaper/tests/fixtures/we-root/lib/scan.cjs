'use strict';
const fs = require('node:fs');
const path = require('node:path');
const fixtureRoot = path.resolve(__dirname, '..', '..');
const video = path.join(fixtureRoot, 'sample-video.mp4');
const preview = path.join(fixtureRoot, 'sample-preview.png');
const wallpapers = [{
  id: 'fixture-video',
  title: 'Fixture Video',
  type: 'video',
  playMode: 'video',
  playable: true,
  file: video,
  preview,
  bytes: fs.statSync(video).size,
  source: 'fixture',
}];
function scan() {
  return {
    wallpapers,
    portableCount: 1,
    counts: { scene: 0, video: 1, web: 0, application: 0 },
  };
}
function findById(inventory, id) {
  return (inventory.wallpapers || []).find((item) => item.id === String(id)) || null;
}
module.exports = { scan, findById };
