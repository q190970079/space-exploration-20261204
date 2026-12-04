// Screenshot states (?shot=...): each one drives the real game into a
// real moment — a mid-survey chart, a descent on final approach, a
// fragment just recovered — so the screenshots are renders of the game
// itself, never staged artwork.

import { startLanding } from './landing.js';

export function applyShot(G, shot, actions) {
  const { beginSurvey, log } = actions;
  if (shot === 'title') {
    G.state = 'title';
    return;
  }

  beginSurvey();

  if (shot === 'map') {
    // Two worlds charted, the ship holding a clear anchorage with the
    // next course plotted across the chart.
    landOn(G, 0, 'pad', 88);
    landOn(G, 1, 'rough', 41);
    G.state = 'map';
    G.selected = 2;
    G.shipPos = { x: 565, y: 555 };
    G.fuel = 63;
    G.hull = 86;
    G.score = 1000 + 440 + 1000 + 205;
    G.precisionTotal = 645;
    G.clock = 214;
    return;
  }

  if (shot === 'landing') {
    landOn(G, 0, 'pad', 88);
    G.state = 'landing';
    const planet = G.system.planets[3];
    G.landing = startLanding(planet);
    const L = G.landing;
    // Final approach, held for the camera: above the pad, inside the
    // safe envelope, main thrust lit, trajectory arcing to the pad.
    L.ship.x = L.terrain.padCx - 64;
    L.ship.y = 392;
    L.ship.vx = 15;
    L.ship.vy = 18;
    L.ship.tilt = 0.07;
    L.thrusting = true;
    G.shotHold = { x: L.ship.x, y: L.ship.y, vx: 15, vy: 18 };
    G.fuel = 54;
    G.hull = 92;
    G.score = 1440;
    G.precisionTotal = 440;
    G.clock = 331;
    log(`Descent over ${planet.name}. Pad in sight, drift nominal.`, 'info');
    return;
  }

  if (shot === 'fragment') {
    landOn(G, 0, 'pad', 88);
    landOn(G, 1, 'pad', 76);
    const planet = G.system.planets[2];
    planet.landed = true;
    G.fragments.set(planet.index, planet.beat);
    G.logbookAll.set(planet.beat, { planet: planet.name, seed: G.seed });
    G.score = 1000 + 440 + 1000 + 380 + 1000 + 460;
    G.precisionTotal = 1280;
    G.fuel = 71;
    G.hull = 94;
    G.clock = 402;
    G.fragmentReveal = { planet, beat: planet.beat, kind: 'pad', precision: 92, gained: 1460, t: 99 };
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
      ? `Clean landing on ${p.name}, precision ${precision}%. Fragment secured.`
      : `Rough landing on ${p.name}. Fragment secured, hull scarred.`,
    kind: kind === 'pad' ? 'good' : 'warn',
  });
  G.log.push({
    t: 66 + index * 70,
    text: `Signal fragment recovered on ${p.name}. ${G.fragments.size} of 5 assembled.`,
    kind: 'fragment',
  });
}
