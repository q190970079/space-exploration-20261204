// DEAD SIGNAL — game orchestration.
// States: title -> map -> travel -> landing -> rover -> fragment -> map
// ... -> end. The survey: chart five worlds, land on each, deploy the
// surface rover to triangulate the buried fragment beacon by signal, and
// assemble what killed the Meridian Convoy before fuel, hull, or rover
// battery runs out. 5 worlds, 5 fragments, 1 dead fleet.

import { SCORE, SHIP, STORY, WIN_TEXT } from './config.js';
import { generateSystem, travelCost } from './world.js';
import { startLanding, stepLanding } from './landing.js';
import { startRover, stepRover, triangulationBonus } from './rover.js';
import { Input } from './input.js';
import * as sfx from './audio.js';
import {
  drawEnd, drawFragment, drawLanding, drawLogbookOverlay, drawMap,
  drawPaused, drawRover, drawTitle,
} from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = new Input(canvas);

const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

function loadSave() {
  try {
    const raw = localStorage.getItem('dead-signal-save');
    if (raw) return JSON.parse(raw);
  } catch {
    // A fresh logbook is a fine fallback.
  }
  return { best: 0, surveys: 0, logbook: {} };
}

function storeSave() {
  try {
    localStorage.setItem('dead-signal-save', JSON.stringify({
      best: G.best,
      surveys: G.surveys,
      logbook: Object.fromEntries(G.logbookAll),
    }));
  } catch {
    // Storage may be unavailable; the survey still flies.
  }
}

function dailySeed() {
  const d = new Date();
  return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
}

const save = loadSave();
const G = {
  state: 'title',
  seed: Number(params.get('seed')) || dailySeed(),
  system: null,
  fuel: SHIP.startFuel,
  hull: SHIP.startHull,
  score: 0,
  precisionTotal: 0,
  triangulationTotal: 0,
  fragments: new Map(), // planet index -> story beat
  log: [],
  clock: 0,
  selected: 0,
  shipPos: { x: 0, y: 0 },
  travel: null,
  landing: null,
  rover: null,
  fragmentReveal: null,
  end: null,
  paused: false,
  muted: false,
  showLogbook: false,
  best: save.best || 0,
  surveys: save.surveys || 0,
  logbookAll: new Map(Object.entries(save.logbook || {}).map(([k, v]) => [Number(k), v])),
  shotMode,
  time: 0,
};

function announce(text) {
  if (statusEl) statusEl.textContent = text;
}

function log(text, kind = 'info') {
  G.log.push({ t: G.clock, text, kind });
  if (G.log.length > 40) G.log.shift();
}

function newSurvey(seed) {
  G.seed = seed;
  G.system = generateSystem(seed);
  G.fuel = SHIP.startFuel;
  G.hull = SHIP.startHull;
  G.score = 0;
  G.precisionTotal = 0;
  G.triangulationTotal = 0;
  G.fragments = new Map();
  G.log = [];
  G.clock = 0;
  G.selected = 0;
  G.travel = null;
  G.landing = null;
  G.rover = null;
  G.fragmentReveal = null;
  G.end = null;
  G.paused = false;
  G.shipPos = { x: G.system.star.x - 150, y: G.system.star.y + 128 };
  G.surveys += 1;
  log('Survey opened. 5 worlds, 5 fragments, 1 dead fleet.', 'info');
  log('Signal lock: every world repeats the call.', 'info');
  announce('Survey opened. Choose a planet on the chart.');
}

function beginSurvey() {
  newSurvey(G.seed);
  G.state = 'map';
  sfx.launch();
}

function selectPlanet(index) {
  G.selected = Math.max(0, Math.min(4, index));
  sfx.select();
  const p = G.system.planets[G.selected];
  announce(`${p.name}, ${p.type.label} world. ${p.landed ? 'Fragment already recovered.' : `Course costs ${travelCost(G.shipPos, p)} fuel.`}`);
}

function setCourse() {
  const p = G.system.planets[G.selected];
  if (!p || p.landed) return;
  const cost = travelCost(G.shipPos, p);
  if (cost > G.fuel) {
    log(`Course to ${p.name} needs ${cost} fuel; the tank holds ${Math.round(G.fuel)}. Land somewhere nearer and refuel.`, 'warn');
    sfx.alarm();
    announce(`Not enough fuel for ${p.name}.`);
    return;
  }
  G.fuel -= cost;
  G.travel = {
    from: { ...G.shipPos },
    to: { x: p.x, y: p.y - p.radius - 26 },
    planet: p,
    t: 0,
    dur: 1.15,
    cost,
  };
  G.state = 'travel';
  log(`Course set for ${p.name}. Burn ${cost} fuel. The signal is louder there.`, 'info');
  sfx.launch();
}

function arrive() {
  const p = G.travel.planet;
  G.shipPos = { ...G.travel.to };
  G.travel = null;
  G.landing = startLanding(p);
  G.state = 'landing';
  log(`Descent over ${p.name}. Gravity ${p.gravity.toFixed(2)}. Find the pad, mind the drift.`, 'info');
  announce(`Landing on ${p.name}. Use W or Space to thrust, A and D to drift.`);
}

function finishLanding() {
  const L = G.landing;
  const o = L.outcome;
  const p = L.planet;
  G.fuel = Math.max(0, G.fuel - L.fuelBurned);
  if (o.kind === 'crash') {
    G.hull = 0;
    log(`Impact on ${p.name}. The Cartographer is down. The logbook beacon is still transmitting.`, 'warn');
    sfx.thud(true);
    endSurvey(false, `The SSV Cartographer went down on ${p.name}. Its logbook beacon still repeats the fragments it recovered — the next survey starts richer for them.`);
    return;
  }
  G.hull = Math.max(0, G.hull - o.hullLoss);
  const refuel = o.kind === 'pad' ? SHIP.padRefuel : SHIP.roughRefuel;
  G.fuel = Math.min(100, G.fuel + refuel);
  log(
    o.kind === 'pad'
      ? `Clean landing on ${p.name}, precision ${o.precision}%. Tank +${refuel}.`
      : `Rough landing on ${p.name}. Hull -${o.hullLoss}. Salvaged +${refuel} fuel.`,
    o.kind === 'pad' ? 'good' : 'warn',
  );
  if (G.hull <= 0) {
    endSurvey(false, `The hull gave out on ${p.name} at touchdown. The rover never deployed, and this world's fragment stays buried — the logbook keeps the rest.`);
    return;
  }
  // Touchdown only earns the drive: the fragment beacon is buried out on
  // the surface strip, and the rover has to triangulate it by signal.
  G.rover = startRover(p, L.terrain, o, L.ship.x);
  G.state = 'rover';
  sfx.roverDeploy();
  log(`Rover deployed on ${p.name}. Beacon signal faint — triangulate it.`, 'info');
  announce(`Rover deployed on ${p.name}. Drive with A and D. Follow the signal to the beacon, then return to the lander.`);
}

function finishRover() {
  const R = G.rover;
  const p = R.planet;
  const precisionScore = Math.round((R.precision / 100) * SCORE.precisionMax);
  if (R.outcome === 'stranded' && !R.recovered) {
    log(`Rover battery dry on ${p.name}. The beacon was never reached.`, 'warn');
    endSurvey(false, `The rover stopped on ${p.name} with a dead battery, short of the beacon. The lander beacon still repeats the fragments already recovered — ${G.fragments.size} of 5 reached home.`);
    return;
  }
  const triBonus = R.outcome === 'banked' ? triangulationBonus(R, SCORE.triangulationMax) : 0;
  const gained = SCORE.fragment + precisionScore + triBonus;
  p.landed = true;
  p.visited = true;
  G.fragments.set(p.index, p.beat);
  G.score += gained;
  G.precisionTotal += precisionScore;
  G.triangulationTotal += triBonus;
  G.logbookAll.set(p.beat, { planet: p.name, seed: G.seed });
  storeSave();
  if (R.outcome === 'stranded') {
    log(`Battery dry on the way home — fragment dug out first. ${STORY[p.beat].title} kept.`, 'warn');
    endSurvey(false, `The rover died on ${p.name} with the fragment aboard. Its beacon transmitted the recovery home — ${G.fragments.size} of 5 fragments kept, and the chart ends there.`);
    return;
  }
  log(`Beacon triangulated on ${p.name}. Battery ${Math.round(R.battery)}% home.`, 'good');
  log(`Fragment recovered: ${STORY[p.beat].title}. ${G.fragments.size} of 5 assembled.`, 'fragment');
  G.fragmentReveal = {
    planet: p, beat: p.beat, kind: R.kind, precision: R.precision,
    gained, triBonus, battery: Math.round(R.battery), t: 0,
  };
  G.state = 'fragment';
  sfx.fragmentChime();
  announce(`Fragment recovered on ${p.name}: ${STORY[p.beat].title}. Triangulation bonus ${triBonus}.`);
}

function leaveFragment() {
  G.fragmentReveal = null;
  if (G.fragments.size >= 5) {
    endSurvey(true, WIN_TEXT);
    return;
  }
  G.fuel = Math.max(0, G.fuel - SHIP.launchCost);
  G.state = 'map';
  const remaining = G.system.planets.filter((p) => !p.landed);
  const cheapest = Math.min(...remaining.map((p) => travelCost(G.shipPos, p)));
  if (cheapest > G.fuel) {
    endSurvey(false, `Stranded in orbit with ${Math.round(G.fuel)} fuel and no world in reach. The chart the Cartographer finished still reached home by beacon — ${G.fragments.size} of 5 fragments with it.`);
    return;
  }
  log(`Back in orbit. ${remaining.length} worlds still repeat the signal. Launch burn ${SHIP.launchCost}.`, 'info');
  const next = remaining[0];
  selectPlanet(next.index);
}

function endSurvey(win, reason) {
  const parts = {
    fragments: G.fragments.size * SCORE.fragment,
    precision: G.precisionTotal,
    triangulation: G.triangulationTotal,
    fuel: Math.round(G.fuel) * SCORE.fuelEach,
    hull: Math.round(G.hull) * SCORE.hullEach,
  };
  const total = parts.fragments + parts.precision + parts.triangulation + parts.fuel + parts.hull;
  G.score = total;
  if (total > G.best) G.best = total;
  storeSave();
  G.end = { win, reason, parts, total };
  G.state = 'end';
  sfx.stopThrust();
  if (win) sfx.winFanfare();
  announce(win ? 'Chart complete. You recovered all five fragments.' : 'Survey ended.');
}

function update(dt) {
  G.time += dt;
  if (input.wasPressed('m')) {
    G.muted = !G.muted;
    sfx.setMuted(G.muted);
  }
  if (input.wasPressed('p', 'escape') && !G.showLogbook && G.state !== 'title') {
    G.paused = !G.paused;
  }
  if (input.wasPressed('l')) G.showLogbook = !G.showLogbook;
  if (G.showLogbook && input.wasPressed('escape')) G.showLogbook = false;
  if (G.paused || G.showLogbook) return;

  if (G.state === 'title') {
    if (input.wasPressed('n')) {
      G.seed = Math.floor(Math.random() * 900000) + 1000;
      G.system = generateSystem(G.seed);
      sfx.blip();
    }
    if (input.wasPressed('enter', ' ')) beginSurvey();
    return;
  }

  if (G.state === 'end') {
    if (input.wasPressed('r', 'enter')) {
      G.seed = Math.floor(Math.random() * 900000) + 1000;
      beginSurvey();
    }
    return;
  }

  G.clock += dt;

  if (G.state === 'map') {
    if (input.wasPressed('tab', 'arrowdown', 's')) selectPlanet((G.selected + 1) % 5);
    if (input.wasPressed('arrowup', 'w')) selectPlanet((G.selected + 4) % 5);
    if (input.wasPressed('arrowright', 'd')) selectPlanet((G.selected + 1) % 5);
    if (input.wasPressed('arrowleft', 'a')) selectPlanet((G.selected + 4) % 5);
    if (input.wasPressed('1', '2', '3', '4', '5')) {
      selectPlanet(Number([...input.pressed].find((k) => '12345'.includes(k))) - 1);
    }
    if (input.wasPressed('enter', ' ')) setCourse();
  } else if (G.state === 'travel') {
    G.travel.t += dt;
    if (G.travel.t >= G.travel.dur) arrive();
  } else if (G.state === 'landing') {
    const before = G.landing.fuelBurned;
    stepLanding(G.landing, input, Math.max(0, G.fuel - before), dt);
    if (G.shotHold) {
      // Screenshot hold: keep the ship on its final-approach pose so
      // the frame shows the descent the way a pilot flies it.
      Object.assign(G.landing.ship, G.shotHold);
      G.landing.thrusting = true;
      G.landing.outcome = null;
    }
    if (G.landing.debrisHit) {
      G.landing.debrisHit = false;
      G.hull = Math.max(0, G.hull - 10);
      log('Debris strike on descent. Hull -10. The lane is crowded up here.', 'warn');
      sfx.thud(false);
      if (G.hull <= 0) {
        endSurvey(false, 'Debris tore the hull open on descent. The beacon recovered what the logbook held.');
        return;
      }
    }
    if (G.landing.thrusting) sfx.startThrust();
    else sfx.stopThrust();
    if (G.landing.outcome && (G.landing.settleTimer > 1.7 || input.wasPressed('enter', ' '))) {
      sfx.stopThrust();
      finishLanding();
    }
  } else if (G.state === 'rover') {
    stepRover(G.rover, input, dt);
    if (G.shotHoldRover) {
      // Screenshot hold: keep the rover on its mid-triangulation pose —
      // signal hot, trend rising, battery mid-drive — for the camera.
      Object.assign(G.rover.rover, G.shotHoldRover.rover);
      G.rover.signal = G.shotHoldRover.signal;
      G.rover.signalTrend = 1;
      G.rover.battery = G.shotHoldRover.battery;
      G.rover.outcome = null;
    }
    if (G.rover.pinged) sfx.roverPing(G.rover.pingStrength);
    if (G.rover.justRecovered) {
      G.rover.justRecovered = false;
      sfx.beaconFound();
      log(`Beacon dug out on ${G.rover.planet.name}. Fragment aboard — return to the lander.`, 'fragment');
      announce('Beacon recovered. Return to the lander to lift off.');
    }
    if (G.rover.outcome && (G.rover.settleTimer > 1.2 || input.wasPressed('enter', ' '))) {
      finishRover();
    }
  } else if (G.state === 'fragment') {
    G.fragmentReveal.t += dt;
    if (input.wasPressed('enter', ' ')) leaveFragment();
  }
}

function handleClicks() {
  if (G.showLogbook) {
    if (input.clickedButton('close-logbook')) G.showLogbook = false;
    return;
  }
  if (G.state === 'title') {
    if (input.clickedButton('launch')) beginSurvey();
    if (input.clickedButton('logbook')) G.showLogbook = true;
  } else if (G.state === 'map') {
    for (const p of G.system.planets) {
      if (input.clickedButton(`planet-${p.index}`) || input.clickedAt(p.x, p.y, p.radius + 14)) {
        if (G.selected === p.index && !p.landed) setCourse();
        else selectPlanet(p.index);
      }
    }
    if (input.clickedButton('course')) setCourse();
  } else if (G.state === 'fragment') {
    if (input.clickedButton('continue')) leaveFragment();
  } else if (G.state === 'end') {
    if (input.clickedButton('again')) {
      G.seed = Math.floor(Math.random() * 900000) + 1000;
      beginSurvey();
    }
    if (input.clickedButton('title')) {
      G.state = 'title';
      G.system = generateSystem(G.seed);
    }
  }
}

function render() {
  const t = G.time;
  if (G.state === 'title') drawTitle(ctx, G, input, t);
  else if (G.state === 'map' || G.state === 'travel') drawMap(ctx, G, input, t);
  else if (G.state === 'landing') drawLanding(ctx, G, input, t);
  else if (G.state === 'rover') drawRover(ctx, G, input, t);
  else if (G.state === 'fragment') drawFragment(ctx, G, input, t);
  else if (G.state === 'end') drawEnd(ctx, G, input, t);
  if (G.showLogbook) drawLogbookOverlay(ctx, G, input);
  if (G.paused) drawPaused(ctx);
}

G.system = generateSystem(G.seed);
log('Last transmission received: five fragments, one dead fleet, no survivors to ask.', 'fragment');
log('Convoy manifest: five worlds charted, five fragments scattered, one signal repeating every eleven seconds.', 'info');
log('Standing order for the last cartographer: finish the chart. Transmit the true map home.', 'info');
if (shotMode) applyShot(G, shotMode, { beginSurvey, setCourse, arrive, finishLanding, finishRover, leaveFragment, log });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  handleClicks();
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small test surface: playtests and screenshot drivers read the survey
// state and drive the same actions a player can. Nothing here changes
// the game for a human at the keyboard.
window.DEAD_SIGNAL = {
  G,
  beginSurvey,
  selectPlanet,
  setCourse,
  leaveFragment,
  state: () => ({
    state: G.state,
    fuel: Math.round(G.fuel),
    hull: Math.round(G.hull),
    fragments: G.fragments.size,
    score: G.score,
    triangulation: G.triangulationTotal,
    landing: G.landing
      ? {
          x: G.landing.ship.x,
          y: G.landing.ship.y,
          vx: G.landing.ship.vx,
          vy: G.landing.ship.vy,
          padCx: G.landing.terrain.padCx,
          outcome: G.landing.outcome ? G.landing.outcome.kind : null,
        }
      : null,
    rover: G.rover
      ? {
          x: G.rover.rover.x,
          vx: G.rover.rover.vx,
          beaconX: G.rover.beaconX,
          landerX: G.rover.landerX,
          signal: Math.round(G.rover.signal),
          battery: Math.round(G.rover.battery),
          recovered: G.rover.recovered,
          outcome: G.rover.outcome,
        }
      : null,
  }),
};
