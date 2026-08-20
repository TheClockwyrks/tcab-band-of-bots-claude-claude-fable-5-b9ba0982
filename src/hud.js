import { IMG, PORTRAIT, GUN_W, GUN_H, ITEM } from './assets.js';
import { MAP, WEAPONS, ZONE_PHASES, SQUADS } from './config.js';
import { clamp, dist, TAU } from './util.js';
import { PAL_HEX } from './render.js';

const FONT = 'Verdana, Geneva, sans-serif';
export const STANCES = [
  { key: '1', id: 'follow', label: 'FOLLOW', desc: 'stick with me', color: '#2ee6ff' },
  { key: '2', id: 'hold', label: 'HOLD', desc: 'hold position', color: '#ffd21e' },
  { key: '3', id: 'attack', label: 'PUSH', desc: 'attack aggressively', color: '#ff3b3b' },
  { key: '4', id: 'regroup', label: 'REGROUP', desc: 'fall back to me', color: '#7dff3a' },
];
function panel(g, x, y, w, h, a = 0.55) { g.fillStyle = `rgba(8,10,16,${a})`; g.fillRect(x, y, w, h); g.strokeStyle = 'rgba(120,200,255,0.25)'; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); }
function text(g, s, x, y, size, color, align = 'left', bold = true, stroke = false) { g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic'; if (stroke) { g.strokeStyle = 'rgba(0,0,0,0.8)'; g.lineWidth = 3; g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y); }
function bar(g, x, y, w, h, f, col, bg = 'rgba(0,0,0,0.6)') { g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = col; g.fillRect(x, y, w * clamp(f, 0, 1), h); }

export class Hud {
  constructor(renderer) { this.r = renderer; this.notices = []; this.contacts = []; this.flash = null; this.commandFlash = 0; this.lowHpPulse = 0; this.hitMarker = 0; this.zoneFlash = 0; this.mapOpen = false; }
  notice(text, color = '#fff', dur = 3) { this.notices.push({ text, color, t: 0, dur }); if (this.notices.length > 3) this.notices.shift(); }
  draw(game, input, dt, t) {
    const g = this.r.g; const W = this.r.canvas.width, H = this.r.canvas.height; const s = clamp(H / 900, 0.7, 1.4); // ui scale
    g.setTransform(s, 0, 0, s, 0, 0); const w = W / s, h = H / s;
    const p = game.player;
    // damage vignette
    if (p.dmgFlash > 0 || p.hp < p.maxHp * 0.3) { const a = (p.dmgFlash > 0 ? 0.35 : 0) + (p.hp < p.maxHp * 0.3 && !p.downed ? 0.18 + 0.12 * Math.sin(t * 6) : 0); const grd = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.75); grd.addColorStop(0, 'rgba(255,0,0,0)'); grd.addColorStop(1, `rgba(255,20,20,${a})`); g.fillStyle = grd; g.fillRect(0, 0, w, h); }
    if (!game.inZone(p.x, p.y)) { const grd = g.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.8); grd.addColorStop(0, 'rgba(255,60,60,0)'); grd.addColorStop(1, `rgba(255,60,60,${0.25 + 0.1 * Math.sin(t * 8)})`); g.fillStyle = grd; g.fillRect(0, 0, w, h); text(g, 'OUTSIDE THE RING — GET INSIDE!', w / 2, h * 0.22, 18, '#ff7a7a', 'center', true, true); }
    // vignette
    { const grd = g.createRadialGradient(w / 2, h / 2, h * 0.45, w / 2, h / 2, h * 0.95); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.45)'); g.fillStyle = grd; g.fillRect(0, 0, w, h); }
    // zone direction arrow when outside the (next) ring
    { const z = game.zone; const tgt = (!game.inZone(p.x, p.y)) ? z : (z.next && z.state === 'shrink' && dist(p.x, p.y, z.next.cx, z.next.cy) > z.next.r) ? z.next : null; if (tgt && p.alive) { const ang = Math.atan2(tgt.cy - p.y, tgt.cx - p.x); const R = Math.min(w, h) * 0.3; g.save(); g.translate(w / 2 + Math.cos(ang) * R, h / 2 + Math.sin(ang) * R); g.rotate(ang); g.fillStyle = tgt === z ? '#ff5a5a' : '#ffd21e'; g.globalAlpha = 0.7 + 0.3 * Math.sin(t * 8); g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -12); g.lineTo(-4, 0); g.lineTo(-10, 12); g.closePath(); g.fill(); g.globalAlpha = 1; g.restore(); const dd = (dist(p.x, p.y, tgt.cx, tgt.cy) - tgt.r) | 0; text(g, `${tgt === z ? 'SAFE ZONE' : 'NEXT RING'} ${dd}m`, w / 2 + Math.cos(ang) * (R + 30), h / 2 + Math.sin(ang) * (R + 30) + 4, 11, tgt === z ? '#ff7a7a' : '#ffd21e', 'center', true, true); } }
    // screen flash
    if (this.flash && this.flash.t > 0) { this.flash.t -= dt; g.fillStyle = `rgba(${this.flash.c},${Math.max(0, this.flash.t) * 0.6})`; g.fillRect(0, 0, w, h); }
    // contact arrows (enemies an ally has spotted) at the screen edge
    for (let i = this.contacts.length - 1; i >= 0; i--) { const c = this.contacts[i]; c.t -= dt; if (c.t <= 0 || !c.bot.alive) { this.contacts.splice(i, 1); continue; } const ex = c.bot.x, ey = c.bot.y; const sx = (ex - this.r.camX) * this.r.zoom / s, sy = (ey - this.r.camY) * this.r.zoom / s; if (sx > 40 && sx < w - 40 && sy > 40 && sy < h - 40) continue; const ang = Math.atan2(ey - p.y, ex - p.x); const R = Math.min(w, h) * 0.38; const ax = clamp(w / 2 + Math.cos(ang) * R, 30, w - 30), ay = clamp(h / 2 + Math.sin(ang) * R, 80, h - 80); g.save(); g.translate(ax, ay); g.rotate(ang); g.globalAlpha = Math.min(1, c.t); g.fillStyle = '#ff5a5a'; g.beginPath(); g.moveTo(14, 0); g.lineTo(-6, -9); g.lineTo(-2, 0); g.lineTo(-6, 9); g.closePath(); g.fill(); g.restore(); g.globalAlpha = Math.min(1, c.t); text(g, 'CONTACT', ax, ay + 22, 9, '#ff7a7a', 'center', true, true); g.globalAlpha = 1; }
    // ---- top center: alive + zone timer ----
    const z = game.zone, ph = ZONE_PHASES[z.phase];
    const aliveBots = game.bots.filter(b => b.alive).length;
    panel(g, w / 2 - 150, 10, 300, 54);
    text(g, `${game.squadsAlive}`, w / 2 - 80, 38, 26, '#fff', 'center'); text(g, 'SQUADS', w / 2 - 80, 54, 10, '#9ab', 'center');
    text(g, `${aliveBots}`, w / 2 + 80, 38, 26, '#fff', 'center'); text(g, 'BOTS LEFT', w / 2 + 80, 54, 10, '#9ab', 'center');
    if (ph) { const secs = Math.max(0, Math.ceil(z.timer)); const lab = z.state === 'wait' ? 'RING CLOSES IN' : 'RING CLOSING'; const col = z.state === 'wait' ? (secs <= 10 ? '#ffd21e' : '#bff7ff') : '#ff7a7a'; text(g, lab, w / 2, 30, 10, '#9ab', 'center'); text(g, `${(secs / 60) | 0}:${String(secs % 60).padStart(2, '0')}`, w / 2, 54, 20, col, 'center'); }
    else { text(g, 'FINAL RING', w / 2, 44, 14, '#ff7a7a', 'center'); }
    // ---- kill feed (top right) ----
    let fy = 22; for (let i = game.feed.length - 1; i >= 0; i--) { const f = game.feed[i]; const age = game.time - f.t; if (age > 7) continue; const al = clamp(1 - (age - 5.5) / 1.5, 0, 1); g.globalAlpha = al; const col = f.cls === 'me' ? '#ffd21e' : f.cls === 'ally' ? '#7af3ff' : f.cls === 'bad' ? '#ff7a7a' : '#ccd'; g.font = `bold 12px ${FONT}`; const tw = g.measureText(f.text).width; g.fillStyle = 'rgba(8,10,16,0.55)'; g.fillRect(w - 24 - tw - 8, fy - 12, tw + 16, 18); text(g, f.text, w - 20, fy, 12, col, 'right'); fy += 20; g.globalAlpha = 1; }
    // ---- squad panel (top left) ----
    const allies = game.allies; const px0 = 14, py0 = 14;
    panel(g, px0, py0, 210, 24 + allies.length * 50);
    text(g, 'BOLT SQUAD', px0 + 10, py0 + 16, 11, '#7af3ff');
    allies.forEach((a, i) => {
      const y = py0 + 26 + i * 50;
      g.drawImage(IMG.portraits, (a.cls.id) * PORTRAIT, 0, PORTRAIT, PORTRAIT, px0 + 6, y, 40, 40);
      if (!a.alive) { g.fillStyle = 'rgba(0,0,0,0.7)'; g.fillRect(px0 + 6, y, 40, 40); text(g, '✕', px0 + 26, y + 28, 22, '#ff5a5a', 'center'); }
      text(g, a.name, px0 + 54, y + 12, 11, a.alive ? '#fff' : '#889');
      if (a.alive && !a.downed) { bar(g, px0 + 54, y + 18, 140, 7, a.hp / a.maxHp, a.hp < a.maxHp * 0.3 ? '#ff5a5a' : '#7dff3a'); bar(g, px0 + 54, y + 27, 140, 4, a.shield / 100, '#2ee6ff', 'rgba(0,0,0,0.4)'); text(g, WEAPONS[a.weapon].name, px0 + 54, y + 41, 9, '#9ab', 'left', false); const d = dist(a.x, a.y, p.x, p.y) | 0; const it = a.intent || 'FOLLOWING'; const itCol = it.startsWith('REVIV') ? '#7dff3a' : it === 'ENGAGING' ? '#ff8c1a' : it === 'TAKING COVER' || it === 'RETREATING' ? '#ffd21e' : '#7af3ff'; text(g, it, px0 + 110, y + 41, 8, itCol, 'left', true); text(g, `${d}m`, px0 + 194, y + 41, 9, d > 300 ? '#ffd21e' : '#9ab', 'right', false); }
      else if (a.alive) { bar(g, px0 + 54, y + 18, 140, 7, a.downTimer / 22, '#ff5a5a'); text(g, a.reviveProg > 0 ? `REVIVING ${(a.reviveProg * 100) | 0}%` : 'DOWNED — NEEDS REVIVE', px0 + 54, y + 41, 9, '#ff7a7a', 'left'); if (a.reviveProg > 0) bar(g, px0 + 54, y + 27, 140, 4, a.reviveProg, '#7dff3a', 'rgba(0,0,0,0.4)'); }
      else text(g, 'SCRAPPED', px0 + 54, y + 41, 9, '#889');
      // off-screen direction arrow
      if (a.alive) { const sx = (a.x - this.r.camX) * this.r.zoom / s, sy = (a.y - this.r.camY) * this.r.zoom / s; if (sx < 0 || sy < 0 || sx > w || sy > h) { const ang = Math.atan2(a.y - p.y, a.x - p.x); g.save(); g.translate(px0 + 200, y + 12); g.rotate(ang); g.fillStyle = '#7af3ff'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -5); g.lineTo(-4, 5); g.closePath(); g.fill(); g.restore(); } }
    });
    // ---- chat (below squad panel) ----
    let cy = py0 + 36 + allies.length * 50;
    for (const c of game.chat) { const age = game.time - c.t; if (age > 6) continue; g.globalAlpha = clamp(1 - (age - 4.5) / 1.5, 0, 1); g.font = `bold 12px ${FONT}`; const line = `${c.bot.name}: ${c.text}`; const tw = g.measureText(line).width; g.fillStyle = 'rgba(8,10,16,0.6)'; g.fillRect(px0, cy - 12, tw + 14, 18); text(g, c.bot.name + ':', px0 + 6, cy, 12, '#7af3ff'); text(g, c.text, px0 + 6 + g.measureText(c.bot.name + ': ').width, cy, 12, '#e8f4ff', 'left', false); cy += 20; g.globalAlpha = 1; }
    // ---- player status (bottom left) ----
    const by = h - 96; panel(g, 14, by, 300, 82);
    g.drawImage(IMG.portraits, 0, 0, PORTRAIT, PORTRAIT, 22, by + 8, 48, 48);
    text(g, 'CAPTAIN', 80, by + 18, 11, '#fff');
    bar(g, 80, by + 24, 200, 12, p.hp / p.maxHp, p.hp < p.maxHp * 0.3 ? '#ff5a5a' : '#7dff3a'); text(g, `${Math.ceil(Math.max(0, p.hp))}`, 282, by + 34, 11, '#fff', 'left');
    bar(g, 80, by + 40, 200, 7, p.shield / 100, '#2ee6ff'); text(g, `${p.shield | 0}`, 282, by + 47, 10, '#bff7ff', 'left');
    const wp = WEAPONS[p.weapon]; g.drawImage(IMG.guns, 0, p.weapon * GUN_H, GUN_W, GUN_H, 80, by + 52, 48, 24); text(g, wp.name.toUpperCase(), 134, by + 68, 13, wp.color);
    // dash cooldown
    const dc = 1 - clamp(p.dashCd / 2, 0, 1); bar(g, 200, by + 60, 80, 6, dc, dc >= 1 ? '#fff' : '#9ab', 'rgba(0,0,0,0.5)'); text(g, 'DASH [SPACE]', 200, by + 76, 8, dc >= 1 ? '#fff' : '#889', 'left', false);
    text(g, `KILLS ${game.kills}`, 22, by + 74, 10, '#ffd21e');
    if (!p.alive) { panel(g, w / 2 - 200, 80, 400, 50, 0.7); const a = game.allies.find(a => a.alive && !a.downed) || game.allies.find(a => a.alive); text(g, 'YOU WERE SCRAPPED — SPECTATING ' + (a ? a.name : ''), w / 2, 101, 14, '#ff7a7a', 'center'); text(g, 'Your squad fights on without you. Win or lose, the match plays out.', w / 2, 120, 10, '#bcd', 'center', false); }
    if (p.downed) { panel(g, w / 2 - 180, h / 2 - 60, 360, 70, 0.7); text(g, 'YOU ARE DOWN', w / 2, h / 2 - 30, 22, '#ff5a5a', 'center'); const reviverAlive = allies.some(a => a.alive && !a.downed); text(g, reviverAlive ? (p.reviveProg > 0 ? `REVIVING… ${(p.reviveProg * 100) | 0}%` : 'Your squad is coming. Hold on…') : 'No one left to revive you…', w / 2, h / 2 - 4, 13, '#fff', 'center', false); bar(g, w / 2 - 150, h / 2 + 2, 300, 6, p.downTimer / 22, '#ff5a5a'); }
    // ---- command bar (bottom center) ----
    const cbw = 4 * 96 + 8, cbx = w / 2 - cbw / 2, cby = h - 58;
    panel(g, cbx, cby, cbw, 44, 0.5);
    STANCES.forEach((st, i) => { const x = cbx + 4 + i * 96; const active = game.stance === st.id; if (active) { g.fillStyle = st.color; g.globalAlpha = 0.25 + (this.commandFlash > 0 ? 0.3 * this.commandFlash : 0); g.fillRect(x, cby + 4, 92, 36); g.globalAlpha = 1; g.strokeStyle = st.color; g.lineWidth = 2; g.strokeRect(x + 1, cby + 5, 90, 34); } text(g, st.key, x + 8, cby + 19, 12, active ? '#fff' : '#89a'); text(g, st.label, x + 24, cby + 19, 12, active ? '#fff' : '#bcd'); text(g, st.desc, x + 8, cby + 33, 9, active ? st.color : '#789', 'left', false); });
    text(g, 'Q / MIDDLE-CLICK: ping (enemy = focus fire · item = fetch · ground = move there)   TAB: map', w / 2, h - 8, 9, '#8aa', 'center', false);
    this.commandFlash = Math.max(0, this.commandFlash - dt * 2);
    // ---- minimap (bottom right) ----
    const mmS = 190, mx = w - mmS - 14, my = h - mmS - 14; this.drawMinimap(g, game, mx, my, mmS, t, false);
    // ---- notices ----
    let ny = h * 0.3; for (let i = this.notices.length - 1; i >= 0; i--) { const n = this.notices[i]; n.t += dt; if (n.t > n.dur) { this.notices.splice(i, 1); continue; } const al = clamp(Math.min(n.t * 4, (n.dur - n.t) * 2), 0, 1); g.globalAlpha = al; const sc = 1 + (1 - Math.min(1, n.t * 5)) * 0.5; text(g, n.text, w / 2, ny, 26 * sc, n.color, 'center', true, true); ny += 34; g.globalAlpha = 1; }
    // hit marker
    if (this.hitMarker > 0) { this.hitMarker -= dt; const cx = input.mouse.x / s, cy2 = input.mouse.y / s; g.strokeStyle = `rgba(255,255,255,${this.hitMarker * 4})`; g.lineWidth = 2; for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.beginPath(); g.moveTo(cx + dx * 6, cy2 + dy * 6); g.lineTo(cx + dx * 12, cy2 + dy * 12); g.stroke(); } }
    // crosshair
    const chx = input.mouse.x / s, chy = input.mouse.y / s; g.drawImage(IMG.crosshair, chx - 16, chy - 16, 32, 32);
    // big map
    if (this.mapOpen) { const S = Math.min(w, h) * 0.8; g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, 0, w, h); this.drawMinimap(g, game, w / 2 - S / 2, h / 2 - S / 2, S, t, true); text(g, 'TACTICAL MAP — click anywhere to order the squad there · TAB to close', w / 2, h / 2 + S / 2 + 22, 13, '#fff', 'center'); this.bigMap = { x: w / 2 - S / 2, y: h / 2 - S / 2, s: S, ui: s }; } else this.bigMap = null;
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
  drawMinimap(g, game, mx, my, S, t, big) {
    const k = S / MAP; const p = game.player;
    g.save(); g.beginPath(); g.rect(mx, my, S, S); g.clip();
    g.drawImage(this.r.minimapImg, mx, my, S, S);
    // zone
    const z = game.zone; g.fillStyle = 'rgba(200,40,50,0.35)'; g.beginPath(); g.rect(mx, my, S, S); g.arc(mx + z.cx * k, my + z.cy * k, Math.max(0.5, z.r * k), 0, TAU, true); g.fill('evenodd');
    g.strokeStyle = '#ff5a5a'; g.lineWidth = big ? 2 : 1.5; g.beginPath(); g.arc(mx + z.cx * k, my + z.cy * k, Math.max(0.5, z.r * k), 0, TAU); g.stroke();
    if (z.next) { g.strokeStyle = '#fff'; g.setLineDash([4, 3]); g.beginPath(); g.arc(mx + z.next.cx * k, my + z.next.cy * k, Math.max(0.5, z.next.r * k), 0, TAU); g.stroke(); g.setLineDash([]); }
    // supply drops
    for (const d of game.supplyDrops) { if (game.loot.some(l => l.rare && dist(l.x, l.y, d.x, d.y) < 10) || !d.landed) { g.fillStyle = '#ff8c1a'; g.beginPath(); g.moveTo(mx + d.x * k, my + d.y * k - 5); g.lineTo(mx + d.x * k + 4, my + d.y * k + 3); g.lineTo(mx + d.x * k - 4, my + d.y * k + 3); g.closePath(); g.fill(); } }
    // spotted enemies (seen recently by squad)
    for (const b of game.bots) { if (!b.alive || b.squad.id === 0) continue; let seen = false; for (const a of game.squads[0].members) if (a.alive && a.target === b && game.time - a.seenEnemyT < 3) seen = true; if (seen || (big && dist(b.x, b.y, p.x, p.y) < 500 && game.world.los(p.x, p.y, b.x, b.y))) { g.fillStyle = b.downed ? '#a55' : '#ff3b3b'; g.beginPath(); g.arc(mx + b.x * k, my + b.y * k, big ? 3 : 2, 0, TAU); g.fill(); } }
    // ping
    const pm = game.pingMarker; if (pm && game.time - pm.t < 20) { const px = pm.bot ? pm.bot.x : pm.x, py = pm.bot ? pm.bot.y : pm.y; g.strokeStyle = pm.kind === 'attack' ? '#ff3b3b' : pm.kind === 'loot' ? '#ffd21e' : '#2ee6ff'; g.lineWidth = 1.5; g.beginPath(); g.arc(mx + px * k, my + py * k, 4 + 2 * Math.sin(t * 6), 0, TAU); g.stroke(); }
    // squad
    for (const a of game.allies) { if (!a.alive) continue; g.fillStyle = a.downed ? '#ff5a5a' : '#7af3ff'; g.beginPath(); g.arc(mx + a.x * k, my + a.y * k, big ? 4 : 3, 0, TAU); g.fill(); if (big) { g.font = `bold 10px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(a.name, mx + a.x * k, my + a.y * k - 6); } }
    // player arrow
    g.save(); g.translate(mx + p.x * k, my + p.y * k); g.rotate(p.aim); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(6, 0); g.lineTo(-4, -4); g.lineTo(-4, 4); g.closePath(); g.fill(); g.restore();
    // view rect
    if (!big) { g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1; g.strokeRect(mx + this.r.camX * k, my + this.r.camY * k, this.r.vw * k, this.r.vh * k); }
    g.restore();
    g.strokeStyle = 'rgba(120,200,255,0.4)'; g.lineWidth = 1; g.strokeRect(mx + 0.5, my + 0.5, S - 1, S - 1);
  }
}
