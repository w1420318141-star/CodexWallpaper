'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.CODEX_WALLPAPER_WEWALL_ROOT = path.join(__dirname, 'fixtures', 'we-root');
const { loadConfig, resolveWallpaper } = require('../lib/wallpaper.cjs');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}

const config = loadConfig(path.join(__dirname, '..', 'config.json'));
check('config loads', config.port === 9333 && ['dark', 'light', 'current'].includes(config.theme) && /^#[0-9a-f]{6}$/i.test(config.fontColor));

const bomConfig = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'codex-wallpaper-bom-')), 'config.json');
fs.writeFileSync(bomConfig, '\uFEFF' + JSON.stringify({ ...config, followWallpaperEngineSelection: true, wallpaperId: null }));
const bomLoaded = loadConfig(bomConfig);
check('UTF-8 BOM config loads', bomLoaded.followWallpaperEngineSelection === true && bomLoaded.wallpaperId === null);
fs.rmSync(path.dirname(bomConfig), { recursive: true, force: true });

const video = resolveWallpaper({ id: 'fixture-video', config });
check('video item resolves', video.kind === 'video' && video.file.endsWith('.mp4'), video.title);
check('video has poster', Boolean(video.posterDataUrl?.startsWith('data:image/')));

const fallback = resolveWallpaper({ id: 'fixture-video', config: { ...config, videoMaxBytes: 1000 } });
check('oversized video falls back to preview', fallback.kind === 'image' || fallback.kind === 'gif');
check('fallback has data URL', Boolean(fallback.dataUrl?.startsWith('data:image/')));
check('oversized video exposes streaming source', Boolean(fallback.streamFile?.endsWith('.mp4')) && fallback.streamBytes > 1000);

console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);
