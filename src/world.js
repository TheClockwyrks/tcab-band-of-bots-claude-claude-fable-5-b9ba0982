import { MAP, COL, COLS, TILE } from './config.js';
import { mulberry, rnd, pick, clamp } from './util.js';

// Prop definitions: name in props.json, collision rect size (w,h) centered on position, and radius for placement spacing.
const PROP_DEFS = [
  { name: 'scrap0', w: 52, h: 44, weight: 5 },
  { name: 'scrap1', w: 52, h: 44, weight: 5 },
  { name: 'container0', w: 96, h: 48, weight: 3 },
  { name: 'container1', w: 96, h: 48, weight: 3 },
  { name: 'container2', w: 96, h: 48, weight: 3 },
  { name: 'barrier', w: 32, h: 32, weight: 6, cluster: true },
  { name: 'barrels', w: 26, h: 26, weight: 3 },
  { name: 'hull', w: 64, h: 36, weight: 2 },
  { name: 'pylon', w: 30, h: 30, weight: 2 },
  { name: 'pipe', w: 64, h: 12, weight: 3 },
  { name: 'truck', w: 80, h: 34, weight: 2 },
  { name: 'tank', w: 46, h: 46, weight: 2 },
];

export class World {
  constructor(seed) {
    this.seed = seed;
    const r = this.r = mulberry(seed);
    const TN = MAP / TILE; this.TN = TN;
    // biome field: 0 plate, 1 dirt, 2 concrete
    this.tiles = new Uint8Array(TN * TN);
    this.decor = []; // {x,y,i}
    // a few biome blobs
    const blobs = [];
    for (let i = 0; i < 24; i++) blobs.push({ x: r() * MAP, y: r() * MAP, rad: rnd(r, 250, 600), b: pick(r, [1, 1, 2, 2, 0]) });
    for (let ty = 0; ty < TN; ty++) for (let tx = 0; tx < TN; tx++) {
      const x = tx * TILE + 16, y = ty * TILE + 16;
      let b = 0, best = 1e9;
      for (const bl of blobs) { const d = Math.hypot(x - bl.x, y - bl.y) - bl.rad; if (d < 0 && d < best) { best = d; b = bl.b; } }
      let idx;
      if (b === 0) idx = (r() < 0.985 ? (r() * 4) | 0 : 9);
      else if (b === 1) idx = 4 + ((r() * 3) | 0);
      else idx = 7 + ((r() * 2) | 0);
      this.tiles[ty * TN + tx] = idx;
      if (r() < 0.05) this.decor.push({ x: tx * TILE, y: ty * TILE, i: b === 1 ? pick(r, [5, 5, 4]) : pick(r, [0, 1, 2, 3, 5]) });
    }
    // collision grid
    this.solid = new Uint8Array(COLS * COLS);
    this.props = [];
    // perimeter walls (keep bots inside): mark outer 1 cell ring as solid
    for (let i = 0; i < COLS; i++) { this.solid[i] = 1; this.solid[(COLS - 1) * COLS + i] = 1; this.solid[i * COLS] = 1; this.solid[i * COLS + COLS - 1] = 1; }
    // place props in clusters ("yards")
    const clusters = [];
    for (let i = 0; i < 68; i++) clusters.push({ x: rnd(r, 200, MAP - 200), y: rnd(r, 200, MAP - 200), rad: rnd(r, 90, 260), n: (rnd(r, 4, 12)) | 0 });
    this.clusters = clusters;
    const totalW = PROP_DEFS.reduce((a, d) => a + d.weight, 0);
    const pickDef = () => { let t = r() * totalW; for (const d of PROP_DEFS) { t -= d.weight; if (t <= 0) return d; } return PROP_DEFS[0]; };
    const tryPlace = (def, x, y) => {
      const hw = def.w / 2 + 14, hh = def.h / 2 + 14; // spacing margin so bots can pass
      if (x - hw < 40 || y - hh < 40 || x + hw > MAP - 40 || y + hh > MAP - 40) return false;
      for (const p of this.props) { if (Math.abs(p.x - x) < (p.w / 2 + hw + 22) && Math.abs(p.y - y) < (p.h / 2 + hh + 22)) return false; }
      const p = { name: def.name, x: Math.round(x), y: Math.round(y), w: def.w, h: def.h };
      this.props.push(p);
      const x0 = Math.floor((x - def.w / 2) / COL), x1 = Math.floor((x + def.w / 2 - 1) / COL), y0 = Math.floor((y - def.h / 2) / COL), y1 = Math.floor((y + def.h / 2 - 1) / COL);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) this.solid[cy * COLS + cx] = 1;
      return true;
    };
    for (const c of clusters) {
      for (let k = 0; k < c.n; k++) {
        const def = pickDef();
        const a = r() * Math.PI * 2, d = r() * c.rad;
        const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
        if (def.cluster) { // barrier lines
          const horiz = r() < 0.5, len = 2 + ((r() * 3) | 0);
          for (let i = 0; i < len; i++) tryPlace(def, x + (horiz ? i * 34 : 0), y + (horiz ? 0 : i * 34));
        } else tryPlace(def, x, y);
      }
    }
    // scattered singles
    for (let i = 0; i < 220; i++) tryPlace(pickDef(), rnd(r, 100, MAP - 100), rnd(r, 100, MAP - 100));
    this.props.sort((a, b) => a.y - b.y);
  }
  isSolid(x, y) { const cx = (x / COL) | 0, cy = (y / COL) | 0; if (cx < 0 || cy < 0 || cx >= COLS || cy >= COLS) return true; return this.solid[cy * COLS + cx] === 1; }
  // circle vs grid collision test
  circleBlocked(x, y, rad) {
    const x0 = ((x - rad) / COL) | 0, x1 = ((x + rad) / COL) | 0, y0 = ((y - rad) / COL) | 0, y1 = ((y + rad) / COL) | 0;
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (cx < 0 || cy < 0 || cx >= COLS || cy >= COLS) return true;
      if (this.solid[cy * COLS + cx]) {
        // closest point on cell to circle center
        const px = clamp(x, cx * COL, cx * COL + COL), py = clamp(y, cy * COL, cy * COL + COL);
        if ((px - x) * (px - x) + (py - y) * (py - y) < rad * rad) return true;
      }
    }
    return false;
  }
  // move circle with sliding; returns new position
  moveCircle(x, y, rad, dx, dy) {
    let nx = x + dx, ny = y;
    if (this.circleBlocked(nx, ny, rad)) { // try smaller step
      nx = x; 
    }
    ny = y + dy;
    if (this.circleBlocked(nx, ny, rad)) ny = y;
    return [nx, ny];
  }
  // line of sight using DDA on the collision grid
  los(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0; const len = Math.hypot(dx, dy); if (len < 1) return true;
    const steps = Math.ceil(len / (COL * 0.7)); const sx = dx / steps, sy = dy / steps;
    let x = x0, y = y0;
    for (let i = 1; i < steps; i++) { x += sx; y += sy; if (this.isSolid(x, y)) return false; }
    return true;
  }
  // find a free spot near (x,y)
  freeSpot(x, y, rad, r) {
    for (let i = 0; i < 40; i++) { const a = (r ? r() : Math.random()) * Math.PI * 2, d = i * 12; const px = clamp(x + Math.cos(a) * d, 40, MAP - 40), py = clamp(y + Math.sin(a) * d, 40, MAP - 40); if (!this.circleBlocked(px, py, rad)) return [px, py]; }
    return [x, y];
  }
}
