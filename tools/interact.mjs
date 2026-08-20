// Interaction tests: ping-focus, loot-fetch ping, E-revive, map click order, stance keys.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8125, r));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
await page.goto('http://localhost:8125/index.html');
await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
await page.evaluate(() => window.__lbs.toDrop()); await page.waitForTimeout(200);
await page.evaluate(() => window.__lbs.startGame(2240, 2240)); await page.waitForTimeout(2600);
const results = {};
// 1. ping enemy -> focus
results.focus = await page.evaluate(async () => { const L = window.__lbs, g = L.game, p = g.player; const e = g.bots.find(b => b.squad.id === 1 && b.alive); e.x = p.x + 150; e.y = p.y; await new Promise(r => setTimeout(r, 100)); const R = L.renderer; const sx = (e.x - R.camX) * R.zoom, sy = (e.y - R.camY) * R.zoom; L.input.mouse.x = sx; L.input.mouse.y = sy; L.input.pressed.add('q'); await new Promise(r => setTimeout(r, 100)); return { focus: g.focusTarget === e, marker: g.pingMarker && g.pingMarker.kind }; });
// 2. ping loot -> fetch
results.loot = await page.evaluate(async () => { const L = window.__lbs, g = L.game, p = g.player; const l = g.loot.find(l => !l.taken); l.x = p.x - 140; l.y = p.y + 30; const R = L.renderer; L.input.mouse.x = (l.x - R.camX) * R.zoom; L.input.mouse.y = (l.y - R.camY) * R.zoom; await new Promise(r => setTimeout(r, 500)); L.input.mouse.x = (l.x - R.camX) * R.zoom; L.input.mouse.y = (l.y - R.camY) * R.zoom; L.input.pressed.add('q'); await new Promise(r => setTimeout(r, 100)); return { marker: g.pingMarker && g.pingMarker.kind, fetcher: g.allies.some(a => a.lootTarget === l) }; });
// 3. ground ping -> hold/move
results.move = await page.evaluate(async () => { const L = window.__lbs, g = L.game, p = g.player; const R = L.renderer; L.input.mouse.x = (p.x + 200 - R.camX) * R.zoom; L.input.mouse.y = (p.y + 200 - R.camY) * R.zoom; L.input.pressed.add('q'); await new Promise(r => setTimeout(r, 100)); return { marker: g.pingMarker && g.pingMarker.kind, stance: g.stance, hold: g.allies.map(a => [a.holdX | 0, a.holdY | 0]) }; });
// 4. stance keys
for (const k of ['1', '3', '4', '2']) { await page.keyboard.press(k); await page.waitForTimeout(60); }
results.stance = await page.evaluate(() => window.__lbs.game.stance);
// 5. revive with E
results.revive = await page.evaluate(async () => { const L = window.__lbs, g = L.game, p = g.player; const a = g.allies[0]; a.downed = true; a.hp = 0; a.downTimer = 20; a.downHp = 55; a.x = p.x + 20; a.y = p.y; L.input.keys.add('e'); await new Promise(r => setTimeout(r, 3600)); L.input.keys.delete('e'); return { downed: a.downed, hp: a.hp | 0, prog: a.reviveProg }; });
// 6. tab map + click
await page.keyboard.press('Tab'); await page.waitForTimeout(150); await page.screenshot({ path: '/tmp/shots/map.png' });
results.map = await page.evaluate(async () => { const L = window.__lbs; const bm = L.hud ? L.hud.bigMap : null; return { open: !!document && true, bm: !!bm }; });
await page.mouse.click(640, 400); await page.waitForTimeout(150);
results.mapclick = await page.evaluate(() => { const g = window.__lbs.game; return { marker: g.pingMarker && g.pingMarker.kind, stance: g.stance, mx: g.pingMarker && (g.pingMarker.x | 0) }; });
// 7. pause
await page.keyboard.press('Escape'); await page.waitForTimeout(150); await page.screenshot({ path: '/tmp/shots/pause.png' }); results.pause = await page.evaluate(() => window.__lbs.state); await page.keyboard.press('Escape'); await page.waitForTimeout(100); results.resume = await page.evaluate(() => window.__lbs.state);
// 8. player death -> spectate; then wipe squad -> end screen
results.spectate = await page.evaluate(async () => { const L = window.__lbs, g = L.game; g.kill(g.player, null); await new Promise(r => setTimeout(r, 300)); const spec = g.spectating && L.state === 'play'; for (const a of g.allies) if (a.alive) g.kill(a, null); await new Promise(r => setTimeout(r, 300)); return { spec, state: L.state, over: g.over, placement: g.placement }; });
await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/shots/end_lose.png' });
console.log(JSON.stringify(results, null, 1)); console.log('errors', errors);
await browser.close(); srv.close();
