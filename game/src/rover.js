// Surface rover triangulation: the second half of every recovery.
//
// Touchdown no longer banks the fragment by itself. The lander deploys a
// rover, the fragment beacon lies buried somewhere along the surface
// strip, and the only instruments are a SIGNAL meter, a ping that quickens
// as the rover nears the beacon, and triangulation arcs thrown from the
// lander mast that converge on the buried source. Drive over the beacon
// to dig the fragment out, then drive back to the lander to lift off.
// The battery is the clock: run it dry and the survey ends where the
// rover stops, with every fragment already banked kept in the logbook.

import { ROVER } from './config.js';
import { groundAt } from './world.js';
import { stream } from './random.js';

// Beacon placement is seeded from the planet's own stream, so a replayed
// seed buries every beacon in the same place. The beacon always sits a
// real drive away from the touchdown point, on a side the seed picks.
export function startRover(planet, terrain, landingOutcome, landerX) {
  const rng = stream(planet.terrainSeed, 'rover-beacon');
  const side = rng.chance(0.5) ? -1 : 1;
  const reach = rng.range(300, 540);
  let beaconX = landerX + side * reach;
  if (beaconX < 100 || beaconX > 1180) beaconX = landerX - side * reach;
  beaconX = Math.max(90, Math.min(1190, beaconX));

  return {
    planet,
    terrain,
    landerX,
    beaconX,
    precision: landingOutcome.precision,
    kind: landingOutcome.kind,
    rover: {
      x: Math.max(60, Math.min(1220, landerX + 46)),
      vx: 0,
      angle: 0,
      wheelSpin: 0,
      facing: 1,
    },
    battery: ROVER.battery,
    recovered: false,
    signal: 0,
    signalTrend: 0, // +1 hotter, -1 colder, 0 holding
    pingTimer: 0,
    pinged: false, // set for one frame when a ping fires (audio + ring)
    pingStrength: 0,
    rings: [], // expanding ping rings around the rover {r, a}
    dust: [],
    outcome: null, // 'banked' | 'stranded'
    settleTimer: 0,
    elapsed: 0,
  };
}

// Signal strength 0..100 from distance alone: faint at the far end of the
// strip, saturating over the beacon. The meter the player reads is this.
export function signalAt(R, x) {
  const dist = Math.abs(x - R.beaconX);
  return Math.max(2, Math.min(100, 100 - dist / 5.6));
}

export function stepRover(R, input, dt) {
  R.pinged = false;
  if (R.outcome) {
    R.settleTimer += dt;
    stepFx(R, dt);
    return R;
  }
  R.elapsed += dt;
  const r = R.rover;

  // Drive: A/D or Left/Right held, or hold the mouse on the left or right
  // half of the screen. Uphill costs speed; the slope comes from the same
  // terrain the descent landed on.
  let drive = 0;
  if (input.isHeld('arrowleft', 'a')) drive -= 1;
  if (input.isHeld('arrowright', 'd')) drive += 1;
  if (input.mouse.down) drive = input.mouse.x < 640 ? -1 : 1;

  const slope = slopeAt(R, r.x);
  const uphill = Math.max(0, -slope * drive);
  const maxSpeed = ROVER.speed * (1 - Math.min(0.45, uphill * 0.5));
  if (drive !== 0) {
    r.vx += drive * ROVER.accel * dt;
    r.facing = drive;
  } else {
    r.vx *= Math.max(0, 1 - 6 * dt); // wheel brakes
  }
  r.vx = Math.max(-maxSpeed, Math.min(maxSpeed, r.vx));
  r.x += r.vx * dt;
  r.x = Math.max(46, Math.min(1234, r.x));
  r.wheelSpin += (r.vx * dt) / 9;
  r.angle += (Math.atan(slope) - r.angle) * Math.min(1, dt * 8);

  // Battery: driving drains it, idling sips it, climbing costs extra.
  const drain = Math.abs(r.vx) > 4 ? ROVER.driveDrain + uphill * 1.1 : ROVER.idleDrain;
  R.battery = Math.max(0, R.battery - drain * dt);

  // Signal + trend for the hotter/colder readout.
  const before = R.signal;
  R.signal = signalAt(R, r.x);
  const delta = R.signal - before;
  R.signalTrend = delta > 0.04 ? 1 : delta < -0.04 ? -1 : 0;

  // Pings quicken as the signal rises: 1.6 s apart in the cold, a fast
  // chirp over the beacon. Each ping throws a visible ring.
  const interval = 1.6 - (R.signal / 100) * 1.42;
  R.pingTimer += dt;
  if (R.pingTimer >= interval) {
    R.pingTimer = 0;
    R.pinged = true;
    R.pingStrength = R.signal;
    R.rings.push({ r: 12, a: 0.85 });
  }

  // Recovery: drive over the buried beacon to dig the fragment out.
  if (!R.recovered && Math.abs(r.x - R.beaconX) <= ROVER.recoverRadius) {
    R.recovered = true;
    R.justRecovered = true;
  }

  // Lift-off: bring the fragment back to the lander.
  if (R.recovered && Math.abs(r.x - R.landerX) <= ROVER.dockRadius) {
    R.outcome = 'banked';
    R.settleTimer = 0;
  } else if (R.battery <= 0) {
    R.outcome = 'stranded';
    R.settleTimer = 0;
  }

  stepFx(R, dt);
  return R;
}

function slopeAt(R, x) {
  const a = groundAt(R.terrain.heights, R.terrain.step, x - 16);
  const b = groundAt(R.terrain.heights, R.terrain.step, x + 16);
  return (b - a) / 32;
}

function stepFx(R, dt) {
  for (let i = R.rings.length - 1; i >= 0; i -= 1) {
    const ring = R.rings[i];
    ring.r += 150 * dt;
    ring.a -= 1.5 * dt;
    if (ring.a <= 0) R.rings.splice(i, 1);
  }
  const r = R.rover;
  if (Math.abs(r.vx) > 30 && !R.outcome) {
    R.dust.push({
      x: r.x - r.facing * 20,
      y: groundAt(R.terrain.heights, R.terrain.step, r.x) - 3,
      vx: -r.facing * (20 + Math.random() * 30),
      vy: -Math.random() * 14,
      life: 0.5 + Math.random() * 0.4,
      max: 0.9,
    });
  }
  for (let i = R.dust.length - 1; i >= 0; i -= 1) {
    const p = R.dust[i];
    p.life -= dt;
    if (p.life <= 0) R.dust.splice(i, 1);
    else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
}

// Triangulation bonus, up to the cap: mostly the battery you bring home,
// plus a small carry-over from how precisely the landing put the rover
// down. A fast, gentle survey earns the full bonus.
export function triangulationBonus(R, cap) {
  const batteryFrac = Math.max(0, Math.min(1, R.battery / ROVER.battery));
  const precisionFrac = Math.max(0, Math.min(1, R.precision / 100));
  return Math.round(cap * (0.72 * batteryFrac + 0.28 * precisionFrac));
}
