'use strict';
const { installWallpaperUi } = require('../lib/ui.cjs');
const { nextItem, publicCatalog } = require('../lib/catalog.cjs');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) failures += 1;
}

const source = installWallpaperUi.toString();
check('mascot avatar is injected', source.includes('cwui-avatar') && source.includes('cwui-avatar-image'));
check('library and settings tabs exist', source.includes('data-tab="library"') && source.includes('data-tab="appearance"') && source.includes('data-tab="playback"'));
check('wallpaper actions exist', source.includes("type: 'select'") && source.includes("type: 'thumbnails'"));
check('appearance controls exist', source.includes('panelOpacity') && source.includes('blurPx') && source.includes('wallpaperClarity') && source.includes('fontColor') && source.includes('reset-style'));
check('appearance art can be replaced', source.includes('data-art-file') && source.includes('reset-art') && source.includes('artDataUrl'));
check('about tab includes version, update and support', source.includes('data-tab="about"') && source.includes('data-action="check-update"') && source.includes('data-action="toggle-support"') && source.includes('wechatQr'));
check('playback and rotation controls exist', source.includes("type: 'toggle-play'") && source.includes("type: 'rotation'"));
check('avatar drag position is persisted', source.includes('__cw_avatar_position'));
check('wallpaper grid has an independent scrollbar', source.includes('grid-auto-rows:max-content') && source.includes('overflow-y:auto!important'));

const inventory = {
  total: 2,
  portableCount: 1,
  counts: { scene: 1, video: 1, web: 0, application: 0 },
  wallpapers: [
    { id: '1', title: 'Video', type: 'video', playMode: 'video', playable: true, tags: ['Anime'], bytes: 2048, preview: 'preview.jpg' },
    { id: '2', title: 'Scene', type: 'scene', playMode: 'preview', playable: false, tags: [], bytes: 1024, preview: 'scene.jpg' },
  ],
};
const catalog = publicCatalog(inventory);
check('catalog exposes all wallpapers', catalog.total === 2 && catalog.items[0].title === 'Video' && catalog.items[0].hasPreview === true);
check('next wallpaper follows sequence', nextItem(inventory, '1').id === '2' && nextItem(inventory, '2').id === '1');

console.log(failures ? `${failures} FAILED` : 'ALL PASS');
process.exit(failures ? 1 : 0);