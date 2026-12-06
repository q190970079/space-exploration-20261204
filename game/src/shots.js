// Screenshot states (?shot=...): each one drives the real game into a
// real moment — a mid-survey chart with signal rings, a descent on final
// approach, a rover mid-triangulation on the surface — so the screenshots
// are renders of the game itself, never staged artwork.

import { startLanding } from './landing.js';
import { startRover, signalAt } from './rover.js';

export function applyShot(G, shot, actions) {
  const { beginSurvey, log } = actions;
  if (shot === 'title') {
    G.state = 'title';
    return;
  }

  beginSurvey();

  if (shot === 'map') {
    // Two worlds recovered and quiet, three still ringing, the ship
    // holding a clear anchorage with the next course plotted.
    landOn(G, 0, 'pad', 88);
    landOn(G, 1, 'rough', 41);
    G.state = 'map';
    G.selected = 2;
    G.shipPos = { x: 565, y: 555 };
    G.fuel = 63;
    G.hull = 86;
    G.score = 1000 + 440 + 264 + 1000 + 205 + 158;
    G.precisionTotal = 645;
    G.triangulationTotal = 422;
    G.clock = 214;
    return;
  }

  if (shot === 'landing') {
    landOn(G, 0, 'pad', 88);
    G.state = 'landing';
    const planet = G.system.planets[3];
    G.landing = startLanding(planet);
    const L = G.landing;
    // Final approach, close to the ground and held for the camera: big
    // ship, thrust lit, bold trajectory arcing into the pad light column.
    L.ship.x = L.terrain.padCx - 96;
    L.ship.y = L.terrain.padY - 168;
    L.ship.vx = 14;
    L.ship.vy = 16;
    L.ship.tilt = 0.07;
    L.thrusting = true;
    G.shotHold = { x: L.ship.x, y: L.ship.y, vx: 14, vy: 16 };
    G.fuel = 54;
    G.hull = 92;
    G.score = 1704;
    G.precisionTotal = 440;
    G.triangulationTotal = 264;
    G.clock = 331;
    log(`Descent over ${planet.name}. Pad in sight, drift nominal.`, 'info');
    return;
  }

  if (shot === 'rover') {
    landOn(G, 0, 'pad', 88);
    // Pick a world whose seeded beacon lies a clear drive to the right,
    // so lander, rover, and beacon all share the frame with the log.
    let planet = G.system.planets[2];
    let landing = startLanding(planet);
    let rover = startRover(planet, landing.terrain, { kind: 'pad', precision: 84, hullLoss: 0 }, landing.terrain.padCx);
    for (const candidate of G.system.planets.slice(1)) {
      const tryLanding = startLanding(candidate);
      const tryRover = startRover(candidate, tryLanding.terrain, { kind: 'pad', precision: 84, hullLoss: 0 }, tryLanding.terrain.padCx);
      if (tryRover.beaconX > tryRover.landerX + 280 && tryRover.beaconX < 1080 && tryRover.landerX > 420) {
        planet = candidate;
        landing = tryLanding;
        rover = tryRover;
        break;
      }
    }
    G.landing = landing;
    G.rover = rover;
    const R = G.rover;
    // Mid-triangulation: most of the way to the beacon, signal hot,
    // arcs converging, battery still healthy.
    const dir = Math.sign(R.beaconX - R.landerX) || 1;
    R.rover.x = R.beaconX - dir * 128;
    R.rover.facing = dir;
    R.rover.vx = dir * 90;
    R.signal = signalAt(R, R.rover.x);
    R.signalTrend = 1;
    R.battery = 64;
    R.rings.push({ r: 42, a: 0.7 }, { r: 84, a: 0.4 });
    G.shotHoldRover = {
      rover: { x: R.rover.x, vx: R.rover.vx, facing: dir },
      signal: R.signal,
      battery: 64,
    };
    G.state = 'rover';
    G.fuel = 61;
    G.hull = 92;
    G.score = 1704;
    G.precisionTotal = 440;
    G.triangulationTotal = 264;
    G.clock = 486;
    log(`Clean landing on ${planet.name}, precision 84%. Tank +26.`, 'good');
    log(`Rover deployed on ${planet.name}. Beacon signal rising.`, 'info');
    return;
  }

  if (shot === 'fragment') {
    landOn(G, 0, 'pad', 88);
    landOn(G, 1, 'pad', 76);
    const planet = G.system.planets[2];
    planet.landed = true;
    G.fragments.set(planet.index, planet.beat);
    G.logbookAll.set(planet.beat, { planet: planet.name, seed: G.seed });
    G.score = 1000 + 440 + 264 + 1000 + 380 + 221 + 1000 + 460 + 287;
    G.precisionTotal = 1280;
    G.triangulationTotal = 772;
    G.fuel = 71;
    G.hull = 94;
    G.clock = 402;
    G.fragmentReveal = { planet, beat: planet.beat, kind: 'pad', precision: 92, gained: 1747, triBonus: 287, battery: 81, t: 99 };
    G.state = 'fragment';
    log(`Signal fragment recovered: the truth is assembling. 3 of 5.`, 'fragment');
  }
}

function landOn(G, index, kind, precision) {
  const p = G.system.planets[index];
  p.landed = true;
  p.visited = true;
  G.fragments.set(p.index, p.beat);
  G.logbookAll.set(p.beat, { planet: p.name, seed: G.seed });
  G.shipPos = { x: p.x, y: p.y - p.radius - 26 };
  G.log.push({
    t: 60 + index * 70,
    text: kind === 'pad'
      ? `Clean landing on ${p.name}, precision ${precision}%. Rover away.`
      : `Rough landing on ${p.name}. Rover away, hull scarred.`,
    kind: kind === 'pad' ? 'good' : 'warn',
  });
  G.log.push({
    t: 66 + index * 70,
    text: `Beacon triangulated on ${p.name}. Fragment ${G.fragments.size} of 5.`,
    kind: 'fragment',
  });
}
