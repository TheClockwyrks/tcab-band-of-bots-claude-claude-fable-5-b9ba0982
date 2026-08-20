import { MAP, SQUADS, SQUAD_SIZE, BOT_R, WEAPONS, CLASSES, ZONE_PHASES, DOWN_TIME, REVIVE_TIME, REVIVE_RANGE, SQUAD_NAMES, BOT_NAMES } from './config.js';
import { World } from './world.js';
import { TAU, clamp, lerp, dist, angDiff, mulberry, pick, rnd } from './util.js';

const HASH = 128, HN = Math.ceil(MAP / HASH);
const ALLY_LINES = {
  ack_follow: ['On you, Captain.', 'Forming up.', 'Right behind you.'],
  ack_hold: ['Holding here.', 'Digging in.', 'Position locked.'],
  ack_attack: ['Pushing up!', 'Going loud!', 'Engaging!'],
  ack_regroup: ['Falling back!', 'Regrouping on you.', 'Pulling out!'],
  ack_move: ['Moving there.', 'On my way.', 'Relocating.'],
  ack_focus: ['Target marked, firing!', 'Lighting it up!', 'Got it in my sights.'],
  ack_loot: ['Grabbing that.', 'Picking it up.', 'On it.'],
  contact: ['Contact, {dir}!', 'Hostiles {dir}!', 'Enemy squad to the {dir}!', 'We got company, {dir}!'],
  kill: ['Scrapped one!', 'Target down!', 'Another one for the pile.', 'Recycled.'],
  downed: ['I\'m down! Need a hand!', 'Systems failing... help!', 'Knocked out, cover me!'],
  reviving: ['Hang on, patching you up.', 'Rebooting you, stay still.', 'Got you, almost there.'],
  revived: ['Back online!', 'Systems nominal. Thanks.', 'Rebooted. Let\'s go.'],
  reviveme: ['Captain\'s down! Moving to revive!', 'Hold on Captain, coming!', 'Cover me, I\'m getting the Captain!'],
  weapon: ['Found a {w}!', 'Swapping to {w}.', 'Ooh, {w}. Nice.'],
  lowhp: ['Taking heavy damage!', 'Need repairs over here!', 'Armor\'s failing!'],
  zone: ['Zone\'s closing, let\'s move!', 'Crusher field incoming, move!', 'We need to get inside the ring!'],
  heal: ['Repairing you.', 'Hold still, fixing that.'],
  supply: ['Supply drop marked on the map!', 'Airdrop incoming, worth a look.'],
  idle: ['Quiet out here. Too quiet.', 'Anyone else hear that humming?', 'I miss the factory floor.', 'Sensors clear for now.', 'Sticking with you, Captain.', 'This yard smells like burnt coolant.', 'Bet Tin Titans are already scrapped.', 'Keep moving, the ring never waits.'],
};

export class Game {
  constructor(seed, dropX, dropY, protocol = 'aegis', difficulty = 'veteran') {
    this.seed = seed; this.protocol = protocol; this.difficulty = difficulty;
    this.diffErr = difficulty === 'rookie' ? 1.35 : difficulty === 'elite' ? 0.82 : 1; this.diffCd = difficulty === 'rookie' ? 1.85 : difficulty === 'elite' ? 1.35 : 1.55;
    this.r = mulberry(seed ^ 0x9e3779b9);
    this.world = new World(seed);
    this.time = 0;
    this.bots = []; this.squads = []; this.bullets = []; this.loot = []; this.events = []; this.chat = []; this.feed = [];
    this.hash = Array.from({ length: HN * HN }, () => []);
    this.over = false; this.won = false; this.placement = 0; this.kills = 0;
    this.stance = 'follow'; this.pingMarker = null; this.focusTarget = null;
    this.shake = 0; this.supplyDrops = [];
    this.setupZone();
    this.spawnSquads(dropX, dropY);
    this.spawnLoot();
    this.squadsAlive = SQUADS;
    this.applyProtocol();
    this.dropT = 2.2; // squads are still falling in their pods for the first seconds
    for (const b of this.bots) b.dropDelay = b.squad.id === 0 ? 0 : this.r() * 0.8;
  }
  // ---------- setup ----------
  setupZone() {
    this.zone = { cx: MAP / 2, cy: MAP / 2, r: 3200, phase: 0, state: 'wait', timer: ZONE_PHASES[0].wait, from: null, next: null, dps: 0 };
    this.planNextZone();
  }
  planNextZone() {
    const z = this.zone, ph = ZONE_PHASES[z.phase]; if (!ph) { z.next = null; return; }
    const maxOff = Math.max(0, (z.r - ph.r) * 0.75);
    let nx, ny;
    for (let i = 0; i < 20; i++) { const a = this.r() * TAU, d = this.r() * maxOff; nx = clamp(z.cx + Math.cos(a) * d, 300, MAP - 300); ny = clamp(z.cy + Math.sin(a) * d, 300, MAP - 300); if (!this.world.isSolid(nx, ny)) break; }
    z.next = { cx: nx, cy: ny, r: ph.r };
    for (const s of this.squads) s.zoneTarget = null;
  }
  spawnSquads(dropX, dropY) {
    const r = this.r; const usedNames = new Set();
    const pals = [1, 2, 3, 4, 5, 6];
    for (let s = 0; s < SQUADS; s++) {
      const isPlayerSquad = s === 0;
      let cx, cy;
      if (isPlayerSquad) { cx = dropX; cy = dropY; }
      else { // spread enemies, keep away from player drop
        for (let t = 0; t < 50; t++) { cx = rnd(r, 150, MAP - 150); cy = rnd(r, 150, MAP - 150); if (dist(cx, cy, dropX, dropY) > 750 && this.squads.every(q => dist(cx, cy, q.x0, q.y0) > 430)) break; }
      }
      const squad = { id: s, name: isPlayerSquad ? 'Bolt Squad' : SQUAD_NAMES[s - 1], pal: isPlayerSquad ? 0 : pals[(s - 1) % pals.length], members: [], x0: cx, y0: cy, alive: true, knownX: 0, knownY: 0, knownT: -99, roam: null, roamT: 0, zoneTarget: null, aggression: rnd(r, 0.3, 0.95), placement: 0, lootT: 0 };
      this.squads.push(squad);
      for (let m = 0; m < SQUAD_SIZE; m++) {
        const cls = CLASSES[m];
        const [x, y] = this.world.freeSpot(cx + Math.cos(m * 1.57) * 40, cy + Math.sin(m * 1.57) * 40, BOT_R + 2, r);
        let name;
        if (isPlayerSquad) name = m === 0 ? 'CAPTAIN' : cls.name;
        else { do { name = pick(r, BOT_NAMES); } while (usedNames.has(name) && usedNames.size < BOT_NAMES.length); usedNames.add(name); }
        const b = {
          id: this.bots.length, squad, cls, chassis: cls.chassis, pal: squad.pal, name,
          x, y, vx: 0, vy: 0, facing: -Math.PI / 2, aim: -Math.PI / 2, hp: cls.hp, maxHp: cls.hp, shield: 0, downHp: 0,
          weapon: 0, cooldown: rnd(r, 0, 0.3), alive: true, downed: false, downTimer: 0, reviveProg: 0, reviver: null, revTarget: null,
          isPlayer: isPlayerSquad && m === 0, anim: r() * 10, think: r() * 0.2, target: null, targetSince: 0, strafe: r() < 0.5 ? 1 : -1, strafeT: rnd(r, 0.5, 2),
          moveX: x, moveY: y, wantMove: false, lootTarget: null, holdX: x, holdY: y, flash: 0, kills: 0, chatT: 0, speedMul: 1, dash: 0, dashCd: 0, stuckT: 0, lastX: x, lastY: y, avoid: 1, healTarget: null, lowHpSaid: false, dmgFlash: 0, speed: cls.speed, accuracy: cls.accuracy, seenEnemyT: -99,
        };
        squad.members.push(b); this.bots.push(b);
      }
    }
    this.player = this.bots[0];
    this.allies = this.squads[0].members.slice(1);
  }
  spawnLoot() {
    const r = this.r, w = this.world;
    const add = (x, y, kind, wpn) => { const [fx, fy] = w.freeSpot(x, y, 10, r); this.loot.push({ x: fx, y: fy, kind, wpn, taken: false, bob: r() * TAU }); };
    const wpnPick = () => { const t = r(); return t < 0.42 ? 1 : t < 0.8 ? 2 : t < 0.88 ? 3 : t < 0.95 ? 4 : 5; };
    for (const c of w.clusters) {
      const n = 2 + ((r() * 4) | 0);
      for (let i = 0; i < n; i++) { const a = r() * TAU, d = r() * (c.rad + 60); const x = clamp(c.x + Math.cos(a) * d, 60, MAP - 60), y = clamp(c.y + Math.sin(a) * d, 60, MAP - 60); const t = r(); if (t < 0.4) add(x, y, 'weapon', wpnPick()); else if (t < 0.7) add(x, y, 'shield'); else if (t < 0.92) add(x, y, 'health'); else add(x, y, 'boost'); }
    }
    for (let i = 0; i < 90; i++) { const x = rnd(r, 60, MAP - 60), y = rnd(r, 60, MAP - 60); const t = r(); if (t < 0.4) add(x, y, 'weapon', wpnPick()); else if (t < 0.7) add(x, y, 'shield'); else add(x, y, 'health'); }
  }
  supplyDrop() {
    const z = this.zone.next || this.zone; const r = this.r;
    let x, y; for (let i = 0; i < 20; i++) { const a = r() * TAU, d = r() * z.r * 0.6; x = clamp(z.cx + Math.cos(a) * d, 100, MAP - 100); y = clamp(z.cy + Math.sin(a) * d, 100, MAP - 100); if (!this.world.circleBlocked(x, y, 40)) break; }
    const drop = { x, y, t: 0, landed: false };
    this.supplyDrops.push(drop);
    this.event({ t: 'supply', x, y });
    this.say(this.allies[1], 'supply');
  }
  applyProtocol() {
    const me = this.squads[0].members;
    if (this.protocol === 'aegis') for (const m of me) m.shield = 50;
    if (this.protocol === 'overclock') for (const m of me) { m.speedMul = 1.1; m.overclock = true; }
    if (this.protocol === 'scavenger') for (const m of me) { m.scavenger = true; m.shield = 10; } if (this.protocol === 'scavenger') { for (const a of this.allies) a.weapon = this.r() < 0.5 ? 1 : 2; }
  }
  // ---------- helpers ----------
  event(e) { this.events.push(e); }
  say(bot, key, vars) {
    if (!bot || !bot.alive || bot.squad.id !== 0 || bot.isPlayer) return;
    if (this.time - bot.chatT < 3.5 && key !== 'downed') return;
    bot.chatT = this.time;
    let text = pick(this.r, ALLY_LINES[key]);
    if (vars) for (const k in vars) text = text.replace('{' + k + '}', vars[k]);
    this.chat.push({ bot, text, t: this.time });
    if (this.chat.length > 5) this.chat.shift();
    this.event({ t: 'chat', bot });
  }
  compass(dx, dy) { const a = Math.atan2(dy, dx); const names = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east']; return names[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8]; }
  addFeed(text, cls) { this.feed.push({ text, cls, t: this.time }); if (this.feed.length > 6) this.feed.shift(); }
  squadOf(b) { return b.squad; }
  isHostile(a, b) { return a.squad !== b.squad; }
  rebuildHash() {
    for (const c of this.hash) c.length = 0;
    for (const b of this.bots) { if (!b.alive) continue; const cx = clamp((b.x / HASH) | 0, 0, HN - 1), cy = clamp((b.y / HASH) | 0, 0, HN - 1); this.hash[cy * HN + cx].push(b); }
  }
  nearby(x, y, rad, fn) { // iterate bots within rad (approx via cells)
    const x0 = clamp(((x - rad) / HASH) | 0, 0, HN - 1), x1 = clamp(((x + rad) / HASH) | 0, 0, HN - 1), y0 = clamp(((y - rad) / HASH) | 0, 0, HN - 1), y1 = clamp(((y + rad) / HASH) | 0, 0, HN - 1);
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) { const cell = this.hash[cy * HN + cx]; for (let i = 0; i < cell.length; i++) { const b = cell[i]; const dx = b.x - x, dy = b.y - y; if (dx * dx + dy * dy <= rad * rad) fn(b); } }
  }
  inZone(x, y, margin = 0) { const z = this.zone; return dist(x, y, z.cx, z.cy) < z.r - margin; }
  // ---------- main update ----------
  update(dt, input) {
    if (this.over) { this.time += dt; this.updateBullets(dt); this.updateZone(dt); return; }
    if (this.dropT > 0) { // landing sequence: nobody acts until their pod hits the ground
      this.dropT -= dt; this.time += dt; this.rebuildHash();
      for (const b of this.bots) { if (!b.landed && this.dropT <= b.dropDelay + 0.4) { b.landed = true; this.event({ t: 'land', x: b.x, y: b.y, bot: b }); } }
      if (this.dropT <= 0) { for (const b of this.bots) b.landed = true; this.event({ t: 'landed' }); }
      this.player.aim = Math.atan2(input.aimY - this.player.y, input.aimX - this.player.x);
      return;
    }
    this.time += dt;
    this.rebuildHash();
    this.updateZone(dt);
    this.updatePlayer(dt, input);
    for (const b of this.bots) { if (b.alive && !b.isPlayer) this.updateAI(b, dt); }
    for (const b of this.bots) if (b.alive) this.physics(b, dt);
    this.updateBullets(dt);
    this.updateLoot(dt);
    this.updateRevives(dt);
    this.updateSupply(dt);
    this.shake = Math.max(0, this.shake - dt * 30);
    // idle banter when nothing has happened for a while
    this.idleT = (this.idleT || 0) + dt; if (this.time - this.squads[0].knownT < 8) this.idleT = 0; if (this.idleT > 22 + this.r() * 15) { this.idleT = 0; const alive = this.allies.filter(a => a.alive && !a.downed); if (alive.length) this.say(pick(this.r, alive), 'idle'); }
    this.checkEnd();
  }
  // ---------- zone ----------
  updateZone(dt) {
    const z = this.zone; const ph = ZONE_PHASES[z.phase];
    if (ph) {
      z.timer -= dt;
      if (z.state === 'wait') {
        if (z.timer <= 10 && !z.warned) { z.warned = true; this.event({ t: 'zonewarn' }); if (!this.inZone(this.player.x, this.player.y) || dist(this.player.x, this.player.y, z.next.cx, z.next.cy) > z.next.r) this.say(this.allies[2], 'zone'); }
        if (z.timer <= 0) { z.state = 'shrink'; z.timer = ph.shrink; z.from = { cx: z.cx, cy: z.cy, r: z.r }; z.warned = false; this.event({ t: 'zoneclose' }); }
      } else {
        const t = clamp(1 - z.timer / ph.shrink, 0, 1);
        z.cx = lerp(z.from.cx, z.next.cx, t); z.cy = lerp(z.from.cy, z.next.cy, t); z.r = lerp(z.from.r, z.next.r, t);
        if (z.timer <= 0) { z.cx = z.next.cx; z.cy = z.next.cy; z.r = z.next.r; z.phase++; const nph = ZONE_PHASES[z.phase]; z.state = 'wait'; z.timer = nph ? nph.wait : 1e9; this.planNextZone(); if (z.phase === 1 || z.phase === 3) this.supplyDrop(); }
      }
      z.dps = ph.dps;
    }
    // zone damage
    for (const b of this.bots) {
      if (!b.alive) continue;
      if (!this.inZone(b.x, b.y)) { b.zoneT = (b.zoneT || 0) + dt; if (b.zoneT > 0.5) { b.zoneT = 0; this.damage(b, z.dps * 0.5 + 1, null, true); } } else b.zoneT = 0;
    }
  }
  updateSupply(dt) {
    for (const d of this.supplyDrops) { if (d.landed) continue; d.t += dt; if (d.t > 4) { d.landed = true; this.event({ t: 'supplyland', x: d.x, y: d.y }); this.loot.push({ x: d.x, y: d.y, kind: 'weapon', wpn: [3, 4, 5][(this.r() * 3) | 0], taken: false, bob: 0, rare: true }); for (let i = 0; i < 3; i++) { const a = i * 2.1, [fx, fy] = this.world.freeSpot(d.x + Math.cos(a) * 40, d.y + Math.sin(a) * 40, 10, this.r); this.loot.push({ x: fx, y: fy, kind: i === 0 ? 'health' : 'shield', taken: false, bob: 0 }); } } }
  }
  // ---------- player ----------
  updatePlayer(dt, inp) {
    const p = this.player; if (!p.alive) { p.vx = p.vy = 0; return; }
    p.aim = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
    if (p.downed) { p.vx = inp.mx * 28; p.vy = inp.my * 28; p.wantMove = false; return; }
    let mx = inp.mx, my = inp.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (inp.dash && p.dashCd <= 0 && ml > 0.1) { p.dash = 0.22; p.dashCd = p.overclock ? 1.1 : 2.0; p.dashX = mx; p.dashY = my; this.event({ t: 'dash', x: p.x, y: p.y, bot: p }); }
    const sp = p.speed * p.speedMul;
    p.vx = mx * sp; p.vy = my * sp;
    if (p.dash > 0) { p.dash -= dt; p.vx += p.dashX * 560; p.vy += p.dashY * 560; }
    p.wantMove = ml > 0.1;
    if (inp.fire) this.tryFire(p, p.aim);
    // revive nearby ally (E)
    p.revTarget = null;
    if (inp.use) { let best = null, bd = REVIVE_RANGE; for (const a of this.allies) { if (a.alive && a.downed) { const d = dist(p.x, p.y, a.x, a.y); if (d < bd) { bd = d; best = a; } } } if (best) p.revTarget = best; }
  }
  // ---------- commands ----------
  command(type, x, y) {
    const ack = { follow: 'ack_follow', hold: 'ack_hold', attack: 'ack_attack', regroup: 'ack_regroup' };
    if (ack[type]) {
      this.stance = type; this.pingMarker = null; this.focusTarget = null;
      for (const a of this.allies) { a.lootTarget = null; if (type === 'hold') { a.holdX = a.x; a.holdY = a.y; } }
      const alive = this.allies.filter(a => a.alive && !a.downed); if (alive.length) this.say(pick(this.r, alive), ack[type]);
      this.event({ t: 'command', type });
      return { type };
    }
    if (type === 'ping') {
      // context: enemy -> focus; loot -> fetch; ground -> move
      let enemy = null, ed = 40; this.nearby(x, y, 60, b => { if (b.squad !== this.squads[0] && b.alive) { const d = dist(x, y, b.x, b.y); if (d < ed) { ed = d; enemy = b; } } });
      const alive = this.allies.filter(a => a.alive && !a.downed);
      if (enemy) { this.focusTarget = enemy; this.pingMarker = { x: enemy.x, y: enemy.y, t: this.time, kind: 'attack', bot: enemy }; if (alive.length) this.say(pick(this.r, alive), 'ack_focus'); this.event({ t: 'ping', kind: 'attack', x, y }); return { type: 'focus', bot: enemy }; }
      let item = null, id = 36; for (const l of this.loot) { if (l.taken) continue; const d = dist(x, y, l.x, l.y); if (d < id) { id = d; item = l; } }
      if (item && alive.length) { let best = null, bd = 1e9; for (const a of alive) { const d = dist(a.x, a.y, item.x, item.y); if (d < bd) { bd = d; best = a; } } best.lootTarget = item; this.pingMarker = { x: item.x, y: item.y, t: this.time, kind: 'loot', item }; this.say(best, 'ack_loot'); this.event({ t: 'ping', kind: 'loot', x, y }); return { type: 'loot', bot: best }; }
      this.pingMarker = { x, y, t: this.time, kind: 'move' }; this.focusTarget = null; this.stance = 'hold'; for (const a of this.allies) { a.holdX = x; a.holdY = y; a.lootTarget = null; }
      if (alive.length) this.say(pick(this.r, alive), 'ack_move'); this.event({ t: 'ping', kind: 'move', x, y });
      return { type: 'move' };
    }
  }
  // ---------- AI ----------
  updateAI(b, dt) {
    b.think -= dt;
    if (b.downed) { b.vx = 0; b.vy = 0; b.wantMove = false; return; }
    if (b.think <= 0) { b.think = 0.12 + this.r() * 0.06; this.decide(b); }
    // continuous: aim + fire
    if (b.target && (!b.target.alive || (b.target.downed && !b.target.isPlayer && this.r() < 0.02))) b.target = null;
    let sp = b.speed * b.speedMul;
    if (b.squad.id === 0 && this.player.alive && !b.downed && this.stance !== 'hold') { const dp = dist(b.x, b.y, this.player.x, this.player.y); if (dp > 240) sp *= dp > 500 ? 1.5 : 1.35; }
    if (b.wantMove) {
      let dx = b.moveX - b.x, dy = b.moveY - b.y; const d = Math.hypot(dx, dy);
      if (d > 4) {
        dx /= d; dy /= d;
        // obstacle avoidance probe
        const px = b.x + dx * 36, py = b.y + dy * 36;
        if (this.world.circleBlocked(px, py, BOT_R)) { const a = Math.atan2(dy, dx) + b.avoid * 1.1; dx = Math.cos(a); dy = Math.sin(a); }
        const slow = d < 30 ? d / 30 : 1;
        b.vx = dx * sp * slow; b.vy = dy * sp * slow;
      } else { b.vx = 0; b.vy = 0; }
    } else { b.vx = 0; b.vy = 0; }
    // stuck detection
    b.stuckT += dt;
    if (b.stuckT > 0.7) { const moved = dist(b.x, b.y, b.lastX, b.lastY); if (b.wantMove && moved < 12) { b.avoid = -b.avoid; b.moveX = b.x + (this.r() - 0.5) * 160; b.moveY = b.y + (this.r() - 0.5) * 160; } b.lastX = b.x; b.lastY = b.y; b.stuckT = 0; }
    if (b.target) {
      const t = b.target; const lead = dist(b.x, b.y, t.x, t.y) / WEAPONS[b.weapon].speed * 0.8;
      const ax = t.x + t.vx * lead, ay = t.y + t.vy * lead;
      b.aim = Math.atan2(ay - b.y, ax - b.x);
      const dtg = dist(b.x, b.y, t.x, t.y), w = WEAPONS[b.weapon];
      // trigger discipline: fire in bursts with pauses (keeps fights readable and TTK sane)
      b.burstT = (b.burstT || 0) - dt;
      if (b.burstT <= 0) { b.bursting = !b.bursting; b.burstT = b.bursting ? rnd(this.r, 0.4, 0.9) * (b.squad.id === 0 ? 1.4 : 1) : rnd(this.r, 0.5, 1.2) * (b.squad.id === 0 ? 0.6 : 1); }
      if (this.time - b.targetSince > 0.35 && dtg < w.range * 1.45 && b.canSee && b.bursting && !(w.splash && dtg < 110)) {
        let err = (1 - b.accuracy) * 0.3 + 0.12 + dtg / 2200; if (b.squad.id === 0) err *= 0.6; else { err *= this.diffErr; if (t.isPlayer) err *= 1.25; }
        this.tryFire(b, b.aim + (this.r() - 0.5) * 2 * err);
      }
    } else if (b.wantMove && (Math.abs(b.vx) + Math.abs(b.vy)) > 1) b.aim = Math.atan2(b.vy, b.vx);
    // medic heal aura
    if (b.cls.healer) { b.healTarget = null; let best = null, bd = 1e9; for (const m of b.squad.members) { if (m === b || !m.alive || m.downed || m.hp >= m.maxHp) continue; const d = dist(b.x, b.y, m.x, m.y); if (d < 120 && m.maxHp - m.hp > bd * -1 && d < bd) { bd = d; best = m; } } if (best) { best.hp = Math.min(best.maxHp, best.hp + 7 * dt); b.healTarget = best; if (best.isPlayer && this.r() < dt * 0.15) this.say(b, 'heal'); } }
  }
  decide(b) {
    const sq = b.squad, isAlly = sq.id === 0 && this.player.alive, w = WEAPONS[b.weapon];
    const leader = isAlly ? this.player : sq.members.find(m => m.alive && !m.downed) || b;
    // --- perception ---
    const calm = !isAlly && this.time < 90 && sq.aggression < 0.8 && this.time - (b.lastHitT || -99) > 6;
    let target = null, bd = 1e9; const seeRange = isAlly ? 470 : calm ? 250 : lerp(300, 470, clamp((this.time - 40) / 100, 0, 1)) + (sq.aggression - 0.6) * 60; b.canSee = false;
    const focus = isAlly ? this.focusTarget : null;
    this.nearby(b.x, b.y, seeRange, o => {
      if (o.squad === sq || !o.alive) return;
      let d = dist(b.x, b.y, o.x, o.y);
      if (o.downed) d += 250; // prefer standing enemies
      if (focus && o === focus) d -= 300;
      if (isAlly && o === this.player.lastAttacker && this.time - (this.player.lastHitT || -99) < 4) d -= 120;
      if (o === b.target) d -= 200;
      if (d < bd && this.world.los(b.x, b.y, o.x, o.y)) { bd = d; target = o; }
    });
    if (target) {
      if (b.target !== target) { if (!b.target || this.time - b.seenEnemyT > 1.0) b.targetSince = this.time; if (isAlly && this.time - sq.knownT > 6) { this.say(b, 'contact', { dir: this.compass(target.x - this.player.x, target.y - this.player.y) }); this.event({ t: 'contact', x: target.x, y: target.y, target }); } }
      b.target = target; b.canSee = true; sq.knownX = target.x; sq.knownY = target.y; sq.knownT = this.time; b.seenEnemyT = this.time;
    } else if (b.target && this.time - b.seenEnemyT > 2.5) b.target = null;
    else if (b.target) { const t = b.target; if (!t.alive || dist(b.x, b.y, t.x, t.y) > seeRange * 1.3) b.target = null; }
    // --- revive duty ---
    b.revTarget = null;
    const threatNear = target && bd < 200;
    let downedMate = null, dmd = 1e9;
    for (const m of sq.members) { if (m !== b && m.alive && m.downed) { const d = dist(b.x, b.y, m.x, m.y); if (m.isPlayer) { downedMate = m; dmd = d; break; } if (d < dmd) { dmd = d; downedMate = m; } } }
    if (downedMate) {
      // only the closest standing member goes (or anyone if player)
      let closer = 0; for (const m of sq.members) if (m !== b && m.alive && !m.downed && dist(m.x, m.y, downedMate.x, downedMate.y) < dmd - 1) closer++;
      const closest = downedMate.isPlayer ? (closer < 2 || !threatNear) : closer === 0;
      if (closest && (!threatNear || dmd < 90 || downedMate.isPlayer)) {
        b.intent = 'REVIVING ' + downedMate.name; b.moveX = downedMate.x; b.moveY = downedMate.y; b.wantMove = dmd > REVIVE_RANGE * 0.6;
        if (dmd < REVIVE_RANGE) { b.revTarget = downedMate; }
        if (isAlly && this.r() < 0.3) this.say(b, downedMate.isPlayer ? 'reviveme' : 'reviving');
        return;
      }
    }
    // --- zone urgency ---
    const z = this.zone; let zoneUrgent = false, zx = 0, zy = 0;
    if (z.next) {
      const soon = z.state === 'shrink' || z.timer < 14;
      if (!sq.zoneTarget || dist(sq.zoneTarget.x, sq.zoneTarget.y, z.next.cx, z.next.cy) > z.next.r * 0.8) { const a = this.r() * TAU, d = this.r() * z.next.r * 0.6; sq.zoneTarget = { x: clamp(z.next.cx + Math.cos(a) * d, 60, MAP - 60), y: clamp(z.next.cy + Math.sin(a) * d, 60, MAP - 60) }; }
      const outsideNow = !this.inZone(b.x, b.y, 50);
      const outsideNext = dist(b.x, b.y, z.next.cx, z.next.cy) > z.next.r - 60;
      if (isAlly && this.stance !== 'hold') { const dp = dist(b.x, b.y, this.player.x, this.player.y); if ((outsideNow && (this.inZone(this.player.x, this.player.y) || dp > 200)) || (z.state === 'shrink' && outsideNext && dp > 260)) { zoneUrgent = true; zx = z.next.cx + (this.player.x - z.next.cx) * 0.5; zy = z.next.cy + (this.player.y - z.next.cy) * 0.5; const dz = dist(zx, zy, z.next.cx, z.next.cy); if (dz > z.next.r * 0.8) { zx = z.next.cx + (zx - z.next.cx) / dz * z.next.r * 0.8; zy = z.next.cy + (zy - z.next.cy) / dz * z.next.r * 0.8; } } }
      else if (outsideNow || (soon && outsideNext)) { zoneUrgent = true; zx = sq.zoneTarget.x; zy = sq.zoneTarget.y; }
    }
    // --- ally stance logic ---
    const stance = isAlly ? this.stance : null;
    const leashPt = isAlly ? (stance === 'hold' ? { x: b.holdX, y: b.holdY } : { x: this.player.x, y: this.player.y }) : null;
    // low hp retreat
    const lowHp = b.hp < b.maxHp * 0.3 && b.shield <= 0;
    if (isAlly && lowHp && !b.lowHpSaid) { b.lowHpSaid = true; this.say(b, 'lowhp'); } if (b.hp > b.maxHp * 0.6) b.lowHpSaid = false;
    // --- combat movement ---
    const farBehind = isAlly && (stance === 'follow' || stance === 'regroup') && dist(b.x, b.y, this.player.x, this.player.y) > 380 && bd > 160;
    if (target && !farBehind && !(zoneUrgent && bd > 220 && !isAlly) && !(isAlly && stance === 'regroup' && bd > 220)) {
      const desired = isAlly && stance === 'attack' ? w.range * 0.7 : w.range * 0.85;
      let mx, my;
      const ang = Math.atan2(target.y - b.y, target.x - b.x);
      b.strafeT -= 0.15; if (b.strafeT <= 0) { b.strafe = -b.strafe; b.strafeT = rnd(this.r, 0.8, 2.2); }
      const medic = sq.members.find(m => m.cls.healer && m.alive && !m.downed && m !== b);
      const cover = (lowHp || (b.shield <= 0 && b.hp < b.maxHp * 0.55 && !b.bursting)) ? this.findCover(b, target) : null;
      b.intent = 'ENGAGING';
      if (cover) { mx = cover.x; my = cover.y; b.intent = 'IN COVER'; }
      else if (lowHp && (medic || isAlly) && !(isAlly && stance === 'attack')) { // retreat toward medic/leader away from target
        const anchor = medic || leader; mx = anchor.x - Math.cos(ang) * 60; my = anchor.y - Math.sin(ang) * 60; b.intent = 'RETREATING';
      } else if (bd > desired + 40) { mx = b.x + Math.cos(ang) * 100 + Math.cos(ang + 1.57) * b.strafe * 30; my = b.y + Math.sin(ang) * 100 + Math.sin(ang + 1.57) * b.strafe * 30; }
      else if (bd < desired - 60) { mx = b.x - Math.cos(ang) * 80 + Math.cos(ang + 1.57) * b.strafe * 40; my = b.y - Math.sin(ang) * 80 + Math.sin(ang + 1.57) * b.strafe * 40; }
      else { mx = b.x + Math.cos(ang + 1.57) * b.strafe * 70; my = b.y + Math.sin(ang + 1.57) * b.strafe * 70; }
      // leash for allies (don't chase too far from leader/hold point)
      if (isAlly && stance !== 'attack') { const L = stance === 'hold' ? 90 : 300; const dl = dist(mx, my, leashPt.x, leashPt.y); if (dl > L) { const a2 = Math.atan2(my - leashPt.y, mx - leashPt.x); mx = leashPt.x + Math.cos(a2) * L; my = leashPt.y + Math.sin(a2) * L; } }
      if (zoneUrgent && !this.inZone(b.x, b.y, 10)) { mx = zx; my = zy; }
      b.moveX = mx; b.moveY = my; b.wantMove = true; return;
    }
    // --- zone move ---
    if (zoneUrgent) {
      b.intent = 'TO RING';
      if (isAlly) { // allies stick near player if player is heading in; otherwise move to zone but near player's direction
        if (stance === 'hold') { b.moveX = zx; b.moveY = zy; b.holdX = zx; b.holdY = zy; }
        else { b.moveX = zx; b.moveY = zy; }
      } else {
        const off = this.formationOffset(b, leader); b.moveX = (leader === b ? zx : leader.x + off.x); b.moveY = (leader === b ? zy : leader.y + off.y);
        if (leader !== b && dist(leader.x, leader.y, zx, zy) > 200 && dist(b.x, b.y, leader.x, leader.y) > 220) { b.moveX = zx; b.moveY = zy; }
      }
      b.wantMove = true; return;
    }
    // --- loot ---
    if (b.lootTarget && (b.lootTarget.taken)) b.lootTarget = null;
    if (!b.lootTarget && (!isAlly || stance !== 'regroup') && this.r() < 0.5) {
      let best = null, bdl = isAlly ? 170 : 260; const wantShield = b.shield < 40, wantHp = b.hp < b.maxHp * 0.7;
      for (const l of this.loot) { if (l.taken) continue; const d = dist(b.x, b.y, l.x, l.y); if (d > bdl) continue; const useful = (l.kind === 'weapon' && WEAPONS[l.wpn].tier > w.tier) || (l.kind === 'shield' && wantShield) || (l.kind === 'health' && wantHp) || l.kind === 'boost'; if (!useful) continue; if (isAlly && stance !== 'attack' && dist(l.x, l.y, leashPt.x, leashPt.y) > (stance === 'hold' ? 120 : 260)) continue; if (l.claimed && l.claimed !== b && l.claimed.alive) continue; bdl = d; best = l; }
      if (best) { b.lootTarget = best; best.claimed = b; }
    }
    if (b.lootTarget) { b.intent = 'GRABBING ' + (b.lootTarget.kind === 'weapon' ? WEAPONS[b.lootTarget.wpn].name.toUpperCase() : b.lootTarget.kind.toUpperCase()); b.moveX = b.lootTarget.x; b.moveY = b.lootTarget.y; b.wantMove = true; return; }
    // --- ally default behaviour by stance ---
    if (isAlly) {
      b.intent = stance === 'hold' ? 'HOLDING' : stance === 'attack' ? 'PUSHING' : stance === 'regroup' ? 'REGROUPING' : 'FOLLOWING';
      if (stance === 'hold') { const d = dist(b.x, b.y, b.holdX, b.holdY); const off = this.formationOffset(b, null); b.moveX = b.holdX + off.x * 0.6; b.moveY = b.holdY + off.y * 0.6; b.wantMove = d > 40 || dist(b.x, b.y, b.moveX, b.moveY) > 30; return; }
      if (stance === 'attack') { // push toward last known enemy or pinged location, else follow
        if (this.pingMarker && this.pingMarker.kind === 'attack' && this.pingMarker.bot && this.pingMarker.bot.alive) { const t = this.pingMarker.bot; b.moveX = t.x + (this.r() - 0.5) * 80; b.moveY = t.y + (this.r() - 0.5) * 80; b.wantMove = true; return; }
        if (this.time - sq.knownT < 8 && dist(b.x, b.y, sq.knownX, sq.knownY) > 60) { b.moveX = sq.knownX; b.moveY = sq.knownY; b.wantMove = true; return; }
      }
      const off = this.formationOffset(b, this.player);
      const tx = this.player.x + off.x, ty = this.player.y + off.y; const d = dist(b.x, b.y, tx, ty);
      const regroupTight = stance === 'regroup';
      b.moveX = tx; b.moveY = ty; b.wantMove = d > (regroupTight ? 20 : 45) || (b.wantMove && d > 14);
      return;
    }
    // --- enemy squad roaming ---
    if (leader === b) {
      const wantNew = !sq.roam || this.time > sq.roamT || dist(b.x, b.y, sq.roam.x, sq.roam.y) < 50;
      // pursue last known enemy if aggressive
      if (this.time - sq.knownT < 6 && sq.aggression > 0.55 && dist(b.x, b.y, sq.knownX, sq.knownY) > 80) { b.moveX = sq.knownX; b.moveY = sq.knownY; b.wantMove = true; return; }
      if (wantNew) {
        const zc = z.next || z; let tx, ty;
        if (this.r() < 0.5) { // toward a random loot item in range
          let best = null; for (let i = 0; i < 12; i++) { const l = this.loot[(this.r() * this.loot.length) | 0]; if (l && !l.taken && dist(b.x, b.y, l.x, l.y) < (this.time < 75 ? 420 : 700) && dist(l.x, l.y, zc.cx, zc.cy) < zc.r) { best = l; break; } }
          if (best) { tx = best.x; ty = best.y; }
        }
        if (tx === undefined) { const a = this.r() * TAU, d = this.r() * Math.min(zc.r * 0.9, this.time < 75 ? 300 : 600); tx = clamp(zc.cx + Math.cos(a) * d, 60, MAP - 60); ty = clamp(zc.cy + Math.sin(a) * d, 60, MAP - 60); if (dist(tx, ty, b.x, b.y) > 700) { const a2 = Math.atan2(ty - b.y, tx - b.x); tx = b.x + Math.cos(a2) * 600; ty = b.y + Math.sin(a2) * 600; } }
        sq.roam = { x: tx, y: ty }; sq.roamT = this.time + rnd(this.r, 8, 16);
      }
      b.moveX = sq.roam.x; b.moveY = sq.roam.y; b.wantMove = true;
    } else {
      const off = this.formationOffset(b, leader); const tx = leader.x + off.x, ty = leader.y + off.y; const d = dist(b.x, b.y, tx, ty);
      b.moveX = tx; b.moveY = ty; b.wantMove = d > 40 || (b.wantMove && d > 12);
    }
  }
  findCover(b, target) { // nearest prop within reach; stand on its far side relative to the target
    let best = null, bd = 230;
    for (const p of this.world.props) { const d = dist(b.x, b.y, p.x, p.y); if (d < bd && d > 10) { bd = d; best = p; } }
    if (!best) return null;
    const ang = Math.atan2(best.y - target.y, best.x - target.x); const rad = Math.max(best.w, best.h) / 2 + 22;
    const x = best.x + Math.cos(ang) * rad, y = best.y + Math.sin(ang) * rad;
    if (this.world.circleBlocked(x, y, BOT_R)) { const a2 = ang + 0.6, x2 = best.x + Math.cos(a2) * rad, y2 = best.y + Math.sin(a2) * rad; if (!this.world.circleBlocked(x2, y2, BOT_R)) return { x: x2, y: y2 }; return null; }
    return { x, y };
  }
  formationOffset(b, leader) {
    const idx = b.squad.members.indexOf(b); // 1..3 for followers
    const base = leader ? (Math.abs(leader.vx) + Math.abs(leader.vy) > 5 ? Math.atan2(leader.vy, leader.vx) : leader.facing) : -Math.PI / 2;
    const slots = [[0, 0], [-55, 0.85], [55, -0.85], [75, Math.PI]]; // [dist, angle offset from backward]
    const s = slots[idx] || slots[3]; const a = base + Math.PI + s[1];
    const d = Math.abs(s[0]);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d };
  }
  // ---------- physics ----------
  physics(b, dt) {
    if (b.dmgFlash > 0) b.dmgFlash -= dt;
    if (b.flash > 0) b.flash -= dt;
    b.cooldown -= dt;
    if (b.kx || b.ky) { const [kx2, ky2] = this.world.moveCircle(b.x, b.y, BOT_R, b.kx * dt, b.ky * dt); b.x = kx2; b.y = ky2; const dk = Math.max(0, 1 - dt * 9); b.kx *= dk; b.ky *= dk; if (Math.abs(b.kx) + Math.abs(b.ky) < 2) { b.kx = 0; b.ky = 0; } }
    const mv = Math.abs(b.vx) + Math.abs(b.vy) > 2;
    if (mv) {
      const [nx, ny] = this.world.moveCircle(b.x, b.y, BOT_R, b.vx * dt, b.vy * dt);
      b.x = clamp(nx, 20, MAP - 20); b.y = clamp(ny, 20, MAP - 20);
      b.anim += dt * (Math.hypot(b.vx, b.vy) / 60);
      const want = Math.atan2(b.vy, b.vx); b.facing += angDiff(b.facing, want) * Math.min(1, dt * 12);
    }
    // soft separation between bots
    if (!b.downed) this.nearby(b.x, b.y, 30, o => { if (o === b || o.downed) return; const dx = b.x - o.x, dy = b.y - o.y; const d = Math.hypot(dx, dy) || 0.01; if (d < 26) { const push = (26 - d) * 0.5; const px = b.x + dx / d * push, py = b.y + dy / d * push; if (!this.world.circleBlocked(px, py, BOT_R)) { b.x = px; b.y = py; } } });
    // downed bleed
    if (b.downed) { b.downTimer -= dt; if (b.downTimer <= 0) this.kill(b, b.lastAttacker || null, true); }
    if (b.shieldRegenT > 0) b.shieldRegenT -= dt;
    // slow out-of-combat self-repair up to 60% health (nanite patching)
    if (!b.downed && b.hp < b.maxHp * 0.6 && this.time - (b.lastHitT || -99) > 6) b.hp = Math.min(b.maxHp * 0.6, b.hp + 1.5 * dt);
  }
  // ---------- firing ----------
  tryFire(b, angle) {
    if (b.cooldown > 0 || b.downed) return false;
    const w = WEAPONS[b.weapon]; b.cooldown = w.rate * (b.isPlayer ? 1 : b.squad.id === 0 ? 1.3 : (w.splash ? 2.2 : this.diffCd));
    for (let i = 0; i < w.pellets; i++) {
      const a = angle + (this.r() - 0.5) * 2 * w.spread * (w.pellets > 1 ? 1.6 : 1);
      const sp = w.speed * (w.pellets > 1 ? rnd(this.r, 0.8, 1.1) : 1);
      this.bullets.push({ x0: b.x + Math.cos(angle) * 18, y0: b.y + Math.sin(angle) * 18, x: b.x + Math.cos(angle) * 18, y: b.y + Math.sin(angle) * 18, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: w.life * (w.pellets > 1 ? rnd(this.r, 0.7, 1.05) : 1), owner: b, w, hits: 0 });
    }
    b.kickT = 0.08;
    this.event({ t: 'shot', x: b.x + Math.cos(angle) * 20, y: b.y + Math.sin(angle) * 20, ang: angle, w, bot: b });
    return true;
  }
  updateBullets(dt) {
    const bl = this.bullets; const w = this.world;
    for (let i = bl.length - 1; i >= 0; i--) {
      const b = bl[i]; b.life -= dt;
      const ox = b.x, oy = b.y; const nx = ox + b.vx * dt, ny = oy + b.vy * dt;
      let dead = b.life <= 0; let hitX = nx, hitY = ny, hitBot = null;
      // obstacle sampling
      const segLen = Math.hypot(nx - ox, ny - oy); const steps = Math.max(1, Math.ceil(segLen / 10));
      for (let s = 1; s <= steps; s++) { const t = s / steps; const sx = ox + (nx - ox) * t, sy = oy + (ny - oy) * t; if (w.isSolid(sx, sy)) { dead = true; hitX = ox + (nx - ox) * (s - 1) / steps; hitY = oy + (ny - oy) * (s - 1) / steps; this.event({ t: 'wallhit', x: hitX, y: hitY, ang: Math.atan2(-b.vy, -b.vx), w: b.w }); break; } }
      if (!dead) {
        // bot collision: segment vs circles
        const minx = Math.min(ox, nx) - 20, maxx = Math.max(ox, nx) + 20, miny = Math.min(oy, ny) - 20, maxy = Math.max(oy, ny) + 20;
        const cx0 = clamp((minx / HASH) | 0, 0, HN - 1), cx1 = clamp((maxx / HASH) | 0, 0, HN - 1), cy0 = clamp((miny / HASH) | 0, 0, HN - 1), cy1 = clamp((maxy / HASH) | 0, 0, HN - 1);
        let bestT = 2;
        for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0; cx <= cx1; cx++) { const cell = this.hash[cy * HN + cx]; for (let k = 0; k < cell.length; k++) { const o = cell[k]; if (o.squad === b.owner.squad || !o.alive || (b.pierced && b.pierced.includes(o))) continue; const rad = o.downed ? BOT_R * 0.8 : BOT_R + 2; // segment-circle
          const dx = nx - ox, dy = ny - oy, fx = ox - o.x, fy = oy - o.y; const A = dx * dx + dy * dy || 1e-6, B = 2 * (fx * dx + fy * dy), C = fx * fx + fy * fy - rad * rad; let disc = B * B - 4 * A * C; if (disc < 0) continue; disc = Math.sqrt(disc); let t = (-B - disc) / (2 * A); if (t < 0) t = (-B + disc) / (2 * A); if (t < 0 || t > 1) { if (C < 0) t = 0; else continue; } if (t < bestT) { bestT = t; hitBot = o; } } }
        if (hitBot) { hitX = ox + (nx - ox) * bestT; hitY = oy + (ny - oy) * bestT; { const kb = Math.min(140, b.w.dmg * 4) * (hitBot.cls.id === 1 ? 0.5 : 1); const sp = Math.hypot(b.vx, b.vy) || 1; hitBot.kx = (hitBot.kx || 0) + b.vx / sp * kb; hitBot.ky = (hitBot.ky || 0) + b.vy / sp * kb; } this.damage(hitBot, b.w.dmg, b.owner); this.event({ t: 'hit', x: hitX, y: hitY, ang: Math.atan2(b.vy, b.vx), w: b.w, bot: hitBot, owner: b.owner }); if (b.w.pierce && b.hits < 1) { b.hits++; (b.pierced || (b.pierced = [])).push(hitBot); } else dead = true;
          if (b.w.chain && (b.chain === undefined ? b.w.chain : b.chain) > 0) { const left = (b.chain === undefined ? b.w.chain : b.chain) - 1; const seen = (b.pierced || []).concat([hitBot]); let nb = null, nd = 150; this.nearby(hitX, hitY, 150, o => { if (o.squad === b.owner.squad || !o.alive || seen.includes(o)) return; const d = dist(hitX, hitY, o.x, o.y); if (d < nd && this.world.los(hitX, hitY, o.x, o.y)) { nd = d; nb = o; } }); if (nb) { const a = Math.atan2(nb.y - hitY, nb.x - hitX); this.bullets.push({ x: hitX, y: hitY, vx: Math.cos(a) * 1400, vy: Math.sin(a) * 1400, life: nd / 1400 + 0.05, owner: b.owner, w: b.w, hits: 0, chain: left, pierced: seen, arcFrom: { x: hitX, y: hitY } }); this.event({ t: 'arc', x0: hitX, y0: hitY, x1: nb.x, y1: nb.y }); } } }
      }
      if (dead) {
        if (b.w.splash) this.explode(hitX, hitY, b.w.splash, b.w.dmg, b.owner);
        bl[i] = bl[bl.length - 1]; bl.pop();
      } else { b.x = nx; b.y = ny; }
    }
  }
  explode(x, y, rad, dmg, owner) {
    this.event({ t: 'explode', x, y, big: true });
    this.nearby(x, y, rad, o => { if (!o.alive || (owner && o.squad === owner.squad)) return; const d = dist(x, y, o.x, o.y); const f = clamp(1 - d / rad, 0.25, 1); const dd = d || 1; o.kx = (o.kx || 0) + (o.x - x) / dd * 220 * f; o.ky = (o.ky || 0) + (o.y - y) / dd * 220 * f; this.damage(o, dmg * f, owner); });
    const dp = dist(x, y, this.player.x, this.player.y); if (dp < 500) this.shake = Math.max(this.shake, 9 * (1 - dp / 500));
  }
  damage(b, amount, attacker, isZone = false) {
    if (!b.alive) return;
    if (b.downed) { b.downHp -= amount; b.dmgFlash = 0.1; if (attacker) b.lastAttacker = attacker; if (b.downHp <= 0) this.kill(b, attacker); return; }
    if (!isZone && b.shield > 0) { const s = Math.min(b.shield, amount); b.shield -= s; amount -= s; if (s > 0) this.event({ t: 'shieldhit', bot: b }); }
    b.hp -= amount; b.dmgFlash = 0.12; b.flash = 0.08;
    if (attacker) { b.lastAttacker = attacker; b.lastHitT = this.time; b.squad.knownX = attacker.x; b.squad.knownY = attacker.y; b.squad.knownT = this.time; if (!b.target && !b.isPlayer) { b.target = attacker; b.targetSince = this.time; b.seenEnemyT = this.time; } }
    if (b.isPlayer) { this.shake = Math.max(this.shake, 4); this.event({ t: 'playerhit', zone: isZone }); }
    if (b.hp <= 0) this.down(b, attacker);
  }
  down(b, attacker) {
    const standing = b.squad.members.filter(m => m.alive && !m.downed && m !== b);
    if (standing.length === 0) { this.kill(b, attacker); return; }
    b.downed = true; b.downTimer = DOWN_TIME; b.downHp = 55; b.hp = 0; b.reviveProg = 0; b.target = null; b.lootTarget = null; b.vx = b.vy = 0;
    this.event({ t: 'downed', bot: b, x: b.x, y: b.y });
    if (attacker && attacker.squad.id === 0) { if (!attacker.isPlayer) this.say(attacker, 'kill'); this.addFeed(`${attacker.name} knocked ${b.name}`, attacker.isPlayer ? 'me' : 'ally'); if (attacker.isPlayer) this.event({ t: 'knock' }); }
    if (b.squad.id === 0) { this.addFeed(`${b.name} was knocked by ${attacker ? attacker.name : 'the zone'}`, 'bad'); if (!b.isPlayer) this.say(b, 'downed'); else this.event({ t: 'playerdown' }); }
  }
  kill(b, attacker, bleed = false) {
    if (!b.alive) return;
    b.alive = false; b.downed = false;
    if (attacker && attacker.alive) { attacker.kills++; if (attacker.isPlayer) { this.kills++; } }
    this.event({ t: 'death', x: b.x, y: b.y, bot: b });
    const isUs = b.squad.id === 0 || (attacker && attacker.squad.id === 0);
    if (isUs) this.addFeed(`${attacker ? attacker.name : (bleed ? 'Bleed-out' : 'The zone')} scrapped ${b.name}`, attacker && attacker.squad.id === 0 ? (attacker.isPlayer ? 'me' : 'ally') : 'bad');
    if (attacker && attacker.isPlayer) this.event({ t: 'kill' });
    // squad elimination check
    const sq = b.squad;
    if (sq.alive && !sq.members.some(m => m.alive && !m.downed)) {
      sq.alive = false; sq.placement = this.squadsAlive; this.squadsAlive--;
      for (const m of sq.members) if (m.alive) { m.alive = false; this.event({ t: 'death', x: m.x, y: m.y, bot: m }); }
      if ([10, 5, 3, 2].includes(this.squadsAlive)) this.event({ t: 'squadsleft', n: this.squadsAlive });
      if (sq.id !== 0) { const byUs = attacker && attacker.squad.id === 0; if (byUs || dist(b.x, b.y, this.player.x, this.player.y) < 1000) this.addFeed(`${sq.name} eliminated` + (byUs ? ` by ${attacker.name}` : (attacker ? ` by ${attacker.squad.name}` : '')), byUs ? 'me' : 'info'); this.event({ t: 'squadwipe', by: byUs }); }
    }
    // drop loot
    if (b.weapon > 0 && this.r() < 0.8) this.loot.push({ x: b.x, y: b.y, kind: 'weapon', wpn: b.weapon, taken: false, bob: 0 });
    else if (this.r() < 0.4) this.loot.push({ x: b.x, y: b.y, kind: this.r() < 0.5 ? 'shield' : 'health', taken: false, bob: 0 });
  }
  // ---------- loot ----------
  updateLoot(dt) {
    const L = this.loot;
    for (let i = L.length - 1; i >= 0; i--) {
      const l = L[i]; if (l.taken) { L[i] = L[L.length - 1]; L.pop(); continue; }
      l.bob += dt * 3;
      this.nearby(l.x, l.y, 44, b => {
        if (l.taken || b.downed) return; if (!b.scavenger && dist(l.x, l.y, b.x, b.y) > 26) return;
        const w = WEAPONS[b.weapon];
        let take = false;
        if (l.kind === 'weapon') { if (b.isPlayer) take = b.weapon !== l.wpn; else take = WEAPONS[l.wpn].tier > w.tier || (b.lootTarget === l); if (take && b.weapon !== l.wpn) { if (b.weapon > 0) L.push({ x: l.x, y: l.y, kind: 'weapon', wpn: b.weapon, taken: false, bob: 0, cool: 1.5 }); b.weapon = l.wpn; b.cooldown = 0.3; if (!b.isPlayer && b.squad.id === 0) this.say(b, 'weapon', { w: WEAPONS[l.wpn].name }); } }
        else if (l.kind === 'shield') { if (b.shield < 100) { b.shield = Math.min(100, b.shield + 50); take = true; } }
        else if (l.kind === 'health') { if (b.hp < b.maxHp) { b.hp = Math.min(b.maxHp, b.hp + 50); take = true; } }
        else if (l.kind === 'boost') { if (b.speedMul < 1.24) { b.speedMul = Math.min(1.24, b.speedMul + 0.08); take = true; } }
        if (take) { l.taken = true; if (b.lootTarget === l) b.lootTarget = null; this.event({ t: 'pickup', kind: l.kind, bot: b, x: l.x, y: l.y, wpn: l.wpn }); }
      });
      if (l.cool !== undefined) { l.cool -= dt; if (l.cool <= 0) delete l.cool; }
    }
  }
  // ---------- revives ----------
  updateRevives(dt) {
    for (const b of this.bots) if (b.alive && b.downed) b.beingRevived = false;
    for (const b of this.bots) {
      if (!b.alive || b.downed || !b.revTarget) continue;
      const t = b.revTarget; if (!t.alive || !t.downed || dist(b.x, b.y, t.x, t.y) > REVIVE_RANGE + 6) { b.revTarget = null; continue; }
      t.beingRevived = true; t.reviver = b; t.reviveProg += dt / REVIVE_TIME;
      if (!t.revSfx) { t.revSfx = true; this.event({ t: 'revivestart', bot: t }); }
      if (t.reviveProg >= 1) { t.downed = false; t.hp = t.maxHp * 0.4; t.reviveProg = 0; t.revSfx = false; t.downHp = 0; b.revTarget = null; this.event({ t: 'revived', bot: t, x: t.x, y: t.y }); if (t.squad.id === 0) { this.addFeed(`${b.name} revived ${t.name}`, 'ally'); if (!t.isPlayer) this.say(t, 'revived'); } }
    }
    for (const b of this.bots) if (b.alive && b.downed && !b.beingRevived) { b.reviveProg = Math.max(0, b.reviveProg - dt * 0.5); b.revSfx = false; }
  }
  checkEnd() {
    const me = this.squads[0];
    if (!this.player.alive && me.alive && !this.spectating) { this.spectating = true; this.event({ t: 'spectate' }); }
    if (!me.alive) { this.over = true; this.won = false; this.placement = me.placement; this.event({ t: 'gameover', won: false }); return; }
    if (this.squadsAlive <= 1 && me.alive) { this.over = true; this.won = true; this.placement = 1; this.event({ t: 'gameover', won: true }); }
  }
}
