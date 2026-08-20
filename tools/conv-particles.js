// Converts particle-2d system.json files (authored effects) into the compact runtime format at public/assets/particles.json.
const fs = require('fs');
const dir = '/tmp/part/'; const out = {};
const hexc = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.system.json'))) {
  const name = f.replace('.system.json', ''); const sys = JSON.parse(fs.readFileSync(dir + f, 'utf8'));
  out[name] = sys.emitters.map(e => {
    const p = e.particle || {}; const fo = e.forces || {};
    const colors = (p.colorGradient || p.color_gradient || [{ t: 0, color: '#ffffff' }]).map(s => ({ t: s.t ?? s.at ?? 0, c: hexc(s.color || s.c || '#ffffff') }));
    const en = e.name; const type = en.includes('smoke') ? 2 : en.includes('spark') ? 1 : 0;
    const dir = e.direction || [1, 0, 0]; const ang = Math.atan2(-dir[1], dir[0]); // tool y-up -> game y-down
    return { count: e.emission.count || Math.round((e.emission.rate || 10) * 0.1), life: e.lifetimeMs / 1000, lifeSpread: (e.lifetimeSpread || 0) / 1000, speed: e.speed, speedSpread: e.speedSpread || 0, cone: e.coneAngle || 0, baseAng: ang, radius: e.shape === 'point' ? 0 : (e.extent && e.extent.radius) || 0, size0: p.sizeCurve ? p.sizeCurve.from : 1, size1: p.sizeCurve ? p.sizeCurve.to : 0, a0: p.opacityCurve ? p.opacityCurve.from : 1, a1: p.opacityCurve ? p.opacityCurve.to : 0, colors, grav: -(fo.gravity || 0), drag: fo.drag || 0, stretch: p.stretch || 0, type, scaleSize: name === 'explosion' || name === 'muzzle', scaleSpeed: name === 'explosion' };
  });
}
fs.writeFileSync('/work/public/assets/particles.json', JSON.stringify(out));
console.log('effects:', Object.keys(out).join(', '));
