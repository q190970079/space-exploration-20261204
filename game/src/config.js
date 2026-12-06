// DEAD SIGNAL — shared constants: layout, palette, story, planet flavour.
// Everything the other modules need to agree on lives here so tuning is one edit.

export const W = 1280;
export const H = 720;
export const HUD_H = 56;

// Palette: deep-space navy, survey cyan, warning amber, fragment violet.
export const C = {
  bg: '#05070f',
  bg2: '#0a1024',
  panel: 'rgba(8, 16, 34, 0.88)',
  panelEdge: '#2b5f7a',
  ink: '#dceeff',
  dim: '#8fb3cc',
  faint: '#55708c',
  cyan: '#57e6ff',
  teal: '#2fd4b6',
  amber: '#ffb347',
  red: '#ff5d6c',
  violet: '#b78cff',
  green: '#7dff9a',
  gold: '#ffd76a',
};

export const FONT = {
  title: '700 64px "Segoe UI", system-ui, sans-serif',
  h1: '700 30px "Segoe UI", system-ui, sans-serif',
  h2: '700 20px "Segoe UI", system-ui, sans-serif',
  body: '16px "Segoe UI", system-ui, sans-serif',
  small: '13px "Segoe UI", system-ui, sans-serif',
  mono: '15px "Cascadia Mono", Consolas, monospace',
  monoSmall: '12px "Cascadia Mono", Consolas, monospace',
  monoBig: '700 22px "Cascadia Mono", Consolas, monospace',
};

// The five story beats, in story order. A run shuffles which planet holds
// which beat, so the logbook assembles the truth in a different order
// every survey.
export const STORY = [
  {
    title: 'THE CALL',
    text: 'Meridian Convoy log, day 41: a repeating signal from empty space. Eleven seconds. Then silence. Then again. The captain ordered a course change that no one argued with.',
  },
  {
    title: 'THE CHASE',
    text: 'Day 96: the signal grows stronger near every world we chart, and it is always just past the next planet. We burned a third of our fuel proving it. The charts were never the mission. The signal was.',
  },
  {
    title: 'THE RELAY',
    text: 'Day 140: we found the source. A relay buoy, older than the convoy, repeating a distress call in our own fleet code. Its log says it has been repeating for years. We were never the first to hear it.',
  },
  {
    title: 'THE ECHO',
    text: 'Day 141: the call the buoy repeats is ours. Our own mayday, sent by a ship that has not sent it yet. The buoy caught it once, out of time, and never stopped. We have been chasing our own echo.',
  },
  {
    title: 'THE CHART',
    text: 'Final entry: we followed the echo until the tanks ran dry. Cartographer, if you are reading this: finish the chart. Transmit the true map home, so no one follows the signal again.',
  },
];

export const WIN_TEXT =
  'CHART TRANSMITTED. The true map of the Meridian reach is on its way home. The signal still repeats every eleven seconds. Now it repeats a warning.';

export const PLANET_TYPES = [
  { kind: 'rocky', label: 'Rocky', sky: ['#0b1026', '#1c2a4a'], ground: '#3d4a63', groundLit: '#7d93b8', accent: '#9fd8ff' },
  { kind: 'ice', label: 'Ice', sky: ['#081826', '#17405e'], ground: '#5f7f96', groundLit: '#cfeaff', accent: '#bdf3ff' },
  { kind: 'desert', label: 'Desert', sky: ['#160f1e', '#4a2b3a'], ground: '#6b4a3a', groundLit: '#d9a06b', accent: '#ffc98a' },
  { kind: 'volcanic', label: 'Volcanic', sky: ['#140a10', '#3d1620'], ground: '#3a2b33', groundLit: '#ff8a5c', accent: '#ffab7a' },
  { kind: 'ocean', label: 'Ocean', sky: ['#061726', '#0f3a5c'], ground: '#274b63', groundLit: '#6fd3e7', accent: '#8ae8ff' },
  { kind: 'gas', label: 'Gas giant moon', sky: ['#0d0a24', '#2c2154'], ground: '#4a4470', groundLit: '#b8aaff', accent: '#cdbcff' },
];

const NAME_A = ['Vesp', 'Kall', 'Thren', 'Oss', 'Mir', 'Zev', 'Hal', 'Cor', 'Nyx', 'Aur', 'Sel', 'Vor', 'Ith', 'Rhu'];
const NAME_B = ['ara', 'is', 'on', 'ek', 'um', 'ia', 'or', 'eth'];
const NUMERALS = ['II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];

export function planetName(rng, used) {
  for (let tries = 0; tries < 60; tries += 1) {
    const name = `${rng.pick(NAME_A)}${rng.pick(NAME_B)} ${rng.pick(NUMERALS)}`;
    if (!used.has(name)) {
      used.add(name);
      return name;
    }
  }
  const fallback = `Reach ${used.size + 1}`;
  used.add(fallback);
  return fallback;
}

// Scoring knobs, kept together so the end screen can explain itself.
// A recovery now has three earned parts: the fragment itself, the landing
// precision, and the rover triangulation bonus for bringing battery home.
export const SCORE = {
  fragment: 1000,
  precisionMax: 500,
  triangulationMax: 300,
  fuelEach: 10,
  hullEach: 5,
};

// The surface rover: one battery, one buried beacon per world, and a
// signal that only tells the truth up close. Driving is the clock.
export const ROVER = {
  battery: 100,
  speed: 178, // px/s on the flat
  accel: 340, // px/s^2
  driveDrain: 1.55, // battery per second while moving
  idleDrain: 0.35, // battery per second sitting still
  recoverRadius: 28, // px from the beacon that counts as digging it out
  dockRadius: 38, // px from the lander that counts as home
};

export const SHIP = {
  startFuel: 100,
  startHull: 100,
  launchCost: 4,
  padRefuel: 26,
  roughRefuel: 10,
  thrustBurn: 3.4, // fuel per second of main thrust
  lateralBurn: 1.7,
  thrustAccel: 165, // px/s^2
  lateralAccel: 105,
  safeVy: 27, // px/s downward at touchdown for a clean landing
  safeVx: 19,
  crashVy: 58,
  crashVx: 44,
};
