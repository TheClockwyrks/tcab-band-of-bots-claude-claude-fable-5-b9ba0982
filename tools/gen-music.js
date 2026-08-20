// Composes the two music tracks with the `music` tool (gm-lite bank) and renders them to public/assets/audio.
const { execFileSync } = require('child_process'); const fs = require('fs');
const OUT = '/work/public/assets/audio/';
function track(name, bpm, maxMs, build) {
  const cfg = `/tmp/music/${name}.json`;
  fs.writeFileSync(cfg, JSON.stringify({ sample_rate: 22050, channels: 'mono', max_duration_ms: maxMs, seed: 3, actions: `/tmp/music/${name}.ops.json`, preview: `/tmp/music/${name}.png`, wav: `${OUT}${name}.wav`, mid: `/tmp/music/${name}.mid`, instrument_bank: 'gm-lite', pack_dir: '/opt/instrument-banks' }));
  const ops = []; const run = (...a) => ops.push(a);
  execFileSync('music', ['--config', cfg, 'init']);
  run('set-tempo', '--bpm', String(bpm));
  build({ run });
  // batch: write ops directly into the action log? The tool records ops itself; just execute sequentially.
  let n = 0; for (const a of ops) { execFileSync('music', ['--config', cfg, ...a]); n++; }
  execFileSync('music', ['--config', cfg, 'render']);
  console.log('rendered', name, n, 'ops');
}
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (s) => { const m = s.match(/^([A-G])(#|b)?(-?\d)$/); return 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };

// ---------- BATTLE: 128 bpm, E minor, 32 bars ----------
track('music_battle', 128, 62000, ({ run }) => {
  const def = (n, i) => run('define-track', '--name', n, '--instrument', i);
  def('kick', 'drum_kick'); def('snare', 'drum_snare'); def('hat', 'drum_hat_closed'); def('clap', 'drum_clap'); def('crash', 'drum_crash');
  def('bass', 'bass_electric'); def('lead', 'synth_lead'); def('pad', 'synth_pad'); def('gtr', 'electric_guitar'); def('arp', 'square');
  run('set-track-fx', '--track', 'bass', '--gain', '-5'); run('set-track-fx', '--track', 'lead', '--gain', '-9', '--reverb', '0.25'); run('set-track-fx', '--track', 'pad', '--gain', '-13', '--reverb', '0.4', '--env', 'swell'); run('set-track-fx', '--track', 'gtr', '--gain', '-10', '--pan', '0.3'); run('set-track-fx', '--track', 'arp', '--gain', '-19', '--pan', '-0.3', '--env', 'pluck', '--reverb', '0.2'); run('set-track-fx', '--track', 'hat', '--gain', '-11'); run('set-track-fx', '--track', 'clap', '--gain', '-9'); run('set-track-fx', '--track', 'crash', '--gain', '-11'); run('set-track-fx', '--track', 'kick', '--gain', '-3'); run('set-track-fx', '--track', 'snare', '--gain', '-6');
  const note = (t, p, at, dur, v = 100) => run('add-note', '--track', t, '--pitch', String(typeof p === 'number' ? p : midi(p)), '--t', at.toFixed(3), '--dur', dur.toFixed(3), '--velocity', String(v));
  // chords per bar (root midi, chord tones)
  const prog = [['E2', ['E3', 'G3', 'B3']], ['C2', ['C3', 'E3', 'G3']], ['G2', ['G3', 'B3', 'D4']], ['D2', ['D3', 'F#3', 'A3']]];
  const BARS = 32;
  for (let bar = 0; bar < BARS; bar++) {
    const b0 = bar * 4; const [root, chord] = prog[bar % 4]; const section = Math.floor(bar / 8); // 0 intro,1 groove,2 lead,3 peak
    // drums
    if (section >= 1 || bar >= 4) { for (let i = 0; i < 4; i++) note('kick', 'C2', b0 + i, 0.5, 110); if (section >= 2) note('kick', 'C2', b0 + 2.5, 0.25, 90); }
    else { note('kick', 'C2', b0, 0.5, 100); note('kick', 'C2', b0 + 2.5, 0.5, 100); }
    if (bar >= 2) { note('snare', 'D2', b0 + 1, 0.5, 100); note('snare', 'D2', b0 + 3, 0.5, 105); if (section >= 1) { note('clap', 'D2', b0 + 1, 0.5, 80); note('clap', 'D2', b0 + 3, 0.5, 80); } }
    for (let i = 0; i < 8; i++) note('hat', 'F#2', b0 + i * 0.5, 0.25, i % 2 ? 60 : 95);
    if (section >= 2) for (let i = 0; i < 4; i++) note('hat', 'F#2', b0 + i + 0.75, 0.2, 50);
    if (bar % 8 === 0) note('crash', 'C#3', b0, 2, 90);
    if (bar % 4 === 3 && section >= 1) { note('snare', 'D2', b0 + 3.5, 0.25, 90); note('snare', 'D2', b0 + 3.75, 0.25, 100); }
    // bass: driving 8ths with octave pops
    const r = midi(root);
    if (bar >= 1) for (let i = 0; i < 8; i++) { const p = (i === 3 || i === 7) ? r + 12 : (i === 6 ? r + 7 : r); note('bass', p, b0 + i * 0.5, 0.45, i % 2 ? 85 : 105); }
    // pad chords
    if (section !== 2 || bar % 2 === 0) for (const c of chord) note('pad', c, b0, 4, 70);
    // guitar stabs (groove+)
    if (section >= 1 && section !== 2) { note('gtr', chord[0], b0 + 0.5, 0.25, 90); note('gtr', chord[1], b0 + 0.5, 0.25, 90); note('gtr', chord[0], b0 + 2.5, 0.25, 85); note('gtr', chord[1], b0 + 2.5, 0.25, 85); if (bar % 2) { note('gtr', chord[2], b0 + 3.5, 0.25, 90); } }
    // arp 16ths
    if (section >= 1) { const arpN = [chord[0], chord[1], chord[2], chord[1]].map(midi); for (let i = 0; i < 16; i++) note('arp', arpN[i % 4] + 12 + (i >= 8 ? 12 : 0) * (section === 3 ? 1 : 0), b0 + i * 0.25, 0.2, 70 + (i % 4 === 0 ? 20 : 0)); }
  }
  // lead melody: sections 2 and 3 (bars 16-31), E minor pentatonic phrase
  const mel = [ // [bar offset within 8, beat, pitch, dur]
    [0, 0, 'E5', 1], [0, 1, 'G5', 0.5], [0, 1.5, 'A5', 0.5], [0, 2, 'B5', 1.5], [0, 3.5, 'A5', 0.5],
    [1, 0, 'G5', 1], [1, 1, 'E5', 1], [1, 2, 'D5', 2],
    [2, 0, 'E5', 0.5], [2, 0.5, 'G5', 0.5], [2, 1, 'E5', 0.5], [2, 1.5, 'D5', 0.5], [2, 2, 'B4', 2],
    [3, 0, 'D5', 1], [3, 1, 'E5', 1], [3, 2, 'G5', 1], [3, 3, 'A5', 1],
    [4, 0, 'B5', 2], [4, 2, 'A5', 1], [4, 3, 'G5', 1],
    [5, 0, 'E5', 1.5], [5, 1.5, 'D5', 0.5], [5, 2, 'E5', 2],
    [6, 0, 'G5', 0.5], [6, 0.5, 'A5', 0.5], [6, 1, 'B5', 1], [6, 2, 'D6', 1], [6, 3, 'B5', 1],
    [7, 0, 'A5', 1], [7, 1, 'G5', 1], [7, 2, 'E5', 2],
  ];
  for (const rep of [16, 24]) for (const [bo, bt, p, d] of mel) note('lead', rep === 24 && bo >= 4 ? midi(p) + 12 : p, (rep + bo) * 4 + bt, d * 0.95, rep === 24 ? 110 : 100);
  // intro lead hook (bars 8-15): sparse
  const hook = [[0, 0, 'E5', 1.5], [0, 2, 'B4', 2], [2, 0, 'D5', 1.5], [2, 2, 'A4', 2], [4, 0, 'E5', 1], [4, 1, 'G5', 1], [4, 2, 'B5', 2], [6, 0, 'A5', 1.5], [6, 2, 'G5', 0.5], [6, 2.5, 'E5', 1.5]];
  for (const [bo, bt, p, d] of hook) note('lead', p, (8 + bo) * 4 + bt, d * 0.9, 90);
});

// ---------- BATTLE 2: 140 bpm, A minor, 32 bars, more aggressive ----------
track('music_battle2', 140, 58000, ({ run }) => {
  const def = (n, i) => run('define-track', '--name', n, '--instrument', i);
  def('kick', 'drum_kick'); def('snare', 'drum_snare'); def('hat', 'drum_hat_closed'); def('clap', 'drum_clap'); def('crash', 'drum_crash'); def('tom', 'drum_tom');
  def('bass', 'saw'); def('lead', 'synth_lead'); def('pad', 'string_ensemble'); def('gtr', 'electric_guitar'); def('arp', 'square'); def('brass', 'trombone');
  run('set-track-fx', '--track', 'bass', '--gain', '-9', '--env', 'pluck'); run('set-track-fx', '--track', 'lead', '--gain', '-9', '--reverb', '0.25'); run('set-track-fx', '--track', 'pad', '--gain', '-15', '--reverb', '0.45', '--env', 'swell'); run('set-track-fx', '--track', 'gtr', '--gain', '-8', '--pan', '-0.3'); run('set-track-fx', '--track', 'arp', '--gain', '-19', '--pan', '0.35', '--env', 'pluck', '--reverb', '0.2'); run('set-track-fx', '--track', 'hat', '--gain', '-11'); run('set-track-fx', '--track', 'clap', '--gain', '-9'); run('set-track-fx', '--track', 'crash', '--gain', '-11'); run('set-track-fx', '--track', 'kick', '--gain', '-3'); run('set-track-fx', '--track', 'snare', '--gain', '-6'); run('set-track-fx', '--track', 'tom', '--gain', '-8'); run('set-track-fx', '--track', 'brass', '--gain', '-12', '--reverb', '0.3');
  const note = (t, p, at, dur, v = 100) => run('add-note', '--track', t, '--pitch', String(typeof p === 'number' ? p : midi(p)), '--t', at.toFixed(3), '--dur', dur.toFixed(3), '--velocity', String(v));
  const prog = [['A1', ['A3', 'C4', 'E4']], ['F1', ['F3', 'A3', 'C4']], ['C2', ['C4', 'E4', 'G4']], ['G1', ['G3', 'B3', 'D4']]];
  const BARS = 32;
  for (let bar = 0; bar < BARS; bar++) {
    const b0 = bar * 4; const [root, chord] = prog[bar % 4]; const section = Math.floor(bar / 8);
    // drums: driving, with syncopated kick
    for (const k of [0, 1, 2, 3]) note('kick', 'C2', b0 + k, 0.4, 115); if (section >= 1) { note('kick', 'C2', b0 + 1.5, 0.25, 95); note('kick', 'C2', b0 + 3.5, 0.25, 95); }
    if (bar >= 1) { note('snare', 'D2', b0 + 1, 0.4, 105); note('snare', 'D2', b0 + 3, 0.4, 110); if (section >= 2) { note('clap', 'D2', b0 + 1, 0.4, 85); note('clap', 'D2', b0 + 3, 0.4, 85); } }
    for (let i = 0; i < 16; i++) if (section >= 1 || i % 2 === 0) note('hat', 'F#2', b0 + i * 0.25, 0.15, i % 4 === 0 ? 95 : i % 2 ? 50 : 70);
    if (bar % 8 === 0) note('crash', 'C#3', b0, 2, 95);
    if (bar % 8 === 7) { for (let i = 0; i < 4; i++) note('tom', ['G2', 'E2', 'D2', 'C2'][i], b0 + 2 + i * 0.5, 0.4, 100); }
    // bass: 16th gallop
    const r = midi(root);
    if (bar >= 1) for (let i = 0; i < 16; i++) { const p = i % 8 === 6 ? r + 12 : i % 8 === 7 ? r + 7 : r; if (i % 4 === 3 && section === 0) continue; note('bass', p + 12, b0 + i * 0.25, 0.22, i % 4 === 0 ? 110 : 85); }
    // pad
    if (section !== 1) for (const c of chord) note('pad', c, b0, 4, 65);
    // guitar power stabs
    if (section >= 1) { for (const bt of [0, 0.75, 1.5, 2.5, 3.25]) { note('gtr', chord[0], b0 + bt, 0.3, 95); note('gtr', midi(chord[0]) + 7, b0 + bt, 0.3, 90); } }
    // arp
    if (section >= 2) { const arpN = [chord[0], chord[1], chord[2], chord[1]].map(midi); for (let i = 0; i < 16; i++) note('arp', arpN[i % 4] + 12, b0 + i * 0.25, 0.18, 70 + (i % 4 === 0 ? 20 : 0)); }
    // brass hits at section 3
    if (section === 3 && bar % 2 === 0) { note('brass', chord[0], b0, 0.5, 100); note('brass', chord[2], b0, 0.5, 95); note('brass', chord[0], b0 + 2.5, 0.5, 100); note('brass', chord[2], b0 + 2.5, 0.5, 95); }
  }
  const mel = [[0, 0, 'A4', 0.5], [0, 0.5, 'C5', 0.5], [0, 1, 'E5', 1], [0, 2, 'D5', 0.5], [0, 2.5, 'C5', 0.5], [0, 3, 'B4', 1],
    [1, 0, 'A4', 1.5], [1, 1.5, 'G4', 0.5], [1, 2, 'A4', 2],
    [2, 0, 'C5', 0.5], [2, 0.5, 'E5', 0.5], [2, 1, 'G5', 1], [2, 2, 'F5', 0.5], [2, 2.5, 'E5', 0.5], [2, 3, 'D5', 1],
    [3, 0, 'E5', 1], [3, 1, 'D5', 1], [3, 2, 'B4', 2],
    [4, 0, 'A5', 1], [4, 1, 'G5', 0.5], [4, 1.5, 'E5', 0.5], [4, 2, 'D5', 1], [4, 3, 'E5', 1],
    [5, 0, 'F5', 1.5], [5, 1.5, 'E5', 0.5], [5, 2, 'C5', 2],
    [6, 0, 'G5', 0.5], [6, 0.5, 'A5', 0.5], [6, 1, 'B5', 1], [6, 2, 'C6', 1], [6, 3, 'B5', 1],
    [7, 0, 'A5', 2], [7, 2, 'E5', 2]];
  for (const rep of [8, 24]) for (const [bo, bt, p, d] of mel) note('lead', p, (rep + bo) * 4 + bt, d * 0.9, rep === 24 ? 110 : 100);
});

// ---------- TITLE: 92 bpm, ominous, 16 bars ----------
track('music_title', 92, 45000, ({ run }) => {
  const def = (n, i) => run('define-track', '--name', n, '--instrument', i);
  def('pad', 'synth_pad'); def('box', 'music_box'); def('bass', 'sine'); def('hat', 'drum_hat_closed'); def('kick', 'drum_kick'); def('str', 'string_ensemble'); def('ep', 'electric_piano');
  run('set-track-fx', '--track', 'pad', '--gain', '-11', '--reverb', '0.5', '--env', 'swell'); run('set-track-fx', '--track', 'box', '--gain', '-11', '--reverb', '0.5', '--pan', '0.2'); run('set-track-fx', '--track', 'bass', '--gain', '-7'); run('set-track-fx', '--track', 'hat', '--gain', '-19'); run('set-track-fx', '--track', 'kick', '--gain', '-9'); run('set-track-fx', '--track', 'str', '--gain', '-15', '--reverb', '0.6', '--env', 'swell'); run('set-track-fx', '--track', 'ep', '--gain', '-13', '--reverb', '0.4', '--pan', '-0.2');
  const note = (t, p, at, dur, v = 100) => run('add-note', '--track', t, '--pitch', String(typeof p === 'number' ? p : midi(p)), '--t', at.toFixed(3), '--dur', dur.toFixed(3), '--velocity', String(v));
  const prog = [['E2', ['E3', 'G3', 'B3']], ['C2', ['C3', 'E3', 'G3']], ['A1', ['A2', 'C3', 'E3']], ['B1', ['B2', 'D3', 'F#3']]];
  for (let bar = 0; bar < 16; bar++) {
    const b0 = bar * 4; const [root, chord] = prog[bar % 4];
    for (const c of chord) note('pad', c, b0, 4, 70);
    if (bar >= 4) for (const c of chord) note('str', midi(c) + 12, b0, 4, 60);
    note('bass', root, b0, 3.8, 100); note('bass', root, b0 + 2, 1.8, 80);
    if (bar >= 8) { note('kick', 'C2', b0, 0.5, 90); note('kick', 'C2', b0 + 2.5, 0.5, 80); }
    for (let i = 0; i < 8; i++) if (bar >= 4 && i % 2 === 1) note('hat', 'F#2', b0 + i * 0.5, 0.2, 50);
    if (bar >= 4 && bar % 2 === 0) { note('ep', chord[0], b0 + 1.5, 0.5, 80); note('ep', chord[2], b0 + 2, 0.5, 80); note('ep', chord[1], b0 + 3, 1, 70); }
  }
  const mel = [[0, 0, 'B4', 2], [0, 2, 'E5', 2], [1, 0, 'D5', 3], [2, 0, 'C5', 2], [2, 2, 'E5', 1], [2, 3, 'A4', 1], [3, 0, 'B4', 4], [4, 0, 'E5', 1.5], [4, 1.5, 'G5', 0.5], [4, 2, 'F#5', 2], [5, 0, 'E5', 2], [5, 2, 'B4', 2], [6, 0, 'C5', 2], [6, 2, 'D5', 1], [6, 3, 'E5', 1], [7, 0, 'B4', 4]];
  for (const rep of [0, 8]) for (const [bo, bt, p, d] of mel) note('box', midi(p) + 12, (rep + bo) * 4 + bt, d, rep ? 100 : 85);
});
