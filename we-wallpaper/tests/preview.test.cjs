'use strict';
/** Verify bridge-safe preview data generation and caching. */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const testHome = fs.mkdtempSync(path.join(os.tmpdir(), 'we-wallpaper-preview-'));
process.env.WE_WALLPAPER_HOME = testHome;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}

(async () => {
  const { buildPreview, mimeType } = require('../lib/preview.cjs');
  const preview = path.join(testHome, 'preview.png');
  fs.writeFileSync(preview, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));
  const item = { id: 'preview-test', preview };

  const first = await buildPreview(item);
  const second = await buildPreview(item);
  const encoded = first.dataUrl.split(',')[1] || '';
  check('preview data URL', /^data:image\/(?:jpeg|png);base64,/.test(first.dataUrl), first.mimeType);
  check('preview has image bytes', encoded.length > 20 && first.bytes > 0);
  check('preview is cached', first.dataUrl === second.dataUrl);
  check('preview MIME mapping', mimeType('x.webp') === 'image/webp' && mimeType('x.svg') === 'image/svg+xml');

  let rejected = false;
  try { await buildPreview({ id: 'missing' }); } catch { rejected = true; }
  check('missing preview rejected', rejected);

  console.log(failures ? `${failures} FAILED` : 'ALL PASS');
  fs.rmSync(testHome, { recursive: true, force: true });
  process.exit(failures ? 1 : 0);
})().catch((error) => {
  console.error(error.stack || error.message);
  fs.rmSync(testHome, { recursive: true, force: true });
  process.exit(1);
});
