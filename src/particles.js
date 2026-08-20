// Pooled particle system. Effect definitions come from assets/particles.json (authored with particle-2d, converted to a compact form).
const MAX = 4000;
export class Particles {
  constructor() {
    this.n = 0;
    this.x = new Float32Array(MAX); this.y = new Float32Array(MAX); this.vx = new Float32Array(MAX); this.vy = new Float32Array(MAX);
    this.life = new Float32Array(MAX); this.max = new Float32Array(MAX); this.s0 = new Float32Array(MAX); this.s1 = new Float32Array(MAX);
    this.grav = new Float32Array(MAX); this.drag = new Float32Array(MAX); this.type = new Uint8Array(MAX); this.col = new Array(MAX); this.a0 = new Float32Array(MAX); this.a1 = new Float32Array(MAX); this.stretch = new Float32Array(MAX);
  }
  // def: {count, life, lifeSpread, speed, speedSpread, angle(spread deg), size0,size1, colors:[{t,c:[r,g,b]}], grav, drag, type, a0,a1, stretch}
  spawn(def, x, y, ang = 0, scale = 1) {
    const cnt = def.count * scale | 0 || 1;
    for (let i = 0; i < cnt; i++) {
      if (this.n >= MAX) return;
      const k = this.n++;
      const a = ang + (def.baseAng || 0) + (Math.random() - 0.5) * 2 * (def.cone * Math.PI / 180);
      const sp = (def.speed + (Math.random() - 0.5) * 2 * def.speedSpread) * (def.scaleSpeed ? scale : 1);
      const rr = def.radius ? Math.random() * def.radius : 0; const ra = Math.random() * Math.PI * 2;
      this.x[k] = x + Math.cos(ra) * rr; this.y[k] = y + Math.sin(ra) * rr; this.vx[k] = Math.cos(a) * sp; this.vy[k] = Math.sin(a) * sp;
      const L = Math.max(0.05, def.life + (Math.random() - 0.5) * 2 * def.lifeSpread); this.life[k] = L; this.max[k] = L;
      this.s0[k] = def.size0 * (def.scaleSize ? scale : 1); this.s1[k] = def.size1 * (def.scaleSize ? scale : 1); this.grav[k] = def.grav || 0; this.drag[k] = def.drag || 0; this.type[k] = def.type || 0; this.col[k] = def.colors; this.a0[k] = def.a0 === undefined ? 1 : def.a0; this.a1[k] = def.a1 === undefined ? 0 : def.a1; this.stretch[k] = def.stretch || 0;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) { const l = --this.n; this.x[i] = this.x[l]; this.y[i] = this.y[l]; this.vx[i] = this.vx[l]; this.vy[i] = this.vy[l]; this.life[i] = this.life[l]; this.max[i] = this.max[l]; this.s0[i] = this.s0[l]; this.s1[i] = this.s1[l]; this.grav[i] = this.grav[l]; this.drag[i] = this.drag[l]; this.type[i] = this.type[l]; this.col[i] = this.col[l]; this.a0[i] = this.a0[l]; this.a1[i] = this.a1[l]; this.stretch[i] = this.stretch[l]; i--; continue; }
      this.vy[i] += this.grav[i] * dt; const dr = 1 - this.drag[i] * dt; this.vx[i] *= dr; this.vy[i] *= dr;
      this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt;
    }
  }
  draw(g, camX, camY, vw, vh) {
    const n = this.n;
    for (let i = 0; i < n; i++) {
      const x = this.x[i] - camX, y = this.y[i] - camY; if (x < -40 || y < -40 || x > vw + 40 || y > vh + 40) continue;
      const t = 1 - this.life[i] / this.max[i]; const s = this.s0[i] + (this.s1[i] - this.s0[i]) * t; const al = this.a0[i] + (this.a1[i] - this.a0[i]) * t;
      const cols = this.col[i]; let c = cols[0].c; for (let k = 1; k < cols.length; k++) { if (t >= cols[k - 1].t && t <= cols[k].t) { const f = (t - cols[k - 1].t) / (cols[k].t - cols[k - 1].t || 1); const a = cols[k - 1].c, b = cols[k].c; c = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; break; } if (t > cols[k].t) c = cols[k].c; }
      g.globalAlpha = Math.max(0, Math.min(1, al));
      g.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
      const ty = this.type[i];
      if (ty === 1) { // spark: stretched along velocity
        const vx = this.vx[i], vy = this.vy[i]; const L = Math.min(18, Math.hypot(vx, vy) * 0.03 * (1 + this.stretch[i])); const ang = Math.atan2(vy, vx);
        g.save(); g.translate(x, y); g.rotate(ang); g.fillRect(-L, -s / 2, L * 2, s); g.restore();
      } else if (ty === 2) { // soft smoke: radial
        const grd = g.createRadialGradient(x, y, 0, x, y, s); grd.addColorStop(0, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},1)`); grd.addColorStop(1, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0)`); g.fillStyle = grd; g.beginPath(); g.arc(x, y, s, 0, 6.2832); g.fill();
      } else { g.beginPath(); g.arc(x, y, s, 0, 6.2832); g.fill(); }
    }
    g.globalAlpha = 1;
  }
}
