// Survey generation: one star, five planets, one fragment each.
// Distance drives difficulty: outer worlds pull harder, blow stronger,
// and drift more debris across the descent lane.

import { PLANET_TYPES, STORY, planetName } from './config.js';
import { stream } from './random.js';

export const MAP = { cx: 408, cy: 380, inner: 92, step: 58 };

export function generateSystem(seed) {
  const rng = stream(seed, 'system');
  const usedNames = new Set();
  const types = rng.shuffle(PLANET_TYPES);
  const beats = rng.shuffle(STORY.map((_, i) => i));
  const planets = [];

  for (let i = 0; i < 5; i += 1) {
    const orbit = MAP.inner + i * MAP.step + rng.range(-9, 9);
    const angle = rng.range(0, Math.PI * 2);
    const type = types[i % types.length];
    const depth = i / 4; // 0 nearest the star, 1 farthest
    planets.push({
      index: i,
      name: planetName(rng, usedNames),
      type,
      orbit,
      angle,
      radius: rng.range(26, 41) + (type.kind === 'gas' ? 11 : 0),
      x: MAP.cx + Math.cos(angle) * orbit,
      y: MAP.cy + Math.sin(angle) * orbit * 0.82,
      gravity: 0.62 + depth * 1.05 + rng.range(-0.06, 0.1),
      wind: i === 0 ? 0 : rng.range(-14, 14) * (0.4 + depth),
      debris: i < 2 ? 0 : i - 1,
      padHalf: 64 - i * 7,
      beat: beats[i],
      visited: false,
      landed: false,
      terrainSeed: rng.int(1, 1e9),
      ringed: type.kind === 'gas',
      hueShift: rng.range(-14, 14),
    });
  }

  return {
    seed,
    star: { x: MAP.cx, y: MAP.cy, r: 30, name: 'Meridian Primary' },
    planets,
    nebula: makeNebula(seed),
    stars: makeStars(seed),
  };
}

function makeStars(seed) {
  const rng = stream(seed, 'stars');
  const stars = [];
  for (let i = 0; i < 360; i += 1) {
    stars.push({
      x: rng.range(0, 1280),
      y: rng.range(0, 720),
      r: rng.range(0.6, 2.3),
      tw: rng.range(0, Math.PI * 2),
      layer: rng.int(0, 2),
    });
  }
  return stars;
}

function makeNebula(seed) {
  const rng = stream(seed, 'nebula');
  const clouds = [];
  const tints = ['rgba(110, 80, 220, 0.26)', 'rgba(30, 160, 210, 0.22)', 'rgba(220, 80, 150, 0.17)', 'rgba(40, 200, 170, 0.15)'];
  for (let i = 0; i < 8; i += 1) {
    clouds.push({
      x: rng.range(80, 1200),
      y: rng.range(60, 660),
      r: rng.range(150, 340),
      tint: tints[i % tints.length],
    });
  }
  return clouds;
}

// Fuel to fly from one map point to a planet: mostly distance, a little
// gravity-well tax for the outer worlds.
export function travelCost(from, planet) {
  const d = Math.hypot(planet.x - from.x, planet.y - from.y);
  return Math.max(5, Math.round(d / 26 + planet.gravity * 2.2));
}

// Landing terrain: a seeded ridge line with one flattened pad. The ridge
// rides high in the frame so the surface fills the bottom third of both
// the descent and the rover drive — the ground is the stage, not a strip.
// Returns heights per x column (sampled every 8 px) plus the pad span.
export function makeTerrain(planet) {
  const rng = stream(planet.terrainSeed, 'terrain');
  const step = 8;
  const cols = Math.ceil(1280 / step) + 1;
  const base = 518;
  const heights = [];
  let h = base + rng.range(-16, 16);
  let slope = 0;
  for (let i = 0; i < cols; i += 1) {
    slope += rng.range(-2.6, 2.6);
    slope = Math.max(-3.4, Math.min(3.4, slope));
    h += slope;
    h = Math.max(432, Math.min(584, h));
    heights.push(h);
  }
  // Gentle long swells so the ridge reads as a landscape, not noise.
  const swellPhase = rng.range(0, Math.PI * 2);
  for (let i = 0; i < cols; i += 1) {
    heights[i] += Math.sin(i / 11 + swellPhase) * 13 + Math.sin(i / 3.7) * 4;
  }

  const padCx = rng.range(300, 980);
  const padHalf = planet.padHalf;
  const padY = groundAt(heights, step, padCx);
  for (let i = 0; i < cols; i += 1) {
    const x = i * step;
    const d = Math.abs(x - padCx);
    if (d < padHalf + 46) {
      const t = Math.max(0, 1 - Math.max(0, d - padHalf) / 46);
      heights[i] = heights[i] * (1 - t) + padY * t;
    }
  }

  // Surface detail: craters and rocks, purely visual.
  const marks = [];
  for (let i = 0; i < 46; i += 1) {
    const x = rng.range(10, 1270);
    marks.push({ x, y: groundAt(heights, step, x), r: rng.range(2, 7), crater: rng.chance(0.5) });
  }

  return { heights, step, padCx, padHalf, padY, marks };
}

export function groundAt(heights, step, x) {
  const i = Math.max(0, Math.min(heights.length - 1, Math.round(x / step)));
  return heights[i];
}

export function hazardLabel(planet) {
  const bits = [];
  if (planet.debris > 0) bits.push(`debris x${planet.debris}`);
  if (Math.abs(planet.wind) > 4) bits.push(planet.wind > 0 ? 'east wind' : 'west wind');
  if (planet.gravity > 1.45) bits.push('heavy gravity');
  return bits.length ? bits.join(' · ') : 'calm descent';
}

// Compact hazard tags for map labels and target cards, where the full
// sentence would collide with neighbouring text. Heavy gravity is left
// out: the G figure beside it already says it.
export function hazardShort(planet) {
  const bits = [];
  if (planet.debris > 0) bits.push(`DEBRIS×${planet.debris}`);
  if (Math.abs(planet.wind) > 4) bits.push(planet.wind > 0 ? 'WIND E' : 'WIND W');
  return bits.length ? bits.join(' · ') : 'CALM';
}
