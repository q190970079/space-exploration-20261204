// DEAD SIGNAL — game orchestration.
// States: title -> map -> travel -> landing -> fragment -> map ... -> end.
// The survey: chart five worlds, land on each, recover five fragments,
// and assemble what killed the Meridian Convoy before fuel or hull runs out.

import { SCORE, SHIP, STORY, WIN_TEXT } from './config.js';
import { generateSystem, travelCost } from './world.js';
import { startLanding, stepLanding } from './landing.js';
import { Input } from './input.js';
import * as sfx from './audio.js';
import {
  drawEnd, drawFragment, drawLanding, drawLogbookOverlay, drawMap,
  drawPaused, drawTitle,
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
  fragments: new Map(), // planet index -> story beat
  log: [],
  clock: 0,
  selected: 0,
  shipPos: { x: 0, y: 0 },
  travel: null,
  landing: null,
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
  G.fragments = new Map();
  G.log = [];
  G.clock = 0;
  G.selected = 0;
  G.travel = null;
  G.landing = null;
  G.fragmentReveal = null;
  G.end = null;
  G.paused = false;
  G.shipPos = { x: G.system.star.x - 150, y: G.system.star.y + 128 };
  G.surveys += 1;
  log('Survey opened. Five worlds, five signal fragments. The reach is quiet.', 'info');
  log('First signal lock: every world in this system repeats the call.', 'info');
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
  p.landed = true;
  p.visited = true;
  G.fragments.set(p.index, p.beat);
  const precisionScore = Math.round((o.precision / 100) * SCORE.precisionMax);
  const gained = SCORE.fragment + precisionScore;
  G.score += gained;
  G.precisionTotal += precisionScore;
  const refuel = o.kind === 'pad' ? SHIP.padRefuel : SHIP.roughRefuel;
  G.fuel = Math.min(100, G.fuel + refuel);
  G.logbookAll.set(p.beat, { planet: p.name, seed: G.seed });
  storeSave();
  log(
    o.kind === 'pad'
      ? `Clean landing on ${p.name}, precision ${o.precision}%. Surface ice tops the tank +${refuel}.`
      : `Rough landing on ${p.name}. Hull -${o.hullLoss}. Salvaged +${refuel} fuel.`,
    o.kind === 'pad' ? 'good' : 'warn',
  );
  log(`Signal fragment recovered: ${STORY[p.beat].title}. ${G.fragments.size} of 5 assembled.`, 'fragment');
  G.fragmentReveal = { planet: p, beat: p.beat, kind: o.kind, precision: o.precision, gained, t: 0 };
  G.state = 'fragment';
  sfx.fragmentChime();
  announce(`Fragment recovered on ${p.name}: ${STORY[p.beat].title}.`);
  if (G.hull <= 0) {
    endSurvey(false, `The hull gave out on ${p.name} moments after touchdown. The fragment was recovered first — the logbook keeps it.`);
  }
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
    fuel: Math.round(G.fuel) * SCORE.fuelEach,
    hull: Math.round(G.hull) * SCORE.hullEach,
  };
  const total = parts.fragments + parts.precision + parts.fuel + parts.hull;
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
  else if (G.state === 'fragment') drawFragment(ctx, G, input, t);
  else if (G.state === 'end') drawEnd(ctx, G, input, t);
  if (G.showLogbook) drawLogbookOverlay(ctx, G, input);
  if (G.paused) drawPaused(ctx);
}

G.system = generateSystem(G.seed);
log('Last transmission received: five fragments, one dead fleet, no survivors to ask.', 'fragment');
log('Convoy manifest: five worlds charted, five fragments scattered, one signal repeating every eleven seconds.', 'info');
log('Standing order for the last cartographer: finish the chart. Transmit the true map home.', 'info');
if (shotMode) applyShot(G, shotMode, { beginSurvey, setCourse, arrive, finishLanding, leaveFragment, log });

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
  }),
};
