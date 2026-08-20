// Headless match simulator (Node): runs N matches with an auto-pilot player; prints pacing stats.
import { Game } from '../src/game.js';
import { MAP } from '../src/config.js';
const N = +(process.argv[2] || 3); const verbose = process.argv.includes('-v');
const results = [];
for (let m = 0; m < N; m++) {
  const seed = 1000 + m * 7919; const g = new Game(seed, 400 + Math.random() * 2400, 400 + Math.random() * 2400);
  const p = g.player; let t = 0; const dt = 1 / 30; const curve = [];
  // autopilot: stick near zone target, shoot at nearest visible enemy
  while (!g.over && t < 900) {
    let mx = 0, my = 0, fire = false, aimX = p.x + 1, aimY = p.y;
    const z = g.zone; const tgt = z.next || z;
    let best = null, bd = 420; g.nearby(p.x, p.y, 420, o => { if (o.squad !== p.squad && o.alive && !o.downed) { const d = Math.hypot(o.x - p.x, o.y - p.y); if (d < bd && g.world.los(p.x, p.y, o.x, o.y)) { bd = d; best = o; } } });
    if (best) { aimX = best.x + (Math.random() - 0.5) * 40; aimY = best.y + (Math.random() - 0.5) * 40; fire = true; if (bd < 150) { mx = (p.x - best.x) / bd; my = (p.y - best.y) / bd; } else if (bd > 260) { mx = (best.x - p.x) / bd; my = (best.y - p.y) / bd; } else { mx = -(best.y - p.y) / bd; my = (best.x - p.x) / bd; } }
    else { const d = Math.hypot(tgt.cx - p.x, tgt.cy - p.y); if (d > tgt.r * 0.5) { mx = (tgt.cx - p.x) / d; my = (tgt.cy - p.y) / d; } else if (Math.random() < 0.02) { p.wx = p.x + (Math.random() - 0.5) * 400; p.wy = p.y + (Math.random() - 0.5) * 400; } if (p.wx) { const dd = Math.hypot(p.wx - p.x, p.wy - p.y); if (dd > 20 && !best) { mx = (p.wx - p.x) / dd; my = (p.wy - p.y) / dd; } } }
    g.update(dt, { mx, my, aimX, aimY, fire, dash: false, use: true });
    g.events.length = 0; t += dt;
    if (Math.floor(t) % 15 === 0 && Math.floor(t) !== curve[curve.length - 1]?.t) curve.push({ t: Math.floor(t), sq: g.squadsAlive, bots: g.bots.filter(b => b.alive).length, zr: g.zone.r | 0 });
  }
  const r = { seed, time: t | 0, placement: g.placement, won: g.won, kills: g.kills, squadsAlive: g.squadsAlive, allies: g.allies.map(a => a.alive ? (a.downed ? 'D' : 'A') : 'X').join(''), playerW: p.weapon };
  results.push(r); console.log(JSON.stringify(r)); if (verbose) console.log(curve.map(c => `${c.t}s:${c.sq}sq/${c.bots}b/r${c.zr}`).join('  '));
}
console.log('avg time', (results.reduce((a, r) => a + r.time, 0) / N) | 0, 'avg placement', (results.reduce((a, r) => a + r.placement, 0) / N).toFixed(1));
