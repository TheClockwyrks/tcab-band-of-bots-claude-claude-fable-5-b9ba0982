// Generates all sprite atlases into public/assets. Run: node tools/gen-sprites.js
const { Img, hex, mix, shade, alpha, rng } = require('./png');
const OUT = __dirname + '/../public/assets/';

const GUN = hex('#5a6472'), GUN_D = hex('#2e343d'), GUN_L = hex('#8a96a6'), GUN_XL = hex('#c3ccd8');
const DARK = hex('#1a1d24'), STEEL = hex('#6f7b8c'), STEEL_D = hex('#3f4753'), STEEL_L = hex('#a6b1c1');
// palettes: [accent, accentDark, accentLight, glow]
const PALETTES = [
  ['#2ee6ff', '#1a8fb8', '#bff7ff', '#7af3ff'], // 0 ally cyan
  ['#ff3b3b', '#9e1c1c', '#ffb1b1', '#ff7a7a'], // 1 crimson
  ['#ff8c1a', '#a84f05', '#ffd3a3', '#ffb86b'], // 2 orange
  ['#ff3fd1', '#9c1a7d', '#ffbbef', '#ff8ae6'], // 3 magenta
  ['#ffd21e', '#a88500', '#fff0a8', '#ffe878'], // 4 gold
  ['#a35bff', '#5c2aa8', '#dcc4ff', '#c79bff'], // 5 violet
  ['#7dff3a', '#3f9e14', '#d2ffb8', '#aeff80'], // 6 acid green
].map(p => p.map(hex));

// ---------- BOTS ----------
const CELL = 40, FRAMES = 4, CHASSIS = 4;
const bots = new Img(CELL * FRAMES, CELL * CHASSIS * PALETTES.length);

function drawHover(img, ox, oy, f, P) { // captain: sleek arrowhead hover chassis with twin thrusters
  const cx = ox + 20, cy = oy + 20;
  const g = [0.6, 1, 0.7, 0.9][f];
  // thruster glow
  img.ellipse(cx - 6, cy + 12, 3, 2, alpha(P[3], Math.round(160 * g))); img.ellipse(cx + 6, cy + 12, 3, 2, alpha(P[3], Math.round(160 * g)));
  img.ellipse(cx - 6, cy + 14, 2, 1, alpha(P[2], Math.round(120 * g))); img.ellipse(cx + 6, cy + 14, 2, 1, alpha(P[2], Math.round(120 * g)));
  // wings
  img.poly([[cx - 4, cy - 2], [cx - 15, cy + 6], [cx - 15, cy + 10], [cx - 5, cy + 8]], GUN_D);
  img.poly([[cx + 4, cy - 2], [cx + 15, cy + 6], [cx + 15, cy + 10], [cx + 5, cy + 8]], GUN_D);
  img.poly([[cx - 5, cy - 1], [cx - 14, cy + 6], [cx - 14, cy + 8], [cx - 6, cy + 6]], GUN);
  img.poly([[cx + 5, cy - 1], [cx + 14, cy + 6], [cx + 14, cy + 8], [cx + 6, cy + 6]], GUN);
  img.line(cx - 13, cy + 7, cx - 7, cy + 3, P[0]); img.line(cx + 13, cy + 7, cx + 7, cy + 3, P[0]);
  // hull (arrowhead)
  img.poly([[cx, cy - 14], [cx + 8, cy - 2], [cx + 8, cy + 11], [cx - 8, cy + 11], [cx - 8, cy - 2]], GUN_D);
  img.poly([[cx, cy - 12], [cx + 6, cy - 2], [cx + 6, cy + 9], [cx - 6, cy + 9], [cx - 6, cy - 2]], GUN);
  img.poly([[cx, cy - 12], [cx + 6, cy - 2], [cx, cy + 1], [cx - 6, cy - 2]], GUN_L);
  img.poly([[cx, cy - 10], [cx + 3, cy - 4], [cx, cy - 2], [cx - 3, cy - 4]], GUN_XL);
  // accent stripes down the hull
  img.rect(cx - 6, cy + 2, 2, 7, P[1]); img.rect(cx + 4, cy + 2, 2, 7, P[1]); img.rect(cx - 6, cy + 2, 1, 7, P[0]); img.rect(cx + 5, cy + 2, 1, 7, P[0]);
  // thruster housings
  img.rect(cx - 8, cy + 9, 5, 3, DARK); img.rect(cx + 3, cy + 9, 5, 3, DARK);
  // cockpit core
  img.circle(cx, cy + 3, 4, DARK); img.circle(cx, cy + 3, 3, P[1]); img.circle(cx, cy + 3, 2, P[0]); img.set(cx - 1, cy + 2, P[2]);
  // nose light
  img.set(cx, cy - 13, P[2]); img.set(cx, cy - 12, P[3]);
}
function drawTread(img, ox, oy, f, P) { // heavy: boxy with treads
  const cx = ox + 20, cy = oy + 20;
  // treads
  for (const sx of [-1, 1]) {
    const tx = cx + sx * 11 - 3;
    img.rect(tx, cy - 13, 6, 26, DARK);
    img.rect(tx + 1, cy - 12, 4, 24, STEEL_D);
    for (let i = 0; i < 6; i++) { const y = cy - 12 + ((i * 4 + f) % 24); img.rect(tx + 1, y, 4, 1, STEEL_L); }
  }
  // hull
  img.rect(cx - 8, cy - 11, 16, 22, GUN); img.rect(cx - 8, cy - 11, 16, 1, GUN_XL); img.rect(cx - 8, cy - 11, 1, 22, GUN_L); img.rect(cx + 7, cy - 11, 1, 22, GUN_D); img.rect(cx - 8, cy + 10, 16, 1, GUN_D);
  img.rect(cx - 6, cy - 9, 12, 6, GUN_L);
  img.rect(cx - 6, cy + 3, 12, 6, GUN_D);
  // accent plates
  img.rect(cx - 6, cy - 9, 2, 18, P[0]); img.rect(cx + 4, cy - 9, 2, 18, P[0]);
  img.rect(cx - 6, cy - 9, 1, 18, P[2]); img.rect(cx + 5, cy - 9, 1, 18, P[1]);
  // turret ring
  img.circle(cx, cy, 5, GUN_D); img.circle(cx, cy, 4, STEEL); img.circle(cx, cy, 2, P[0]); img.set(cx - 1, cy - 1, P[2]);
  // exhaust
  img.rect(cx - 3, cy + 11, 2, 2, DARK); img.rect(cx + 1, cy + 11, 2, 2, DARK);
  if (f % 2) { img.set(cx - 3, cy + 13, alpha(STEEL_L, 120)); img.set(cx + 2, cy + 13, alpha(STEEL_L, 120)); }
}
function drawStrider(img, ox, oy, f, P) { // scout: round body, 4 legs
  const cx = ox + 20, cy = oy + 20;
  const ph = [0, 1, 0, -1][f];
  // legs
  const legs = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  legs.forEach(([sx, sy], i) => {
    const o = (i % 2 ? ph : -ph) * 2;
    const kx = cx + sx * 11, ky = cy + sy * 4 + o;
    const fx = cx + sx * 15, fy = cy + sy * 11 + o * 1.5;
    img.line(cx + sx * 5, cy + sy * 2, kx, ky, GUN_D); img.line(kx, ky, fx, fy, GUN_D);
    img.line(cx + sx * 5, cy + sy * 2 - 1, kx, ky - 1, GUN_L);
    img.rect(fx - 1, fy - 1, 2, 2, DARK);
  });
  // body
  img.circle(cx, cy, 8, GUN_D); img.circle(cx, cy - 1, 7, GUN); img.circle(cx - 1, cy - 3, 4, GUN_L); img.circle(cx - 2, cy - 4, 2, GUN_XL);
  // visor
  img.rect(cx - 4, cy - 7, 8, 2, DARK); img.rect(cx - 3, cy - 7, 6, 1, P[0]); img.set(cx - 3, cy - 7, P[2]);
  // accent
  img.rect(cx - 1, cy, 2, 5, P[0]); img.set(cx - 1, cy, P[2]);
  img.set(cx - 6, cy + 1, P[0]); img.set(cx + 5, cy + 1, P[0]);
  // antenna
  img.line(cx + 5, cy - 5, cx + 9, cy - 11, STEEL_L); img.set(cx + 9, cy - 12, f % 2 ? P[3] : P[1]);
}
function drawRoller(img, ox, oy, f, P) { // medic: rounded body with wheels, cross
  const cx = ox + 20, cy = oy + 20;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const wx = cx + sx * 11, wy = cy + sy * 8;
    img.rect(wx - 2, wy - 4, 5, 8, DARK); img.rect(wx - 1, wy - 3, 3, 6, STEEL_D);
    const o = (f + (sy > 0 ? 2 : 0)) % 4; img.rect(wx - 1, wy - 3 + o, 3, 1, STEEL_L);
  }
  img.rect(cx - 9, cy - 6, 18, 12, GUN_D);
  img.ellipse(cx, cy, 9, 11, GUN); img.ellipse(cx - 1, cy - 2, 6, 7, GUN_L); img.ellipse(cx - 2, cy - 4, 3, 3, GUN_XL);
  // dome
  img.circle(cx, cy + 1, 4, STEEL_L); img.circle(cx, cy + 1, 3, hex('#f4f6f8')); img.rect(cx - 1, cy - 1, 2, 5, P[1]); img.rect(cx - 2, cy, 5, 2, P[1]); img.rect(cx - 1, cy, 2, 2, P[0]);
  // accents
  img.rect(cx - 8, cy - 2, 2, 5, P[0]); img.rect(cx + 7, cy - 2, 2, 5, P[0]);
  img.rect(cx - 3, cy - 10, 6, 2, DARK); img.rect(cx - 2, cy - 10, 4, 1, P[3]);
  // rear beacon
  img.set(cx, cy + 10, f % 2 ? P[3] : P[1]);
}
const DRAWERS = [drawHover, drawTread, drawStrider, drawRoller];
PALETTES.forEach((P, pi) => {
  DRAWERS.forEach((fn, ci) => {
    for (let f = 0; f < FRAMES; f++) {
      const tmp = new Img(CELL, CELL);
      fn(tmp, 0, 0, f, P);
      tmp.outline(alpha(hex('#0b0d12'), 255));
      bots.blit(tmp, f * CELL, (pi * CHASSIS + ci) * CELL);
    }
  });
});
bots.save(OUT + 'bots.png');

// ---------- GUNS (pointing right, 32x16 cells) ----------
const GW = 32, GH = 16, NGUNS = 6;
const guns = new Img(GW, GH * NGUNS);
function gunBase(img, y, col) { // grip area (mount) at x~8
  img.rect(4, y + 6, 6, 5, GUN_D); img.rect(5, y + 7, 4, 3, GUN);
}
// 0 blaster
{ const y = 0; gunBase(guns, y); guns.rect(8, y + 6, 14, 5, GUN); guns.rect(8, y + 6, 14, 1, GUN_L); guns.rect(8, y + 10, 14, 1, GUN_D); guns.rect(20, y + 7, 6, 3, STEEL_D); guns.rect(24, y + 8, 3, 1, hex('#2ee6ff')); guns.rect(12, y + 5, 4, 1, hex('#2ee6ff')); }
// 1 repeater (smg): boxy, short barrel, magazine below
{ const y = GH; gunBase(guns, y); guns.rect(8, y + 5, 12, 6, GUN); guns.rect(8, y + 5, 12, 1, GUN_L); guns.rect(8, y + 10, 12, 1, GUN_D); guns.rect(12, y + 10, 4, 4, STEEL_D); guns.rect(19, y + 7, 8, 3, STEEL_D); guns.rect(19, y + 7, 8, 1, STEEL); guns.rect(10, y + 6, 6, 1, hex('#ffd21e')); guns.rect(25, y + 8, 3, 1, DARK); }
// 2 scatter (shotgun): double wide barrel, wooden-ish stock? metal
{ const y = GH * 2; gunBase(guns, y); guns.rect(8, y + 5, 10, 7, GUN); guns.rect(8, y + 5, 10, 1, GUN_L); guns.rect(17, y + 5, 12, 3, STEEL_D); guns.rect(17, y + 9, 12, 3, STEEL_D); guns.rect(17, y + 5, 12, 1, STEEL); guns.rect(17, y + 9, 12, 1, STEEL); guns.rect(27, y + 6, 3, 1, DARK); guns.rect(27, y + 10, 3, 1, DARK); guns.rect(9, y + 8, 6, 1, hex('#ff8c1a')); }
// 3 railgun: long with coils
{ const y = GH * 3; gunBase(guns, y); guns.rect(8, y + 6, 22, 4, GUN_D); guns.rect(8, y + 6, 22, 1, GUN); for (let i = 0; i < 4; i++) { guns.rect(13 + i * 4, y + 4, 2, 8, hex('#a35bff')); guns.rect(13 + i * 4, y + 4, 2, 1, hex('#dcc4ff')); } guns.rect(30, y + 7, 2, 2, hex('#dcc4ff')); }
// 4 rocket: fat tube
{ const y = GH * 4; gunBase(guns, y); guns.rect(8, y + 4, 20, 8, GUN); guns.rect(8, y + 4, 20, 1, GUN_L); guns.rect(8, y + 11, 20, 1, GUN_D); guns.rect(26, y + 3, 4, 10, STEEL_D); guns.rect(27, y + 5, 3, 6, DARK); guns.rect(28, y + 6, 2, 4, hex('#ff3b3b')); guns.rect(10, y + 6, 8, 2, hex('#ff3b3b')); guns.rect(10, y + 6, 8, 1, hex('#ffb1b1')); }
// 5 arc thrower: twin prongs with green coil
{ const y = GH * 5; gunBase(guns, y); guns.rect(8, y + 6, 12, 5, GUN); guns.rect(8, y + 6, 12, 1, GUN_L); guns.rect(8, y + 10, 12, 1, GUN_D); guns.rect(19, y + 4, 10, 2, STEEL_D); guns.rect(19, y + 10, 10, 2, STEEL_D); guns.rect(28, y + 4, 2, 3, hex('#7dff3a')); guns.rect(28, y + 9, 2, 3, hex('#7dff3a')); guns.rect(12, y + 5, 5, 7, hex('#3f9e14')); guns.rect(13, y + 6, 3, 5, hex('#7dff3a')); guns.rect(14, y + 7, 1, 3, hex('#d2ffb8')); }
guns.save(OUT + 'guns.png');

// ---------- ITEMS (24x24 cells) ----------
const IT = 24, items = new Img(IT * 8, IT);
function crate(img, ox, col, colD, glyph) {
  img.rect(ox + 3, 4, 18, 16, DARK);
  img.rect(ox + 4, 5, 16, 14, col); img.rect(ox + 4, 5, 16, 2, shade(col, 0.35)); img.rect(ox + 4, 17, 16, 2, colD);
  img.rect(ox + 4, 5, 2, 14, shade(col, 0.2)); img.rect(ox + 18, 5, 2, 14, colD);
  img.strokeRect(ox + 6, 7, 12, 10, colD);
  glyph(img, ox + 12, 12);
}
const CR = hex('#8a6a2a'), CRD = hex('#4f3b12');
crate(items, 0, hex('#7b8aa0'), hex('#3f4753'), (i, x, y) => { i.rect(x - 4, y - 1, 8, 2, hex('#2ee6ff')); i.rect(x + 2, y - 3, 2, 2, hex('#2ee6ff')); });          // 0 weapon crate (common)
crate(items, IT, hex('#b08a2a'), hex('#5c4410'), (i, x, y) => { i.rect(x - 4, y - 1, 8, 2, hex('#fff0a8')); i.rect(x - 1, y - 4, 2, 8, hex('#fff0a8')); });     // 1 weapon crate (rare)
// 2 shield cell: hexagonal cyan cell
{ const ox = IT * 2, cx = ox + 12, cy = 12; items.poly([[cx, cy - 9], [cx + 8, cy - 4], [cx + 8, cy + 4], [cx, cy + 9], [cx - 8, cy + 4], [cx - 8, cy - 4]], hex('#0d4a66')); items.poly([[cx, cy - 7], [cx + 6, cy - 3], [cx + 6, cy + 3], [cx, cy + 7], [cx - 6, cy + 3], [cx - 6, cy - 3]], hex('#2ee6ff')); items.poly([[cx, cy - 5], [cx + 4, cy - 2], [cx, cy], [cx - 4, cy - 2]], hex('#bff7ff')); items.rect(cx - 1, cy - 2, 2, 6, hex('#0d4a66')); }
// 3 repair kit: white box with green cross
{ const ox = IT * 3; items.rect(ox + 4, 6, 16, 13, hex('#c9ced6')); items.rect(ox + 4, 6, 16, 2, hex('#f4f6f8')); items.rect(ox + 4, 17, 16, 2, hex('#8a96a6')); items.rect(ox + 4, 6, 16, 13, alpha(DARK, 0)); items.strokeRect(ox + 3, 5, 18, 15, DARK); items.rect(ox + 11, 8, 2, 9, hex('#3fbf5a')); items.rect(ox + 8, 11, 8, 3, hex('#3fbf5a')); items.rect(ox + 11, 8, 1, 9, hex('#7dff3a')); items.rect(ox + 8, 11, 8, 1, hex('#7dff3a')); items.rect(ox + 9, 4, 6, 2, hex('#6f7b8c')); }
// 4 supply drop beacon (big loot) - orange canister
{ const ox = IT * 4, cx = ox + 12; items.rect(cx - 6, 3, 12, 18, DARK); items.rect(cx - 5, 4, 10, 16, hex('#ff8c1a')); items.rect(cx - 5, 4, 3, 16, hex('#ffd3a3')); items.rect(cx + 2, 4, 3, 16, hex('#a84f05')); items.rect(cx - 5, 9, 10, 2, DARK); items.rect(cx - 5, 15, 10, 2, DARK); items.rect(cx - 2, 1, 4, 3, GUN_D); items.set(cx, 0, hex('#ff3b3b')); }
// 5 boost chip (speed) - small green chip
{ const ox = IT * 5, cx = ox + 12; items.rect(cx - 7, 6, 14, 12, hex('#1e3a1e')); items.rect(cx - 6, 7, 12, 10, hex('#2f6b2f')); items.rect(cx - 4, 9, 8, 6, hex('#7dff3a')); items.rect(cx - 4, 9, 8, 1, hex('#d2ffb8')); for (let i = 0; i < 4; i++) { items.rect(cx - 6 + i * 3 + 1, 4, 1, 2, GUN_L); items.rect(cx - 6 + i * 3 + 1, 18, 1, 2, GUN_L); } }
items.save(OUT + 'items.png');

// ---------- TILES ----------
// ground tiles 32x32: 0-3 rusted plate, 4-6 dirt, 7-8 concrete ; row 2: decor (oil stain, bolts plate, grate, cracks)
const T = 32, tiles = new Img(T * 10, T * 2);
function noiseTile(img, ox, oy, base, amp, r, detail) {
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const n = (r() - 0.5) * amp; img.set(ox + x, oy + y, shade(base, n)); }
  if (detail) detail(img, ox, oy, r);
}
const R = rng(7);
const PLATE = hex('#5a5150'), DIRT = hex('#7a6644'), CONC = hex('#646870');
for (let i = 0; i < 4; i++) noiseTile(tiles, i * T, 0, mix(PLATE, hex('#7a5238'), i * 0.14), 0.14, R, (img, ox, oy, r) => {
  // seams and rivets
  img.rect(ox, oy, T, 1, shade(PLATE, -0.45)); img.rect(ox, oy, 1, T, shade(PLATE, -0.45)); img.rect(ox + 1, oy + 1, T - 1, 1, shade(PLATE, 0.18)); img.rect(ox + 1, oy + 1, 1, T - 1, shade(PLATE, 0.1)); img.rect(ox + 1, oy + T - 1, T - 1, 1, shade(PLATE, -0.2)); img.rect(ox + T - 1, oy + 1, 1, T - 1, shade(PLATE, -0.2));
  for (const [x, y] of [[4, 4], [27, 4], [4, 27], [27, 27]]) { img.set(ox + x, oy + y, shade(PLATE, 0.3)); img.set(ox + x + 1, oy + y + 1, shade(PLATE, -0.4)); }
  // rust blotches
  for (let k = 0; k < 3 + i * 2; k++) { const cx = 3 + r() * 26, cy = 3 + r() * 26, rr = 1 + r() * 3; img.circle(cx, cy + oy - oy + oy, 0, [0, 0, 0, 0]); for (let yy = -rr; yy <= rr; yy++) for (let xx = -rr; xx <= rr; xx++) if (xx * xx + yy * yy <= rr * rr && r() < 0.7) img.set(ox + cx + xx, oy + cy + yy, alpha(hex('#8a4b24'), 90 + r() * 80)); }
});
for (let i = 0; i < 3; i++) noiseTile(tiles, (4 + i) * T, 0, mix(DIRT, hex('#857050'), i * 0.3), 0.14, R, (img, ox, oy, r) => {
  for (let k = 0; k < 14; k++) { const x = r() * T, y = r() * T; img.set(ox + x, oy + y, shade(DIRT, -0.25)); }
  for (let k = 0; k < 6; k++) { const x = r() * T, y = r() * T; img.rect(ox + x, oy + y, 2, 1, shade(DIRT, 0.25)); }
});
for (let i = 0; i < 2; i++) noiseTile(tiles, (7 + i) * T, 0, CONC, 0.08, R, (img, ox, oy, r) => {
  if (i) { let x = 2, y = 5; for (let k = 0; k < 12; k++) { img.set(ox + x, oy + y, shade(CONC, -0.4)); x += 1 + (r() < 0.5 ? 1 : 0); y += r() < 0.5 ? 1 : r() < 0.5 ? -1 : 0; if (x >= T) break; } }
  img.rect(ox, oy, T, 1, shade(CONC, -0.2)); img.rect(ox, oy, 1, T, shade(CONC, -0.2));
});
// 9: grate
noiseTile(tiles, 9 * T, 0, shade(PLATE, -0.2), 0.05, R, (img, ox, oy) => { for (let y = 2; y < T; y += 4) img.rect(ox + 2, oy + y, T - 4, 2, shade(PLATE, -0.55)); img.strokeRect(ox, oy, T, T, shade(PLATE, 0.15)); });
// row 2 decor overlays (transparent bg): 0 oil stain, 1 bolts, 2 cracks, 3 skid marks, 4 puddle, 5 scrap bits
{ const oy = T; const r = rng(99);
  for (let k = 0; k < 60; k++) { const a = r() * 6.28, d = r() * 12; tiles.circle(16 + Math.cos(a) * d, oy + 16 + Math.sin(a) * d * 0.7, 2, alpha(hex('#101216'), 70)); }
  for (const [x, y] of [[8, 8], [24, 8], [8, 24], [24, 24]]) { tiles.circle(T + x, oy + y, 2, shade(PLATE, 0.25)); tiles.set(T + x, oy + y, shade(PLATE, -0.3)); }
  let x = 3, y = 2; for (let k = 0; k < 30; k++) { tiles.set(2 * T + x, oy + y, alpha(DARK, 160)); y += 1; x += r() < 0.3 ? 1 : r() < 0.3 ? -1 : 0; if (y >= T) break; }
  for (let i = 0; i < 2; i++) for (let k = 0; k < T; k++) tiles.set(3 * T + 10 + i * 8 + (k > 16 ? 1 : 0), oy + k, alpha(DARK, 70));
  tiles.ellipse(4 * T + 16, oy + 16, 10, 6, alpha(hex('#3a5a6a'), 110)); tiles.ellipse(4 * T + 14, oy + 14, 4, 2, alpha(hex('#9ad0e0'), 90));
  for (let k = 0; k < 9; k++) { const xx = 5 * T + 4 + r() * 24, yy = oy + 4 + r() * 24; tiles.rect(xx, yy, 2 + r() * 3, 1 + r() * 2, shade(hex('#8a6a3a'), r() * 0.4 - 0.2)); }
}
tiles.save(OUT + 'tiles.png');

// ---------- OBSTACLES (props.png): individual sprites packed on a sheet, positions documented in props.json ----------
const props = [];
const sheet = new Img(512, 256);
let px = 0, py = 0, rowH = 0;
function place(img, name) { if (px + img.w > sheet.w) { px = 0; py += rowH; rowH = 0; } sheet.blit(img, px, py); props.push({ name, x: px, y: py, w: img.w, h: img.h }); px += img.w + 1; rowH = Math.max(rowH, img.h + 1); }
// scrap pile 64x64 (2 variants)
for (let v = 0; v < 2; v++) {
  const r = rng(31 + v), im = new Img(64, 64);
  im.ellipse(32, 34, 29, 25, alpha(DARK, 140));
  const cols = [hex('#6b5a3e'), hex('#8a4b24'), GUN, STEEL_D, hex('#4f3b12'), hex('#7b8aa0'), hex('#a35b2a')];
  for (let k = 0; k < 46; k++) { const a = r() * 6.28, d = r() * 22; const x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d * 0.85; const w = 3 + r() * 9, h = 2 + r() * 6; const c = cols[(r() * cols.length) | 0]; im.rect(x - w / 2, y - h / 2, w, h, shade(c, (32 - y) / 64)); im.rect(x - w / 2, y - h / 2, w, 1, shade(c, 0.3)); }
  for (let k = 0; k < 6; k++) { const a = r() * 6.28, d = r() * 16; im.circle(32 + Math.cos(a) * d, 30 + Math.sin(a) * d * 0.8, 2 + r() * 3, k % 2 ? GUN_L : hex('#8a4b24')); }
  im.line(20, 20, 28, 12, STEEL_L); im.line(44, 26, 50, 16, STEEL_L);
  im.outline(alpha(hex('#0b0d12'), 200));
  place(im, 'scrap' + v);
}
// containers 96x48 (3 colors)
[['#b03a2a', '#6a1f14'], ['#2a6a9a', '#173c58'], ['#6a8a2a', '#3c5014']].forEach(([c, d], i) => {
  const C = hex(c), D = hex(d), im = new Img(96, 48);
  im.rect(0, 0, 96, 48, DARK); im.rect(1, 1, 94, 46, C);
  for (let x = 4; x < 94; x += 6) im.rect(x, 2, 2, 44, shade(C, -0.25));
  im.rect(1, 1, 94, 4, shade(C, 0.25)); im.rect(1, 43, 94, 4, D); im.rect(1, 1, 4, 46, shade(C, 0.15)); im.rect(91, 1, 4, 46, D);
  im.rect(20, 16, 56, 16, D); im.rect(22, 18, 52, 12, shade(C, -0.1)); im.rect(24, 20, 3, 8, hex('#f4f6f8')); im.rect(30, 20, 10, 2, hex('#f4f6f8')); im.rect(30, 24, 16, 2, hex('#f4f6f8'));
  // rust
  const r = rng(11 + i); for (let k = 0; k < 30; k++) im.set(2 + r() * 92, 2 + r() * 44, alpha(hex('#8a4b24'), 120));
  place(im, 'container' + i);
});
// barrier block 32x32 (concrete)
{ const im = new Img(32, 32); im.rect(0, 0, 32, 32, shade(CONC, -0.5)); im.rect(1, 1, 30, 30, CONC); im.rect(1, 1, 30, 3, shade(CONC, 0.3)); im.rect(1, 1, 3, 30, shade(CONC, 0.15)); im.rect(1, 28, 30, 3, shade(CONC, -0.3)); im.rect(28, 1, 3, 30, shade(CONC, -0.2)); for (let i = 0; i < 4; i++) im.rect(4 + i * 7, 12, 4, 8, i % 2 ? hex('#ffd21e') : DARK); place(im, 'barrier'); }
// barrel cluster 28x28
{ const im = new Img(28, 28); const B = hex('#3a7a3a'); for (const [x, y, c] of [[8, 8, B], [19, 9, hex('#8a4b24')], [13, 19, B]]) { im.circle(x, y, 7, DARK); im.circle(x, y, 6, c); im.ring(x, y, 4, shade(c, 0.25)); im.circle(x - 1, y - 1, 2, shade(c, 0.45)); im.set(x, y, shade(c, -0.4)); } place(im, 'barrels'); }
// wrecked hull 72x52 (big dead machine)
{ const im = new Img(72, 52), r = rng(5); im.ellipse(36, 30, 34, 20, alpha(DARK, 120)); im.poly([[10, 14], [60, 10], [68, 28], [56, 46], [14, 44], [4, 28]], GUN_D); im.poly([[14, 18], [56, 14], [62, 28], [52, 40], [18, 38], [10, 28]], GUN); im.poly([[18, 20], [40, 18], [44, 28], [30, 30]], GUN_L); im.rect(44, 22, 14, 10, DARK); im.rect(46, 24, 10, 6, hex('#8a4b24')); for (let k = 0; k < 50; k++) im.set(6 + r() * 60, 12 + r() * 32, alpha(hex('#8a4b24'), 150)); im.line(30, 14, 34, 2, STEEL_D); im.line(34, 2, 40, 4, STEEL_D); im.circle(22, 34, 3, DARK); im.circle(50, 34, 3, DARK); im.outline(alpha(hex('#0b0d12'), 220)); place(im, 'hull'); }
// crane/tower base 48x48 (pylon)
{ const im = new Img(48, 48); im.circle(24, 26, 20, alpha(DARK, 120)); im.rect(8, 8, 32, 32, GUN_D); im.rect(10, 10, 28, 28, GUN); im.rect(10, 10, 28, 3, GUN_L); im.rect(14, 14, 20, 20, STEEL_D); im.rect(16, 16, 16, 16, DARK); im.circle(24, 24, 5, hex('#ff3b3b')); im.circle(24, 24, 3, hex('#ffb1b1')); for (let i = 0; i < 4; i++) im.rect(12 + i * 7, 38, 3, 2, hex('#ffd21e')); im.outline(alpha(hex('#0b0d12'), 220)); place(im, 'pylon'); }
// pipe horizontal 64x16
{ const im = new Img(64, 16); im.rect(0, 3, 64, 10, GUN_D); im.rect(0, 4, 64, 8, STEEL); im.rect(0, 4, 64, 2, STEEL_L); im.rect(0, 10, 64, 2, STEEL_D); for (const x of [4, 30, 56]) { im.rect(x, 2, 4, 12, GUN_D); im.rect(x + 1, 3, 2, 10, GUN_L); } place(im, 'pipe'); }
// rusted truck 84x40 (top-down)
{ const im = new Img(84, 40), r = rng(21); im.ellipse(42, 22, 40, 16, alpha(DARK, 120));
  // wheels
  for (const x of [14, 30, 66]) { im.rect(x - 5, 2, 10, 6, DARK); im.rect(x - 5, 32, 10, 6, DARK); im.rect(x - 4, 3, 8, 4, STEEL_D); im.rect(x - 4, 33, 8, 4, STEEL_D); }
  // cab
  const C = hex('#2a6a9a'); im.rect(2, 6, 24, 28, shade(C, -0.4)); im.rect(3, 7, 22, 26, C); im.rect(4, 8, 20, 3, shade(C, 0.3)); im.rect(6, 12, 16, 8, DARK); im.rect(7, 13, 14, 6, hex('#8ab8d8')); im.rect(3, 30, 22, 3, shade(C, -0.25));
  // bed
  im.rect(27, 5, 55, 30, GUN_D); im.rect(28, 6, 53, 28, hex('#8a4b24')); im.rect(28, 6, 53, 3, hex('#a35b2a')); im.rect(28, 31, 53, 3, hex('#4f3b12'));
  for (let x = 34; x < 80; x += 8) im.rect(x, 9, 1, 22, shade(hex('#8a4b24'), -0.3));
  for (let k = 0; k < 40; k++) im.set(28 + r() * 53, 6 + r() * 28, alpha(hex('#4f3b12'), 140));
  im.circle(50, 20, 6, STEEL_D); im.circle(50, 20, 4, GUN); im.circle(66, 14, 4, hex('#3a7a3a'));
  im.outline(alpha(hex('#0b0d12'), 220)); place(im, 'truck'); }
// fuel tank 56x56 (round, top-down)
{ const im = new Img(56, 56), r = rng(22); im.ellipse(28, 30, 26, 22, alpha(DARK, 120));
  im.circle(28, 28, 24, GUN_D); im.circle(28, 28, 22, hex('#9a9a8a')); im.circle(26, 26, 18, hex('#b0b0a0')); im.circle(22, 22, 9, hex('#c8c8b8'));
  im.ring(28, 28, 22, shade(hex('#9a9a8a'), -0.3)); im.ring(28, 28, 14, shade(hex('#9a9a8a'), -0.2)); im.rect(27, 4, 2, 48, shade(hex('#9a9a8a'), -0.25)); im.rect(4, 27, 48, 2, shade(hex('#9a9a8a'), -0.25));
  im.circle(28, 28, 4, DARK); im.circle(28, 28, 3, hex('#ffd21e')); im.rect(10, 34, 12, 6, hex('#b03a2a')); im.rect(11, 35, 10, 4, hex('#ff5a4a'));
  for (let k = 0; k < 40; k++) im.set(8 + r() * 40, 8 + r() * 40, alpha(hex('#8a4b24'), 120));
  im.outline(alpha(hex('#0b0d12'), 220)); place(im, 'tank'); }
sheet.save(OUT + 'props.png');
require('fs').writeFileSync(OUT + 'props.json', JSON.stringify(props));

// ---------- DECALS ----------
const dec = new Img(48 * 4, 48);
{ // 0 wreck 48x48 generic scorched bot
  const im = new Img(48, 48), r = rng(3); im.ellipse(24, 26, 18, 12, alpha(DARK, 150)); im.poly([[14, 14], [34, 12], [38, 26], [30, 38], [16, 36], [10, 26]], hex('#2a2d33')); im.poly([[17, 17], [31, 15], [34, 25], [28, 33], [18, 32], [14, 25]], hex('#3a3f47')); im.rect(20, 20, 8, 6, DARK); for (let k = 0; k < 30; k++) im.set(8 + r() * 32, 8 + r() * 32, alpha(hex('#8a4b24'), 120)); im.line(30, 14, 36, 6, GUN_D); im.outline(alpha(hex('#0b0d12'), 200)); dec.blit(im, 0, 0); }
{ // 1 crater
  const r = rng(4); for (let k = 0; k < 200; k++) { const a = r() * 6.28, d = r() * 20; dec.set(48 + 24 + Math.cos(a) * d, 24 + Math.sin(a) * d, alpha(DARK, 60 + (20 - d) * 6)); } dec.ring(48 + 24, 24, 16, alpha(hex('#2a2420'), 150)); }
{ // 2 scorch small
  const r = rng(8); for (let k = 0; k < 80; k++) { const a = r() * 6.28, d = r() * 9; dec.set(96 + 24 + Math.cos(a) * d, 24 + Math.sin(a) * d, alpha(DARK, 50 + (9 - d) * 14)); } }
{ // 3 oil splat / blood-equivalent (robot oil)
  const r = rng(9); for (let k = 0; k < 120; k++) { const a = r() * 6.28, d = r() * r() * 14; dec.set(144 + 24 + Math.cos(a) * d, 24 + Math.sin(a) * d, alpha(hex('#0e1a22'), 120 + r() * 100)); } }
dec.save(OUT + 'decals.png');

// ---------- PORTRAITS 48x48 (front-facing robot faces) ----------
const por = new Img(48 * 4, 48);
function face(ox, P, kind) {
  const im = new Img(48, 48);
  if (kind === 0) { // captain: hexagonal head, visor
    im.poly([[24, 6], [40, 14], [40, 34], [24, 42], [8, 34], [8, 14]], GUN_D); im.poly([[24, 8], [38, 15], [38, 33], [24, 40], [10, 33], [10, 15]], GUN); im.poly([[24, 8], [38, 15], [24, 22], [10, 15]], GUN_L);
    im.rect(12, 20, 24, 8, DARK); im.rect(13, 21, 22, 6, P[1]); im.rect(15, 22, 18, 3, P[0]); im.rect(15, 22, 6, 1, P[2]);
    im.rect(18, 32, 12, 3, STEEL_D); for (let i = 0; i < 4; i++) im.rect(19 + i * 3, 33, 1, 1, P[0]);
    im.rect(22, 2, 4, 5, GUN_D); im.set(24, 1, P[3]);
  } else if (kind === 1) { // bulwark: wide boxy head, small eyes
    im.rect(6, 10, 36, 32, GUN_D); im.rect(8, 12, 32, 28, GUN); im.rect(8, 12, 32, 4, GUN_L); im.rect(8, 36, 32, 4, shade(GUN, -0.3));
    im.rect(10, 20, 10, 6, DARK); im.rect(28, 20, 10, 6, DARK); im.rect(12, 22, 6, 2, P[0]); im.rect(30, 22, 6, 2, P[0]); im.set(12, 22, P[2]); im.set(30, 22, P[2]);
    im.rect(14, 30, 20, 5, STEEL_D); for (let i = 0; i < 5; i++) im.rect(15 + i * 4, 31, 2, 3, DARK);
    im.rect(2, 18, 4, 14, STEEL_D); im.rect(42, 18, 4, 14, STEEL_D); im.rect(3, 20, 2, 10, P[0]); im.rect(43, 20, 2, 10, P[0]);
  } else if (kind === 2) { // dart: narrow head, single big eye, antenna
    im.ellipse(24, 26, 13, 16, GUN_D); im.ellipse(24, 25, 11, 14, GUN); im.ellipse(22, 18, 6, 5, GUN_L);
    im.circle(24, 26, 7, DARK); im.circle(24, 26, 5, P[1]); im.circle(24, 26, 3, P[0]); im.set(23, 25, P[2]);
    im.line(30, 12, 38, 2, STEEL_L); im.circle(38, 2, 1, P[3]); im.rect(20, 36, 8, 2, STEEL_D); im.rect(21, 37, 6, 1, P[0]);
  } else { // wrench: round white dome head, cross, friendly eyes
    im.circle(24, 24, 17, GUN_D); im.circle(24, 24, 15, hex('#d8dde4')); im.circle(21, 19, 7, hex('#f4f6f8'));
    im.rect(14, 20, 8, 6, DARK); im.rect(26, 20, 8, 6, DARK); im.rect(15, 21, 6, 3, P[0]); im.rect(27, 21, 6, 3, P[0]); im.rect(15, 21, 2, 1, P[2]); im.rect(27, 21, 2, 1, P[2]);
    im.rect(22, 30, 4, 9, P[1]); im.rect(19, 33, 10, 3, P[1]); im.rect(23, 31, 2, 7, P[0]); im.rect(20, 34, 8, 1, P[0]);
    im.rect(20, 4, 8, 4, STEEL_D); im.rect(22, 2, 4, 2, P[3]);
  }
  im.outline(alpha(hex('#0b0d12'), 255));
  por.blit(im, ox, 0);
}
face(0, PALETTES[0], 0); face(48, PALETTES[0], 1); face(96, PALETTES[0], 2); face(144, PALETTES[0], 3);
por.save(OUT + 'portraits.png');

// ---------- FX sheet: muzzle flash (3 frames 24x24), bullet sprites (5 x 16x8), rocket 16x8, explosion ring frames (4 x 48x48) ----------
const fx = new Img(256, 96);
for (let f = 0; f < 3; f++) { const ox = f * 24, s = [1, 0.8, 0.5][f]; const im = new Img(24, 24); im.poly([[4, 12], [4 + 18 * s, 12 - 6 * s], [4 + 20 * s, 12], [4 + 18 * s, 12 + 6 * s]], alpha(hex('#ffd21e'), 230)); im.poly([[4, 12], [4 + 12 * s, 12 - 3 * s], [4 + 14 * s, 12], [4 + 12 * s, 12 + 3 * s]], hex('#fff0a8')); im.circle(5, 12, 3 * s + 1, hex('#ffffff')); fx.blit(im, ox, 0); }
// bullets: row at y=24, each 16x8, pointing right
const BCOL = ['#2ee6ff', '#ffd21e', '#ff8c1a', '#dcc4ff', '#ff3b3b', '#7dff3a'];
BCOL.forEach((c, i) => { const C = hex(c), ox = i * 16; fx.rect(ox + 2, 27, 12, 2, alpha(C, 120)); fx.rect(ox + 6, 26, 9, 4, alpha(C, 200)); fx.rect(ox + 9, 27, 6, 2, hex('#ffffff')); if (i === 4) { fx.rect(ox + 4, 25, 10, 6, GUN_D); fx.rect(ox + 5, 26, 8, 4, GUN_L); fx.rect(ox + 12, 26, 3, 4, C); fx.rect(ox + 1, 27, 4, 2, hex('#ffd21e')); } });
// explosion ring frames y=40, 48x48 x4
for (let f = 0; f < 4; f++) { const ox = 80 + f * 48, cy = 40 + 24, cx = ox + 24; const r = 6 + f * 5; fx.ring(cx, cy, r, alpha(hex('#ffd21e'), 220 - f * 40)); fx.ring(cx, cy, r - 1, alpha(hex('#ff8c1a'), 200 - f * 40)); if (f < 2) fx.circle(cx, cy, r - 3, alpha(hex('#fff0a8'), 200 - f * 80)); }
fx.save(OUT + 'fx.png');

// ---------- crosshair 32x32 ----------
{ const im = new Img(32, 32), C = hex('#ffffff'); for (const [x0, y0, x1, y1] of [[16, 2, 16, 9], [16, 22, 16, 29], [2, 16, 9, 16], [22, 16, 29, 16]]) { im.line(x0, y0, x1, y1, C); } im.ring(16, 16, 12, alpha(C, 90)); im.circle(16, 16, 1, C); im.outline(alpha(DARK, 160)); im.save(OUT + 'crosshair.png'); }
console.log('sprites generated');
