'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildItem } = require('../lib/scan.cjs');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-scan-'));
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}

try {
  fs.writeFileSync(path.join(root, 'project.json'), JSON.stringify({ title: 'Packaged scene', type: 'scene', file: 'scene.json', preview: 'preview.jpg' }));
  fs.writeFileSync(path.join(root, 'scene.pkg'), Buffer.alloc(24, 1));
  fs.writeFileSync(path.join(root, 'preview.jpg'), Buffer.alloc(8, 2));
  const item = buildItem(root, 'scene-pkg', 'workshop');
  check('scene.pkg fallback', item?.file === path.join(root, 'scene.pkg') && item.bytes === 24);
  check('scene remains preview mode', item?.playMode === 'preview' && item?.playable === false);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}
console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
