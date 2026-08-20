import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8127, r));
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://localhost:8127/index.html'); await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
// click DEPLOY button for real (center-ish bottom): find via screenshot coords: button at cx-130..cx+130, y 0.68h..0.68h+56 in ui units
const r = await page.evaluate(async () => { const L = window.__lbs; await L.audio.init(); L.audio.playMusic('music_title'); L.audio.play('ui_click'); await new Promise(r => setTimeout(r, 300)); return { state: L.audio.ctx && L.audio.ctx.state, buffers: Object.keys(L.audio.buffers).length, music: L.audio.musicName, sr: L.audio.ctx.sampleRate }; });
console.log(JSON.stringify(r), 'errors', errors);
await browser.close(); srv.close();
