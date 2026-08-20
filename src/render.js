import { IMG, PROPS, BOT_CELL, GUN_W, GUN_H, ITEM, TILE, PORTRAIT } from './assets.js';
import { MAP, WEAPONS, BOT_R, ZONE_PHASES, DOWN_TIME } from './config.js';
import { clamp, lerp, dist, TAU } from './util.js';

const CHUNK = 640, NCH = MAP / CHUNK;
export const PAL_HEX = ['#2ee6ff', '#ff3b3b', '#ff8c1a', '#ff3fd1', '#ffd21e', '#a35bff', '#7dff3a'];
const WCOL = WEAPONS.map(w => w.color);
const ITEM_IDX = { weapon: 0, shield: 2, health: 3, boost: 5 };

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas; this.g = canvas.getContext('2d', { alpha: false });
    this.chunks = null; this.decals = []; this.camX = 0; this.camY = 0; this.zoom = 1; this.vw = 1280; this.vh = 720;
    this.floaters = []; this.arcs = []; // damage numbers etc {x,y,t,text,color}
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * dpr); this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px';
    // logical view: ~760 world px tall
    this.zoom = (this.canvas.height / 780);
    this.vw = this.canvas.width / this.zoom; this.vh = this.canvas.height / this.zoom;
    this.dpr = dpr;
  }
  // ---------- world pre-render ----------
  buildWorld(world) {
    this.world = world; this.chunks = new Map(); this.decals = [];
    // minimap terrain image (downscaled directly from tiles)
    const mm = document.createElement('canvas'); mm.width = 224; mm.height = 224; const mg = mm.getContext('2d'); const TN = world.TN; const k = 224 / TN;
    for (let ty = 0; ty < TN; ty++) for (let tx = 0; tx < TN; tx++) { const i = world.tiles[ty * TN + tx]; mg.drawImage(IMG.tiles, i * TILE + 12, 12, 8, 8, tx * k, ty * k, k + 0.5, k + 0.5); }
    for (const p of world.props) { const pr = PROPS[p.name]; mg.drawImage(IMG.props, pr.x, pr.y, pr.w, pr.h, (p.x - pr.w / 2) * k / TILE, (p.y - pr.h / 2) * k / TILE, Math.max(1.5, pr.w * k / TILE), Math.max(1.5, pr.h * k / TILE)); }
    mg.fillStyle = 'rgba(10,12,18,0.35)'; mg.fillRect(0, 0, 224, 224);
    this.minimapImg = mm;
  }
  chunk(cx, cy) {
    const key = cy * NCH + cx; let c = this.chunks.get(key); if (c) return c;
    const world = this.world;
    {
      c = document.createElement('canvas'); c.width = CHUNK; c.height = CHUNK; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      const ox = cx * CHUNK, oy = cy * CHUNK; const TN = world.TN;
      for (let ty = oy / TILE; ty < (oy + CHUNK) / TILE; ty++) for (let tx = ox / TILE; tx < (ox + CHUNK) / TILE; tx++) { const i = world.tiles[ty * TN + tx]; g.drawImage(IMG.tiles, i * TILE, 0, TILE, TILE, tx * TILE - ox, ty * TILE - oy, TILE, TILE); }
      for (const d of world.decor) { if (d.x >= ox - TILE && d.x < ox + CHUNK && d.y >= oy - TILE && d.y < oy + CHUNK) g.drawImage(IMG.tiles, d.i * TILE, TILE, TILE, TILE, d.x - ox, d.y - oy, TILE, TILE); }
      // subtle vignette noise / ambient occlusion around props
      for (const p of world.props) { const pr = PROPS[p.name]; const px = p.x - pr.w / 2, py = p.y - pr.h / 2 + 4; if (px + pr.w < ox - 8 || px > ox + CHUNK + 8 || py + pr.h < oy - 8 || py > oy + CHUNK + 8) continue; g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(p.x - ox, p.y - oy + pr.h / 2 - 2, pr.w / 2 + 2, 6 + pr.h * 0.15, 0, 0, TAU); g.fill(); }
      for (const p of world.props) { const pr = PROPS[p.name]; const px = p.x - pr.w / 2, py = p.y - pr.h / 2; if (px + pr.w < ox || px > ox + CHUNK || py + pr.h < oy || py > oy + CHUNK) continue; g.drawImage(IMG.props, pr.x, pr.y, pr.w, pr.h, Math.round(px - ox), Math.round(py - oy), pr.w, pr.h); }
    }
    this.chunks.set(key, c);
    if (this.chunks.size > 20) { const first = this.chunks.keys().next().value; this.chunks.delete(first); }
    return c;
  }
  addDecal(idx, x, y, rot = 0, s = 1, bot = null) { this.decals.push({ idx, x, y, rot, s, bot: bot ? { chassis: bot.chassis, pal: bot.pal } : null }); if (this.decals.length > 260) this.decals.shift(); }
  floater(x, y, text, color, size = 13) { this.floaters.push({ x, y, t: 0, text, color, size, vy: -40 - Math.random() * 20, vx: (Math.random() - 0.5) * 30 }); if (this.floaters.length > 60) this.floaters.shift(); }
  // ---------- camera ----------
  updateCamera(game, input, dt) {
    let p = game.player;
    if (!p.alive) { const a = game.allies.find(a => a.alive && !a.downed) || game.allies.find(a => a.alive); if (a) p = a; }
    const aimX = this.camX + input.mouse.x / this.zoom, aimY = this.camY + input.mouse.y / this.zoom;
    const lx = p.isPlayer ? clamp(aimX - p.x, -300, 300) * 0.18 : 0, ly = p.isPlayer ? clamp(aimY - p.y, -300, 300) * 0.18 : 0;
    const tx = p.x + lx - this.vw / 2, ty = p.y + ly - this.vh / 2;
    const k = 1 - Math.pow(0.0005, dt);
    this.camX = lerp(this.camX, tx, k); this.camY = lerp(this.camY, ty, k);
    if (game.shake > 0) { this.camX += (Math.random() - 0.5) * game.shake; this.camY += (Math.random() - 0.5) * game.shake; }
  }
  worldFromScreen(sx, sy) { return [this.camX + sx / this.zoom, this.camY + sy / this.zoom]; }
  // ---------- frame ----------
  drawWorld(game, particles, input, dt, timeNow) {
    const g = this.g; const z = this.zoom; const W = this.canvas.width, H = this.canvas.height;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0b0d12'; g.fillRect(0, 0, W, H);
    g.setTransform(z, 0, 0, z, 0, 0); g.imageSmoothingEnabled = false;
    const cx = this.camX, cy = this.camY, vw = this.vw, vh = this.vh;
    g.save(); g.translate(-Math.round(cx), -Math.round(cy));
    // chunks
    const c0x = clamp((cx / CHUNK) | 0, 0, NCH - 1), c1x = clamp(((cx + vw) / CHUNK) | 0, 0, NCH - 1), c0y = clamp((cy / CHUNK) | 0, 0, NCH - 1), c1y = clamp(((cy + vh) / CHUNK) | 0, 0, NCH - 1);
    for (let yy = c0y; yy <= c1y; yy++) for (let xx = c0x; xx <= c1x; xx++) g.drawImage(this.chunk(xx, yy), xx * CHUNK, yy * CHUNK);
    // map edge
    g.strokeStyle = '#ff3b3b'; g.lineWidth = 3; g.strokeRect(4, 4, MAP - 8, MAP - 8);
    // decals
    for (const d of this.decals) { if (d.x < cx - 60 || d.x > cx + vw + 60 || d.y < cy - 60 || d.y > cy + vh + 60) continue; g.save(); g.translate(d.x, d.y); g.rotate(d.rot); g.scale(d.s, d.s); if (d.bot) { g.drawImage(IMG.decals, 48, 0, 48, 48, -24, -24, 48, 48); g.globalAlpha = 0.85; g.drawImage(IMG.botsDark, 0, (d.bot.pal * 4 + d.bot.chassis) * BOT_CELL, BOT_CELL, BOT_CELL, -20, -20, BOT_CELL, BOT_CELL); g.globalAlpha = 1; g.drawImage(IMG.decals, 96, 0, 48, 48, -24, -24, 48, 48); } else g.drawImage(IMG.decals, d.idx * 48, 0, 48, 48, -24, -24, 48, 48); g.restore(); }
    // supply drops
    for (const s of game.supplyDrops) { if (s.landed) { g.save(); g.translate(s.x, s.y); g.drawImage(IMG.items, 4 * ITEM, 0, ITEM, ITEM, -18, -30, 36, 36); g.restore(); } else { const h = 1 - s.t / 4; g.save(); g.translate(s.x, s.y); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(0, 4, 14 * (1 - h * 0.5), 6 * (1 - h * 0.5), 0, 0, TAU); g.fill(); g.translate(0, -h * 520); g.drawImage(IMG.items, 4 * ITEM, 0, ITEM, ITEM, -18, -30, 36, 36); g.strokeStyle = '#ffd3a3'; g.lineWidth = 2; g.beginPath(); g.arc(0, -60, 34, Math.PI, TAU); g.moveTo(-34, -60); g.lineTo(-8, -28); g.moveTo(34, -60); g.lineTo(8, -28); g.stroke(); g.restore(); } }
    // loot
    for (const l of game.loot) { if (l.x < cx - 30 || l.x > cx + vw + 30 || l.y < cy - 30 || l.y > cy + vh + 30) continue; const bob = Math.sin(l.bob) * 2; g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.ellipse(l.x, l.y + 8, 9, 4, 0, 0, TAU); g.fill(); let idx = ITEM_IDX[l.kind]; if (l.kind === 'weapon') idx = WEAPONS[l.wpn].tier >= 2 ? 1 : 0; if (l.kind === 'weapon') { const col = WCOL[l.wpn]; g.fillStyle = col; g.globalAlpha = 0.35 + 0.2 * Math.sin(l.bob * 2); g.beginPath(); g.arc(l.x, l.y + bob - 2, 14, 0, TAU); g.fill(); g.globalAlpha = 1; } g.drawImage(IMG.items, idx * ITEM, 0, ITEM, ITEM, l.x - 12, l.y - 14 + bob, ITEM, ITEM); if (l.kind === 'weapon') { g.save(); g.translate(l.x, l.y - 2 + bob); g.rotate(-0.6); g.drawImage(IMG.guns, 0, l.wpn * GUN_H, GUN_W, GUN_H, -14, -6, 28, 14); g.restore(); } }
    // bots: downed first
    const vis = []; game.bots.forEach(b => { if (b.alive && b.x > cx - 50 && b.x < cx + vw + 50 && b.y > cy - 50 && b.y < cy + vh + 50) vis.push(b); });
    vis.sort((a, b) => (a.downed === b.downed ? a.y - b.y : a.downed ? -1 : 1));
    for (const b of vis) this.drawBot(g, b, game, timeNow);
    // medic beams
    for (const b of vis) if (b.healTarget && !b.downed) { const t = b.healTarget; g.strokeStyle = 'rgba(120,255,160,0.7)'; g.lineWidth = 2; g.setLineDash([6, 6]); g.lineDashOffset = -timeNow * 40; g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(t.x, t.y); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(120,255,160,0.5)'; g.beginPath(); g.arc(t.x, t.y, 16 + Math.sin(timeNow * 8) * 2, 0, TAU); g.stroke(); }
    // rail trails
    for (const b of game.bullets) if (b.w.id === 3 && b.x0 !== undefined) { if (b.x < cx - 500 && b.x0 < cx - 500) continue; const dl = Math.hypot(b.x - b.x0, b.y - b.y0); const L = Math.min(dl, 260); const tx = b.x - (b.x - b.x0) / (dl || 1) * L, ty = b.y - (b.y - b.y0) / (dl || 1) * L; const grd = g.createLinearGradient(tx, ty, b.x, b.y); grd.addColorStop(0, 'rgba(220,196,255,0)'); grd.addColorStop(1, 'rgba(220,196,255,0.8)'); g.strokeStyle = grd; g.lineWidth = 3; g.beginPath(); g.moveTo(tx, ty); g.lineTo(b.x, b.y); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.stroke(); }
    // bullets
    for (const b of game.bullets) { if (b.x < cx - 30 || b.x > cx + vw + 30 || b.y < cy - 30 || b.y > cy + vh + 30) continue; const ang = Math.atan2(b.vy, b.vx); g.save(); g.translate(b.x, b.y); g.rotate(ang); const wi = b.w.id; g.globalCompositeOperation = 'lighter'; g.drawImage(IMG.fx, wi * 16, 24, 16, 8, -14, -4, 22, 8); g.globalCompositeOperation = 'source-over'; if (wi === 4) g.drawImage(IMG.fx, wi * 16, 24, 16, 8, -10, -4, 16, 8); g.restore(); }
    // arc lightning
    for (let i = this.arcs.length - 1; i >= 0; i--) { const a = this.arcs[i]; a.t -= dt; if (a.t <= 0) { this.arcs.splice(i, 1); continue; } g.strokeStyle = `rgba(180,255,120,${Math.min(1, a.t * 10)})`; g.lineWidth = 2.5; g.beginPath(); g.moveTo(a.x0, a.y0); const segs = 5; for (let k = 1; k < segs; k++) { const f = k / segs; const nx = -(a.y1 - a.y0), ny = a.x1 - a.x0; const L = Math.hypot(nx, ny) || 1; const off = (Math.random() - 0.5) * 16; g.lineTo(a.x0 + (a.x1 - a.x0) * f + nx / L * off, a.y0 + (a.y1 - a.y0) * f + ny / L * off); } g.lineTo(a.x1, a.y1); g.stroke(); g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.stroke(); }
    // particles
    g.restore();
    particles.draw(g, Math.round(cx), Math.round(cy), vw, vh);
    g.save(); g.translate(-Math.round(cx), -Math.round(cy));
    // zone overlay
    const zn = game.zone;
    g.fillStyle = 'rgba(190,30,40,0.22)'; g.beginPath(); g.rect(cx - 10, cy - 10, vw + 20, vh + 20); g.arc(zn.cx, zn.cy, Math.max(1, zn.r), 0, TAU, true); g.fill('evenodd');
    if (dist(cx + vw / 2, cy + vh / 2, zn.cx, zn.cy) + Math.hypot(vw, vh) / 2 > zn.r) { if (!this.hatch) { const hc = document.createElement('canvas'); hc.width = 32; hc.height = 32; const hg = hc.getContext('2d'); hg.strokeStyle = 'rgba(255,90,100,0.22)'; hg.lineWidth = 5; hg.beginPath(); hg.moveTo(-8, 40); hg.lineTo(40, -8); hg.moveTo(-8, 8); hg.lineTo(8, -8); hg.moveTo(24, 40); hg.lineTo(40, 24); hg.stroke(); this.hatch = g.createPattern(hc, 'repeat'); }
      const off = (timeNow * 24) % 32; g.save(); g.translate(off, off); g.fillStyle = this.hatch; g.beginPath(); g.rect(cx - 42 - off, cy - 42 - off, vw + 84, vh + 84); g.arc(zn.cx - off, zn.cy - off, Math.max(1, zn.r), 0, TAU, true); g.fill('evenodd'); g.restore(); }
    g.strokeStyle = `rgba(255,80,90,${0.55 + 0.25 * Math.sin(timeNow * 4)})`; g.lineWidth = 4; g.beginPath(); g.arc(zn.cx, zn.cy, Math.max(1, zn.r), 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(255,140,150,0.25)'; g.lineWidth = 14; g.stroke();
    if (zn.next) { g.setLineDash([12, 10]); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 2; g.beginPath(); g.arc(zn.next.cx, zn.next.cy, Math.max(1, zn.next.r), 0, TAU); g.stroke(); g.setLineDash([]); }
    // ping marker
    const pm = game.pingMarker; if (pm && timeNow - pm.t < 20) { const age = timeNow - pm.t; const px = pm.bot ? pm.bot.x : pm.x, py = pm.bot ? pm.bot.y : pm.y; const col = pm.kind === 'attack' ? '#ff3b3b' : pm.kind === 'loot' ? '#ffd21e' : '#2ee6ff'; g.strokeStyle = col; g.lineWidth = 2; const pulse = (age * 1.5) % 1; g.globalAlpha = 1 - pulse; g.beginPath(); g.arc(px, py, 10 + pulse * 26, 0, TAU); g.stroke(); g.globalAlpha = 1; g.fillStyle = col; g.beginPath(); g.moveTo(px, py - 6); g.lineTo(px - 7, py - 20); g.lineTo(px + 7, py - 20); g.closePath(); g.fill(); g.fillRect(px - 1, py - 34, 2, 14); g.font = 'bold 11px Verdana, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; const label = pm.kind === 'attack' ? 'FOCUS' : pm.kind === 'loot' ? 'GRAB' : 'MOVE'; g.strokeText(label, px, py - 38); g.fillText(label, px, py - 38); }
    // revive prompt
    const p = game.player; if (p.alive && !p.downed) for (const a of game.allies) if (a.alive && a.downed && dist(p.x, p.y, a.x, a.y) < 52) { g.font = 'bold 12px Verdana, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeText('HOLD [E] TO REVIVE', a.x, a.y - 34); g.fillText('HOLD [E] TO REVIVE', a.x, a.y - 34); }
    // floaters
    for (let i = this.floaters.length - 1; i >= 0; i--) { const f = this.floaters[i]; f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 30 * dt; if (f.t > 0.9) { this.floaters.splice(i, 1); continue; } g.globalAlpha = 1 - f.t / 0.9; g.font = `bold ${f.size}px Verdana, sans-serif`; g.textAlign = 'center'; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = 3; g.strokeText(f.text, f.x, f.y); g.fillStyle = f.color; g.fillText(f.text, f.x, f.y); } g.globalAlpha = 1;
    g.restore();
  }
  drawBot(g, b, game, t) {
    const ch = b.chassis, pal = b.pal; const frame = b.downed ? 0 : ((b.anim | 0) % 4);
    const sy = (pal * 4 + ch) * BOT_CELL, sx = frame * BOT_CELL;
    if (game.dropT > 0 && !b.landed) { // falling pod
      const f = clamp((game.dropT - b.dropDelay - 0.4) / 1.8, 0, 1); const hgt = f * f * 700 + 10;
      g.save(); g.translate(b.x, b.y); g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(0, 4, 15 * (1 - f * 0.6), 8 * (1 - f * 0.6), 0, 0, TAU); g.fill();
      g.translate(0, -hgt); const sc = 1 + f * 0.6; g.scale(sc, sc); g.rotate(b.facing + Math.PI / 2); g.drawImage(IMG.bots, sx, sy, BOT_CELL, BOT_CELL, -20, -20, BOT_CELL, BOT_CELL); g.rotate(-(b.facing + Math.PI / 2));
      g.strokeStyle = b.squad.id === 0 ? 'rgba(122,243,255,0.9)' : 'rgba(255,160,120,0.8)'; g.lineWidth = 2; g.beginPath(); g.arc(0, -40, 26, Math.PI, TAU); g.moveTo(-26, -40); g.lineTo(-10, -12); g.moveTo(26, -40); g.lineTo(10, -12); g.stroke();
      g.fillStyle = b.squad.id === 0 ? 'rgba(122,243,255,0.25)' : 'rgba(255,160,120,0.2)'; g.beginPath(); g.arc(0, -40, 26, Math.PI, TAU); g.fill();
      g.restore(); return;
    }
    g.save(); g.translate(b.x, b.y);
    // shadow
    g.fillStyle = 'rgba(0,0,0,0.38)'; g.beginPath(); g.ellipse(0, 4, 15, 8, 0, 0, TAU); g.fill();
    if (b.downed) {
      g.rotate(b.facing + Math.PI / 2); g.globalAlpha = 0.9; g.drawImage(IMG.botsDark, sx, sy, BOT_CELL, BOT_CELL, -20, -20, BOT_CELL, BOT_CELL); g.globalAlpha = 1;
      g.rotate(-(b.facing + Math.PI / 2));
      // smoke/sparks handled by particles; blinking light
      if ((t * 4 | 0) % 2 === 0) { g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(0, 0, 3, 0, TAU); g.fill(); }
      // bleed-out ring
      g.strokeStyle = 'rgba(255,60,60,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + TAU * (b.downTimer / DOWN_TIME)); g.stroke();
      if (b.reviveProg > 0) { g.strokeStyle = '#7dff3a'; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 23, -Math.PI / 2, -Math.PI / 2 + TAU * b.reviveProg); g.stroke(); }
      g.restore();
      return;
    }
    // body
    g.save(); g.rotate(b.facing + Math.PI / 2);
    g.drawImage(IMG.bots, sx, sy, BOT_CELL, BOT_CELL, -20, -20, BOT_CELL, BOT_CELL);
    if (b.flash > 0) { g.globalAlpha = Math.min(1, b.flash * 10); g.drawImage(IMG.botsFlash, sx, sy, BOT_CELL, BOT_CELL, -20, -20, BOT_CELL, BOT_CELL); g.globalAlpha = 1; }
    g.restore();
    // gun
    g.save(); g.rotate(b.aim); const kick = b.kickT > 0 ? -3 : 0; if (b.kickT > 0) b.kickT -= 1 / 60; g.drawImage(IMG.guns, 0, b.weapon * GUN_H, GUN_W, GUN_H, -6 + kick, -8, GUN_W, GUN_H); g.restore();
    // shield shimmer
    if (b.shield > 0) { g.strokeStyle = `rgba(120,230,255,${0.25 + 0.25 * Math.min(1, b.shield / 100)})`; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 19, 0, TAU); g.stroke(); }
    // dash trail handled via particles
    g.restore();
    // tags
    const isAlly = b.squad.id === 0;
    if (isAlly && !b.isPlayer) { this.drawTag(g, b, b.name, '#7af3ff', true); }
    else if (!isAlly && (b.dmgFlash > 0 || (b.hp < b.maxHp && game.time - (b.lastHitT || -99) < 5)) && dist(b.x, b.y, game.player.x, game.player.y) < 460) { this.drawTag(g, b, null, '#ff7a7a', false); }
    if (game.focusTarget === b) { g.strokeStyle = '#ff3b3b'; g.lineWidth = 2; g.setLineDash([5, 4]); g.lineDashOffset = -t * 30; g.beginPath(); g.arc(b.x, b.y, 24, 0, TAU); g.stroke(); g.setLineDash([]); }
  }
  drawTag(g, b, name, color, full) {
    const w = full ? 40 : 30, x = b.x - w / 2, y = b.y - 28;
    g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 1, y - 1, w + 2, 5);
    g.fillStyle = b.hp < b.maxHp * 0.3 ? '#ff5a5a' : color; g.fillRect(x, y, w * clamp(b.hp / b.maxHp, 0, 1), 3);
    if (b.shield > 0) { g.fillStyle = '#bff7ff'; g.fillRect(x, y - 3, w * clamp(b.shield / 100, 0, 1), 2); }
    if (name) { g.font = 'bold 10px Verdana, sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeText(name, b.x, y - 6); g.fillText(name, b.x, y - 6); }
  }
}
