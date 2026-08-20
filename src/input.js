export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pressed = new Set(); this.mouse = { x: 0, y: 0, down: false, rdown: false, mdown: false }; this.clicks = []; this.wheel = 0;
    this.canvas = canvas;
    window.addEventListener('keydown', e => { if (e.repeat) return; const k = e.key.toLowerCase(); this.keys.add(k); this.pressed.add(k); if (['tab', ' ', 'q', 'e'].includes(k) || /^[1-4]$/.test(k)) e.preventDefault(); });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width); this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height); });
    canvas.addEventListener('mousedown', e => { e.preventDefault(); if (e.button === 0) this.mouse.down = true; if (e.button === 2) this.mouse.rdown = true; if (e.button === 1) this.mouse.mdown = true; this.clicks.push({ x: this.mouse.x, y: this.mouse.y, button: e.button }); });
    window.addEventListener('mouseup', e => { if (e.button === 0) this.mouse.down = false; if (e.button === 2) this.mouse.rdown = false; if (e.button === 1) this.mouse.mdown = false; });
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    canvas.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  }
  down(k) { return this.keys.has(k); }
  hit(k) { return this.pressed.has(k); }
  endFrame() { this.pressed.clear(); this.clicks.length = 0; this.wheel = 0; }
}
