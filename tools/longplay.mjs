// Long headless run with an in-page autopilot + god mode, to capture late-game screenshots and perf.
import { chromium } from 'playwright';
import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8124, r));
fs.mkdirSync('/tmp/shots', { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = []; page.on('pageerror', e => errors.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
const secs = +(process.argv[2] || 240); const god = process.argv.includes('god');
await page.goto('http://localhost:8124/index.html');
await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
const diffArg = process.argv.find(a => a.startsWith('diff=')); if (diffArg) await page.evaluate((d) => localStorage.setItem('lbs_diff', d), diffArg.slice(5));
await page.reload(); await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
await page.evaluate(() => window.__lbs.toDrop()); await page.waitForTimeout(300);
await page.evaluate(() => window.__lbs.startGame(2240, 2240));
await page.evaluate(() => { window.__fps = []; let last = performance.now(); const loop = () => { const n = performance.now(); window.__fps.push(n - last); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
const t0 = Date.now(); let shot = 0; const marks = [20, 60, 100, 140, 180, 220, 260, 300];
while (Date.now() - t0 < secs * 1000) {
  const st = await page.evaluate((god) => {
    const L = window.__lbs; const g = L.game; if (!g || L.state !== 'play') return L.state; const p = g.player; const inp = L.input;
    if (god) { p.hp = p.maxHp; if (p.downed) { p.downed = false; } }
    // autopilot: toward next zone center, strafe; aim at nearest visible enemy
    const z = g.zone.next || g.zone; let best = null, bd = 420; g.nearby(p.x, p.y, 420, o => { if (o.squad !== p.squad && o.alive && !o.downed) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd && g.world.los(p.x, p.y, o.x, o.y)) { bd = d; best = o; } } });
    let mx = 0, my = 0; const dz = Math.hypot(z.cx - p.x, z.cy - p.y);
    if (dz > z.r * 0.4) { mx = (z.cx - p.x) / dz; my = (z.cy - p.y) / dz; } else { const a = g.time * 0.7; mx = Math.cos(a); my = Math.sin(a); }
    if (best && bd < 150) { mx = (p.x - best.x) / bd; my = (p.y - best.y) / bd; }
    inp.keys.clear(); if (mx > 0.3) inp.keys.add('d'); if (mx < -0.3) inp.keys.add('a'); if (my > 0.3) inp.keys.add('s'); if (my < -0.3) inp.keys.add('w');
    const R = L.renderer; const sx = ((best ? best.x : p.x + mx * 100) - R.camX) * R.zoom, sy = ((best ? best.y : p.y + my * 100) - R.camY) * R.zoom; inp.mouse.x = sx; inp.mouse.y = sy; inp.mouse.down = !!best;
    if (Math.random() < 0.02) { const k = String(1 + ((Math.random() * 4) | 0)); inp.pressed.add(k); }
    return L.state;
  }, god);
  if (st === 'end') { await page.waitForTimeout(1800); await page.screenshot({ path: '/tmp/shots/long_end.png' }); break; }
  const el = (Date.now() - t0) / 1000; if (shot < marks.length && el > marks[shot]) { await page.screenshot({ path: `/tmp/shots/long_${marks[shot]}.png` }); shot++; }
  await page.waitForTimeout(150);
}
const info = await page.evaluate(() => { const g = window.__lbs.game; const f = window.__fps.slice(10); const avg = f.reduce((a, b) => a + b, 0) / f.length; const sorted = [...f].sort((a, b) => a - b); return { state: window.__lbs.state, time: g.time | 0, squadsAlive: g.squadsAlive, alive: g.bots.filter(b => b.alive).length, kills: g.kills, avgFrameMs: +avg.toFixed(2), p99: sorted[Math.floor(sorted.length * 0.99)], worst: sorted[sorted.length - 1], over: g.over, won: g.won, placement: g.placement, phase: g.zone.phase, particles: undefined }; });
console.log(JSON.stringify(info)); console.log('errors:', errors.slice(0, 5));
await browser.close(); srv.close();
