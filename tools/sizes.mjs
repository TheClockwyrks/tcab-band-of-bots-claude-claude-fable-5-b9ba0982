import { chromium } from 'playwright'; import http from 'http'; import fs from 'fs'; import path from 'path';
const root = path.resolve('dist'); const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.json': 'application/json', '.wav': 'audio/wav' };
const srv = http.createServer((req, res) => { let p = decodeURIComponent(req.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); });
await new Promise(r => srv.listen(8129, r));
const browser = await chromium.launch({ args: ['--no-sandbox'] });
for (const [w, h] of [[900, 560], [1920, 1080]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto('http://localhost:8129/index.html'); await page.waitForFunction(() => window.__lbs && window.__lbs.state === 'title', null, { timeout: 30000 });
  await page.evaluate(() => window.__lbs.toDrop()); await page.waitForTimeout(200); await page.evaluate(() => window.__lbs.startGame(2240, 2240)); await page.waitForTimeout(3500);
  await page.screenshot({ path: `/tmp/shots/size_${w}.png` }); await page.close();
}
await browser.close(); srv.close();
