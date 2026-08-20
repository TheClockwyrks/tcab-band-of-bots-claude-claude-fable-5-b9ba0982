export const MAP = 4480;       // world size (square)
export const COL = 16;         // collision cell size
export const COLS = MAP / COL; // collision grid dimension
export const TILE = 32;
export const SQUADS = 26;      // 26 squads x 4 = 104 bots
export const SQUAD_SIZE = 4;
export const BOT_R = 13;

export const WEAPONS = [
  { id: 0, name: 'Blaster',  tier: 0, dmg: 12, rate: 0.24, speed: 620, spread: 0.025, life: 0.75, pellets: 1, range: 270, sfx: 'shoot_blaster', color: '#2ee6ff', kick: 2 },
  { id: 1, name: 'Repeater', tier: 1, dmg: 7,  rate: 0.085, speed: 640, spread: 0.07, life: 0.6, pellets: 1, range: 220, sfx: 'shoot_repeater', color: '#ffd21e', kick: 1.5 },
  { id: 2, name: 'Scatter',  tier: 1, dmg: 9,  rate: 0.75, speed: 560, spread: 0.16, life: 0.33, pellets: 6, range: 130, sfx: 'shoot_scatter', color: '#ff8c1a', kick: 6 },
  { id: 3, name: 'Railgun',  tier: 2, dmg: 50, rate: 1.15, speed: 1500, spread: 0.0, life: 0.6, pellets: 1, range: 440, sfx: 'shoot_rail', color: '#dcc4ff', kick: 8, pierce: true },
  { id: 4, name: 'Rocket',   tier: 2, dmg: 36, rate: 1.3, speed: 420, spread: 0.01, life: 1.6, pellets: 1, range: 320, sfx: 'shoot_rocket', color: '#ff3b3b', kick: 5, splash: 64 },
  { id: 5, name: 'Arc',      tier: 2, dmg: 15, rate: 0.5, speed: 900, spread: 0.02, life: 0.26, pellets: 1, range: 210, sfx: 'shoot_arc', color: '#7dff3a', kick: 3, chain: 3 },
];

export const CLASSES = [
  { id: 0, name: 'CAPTAIN', chassis: 0, hp: 110, speed: 195, accuracy: 1.0 },
  { id: 1, name: 'BULWARK', chassis: 1, hp: 180, speed: 160, accuracy: 0.85 },
  { id: 2, name: 'DART',    chassis: 2, hp: 100,  speed: 225, accuracy: 0.9 },
  { id: 3, name: 'WRENCH',  chassis: 3, hp: 115, speed: 185, accuracy: 0.8, healer: true },
];

// zone phases: wait (s), shrink duration (s), target radius
export const ZONE_PHASES = [
  { wait: 45, shrink: 35, r: 1500, dps: 3 },
  { wait: 28, shrink: 26, r: 850, dps: 5 },
  { wait: 22, shrink: 20, r: 450, dps: 8 },
  { wait: 18, shrink: 15, r: 200, dps: 12 },
  { wait: 14, shrink: 12, r: 60, dps: 16 },
  { wait: 10, shrink: 15, r: 0, dps: 22 },
];

export const DOWN_TIME = 22;   // seconds before a downed bot bleeds out
export const REVIVE_TIME = 3;  // seconds to revive
export const REVIVE_RANGE = 52;

export const SQUAD_NAMES = ['Rust Raiders', 'Volt Vultures', 'Scrap Dogs', 'Iron Jackals', 'Cog Cartel', 'Servo Saints', 'Piston Pack', 'Chrome Crows', 'Gear Ghosts', 'Bolt Bandits', 'Diesel Drakes', 'Wire Wolves', 'Slag Sharks', 'Tin Titans', 'Oil Owls', 'Fuse Foxes', 'Spark Spiders', 'Magnet Moths', 'Ratchet Rats', 'Circuit Cats', 'Brass Bats', 'Rivet Rooks', 'Coil Cobras', 'Plasma Pikes', 'Weld Wasps', 'Shard Sloths', 'Junk Jaguars', 'Flux Falcons'];
export const BOT_NAMES = ['Rustbucket', 'Ziggurat', 'Nutcase', 'Sprocket', 'Gizmo', 'Hexnut', 'Torque', 'Axle', 'Piston', 'Flange', 'Socket', 'Diode', 'Tesla', 'Anvil', 'Gasket', 'Crank', 'Spanner', 'Dynamo', 'Rotor', 'Clutch', 'Lugnut', 'Solder', 'Rivet', 'Bolt', 'Screwball', 'Widget', 'Kilobyte', 'Voltaire', 'Ohm', 'Ampere', 'Pixel', 'Vector', 'Scrappy', 'Tinker', 'Grinder', 'Mallet', 'Chisel', 'Bearing', 'Cable', 'Ferrous'];
