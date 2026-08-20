// Web Audio manager: loads committed WAV/OGG assets, positional SFX relative to the listener, music loop with ducking.
export const SFX_NAMES = ['shoot_blaster', 'shoot_repeater', 'shoot_scatter', 'shoot_rail', 'shoot_rocket', 'hit', 'hit_shield', 'wallhit', 'explode', 'death', 'downed', 'revive_start', 'revived', 'pickup', 'pickup_weapon', 'pickup_shield', 'pickup_health', 'dash', 'ping', 'command', 'chat', 'zone_warn', 'zone_close', 'zone_tick', 'squadwipe', 'win', 'lose', 'ui_click', 'ui_hover', 'supply', 'knock', 'player_hit', 'heal', 'deploy', 'lowhp', 'shoot_arc', 'amb_wind', 'hover_loop'];
export class AudioMan {
  constructor() { this.ctx = null; this.buffers = {}; this.enabled = true; this.musicGain = null; this.sfxGain = null; this.lastPlay = {}; this.listener = { x: 0, y: 0 }; this.musicSrc = null; this.muted = false; }
  async init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') await this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) { this.enabled = false; return; }
    this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.connect(this.ctx.destination);
    this.sfxGain = this.ctx.createGain(); this.sfxGain.gain.value = 0.9; this.sfxGain.connect(this.master);
    this.musicGain = this.ctx.createGain(); this.musicGain.gain.value = 0.45; this.musicGain.connect(this.master);
    await this.ctx.resume();
  }
  async load(onProgress) {
    const names = [...SFX_NAMES, 'music_battle', 'music_battle2', 'music_title'];
    let done = 0;
    await Promise.all(names.map(async n => { try { const res = await fetch(`assets/audio/${n}.wav`); if (!res.ok) throw new Error(n); const ab = await res.arrayBuffer(); this.buffers[n] = await this.decode(ab); } catch (e) { /* missing sound is non-fatal */ } done++; onProgress && onProgress(done / names.length); }));
  }
  decode(ab) { return new Promise((res, rej) => { const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 1, 44100); off.decodeAudioData(ab, res, rej); }); }
  setListener(x, y) { this.listener.x = x; this.listener.y = y; }
  play(name, { x, y, vol = 1, rate = 1, maxDist = 900, throttle = 0.03 } = {}) {
    if (!this.ctx || this.muted) return; const buf = this.buffers[name]; if (!buf) return;
    const now = this.ctx.currentTime; if (this.lastPlay[name] && now - this.lastPlay[name] < throttle) return; this.lastPlay[name] = now;
    let gain = vol, pan = 0;
    if (x !== undefined) { const dx = x - this.listener.x, dy = y - this.listener.y; const d = Math.hypot(dx, dy); if (d > maxDist) return; gain *= 1 - (d / maxDist) * (d / maxDist); pan = Math.max(-0.8, Math.min(0.8, dx / 700)); }
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    const g = this.ctx.createGain(); g.gain.value = gain; src.connect(g);
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxGain); } else g.connect(this.sfxGain);
    src.start();
  }
  playMusic(name, fade = 1.5) {
    if (!this.ctx) return; const buf = this.buffers[name]; if (!buf) return;
    if (this.musicName === name && this.musicSrc) return;
    this.stopMusic(fade * 0.6);
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true; if (name === 'music_battle') { src.loopStart = 0; src.loopEnd = 60.0; } if (name === 'music_battle2') { src.loopStart = 0; src.loopEnd = 128 * 60 / 140; } if (name === 'music_title') { src.loopStart = 0; src.loopEnd = 41.739; }
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, this.ctx.currentTime); g.gain.exponentialRampToValueAtTime(1, this.ctx.currentTime + fade); src.connect(g); g.connect(this.musicGain); src.start();
    this.musicSrc = src; this.musicTrackGain = g; this.musicName = name;
  }
  stopMusic(fade = 1) { if (!this.musicSrc) return; const s = this.musicSrc, g = this.musicTrackGain; const t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value || 0.0001, t); g.gain.exponentialRampToValueAtTime(0.0001, t + fade); s.stop(t + fade + 0.05); this.musicSrc = null; this.musicName = null; }
  duck(level, time = 0.3) { if (!this.musicGain) return; const t = this.ctx.currentTime; this.musicGain.gain.cancelScheduledValues(t); this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, t); this.musicGain.gain.linearRampToValueAtTime(level, t + time); }
  loop(name, vol = 0.3) { // start (or fetch) a persistent looping source with its own gain
    if (!this.ctx) return null; const buf = this.buffers[name]; if (!buf) return null;
    this.loops = this.loops || {}; if (this.loops[name]) return this.loops[name];
    const src = this.ctx.createBufferSource(); src.buffer = buf; src.loop = true; const g = this.ctx.createGain(); g.gain.value = vol; src.connect(g); g.connect(this.sfxGain); src.start();
    return (this.loops[name] = { src, gain: g });
  }
  setLoopGain(name, vol, time = 0.15) { const l = this.loops && this.loops[name]; if (!l) return; const t = this.ctx.currentTime; l.gain.gain.cancelScheduledValues(t); l.gain.gain.setValueAtTime(l.gain.gain.value, t); l.gain.gain.linearRampToValueAtTime(vol, t + time); }
  toggleMute() { this.muted = !this.muted; if (this.master) this.master.gain.value = this.muted ? 0 : 1; return this.muted; }
}
