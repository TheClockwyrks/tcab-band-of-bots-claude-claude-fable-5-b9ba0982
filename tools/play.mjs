// Headless smoke test: serves dist/, loads the game, drives a match, saves screenshots to /tmp/shots.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav', '.css': 'text/css' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8123, r));
fs.mkdirSync('/tmp/shots', { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.text()); }); page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
const secs = +(process.argv[2] || 30);
await page.goto('http://localhost:8123/sub/path/../../index.html');
await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
await page.screenshot({ path: '/tmp/shots/title.png' });
// click deploy
await page.mouse.move(640, 400); await page.mouse.click(640, 400); // anywhere to focus
await page.evaluate(() => window.__lbs.toDrop());
await page.waitForTimeout(500); await page.screenshot({ path: '/tmp/shots/drop.png' });
await page.evaluate(() => { const { game } = window.__lbs; window.__lbs.startGame(1600, 1600); });
await page.waitForTimeout(500);
// drive: move around, shoot toward mouse, use commands occasionally
const t0 = Date.now(); let shot = 0; let frames = 0;
await page.evaluate(() => { window.__fps = []; let last = performance.now(); const loop = () => { const n = performance.now(); window.__fps.push(n - last); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
const keys = ['w', 'a', 's', 'd'];
while (Date.now() - t0 < secs * 1000) {
  const k = keys[(Math.random() * 4) | 0]; await page.keyboard.down(k); await page.mouse.move(300 + Math.random() * 700, 200 + Math.random() * 400);
  if (Math.random() < 0.6) { await page.mouse.down(); await page.waitForTimeout(300); await page.mouse.up(); } else await page.waitForTimeout(300);
  await page.keyboard.up(k);
  if (Math.random() < 0.1) await page.keyboard.press(String(1 + ((Math.random() * 4) | 0)));
  if (Math.random() < 0.1) await page.keyboard.press('q');
  if (Math.random() < 0.05) await page.keyboard.press(' ');
  if ((Date.now() - t0) / 1000 > shot * 10) { await page.screenshot({ path: `/tmp/shots/play${shot}.png` }); shot++; }
  const st = await page.evaluate(() => window.__lbs.state); if (st === 'end') { await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/shots/end.png' }); break; }
}
const info = await page.evaluate(() => { const g = window.__lbs.game; const f = window.__fps.slice(10); const avg = f.reduce((a, b) => a + b, 0) / f.length; const worst = Math.max(...f); return { state: window.__lbs.state, time: g.time, squadsAlive: g.squadsAlive, alive: g.bots.filter(b => b.alive).length, bullets: g.bullets.length, playerHp: g.player.hp, kills: g.kills, avgFrameMs: avg, worstFrameMs: worst, over: g.over, won: g.won, placement: g.placement, zone: { r: g.zone.r, phase: g.zone.phase }, allies: g.allies.map(a => ({ n: a.name, hp: a.hp | 0, alive: a.alive, downed: a.downed, w: a.weapon, d: Math.hypot(a.x - g.player.x, a.y - g.player.y) | 0 })) }; });
console.log(JSON.stringify(info, null, 1));
console.log('errors:', errors.slice(0, 10));
await browser.close(); srv.close();
