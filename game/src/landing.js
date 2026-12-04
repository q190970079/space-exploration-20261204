// The descent: a gravity landing over seeded terrain.
// Touch down slow and centred on the pad for a clean recovery and a
// refuel; touch down rough and the hull pays; come in hot and the
// survey ends on the surface.

import { SHIP } from './config.js';
import { groundAt, makeTerrain } from './world.js';
import { stream } from './random.js';

export function startLanding(planet) {
  const terrain = makeTerrain(planet);
  const rng = stream(planet.terrainSeed, 'debris');
  const debris = [];
  for (let i = 0; i < planet.debris; i += 1) {
    debris.push({
      x: rng.range(80, 1200),
      y: rng.range(150, 420),
      vx: rng.range(26, 60) * (rng.chance(0.5) ? 1 : -1),
      r: rng.range(9, 16),
      spin: rng.range(0, Math.PI * 2),
      spinV: rng.range(-1.4, 1.4),
    });
  }
  return {
    planet,
    terrain,
    debris,
    ship: {
      x: 640 + rng.range(-160, 160),
      y: 150,
      vx: rng.range(-14, 14),
      vy: 12,
      tilt: 0,
    },
    fuelBurned: 0,
    thrusting: false,
    lateral: 0,
    particles: [],
    dust: [],
    outcome: null, // { kind: 'pad'|'rough'|'crash', precision, hullLoss }
    settleTimer: 0,
    hitCooldown: 0,
  };
}

// Advances the descent by dt seconds. `fuel` is read and returned via the
// result so the caller owns the tank; thrust with an empty tank is a wish.
export function stepLanding(L, input, fuel, dt) {
  const s = L.ship;
  const g = 62 * L.planet.gravity;
  L.thrusting = false;
  L.lateral = 0;
  L.hitCooldown = Math.max(0, L.hitCooldown - dt);

  if (!L.outcome) {
    if (input.isHeld('arrowup', 'w', ' ') && fuel > 0) {
      s.vy -= SHIP.thrustAccel * dt;
      L.fuelBurned += SHIP.thrustBurn * dt;
      L.thrusting = true;
    }
    if (input.isHeld('arrowleft', 'a') && fuel > 0) {
      s.vx -= SHIP.lateralAccel * dt;
      L.fuelBurned += SHIP.lateralBurn * dt;
      L.lateral = -1;
    }
    if (input.isHeld('arrowright', 'd') && fuel > 0) {
      s.vx += SHIP.lateralAccel * dt;
      L.fuelBurned += SHIP.lateralBurn * dt;
      L.lateral = 1;
    }
    // Mouse steering: hold the button and the ship leans toward the cursor.
    if (input.mouse.down && fuel > 0) {
      const dx = input.mouse.x - s.x;
      if (Math.abs(dx) > 24) {
        s.vx += Math.sign(dx) * SHIP.lateralAccel * 0.8 * dt;
        L.fuelBurned += SHIP.lateralBurn * 0.8 * dt;
        L.lateral = Math.sign(dx);
      }
      if (input.mouse.y < s.y - 30) {
        s.vy -= SHIP.thrustAccel * 0.85 * dt;
        L.fuelBurned += SHIP.thrustBurn * 0.85 * dt;
        L.thrusting = true;
      }
    }

    s.vy += g * dt;
    s.vx += L.planet.wind * dt;
    s.vx *= 1 - 0.12 * dt; // thin air still drags a little
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.x = Math.max(24, Math.min(1256, s.x));
    s.tilt += ((L.lateral * 0.22 + s.vx * 0.0016) - s.tilt) * Math.min(1, dt * 7);

    for (const d of L.debris) {
      d.x += d.vx * dt;
      d.spin += d.spinV * dt;
      if (d.x < -30) d.x = 1310;
      if (d.x > 1310) d.x = -30;
      if (L.hitCooldown === 0 && Math.hypot(d.x - s.x, d.y - s.y) < d.r + 13) {
        s.vx += Math.sign(s.x - d.x || 1) * 34;
        s.vy += 16;
        L.hitCooldown = 1.2;
        L.debrisHit = true;
      }
    }

    const groundY = groundAt(L.terrain.heights, L.terrain.step, s.x);
    if (s.y + 14 >= groundY) {
      s.y = groundY - 14;
      L.outcome = judgeTouchdown(L, s);
      L.settleTimer = 0;
    }
  } else {
    L.settleTimer += dt;
  }

  spawnParticles(L, dt);
  return L;
}

function judgeTouchdown(L, s) {
  const onPad = Math.abs(s.x - L.terrain.padCx) <= L.terrain.padHalf;
  const speedOk = s.vy <= SHIP.safeVy && Math.abs(s.vx) <= SHIP.safeVx;
  const crashed = s.vy > SHIP.crashVy || Math.abs(s.vx) > SHIP.crashVx;
  if (crashed) {
    return { kind: 'crash', precision: 0, hullLoss: 100, onPad };
  }
  if (onPad && speedOk) {
    const centre = 1 - Math.abs(s.x - L.terrain.padCx) / L.terrain.padHalf;
    const soft = 1 - Math.max(0, s.vy) / SHIP.safeVy;
    const precision = Math.round(Math.max(0, Math.min(1, centre * 0.65 + soft * 0.35)) * 100);
    return { kind: 'pad', precision, hullLoss: 0, onPad };
  }
  const excess = Math.max(0, s.vy - SHIP.safeVy) + Math.max(0, Math.abs(s.vx) - SHIP.safeVx);
  const hullLoss = Math.round(Math.min(34, 8 + excess * 0.7 + (onPad ? 0 : 6)));
  const precision = onPad ? Math.round(Math.max(0, 40 - excess)) : Math.round(Math.max(0, 22 - excess));
  return { kind: 'rough', precision, hullLoss, onPad };
}

function spawnParticles(L, dt) {
  const s = L.ship;
  if (L.thrusting && !L.outcome) {
    for (let i = 0; i < 3; i += 1) {
      L.particles.push({
        x: s.x + (Math.random() - 0.5) * 8,
        y: s.y + 15,
        vx: (Math.random() - 0.5) * 26 - s.vx * 0.2,
        vy: 90 + Math.random() * 70,
        life: 0.32 + Math.random() * 0.2,
        max: 0.5,
      });
    }
  }
  const groundY = groundAt(L.terrain.heights, L.terrain.step, s.x);
  const nearGround = groundY - (s.y + 14) < 46;
  if ((L.thrusting && nearGround) || (L.outcome && L.settleTimer < 0.7)) {
    for (let i = 0; i < 2; i += 1) {
      L.dust.push({
        x: s.x + (Math.random() - 0.5) * 30,
        y: groundY - 2,
        vx: (Math.random() - 0.5) * 90,
        vy: -Math.random() * 16,
        life: 0.7 + Math.random() * 0.5,
        max: 1.1,
      });
    }
  }
  for (const list of [L.particles, L.dust]) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) list.splice(i, 1);
      else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
  }
}

// Short trajectory preview: where gravity takes the ship if the pilot
// does nothing. Drawn as a dotted arc so a first-time player can read
// the descent at a glance.
export function predictPath(L, seconds = 2.8) {
  const pts = [];
  let { x, y, vx, vy } = L.ship;
  const g = 62 * L.planet.gravity;
  const dt = 0.08;
  for (let t = 0; t < seconds; t += dt) {
    vy += g * dt;
    vx += L.planet.wind * dt;
    x += vx * dt;
    y += vy * dt;
    pts.push({ x, y });
    if (y + 14 >= groundAt(L.terrain.heights, L.terrain.step, x)) break;
  }
  return pts;
}
