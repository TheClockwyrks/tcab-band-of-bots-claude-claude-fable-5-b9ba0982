// Asset loading. All URLs are relative (Vite base './').
const NAMES = ['bots', 'guns', 'items', 'tiles', 'props', 'decals', 'portraits', 'fx', 'crosshair'];
export const IMG = {};
export let PROPS = {};
export const PARTICLES = {};
export const BOT_CELL = 40, GUN_W = 32, GUN_H = 16, ITEM = 24, TILE = 32, PORTRAIT = 48;

function loadImage(url) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('failed ' + url)); im.src = url; }); }
export async function loadAssets(onProgress) {
  let done = 0; const total = NAMES.length + 2;
  const tick = () => { done++; onProgress && onProgress(done / total); };
  await Promise.all(NAMES.map(async n => { IMG[n] = await loadImage(`assets/${n}.png`); tick(); }));
  PROPS = {}; for (const p of await (await fetch('assets/props.json')).json()) PROPS[p.name] = p; tick();
  const pj = await (await fetch('assets/particles.json')).json(); Object.assign(PARTICLES, pj); tick();
  // white flash silhouette atlas for bots
  const c = document.createElement('canvas'); c.width = IMG.bots.width; c.height = IMG.bots.height; const g = c.getContext('2d');
  g.drawImage(IMG.bots, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height); IMG.botsFlash = c;
  // dark (dead) silhouettes
  const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; const dg = d.getContext('2d'); dg.drawImage(IMG.bots, 0, 0); dg.globalCompositeOperation = 'source-atop'; dg.fillStyle = 'rgba(20,20,26,0.75)'; dg.fillRect(0, 0, d.width, d.height); IMG.botsDark = d;
}
