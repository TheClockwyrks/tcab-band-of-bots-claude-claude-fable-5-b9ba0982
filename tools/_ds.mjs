import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8126, r));
const browser = await chromium.launch({ args: ['--no-sandbox'] }); const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto('http://localhost:8126/index.html'); await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
await page.evaluate(() => window.__lbs.toDrop()); await page.mouse.move(700, 400); await page.waitForTimeout(400); await page.screenshot({ path: '/tmp/shots/drop2.png' });
await browser.close(); srv.close();
