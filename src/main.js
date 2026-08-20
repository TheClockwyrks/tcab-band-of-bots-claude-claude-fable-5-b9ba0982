import { loadAssets, IMG, PARTICLES, PORTRAIT } from './assets.js';
import { Game } from './game.js';
import { Renderer, PAL_HEX } from './render.js';
import { Hud, STANCES } from './hud.js';
import { Input } from './input.js';
import { Particles } from './particles.js';
import { AudioMan } from './audio.js';
import { MAP, WEAPONS, SQUADS, CLASSES } from './config.js';
import { clamp, dist, TAU, mulberry } from './util.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const particles = new Particles();
const audio = new AudioMan();
const hud = new Hud(renderer);
const PROTOCOLS = [
  { id: 'aegis', name: 'AEGIS', color: '#2ee6ff', desc: ['Whole squad drops with', '50 shield already charged.'] },
  { id: 'scavenger', name: 'SCAVENGER', color: '#ffd21e', desc: ['Bigger pickup reach, allies', 'drop with Repeaters/Scatters.'] },
  { id: 'overclock', name: 'OVERCLOCK', color: '#ff8c1a', desc: ['+10% squad speed and', 'your dash recharges twice as fast.'] },
];
let protocol = localStorage.getItem('lbs_protocol') || 'aegis';
const DIFFS = [{ id: 'rookie', name: 'ROOKIE', color: '#7dff3a', desc: 'enemy bots aim worse and fire slower' }, { id: 'veteran', name: 'VETERAN', color: '#ffd21e', desc: 'the intended challenge' }, { id: 'elite', name: 'ELITE', color: '#ff5a5a', desc: 'sharp, fast, unforgiving' }];
let difficulty = localStorage.getItem('lbs_diff') || 'veteran';
let game = null, state = 'loading', loadProg = 0, stateT = 0, seed = (Math.random() * 1e9) | 0, prevTime = performance.now(), dropPos = null, bestPlace = +(localStorage.getItem('lbs_best') || 0), matches = +(localStorage.getItem('lbs_matches') || 0), wins = +(localStorage.getItem('lbs_wins') || 0), titleWorldGame = null, endStats = null, hoverBtn = null, lastHover = null, titleCam = { x: 0, y: 0, a: 0 };
const FONT = 'Verdana, Geneva, sans-serif';
const FX = {}; // particle defs filled after load

function txt(g, s, x, y, size, color, align = 'center', bold = true, stroke = true) { g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'alphabetic'; if (stroke) { g.strokeStyle = 'rgba(0,0,0,0.85)'; g.lineWidth = Math.max(2, size / 6); g.strokeText(s, x, y); } g.fillStyle = color; g.fillText(s, x, y); }
function button(g, id, label, x, y, w, h, ui, color = '#2ee6ff') {
  const mx = input.mouse.x / ui, my = input.mouse.y / ui; const hov = mx >= x && mx <= x + w && my >= y && my <= y + h;
  if (hov) hoverBtn = id;
  g.fillStyle = hov ? 'rgba(46,230,255,0.25)' : 'rgba(8,10,16,0.7)'; g.fillRect(x, y, w, h); g.strokeStyle = color; g.lineWidth = hov ? 3 : 2; g.strokeRect(x, y, w, h);
  txt(g, label, x + w / 2, y + h / 2 + 7, 18, hov ? '#fff' : color, 'center', true, false);
  return hov && input.clicks.some(c => c.button === 0);
}

async function boot() {
  await loadAssets(p => loadProg = p * 0.6);
  await audio.load(p => loadProg = 0.6 + p * 0.4);
  Object.assign(FX, PARTICLES);
  // title background world
  titleWorldGame = new Game(seed, MAP / 2, MAP / 2); renderer.buildWorld(titleWorldGame.world);
  titleCam.x = MAP / 2 - renderer.vw / 2; titleCam.y = MAP / 2 - renderer.vh / 2;
  state = 'title'; stateT = 0;
}
function startGame(dx, dy) {
  game = new Game(seed, dx, dy, protocol, difficulty); renderer.buildWorld(game.world); renderer.decals = []; renderer.floaters = []; particles.n = 0;
  renderer.camX = dx - renderer.vw / 2; renderer.camY = dy - renderer.vh / 2; hud.notices = []; hud.mapOpen = false;
  state = 'play'; stateT = 0; audio.playMusic(Math.random() < 0.5 ? 'music_battle' : 'music_battle2', 2); audio.play('deploy'); audio.loop('amb_wind', 0.0); audio.loop('hover_loop', 0.0);
  hud.notice('DEPLOYED — LAST BOLT STANDING WINS', '#7af3ff', 4); game.tutorial = [[6, 'Your squad follows you. Grab loot: weapons, shields, repair kits.'], [14, 'Press 1–4 to give orders. Q or right-click to ping.'], [24, 'Allies revive you when you fall — and you can revive them with E.'], [36, 'Stay inside the ring. It will shrink until only one squad is left.']];
  matches++; localStorage.setItem('lbs_matches', matches);
}
function toDrop(keepSeed = false) { // pick a drop location on the map
  if (!keepSeed) seed = (Math.random() * 1e9) | 0; game = new Game(seed, MAP / 2, MAP / 2); renderer.buildWorld(game.world); state = 'drop'; stateT = 0; audio.play('ui_click');
}

// ---------- event processing (sim -> fx/audio) ----------
function spawnFx(name, x, y, ang = 0, scale = 1) { const d = FX[name]; if (d) for (const e of d) particles.spawn(e, x, y, ang, scale); }
function processEvents() {
  const p = game.player; audio.setListener(p.x, p.y);
  for (const e of game.events) {
    switch (e.t) {
      case 'shot': spawnFx('muzzle', e.x, e.y, e.ang, e.w.id === 2 ? 1.6 : e.w.id >= 3 ? 1.4 : 1); audio.play(e.w.sfx, { x: e.x, y: e.y, vol: e.bot.isPlayer ? 0.7 : 0.55, throttle: e.bot.isPlayer ? 0 : 0.04 }); if (e.bot.isPlayer) game.shake = Math.max(game.shake, e.w.kick * 0.4); break;
      case 'hit': spawnFx('hit', e.x, e.y, e.ang, 1); audio.play('hit', { x: e.x, y: e.y, vol: 0.6 }); if (e.bot.squad.id !== 0 && e.w && game.bullets) { } if (e.owner.squad.id === 0 || e.bot.squad.id === 0) renderer.floater(e.x, e.y - 10, `${Math.round(e.w.dmg)}`, e.bot.squad.id === 0 ? '#ff7a7a' : (e.owner.isPlayer ? '#fff' : '#bfe'), 11); if (e.owner.isPlayer) hud.hitMarker = Math.max(hud.hitMarker, 0.12); break;
      case 'wallhit': spawnFx('wallhit', e.x, e.y, e.ang, 1); audio.play('wallhit', { x: e.x, y: e.y, vol: 0.35, throttle: 0.06 }); break;
      case 'shieldhit': audio.play('hit_shield', { x: e.bot.x, y: e.bot.y, vol: 0.5 }); break;
      case 'explode': spawnFx('explosion', e.x, e.y, 0, 1); audio.play('explode', { x: e.x, y: e.y, vol: 0.9 }); renderer.addDecal(2, e.x, e.y, Math.random() * TAU, 1.2); break;
      case 'death': spawnFx('explosion', e.x, e.y, 0, 1.3); spawnFx('debris', e.x, e.y, 0, 1); audio.play('death', { x: e.x, y: e.y, vol: 0.9 }); renderer.addDecal(0, e.x, e.y, e.bot.facing + Math.PI / 2 + (Math.random() - 0.5) * 0.6, 1, e.bot); if (dist(e.x, e.y, p.x, p.y) < 600) game.shake = Math.max(game.shake, 6); break;
      case 'downed': spawnFx('sparks', e.x, e.y, 0, 1); audio.play('downed', { x: e.x, y: e.y, vol: 0.8 }); renderer.addDecal(3, e.x, e.y, Math.random() * TAU, 1); break;
      case 'knock': hud.hitMarker = 0.3; audio.play('knock', { vol: 0.8 }); break;
      case 'kill': { const now = game.time; game.streak = (game.lastKillT && now - game.lastKillT < 5) ? (game.streak || 1) + 1 : 1; game.lastKillT = now; const names = ['', 'SCRAPPED  +1', 'DOUBLE SCRAP!', 'TRIPLE SCRAP!', 'SCRAP STORM!']; hud.notice(names[Math.min(4, game.streak)], game.streak > 1 ? '#ff8c1a' : '#ffd21e', 1.6); break; }
      case 'squadwipe': if (e.by) { hud.notice('SQUAD ELIMINATED', '#ff8c1a', 2.5); audio.play('squadwipe', { vol: 0.8 }); } break;
      case 'pickup': { const k = e.kind; audio.play(k === 'weapon' ? 'pickup_weapon' : k === 'shield' ? 'pickup_shield' : k === 'health' ? 'pickup_health' : 'pickup', { x: e.x, y: e.y, vol: e.bot.isPlayer ? 0.8 : 0.4 }); spawnFx('pickup', e.x, e.y, 0, 1); if (e.bot.isPlayer) { if (k === 'weapon') hud.notice(WEAPONS[e.wpn].name.toUpperCase(), WEAPONS[e.wpn].color, 1.5); renderer.floater(e.x, e.y - 20, k === 'shield' ? '+50 SHIELD' : k === 'health' ? '+50 HP' : k === 'boost' ? 'SPEED UP' : WEAPONS[e.wpn].name, k === 'shield' ? '#2ee6ff' : k === 'health' ? '#7dff3a' : '#ffd21e', 13); } break; }
      case 'dash': spawnFx('dash', e.x, e.y, Math.atan2(e.bot.vy, e.bot.vx) + Math.PI, 1); audio.play('dash', { vol: 0.6 }); break;
      case 'revivestart': audio.play('revive_start', { x: e.bot.x, y: e.bot.y, vol: 0.6 }); break;
      case 'revived': spawnFx('revive', e.x, e.y, 0, 1); audio.play('revived', { x: e.x, y: e.y, vol: 0.8 }); if (e.bot.isPlayer) { hud.notice('BACK ONLINE', '#7dff3a', 2); hud.flash = { c: '120,255,120', t: 0.4 }; } break;
      case 'chat': audio.play('chat', { vol: 0.35, throttle: 0.2 }); break;
      case 'contact': hud.contacts.push({ x: e.x, y: e.y, t: 3, bot: e.target }); if (hud.contacts.length > 4) hud.contacts.shift(); break;
      case 'command': hud.commandFlash = 1; audio.play('command', { vol: 0.6 }); break;
      case 'ping': audio.play('ping', { vol: 0.6 }); spawnFx('ping', e.x, e.y, 0, 1); break;
      case 'zonewarn': hud.notice('RING CLOSING IN 10 SECONDS', '#ffd21e', 2.5); audio.play('zone_warn', { vol: 0.7 }); break;
      case 'zoneclose': hud.notice('THE RING IS CLOSING', '#ff7a7a', 2.5); audio.play('zone_close', { vol: 0.7 }); break;
      case 'playerhit': audio.play(e.zone ? 'zone_tick' : 'player_hit', { vol: 0.5, throttle: 0.08 }); break;
      case 'playerdown': hud.notice('YOU ARE DOWN — SQUAD, HELP!', '#ff5a5a', 3); audio.duck(0.2, 0.5); hud.flash = { c: '255,40,40', t: 0.5 }; break;
      case 'supply': hud.notice('SUPPLY DROP INBOUND', '#ff8c1a', 3); audio.play('supply', { vol: 0.7 }); break;
      case 'supplyland': spawnFx('explosion', e.x, e.y, 0, 0.8); audio.play('explode', { x: e.x, y: e.y, vol: 0.7 }); break;
      case 'squadsleft': hud.notice(e.n === 2 ? 'FINAL SHOWDOWN — 2 SQUADS LEFT' : `${e.n} SQUADS REMAIN`, e.n <= 3 ? '#ff8c1a' : '#bff7ff', 3); audio.play('zone_warn', { vol: 0.35 }); break;
      case 'arc': renderer.arcs.push({ x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1, t: 0.14 }); audio.play('hit_shield', { x: e.x1, y: e.y1, vol: 0.4, rate: 1.4 }); break;
      case 'land': spawnFx('wallhit', e.x, e.y, -Math.PI / 2, 2); spawnFx('smoke', e.x, e.y, 0, 2); audio.play('player_hit', { x: e.x, y: e.y, vol: 0.5, throttle: 0.05 }); if (e.bot.isPlayer) game.shake = 6; break;
      case 'landed': hud.notice('GO GO GO!', '#ffd21e', 1.5); break;
      case 'spectate': hud.notice('YOU WERE SCRAPPED — YOUR SQUAD FIGHTS ON', '#ff7a7a', 4); audio.duck(0.3, 1); break;
      case 'gameover': endGame(e.won); break;
    }
  }
  game.events.length = 0;
  if (game.player.alive && !game.player.downed) audio.duck(0.45, 1);
}
function endGame(won) {
  audio.setLoopGain('hover_loop', 0, 0.5); audio.setLoopGain('amb_wind', 0.15, 1);
  state = 'end'; stateT = 0; endStats = { won, placement: game.placement, kills: game.kills, time: game.time, squad: game.allies.map(a => a.alive), me: game.player.alive };
  if (!bestPlace || game.placement < bestPlace) { bestPlace = game.placement; localStorage.setItem('lbs_best', bestPlace); }
  if (won) { wins++; localStorage.setItem('lbs_wins', wins); }
  audio.stopMusic(2); audio.play(won ? 'win' : 'lose', { vol: 0.9 });
}
// ---------- per-state update/draw ----------
function playInput(dt) {
  const [ax, ay] = renderer.worldFromScreen(input.mouse.x, input.mouse.y);
  const inp = { mx: (input.down('d') || input.down('arrowright') ? 1 : 0) - (input.down('a') || input.down('arrowleft') ? 1 : 0), my: (input.down('s') || input.down('arrowdown') ? 1 : 0) - (input.down('w') || input.down('arrowup') ? 1 : 0), aimX: ax, aimY: ay, fire: input.mouse.down && !hud.mapOpen, dash: input.hit(' ') || input.hit('shift'), use: input.down('e') };
  // commands
  for (const st of STANCES) if (input.hit(st.key)) game.command(st.id);
  if (input.hit('tab') || input.hit('m')) hud.mapOpen = !hud.mapOpen;
  if (input.hit('q') || input.clicks.some(c => c.button === 1) || input.clicks.some(c => c.button === 2)) { if (!hud.mapOpen) game.command('ping', ax, ay); }
  if (hud.mapOpen && hud.bigMap) { for (const c of input.clicks) if (c.button === 0) { const bm = hud.bigMap; const wx = (c.x / bm.ui - bm.x) / bm.s * MAP, wy = (c.y / bm.ui - bm.y) / bm.s * MAP; if (wx >= 0 && wy >= 0 && wx <= MAP && wy <= MAP) { game.command('ping', wx, wy); hud.mapOpen = false; } } }
  if (input.hit('n')) { const m = audio.toggleMute(); hud.notice(m ? 'AUDIO MUTED' : 'AUDIO ON', '#9ab', 1.2); }
  if (input.hit('escape')) { state = 'pause'; }
  return inp;
}
function ambientFx(dt) {
  { const p = game.player; const moving = p.alive && !p.downed && Math.hypot(p.vx, p.vy) > 20; audio.setLoopGain('hover_loop', moving ? 0.22 + (p.dash > 0 ? 0.25 : 0) : 0.05, 0.2); audio.setLoopGain('amb_wind', state === 'play' ? 0.35 : 0, 0.5); }
  { const p = game.player; if (p.alive && !p.downed && p.hp < p.maxHp * 0.3) { game.lowHpT = (game.lowHpT || 0) - dt; if (game.lowHpT <= 0) { game.lowHpT = 1.1; audio.play('lowhp', { vol: 0.5 }); } } } // downed smoke, zone sparks near player, dash trail
  for (const b of game.bots) { if (!b.alive) continue; if (b.downed && Math.random() < dt * 6) spawnFx('smoke', b.x, b.y, 0, 1); if (b.dash > 0 && b.isPlayer) spawnFx('dashtrail', b.x, b.y, 0, 1); if (b.healTarget && Math.random() < dt * 10) spawnFx('healbit', b.healTarget.x + (Math.random() - 0.5) * 20, b.healTarget.y + (Math.random() - 0.5) * 20, 0, 1); if (b.hp < b.maxHp * 0.3 && !b.downed && Math.random() < dt * 4) spawnFx('smoke', b.x, b.y, 0, 0.6); }
  const z = game.zone; const p = game.player; const dz = dist(p.x, p.y, z.cx, z.cy); if (Math.abs(dz - z.r) < 700) { for (let i = 0; i < 3; i++) { const a = Math.atan2(p.y - z.cy, p.x - z.cx) + (Math.random() - 0.5) * 1.2; const ex = z.cx + Math.cos(a) * z.r, ey = z.cy + Math.sin(a) * z.r; if (Math.random() < 0.5) spawnFx('zone', ex, ey, a, 1); } }
}
function drawTitle(dt, t) {
  const g = renderer.g; const W = canvas.width, H = canvas.height;
  // animated world backdrop
  titleCam.a += dt * 0.05; const R = 700; renderer.camX = MAP / 2 + Math.cos(titleCam.a) * R - renderer.vw / 2; renderer.camY = MAP / 2 + Math.sin(titleCam.a * 0.7) * R - renderer.vh / 2;
  renderer.drawWorld(titleWorldGame, particles, input, dt, t);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(6,8,14,0.62)'; g.fillRect(0, 0, W, H);
  const ui = clamp(H / 900, 0.6, 1.5); g.setTransform(ui, 0, 0, ui, 0, 0); const w = W / ui, h = H / ui;
  // logo
  const cx = w / 2, ly = h * 0.28;
  g.save(); g.translate(cx, ly);
  txt(g, 'LAST BOLT', 0, 0, 92, '#ffd21e', 'center', true, true); txt(g, 'STANDING', 0, 78, 92, '#2ee6ff', 'center', true, true);
  g.globalAlpha = 0.5 + 0.2 * Math.sin(t * 3); txt(g, 'LAST BOLT', 3, 3, 92, 'rgba(255,60,60,0.5)', 'center', true, false); g.globalAlpha = 1;
  g.restore();
  txt(g, '104 BOTS DROP. ONE SQUAD ROLLS OUT.', cx, ly + 120, 16, '#e8f4ff');
  txt(g, 'Lead your crew of three AI teammates through a shrinking scrapyard.', cx, ly + 146, 13, '#9ab', 'center', false, true);
  // bots parade
  const names = ['CAPTAIN (you)', 'BULWARK — heavy', 'DART — scout', 'WRENCH — medic'];
  for (let i = 0; i < 4; i++) { const x = cx - 240 + i * 160, y = ly + 215; g.drawImage(IMG.portraits, i * PORTRAIT, 0, PORTRAIT, PORTRAIT, x - 32, y - 32, 64, 64); txt(g, names[i], x, y + 52, 11, '#bcd', 'center', true, true); }
  hoverBtn = null;
  if (button(g, 'deploy', 'DEPLOY  ▶', cx - 130, h * 0.68, 260, 56, ui)) { audio.init().then(() => { audio.play('ui_click'); audio.playMusic('music_title', 1); }); toDrop(); }
  txt(g, 'WASD move · mouse aim · LMB fire · SPACE dash · E revive', cx, h * 0.68 + 84, 12, '#9ab', 'center', false, true);
  txt(g, '1-4 squad stances · Q / right-click ping (focus · fetch · move) · TAB map', cx, h * 0.68 + 104, 12, '#9ab', 'center', false, true);
  if (matches > 0) txt(g, `Matches: ${matches}   Wins: ${wins}   Best placement: #${bestPlace}`, cx, h - 30, 12, '#ffd21e', 'center', false, true);
  txt(g, 'N: mute', w - 20, h - 14, 10, '#667', 'right', false, false);
  if (hoverBtn !== lastHover && hoverBtn) audio.play('ui_hover', { vol: 0.3 }); lastHover = hoverBtn;
}
function drawDrop(dt, t) {
  const g = renderer.g; const W = canvas.width, H = canvas.height;
  renderer.camX = MAP / 2 - renderer.vw / 2; renderer.camY = MAP / 2 - renderer.vh / 2; renderer.drawWorld(game, particles, input, dt, t);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(6,8,14,0.75)'; g.fillRect(0, 0, W, H);
  const ui = clamp(H / 900, 0.6, 1.5); g.setTransform(ui, 0, 0, ui, 0, 0); const w = W / ui, h = H / ui;
  const S = Math.min(w * 0.52, h * 0.7), mx = w / 2 - S / 2 + 110, my = h * 0.15;
  txt(g, 'CHOOSE YOUR DROP ZONE', mx + S / 2, my - 28, 28, '#ffd21e');
  // squad protocol picker
  const px = mx - 250, pw = 220; txt(g, 'SQUAD PROTOCOL', px + pw / 2, my + 4, 15, '#bff7ff'); txt(g, 'one perk for the whole crew', px + pw / 2, my + 22, 10, '#9ab', 'center', false, true);
  hoverBtn = null;
  PROTOCOLS.forEach((pr, i) => { const y = my + 40 + i * 96; const sel = protocol === pr.id; const mxx = input.mouse.x / ui, myy = input.mouse.y / ui; const hov = mxx >= px && mxx <= px + pw && myy >= y && myy <= y + 84; if (hov) hoverBtn = pr.id; g.fillStyle = sel ? 'rgba(46,230,255,0.18)' : hov ? 'rgba(255,255,255,0.08)' : 'rgba(8,10,16,0.7)'; g.fillRect(px, y, pw, 84); g.strokeStyle = sel ? pr.color : 'rgba(120,200,255,0.3)'; g.lineWidth = sel ? 3 : 1; g.strokeRect(px, y, pw, 84); txt(g, pr.name, px + 12, y + 24, 16, pr.color, 'left', true, false); pr.desc.forEach((d, k) => txt(g, d, px + 12, y + 46 + k * 16, 11, '#dfe8f0', 'left', false, false)); if (sel) txt(g, '✓', px + pw - 18, y + 26, 18, pr.color, 'center', true, false); if (hov && input.clicks.some(c => c.button === 0)) { protocol = pr.id; localStorage.setItem('lbs_protocol', protocol); audio.play('ui_click'); } });
  txt(g, 'Click anywhere on the scrapyard. Your squad drops together. Yards (gold) hold the best loot — and the most company.', mx + S / 2, my - 6, 12, '#9ab', 'center', false, true);
  g.drawImage(renderer.minimapImg, mx, my, S, S);
  // show yards as loot glows
  for (const c of game.world.clusters) { g.fillStyle = 'rgba(255,210,30,0.10)'; g.beginPath(); g.arc(mx + c.x / MAP * S, my + c.y / MAP * S, c.rad / MAP * S * 0.55 + 3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,210,30,0.35)'; g.lineWidth = 1; g.stroke(); }
  g.strokeStyle = '#ff5a5a'; g.lineWidth = 2; g.strokeRect(mx, my, S, S);
  const hx = input.mouse.x / ui, hy = input.mouse.y / ui; const inside = hx >= mx && hx <= mx + S && hy >= my && hy <= my + S;
  if (inside) { g.strokeStyle = '#2ee6ff'; g.lineWidth = 2; g.beginPath(); g.arc(hx, hy, 10 + 3 * Math.sin(t * 6), 0, TAU); g.stroke(); g.beginPath(); g.moveTo(hx - 16, hy); g.lineTo(hx + 16, hy); g.moveTo(hx, hy - 16); g.lineTo(hx, hy + 16); g.stroke(); txt(g, 'DROP HERE', hx, hy - 18, 12, '#2ee6ff'); for (const c of input.clicks) if (c.button === 0) { const wx = clamp((c.x / ui - mx) / S * MAP, 80, MAP - 80), wy = clamp((c.y / ui - my) / S * MAP, 80, MAP - 80); const [fx, fy] = game.world.freeSpot(wx, wy, 30, game.r); startGame(fx, fy); return; } }
  // opponent skill selector under the protocols
  { const y = my + 40 + 3 * 96 + 10; txt(g, 'OPPONENT SKILL', px + pw / 2, y + 12, 13, '#bff7ff'); const di = DIFFS.findIndex(d => d.id === difficulty); const d = DIFFS[di]; if (button(g, 'diff', `◀  ${d.name}  ▶`, px, y + 22, pw, 40, ui, d.color)) { difficulty = DIFFS[(di + 1) % DIFFS.length].id; localStorage.setItem('lbs_diff', difficulty); audio.play('ui_click'); } txt(g, d.desc, px + pw / 2, y + 78, 10, '#9ab', 'center', false, true); }
  if (button(g, 'random', 'RANDOM DROP', mx + S / 2 - 110, my + S + 16, 220, 44, ui, '#ffd21e')) { const wx = 200 + Math.random() * (MAP - 400), wy = 200 + Math.random() * (MAP - 400); const [fx, fy] = game.world.freeSpot(wx, wy, 30, game.r); startGame(fx, fy); }
}
function drawEnd(dt, t) {
  const g = renderer.g; const W = canvas.width, H = canvas.height;
  renderer.updateCamera(game, input, dt); renderer.drawWorld(game, particles, input, dt, t);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = `rgba(6,8,14,${Math.min(0.7, stateT * 0.5)})`; g.fillRect(0, 0, W, H);
  if (stateT < 1) return;
  const ui = clamp(H / 900, 0.6, 1.5); g.setTransform(ui, 0, 0, ui, 0, 0); const w = W / ui, h = H / ui; const s = endStats;
  const cx = w / 2, y0 = h * 0.25;
  if (s.won) { txt(g, 'LAST BOLT STANDING', cx, y0, 64, '#ffd21e'); txt(g, s.me ? 'VICTORY — your squad owns the scrapyard' : 'VICTORY — your squad carried you home', cx, y0 + 40, 18, '#7af3ff'); }
  else { txt(g, 'SCRAPPED', cx, y0, 64, '#ff5a5a'); txt(g, `Your squad finished #${s.placement} of ${SQUADS}`, cx, y0 + 40, 18, '#e8f4ff'); }
  const secs = s.time | 0; txt(g, `Kills: ${s.kills}    Survived: ${(secs / 60) | 0}:${String(secs % 60).padStart(2, '0')}    Best: #${bestPlace}`, cx, y0 + 80, 16, '#bcd', 'center', false, true);
  const names = ['BULWARK', 'DART', 'WRENCH'];
  for (let i = 0; i < 3; i++) { const x = cx - 160 + i * 160, y = y0 + 150; g.drawImage(IMG.portraits, (i + 1) * PORTRAIT, 0, PORTRAIT, PORTRAIT, x - 28, y - 28, 56, 56); if (!s.squad[i]) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - 28, y - 28, 56, 56); txt(g, '✕', x, y + 12, 30, '#ff5a5a'); } txt(g, names[i], x, y + 46, 11, s.squad[i] ? '#7af3ff' : '#889'); txt(g, s.squad[i] ? 'made it' : 'scrapped', x, y + 60, 10, s.squad[i] ? '#7dff3a' : '#889', 'center', false, true); }
  hoverBtn = null;
  if (button(g, 'again', 'DROP AGAIN  ▶', cx - 350, h * 0.7, 220, 52, ui)) { audio.play('ui_click'); audio.playMusic('music_title', 1); toDrop(); }
  if (button(g, 'same', 'SAME MAP  ↻', cx - 110, h * 0.7, 220, 52, ui, '#ffd21e')) { audio.play('ui_click'); audio.playMusic('music_title', 1); toDrop(true); }
  txt(g, `map seed ${seed}`, cx, h * 0.7 + 72, 10, '#667', 'center', false, false);
  if (button(g, 'title', 'TITLE', cx + 130, h * 0.7, 220, 52, ui, '#9ab')) { audio.play('ui_click'); audio.playMusic('music_title', 1); state = 'title'; stateT = 0; titleWorldGame = game; audio.setLoopGain('amb_wind', 0, 0.5); }
  if (hoverBtn !== lastHover && hoverBtn) audio.play('ui_hover', { vol: 0.3 }); lastHover = hoverBtn;
}
function drawPause() {
  const g = renderer.g; const W = canvas.width, H = canvas.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(6,8,14,0.6)'; g.fillRect(0, 0, W, H);
  const ui = clamp(H / 900, 0.6, 1.5); g.setTransform(ui, 0, 0, ui, 0, 0); const w = W / ui, h = H / ui;
  g.fillStyle = 'rgba(6,8,14,0.85)'; g.fillRect(w / 2 - 330, h * 0.35 - 70, 660, h * 0.45 + 90); g.strokeStyle = 'rgba(120,200,255,0.35)'; g.lineWidth = 1; g.strokeRect(w / 2 - 330, h * 0.35 - 70, 660, h * 0.45 + 90);
  txt(g, 'PAUSED', w / 2, h * 0.35, 48, '#fff'); txt(g, 'ESC to resume', w / 2, h * 0.35 + 34, 14, '#9ab');
  const lines = ['WASD / arrows — move', 'Mouse — aim, LMB — fire, SPACE — dash', 'E (hold) — revive a downed teammate', '1 FOLLOW · 2 HOLD · 3 PUSH · 4 REGROUP', 'Q / right-click — ping: enemy = focus fire, item = fetch, ground = move', 'TAB — tactical map (click to send the squad)', 'N — mute'];
  lines.forEach((l, i) => txt(g, l, w / 2, h * 0.35 + 80 + i * 24, 14, '#dfe8f0', 'center', false, true));
  hoverBtn = null; if (button(g, 'resume', 'RESUME', w / 2 - 210, h * 0.75, 200, 48, ui)) state = 'play'; if (button(g, 'quit', 'QUIT TO TITLE', w / 2 + 10, h * 0.75, 200, 48, ui, '#ff7a7a')) { state = 'title'; stateT = 0; titleWorldGame = game; audio.playMusic('music_title', 1); audio.setLoopGain('hover_loop', 0, 0.3); audio.setLoopGain('amb_wind', 0, 0.5); }
  if (input.hit('escape')) state = 'play';
}
function drawLoading() {
  const g = renderer.g; const W = canvas.width, H = canvas.height; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#0b0d12'; g.fillRect(0, 0, W, H);
  const ui = clamp(H / 900, 0.6, 1.5); g.setTransform(ui, 0, 0, ui, 0, 0); const w = W / ui, h = H / ui;
  txt(g, 'LAST BOLT STANDING', w / 2, h / 2 - 30, 36, '#ffd21e'); g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(w / 2 - 150, h / 2, 300, 10); g.fillStyle = '#2ee6ff'; g.fillRect(w / 2 - 150, h / 2, 300 * loadProg, 10); txt(g, 'booting bots…', w / 2, h / 2 + 34, 13, '#9ab', 'center', false, false);
}
// ---------- main loop ----------
function frame(now) {
  let dt = Math.min(0.05, (now - prevTime) / 1000); prevTime = now; stateT += dt; const t = now / 1000;
  if (state === 'loading') drawLoading();
  else if (state === 'title') { if (titleWorldGame && !titleWorldGame.over && titleWorldGame.time < 400) { const tp = titleWorldGame.player; tp.hp = tp.maxHp; titleWorldGame.update(Math.min(dt, 0.033), { mx: 0, my: 0, aimX: tp.x + 1, aimY: tp.y, fire: false, dash: false, use: false }); for (const e of titleWorldGame.events) { if (e.t === 'shot') spawnFx('muzzle', e.x, e.y, e.ang, 1); else if (e.t === 'hit') spawnFx('hit', e.x, e.y, e.ang, 1); else if (e.t === 'explode' || e.t === 'death') spawnFx('explosion', e.x, e.y, 0, 1); } titleWorldGame.events.length = 0; } particles.update(dt); drawTitle(dt, t); }
  else if (state === 'drop') drawDrop(dt, t);
  else if (state === 'play') {
    const inp = playInput(dt);
    if (state !== 'play') { renderer.drawWorld(game, particles, input, 0, t); hud.draw(game, input, 0, t); }
    else {
      // fixed-step sim for stability
      const STEP = 1 / 60; game.accum = (game.accum || 0) + dt; let n = 0; while (game.accum >= STEP && n < 4) { game.update(STEP, inp); game.accum -= STEP; n++; inp.dash = false; }
      processEvents(); ambientFx(dt); particles.update(dt);
      if (game.tutorial && game.tutorial.length && game.time > game.tutorial[0][0]) { hud.notice(game.tutorial.shift()[1], '#e8f4ff', 4.5); }
      renderer.updateCamera(game, input, dt); renderer.drawWorld(game, particles, input, dt, t); hud.draw(game, input, dt, t);
    }
  }
  else if (state === 'pause') { renderer.drawWorld(game, particles, input, 0, t); hud.draw(game, input, 0, t); drawPause(); }
  else if (state === 'end') { game.update(dt, { mx: 0, my: 0, aimX: game.player.x, aimY: game.player.y }); processEvents(); particles.update(dt); drawEnd(dt, t); }
  input.endFrame();
  requestAnimationFrame(frame);
}
boot().catch(e => { console.error(e); document.body.insertAdjacentHTML('beforeend', `<pre style="color:#f55;position:fixed;top:0;left:0">${e.stack}</pre>`); });
requestAnimationFrame(frame);
// expose for automated testing
window.__lbs = { get game() { return game; }, get state() { return state; }, startGame, toDrop, renderer, input, audio, hud };
