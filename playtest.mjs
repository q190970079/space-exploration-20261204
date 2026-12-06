// DEAD SIGNAL playtest: drives the real game in headless Chromium over
// CDP and checks the full loop a player takes — title, launch, chart,
// course, descent (flown by a simple autopilot on the real keys), rover
// triangulation (driven on the real keys: signal rises, beacon dug out,
// return to the lander), fragment, logbook, restart — plus the crash
// path, console errors, and that nothing loads over the network.
// Usage: node playtest.mjs   (exit 0 = every check passed)

import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux/chrome`;
const CDP_PORT = 9231;
const GAME_PORT = 8097;
const BASE = `http://127.0.0.1:${GAME_PORT}`;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

async function httpJson(path) {
  const r = await fetch(`http://127.0.0.1:${CDP_PORT}${path}`);
  return r.json();
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id && this.pending.has(data.id)) {
        const { resolve, reject } = this.pending.get(data.id);
        this.pending.delete(data.id);
        if (data.error) reject(new Error(JSON.stringify(data.error)));
        else resolve(data.result);
      } else if (data.method) {
        this.events.push(data);
      }
    };
  }

  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${JSON.stringify(r.exceptionDetails).slice(0, 300)}`);
    return r.result.value;
  }

  async key(key, code, type = 'keyDown') {
    await this.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: code === 'Space' ? 32 : 0 });
  }

  async tap(key, code) {
    await this.key(key, code, 'keyDown');
    await sleep(60);
    await this.key(key, code, 'keyUp');
  }
}

async function waitFor(cdp, expr, timeoutMs, label) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (await cdp.eval(expr)) return true;
    await sleep(120);
  }
  console.log(`  (timeout waiting for ${label})`);
  return false;
}

async function flyLanding(cdp, { crash = false } = {}) {
  const held = new Set();
  const setKey = async (key, code, down) => {
    if (down && !held.has(code)) {
      held.add(code);
      await cdp.key(key, code, 'keyDown');
    } else if (!down && held.has(code)) {
      held.delete(code);
      await cdp.key(key, code, 'keyUp');
    }
  };
  const start = Date.now();
  while (Date.now() - start < 45000) {
    const s = await cdp.eval('window.DEAD_SIGNAL.state()');
    if (s.state !== 'landing') break;
    if (s.landing && s.landing.outcome) break;
    if (!crash && s.landing) {
      const L = s.landing;
      const groundY = await cdp.eval('window.DEAD_SIGNAL.G.landing.terrain.padY');
      const alt = groundY - (L.y + 14);
      const wantVx = Math.max(-13, Math.min(13, (L.padCx - L.x) * 0.45));
      const wantVy = Math.max(7, Math.min(23, alt * 0.32));
      await setKey('w', 'KeyW', L.vy > wantVy);
      await setKey('a', 'KeyA', L.vx > wantVx + 3);
      await setKey('d', 'KeyD', L.vx < wantVx - 3);
    }
    await sleep(90);
  }
  for (const code of [...held]) {
    await cdp.key(code === 'KeyW' ? 'w' : code === 'KeyA' ? 'a' : 'd', code, 'keyUp');
  }
}

// Drive the rover on the real A/D keys: out to the beacon (watching the
// signal climb), then back to the lander. Returns the signal trace so the
// caller can assert the triangulation actually got hotter.
async function driveRover(cdp) {
  const held = new Set();
  const setKey = async (key, code, down) => {
    if (down && !held.has(code)) {
      held.add(code);
      await cdp.key(key, code, 'keyDown');
    } else if (!down && held.has(code)) {
      held.delete(code);
      await cdp.key(key, code, 'keyUp');
    }
  };
  let firstSignal = null;
  let maxSignal = 0;
  const start = Date.now();
  while (Date.now() - start < 60000) {
    const s = await cdp.eval('window.DEAD_SIGNAL.state()');
    if (s.state !== 'rover' || !s.rover) break;
    if (s.rover.outcome) break;
    if (firstSignal === null) firstSignal = s.rover.signal;
    maxSignal = Math.max(maxSignal, s.rover.signal);
    const target = s.rover.recovered ? s.rover.landerX : s.rover.beaconX;
    const dx = target - s.rover.x;
    // Brake near the target so the rover settles inside the dock radius.
    const want = Math.abs(dx) < 14 ? 0 : dx > 0 ? 1 : -1;
    const braking = Math.abs(dx) < 60 && Math.abs(s.rover.vx) > 70;
    await setKey('a', 'KeyA', want < 0 || (braking && s.rover.vx > 0));
    await setKey('d', 'KeyD', want > 0 || (braking && s.rover.vx < 0));
    await sleep(90);
  }
  for (const code of [...held]) {
    await cdp.key(code === 'KeyA' ? 'a' : 'd', code, 'keyUp');
  }
  return { firstSignal, maxSignal };
}

async function main() {
  spawn(process.execPath, ['serve.ts', '--port', String(GAME_PORT)], { stdio: 'ignore', detached: true }).unref();
  await sleep(1200);
  const chrome = spawn(CHROME, [
    '--headless=new', '--no-sandbox', '--disable-gpu',
    `--remote-debugging-port=${CDP_PORT}`, '--window-size=1280,800', 'about:blank',
  ], { stdio: 'ignore' });
  try {
    let targets = null;
    for (let i = 0; i < 40 && !targets; i += 1) {
      try { targets = await httpJson('/json/list'); } catch { await sleep(250); }
    }
    if (!targets) throw new Error('devtools did not come up');
    const page = targets.find((t) => t.type === 'page');
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    await cdp.send('Page.navigate', { url: `${BASE}/?seed=20261204` });
    check('title loads', await waitFor(cdp, 'window.DEAD_SIGNAL && window.DEAD_SIGNAL.state().state === "title"', 8000, 'title'));

    await cdp.tap('Enter', 'Enter');
    check('launch reaches chart', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "map"', 4000, 'map'));

    await cdp.tap('Enter', 'Enter');
    check('course starts travel', await waitFor(cdp, '["travel","landing"].includes(window.DEAD_SIGNAL.state().state)', 4000, 'travel'));
    check('travel arrives at descent', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "landing"', 6000, 'landing'));

    await flyLanding(cdp);
    check('autopilot lands', await waitFor(cdp, 'window.DEAD_SIGNAL.state().landing && window.DEAD_SIGNAL.state().landing.outcome !== null', 8000, 'touchdown'));
    const outcome = await cdp.eval('window.DEAD_SIGNAL.state().landing.outcome');
    check('touchdown is a landing, not a crash', outcome === 'pad' || outcome === 'rough', `outcome=${outcome}`);

    await cdp.tap('Enter', 'Enter');
    check('rover deploys after touchdown', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "rover"', 5000, 'rover'));
    const roverStart = await cdp.eval('window.DEAD_SIGNAL.state().rover');
    check('rover starts with a full battery', roverStart && roverStart.battery >= 95, `battery=${roverStart?.battery}`);
    check('beacon is a real drive away', roverStart && Math.abs(roverStart.beaconX - roverStart.landerX) >= 200, `beacon=${roverStart?.beaconX} lander=${roverStart?.landerX}`);

    const trace = await driveRover(cdp);
    check('signal rises toward the beacon', trace.maxSignal >= trace.firstSignal + 25, `first=${trace.firstSignal} max=${trace.maxSignal}`);
    check('rover banks the fragment at the lander', await waitFor(cdp, 'window.DEAD_SIGNAL.state().rover && window.DEAD_SIGNAL.state().rover.outcome === "banked"', 8000, 'banked'));
    const roverEnd = await cdp.eval('window.DEAD_SIGNAL.state().rover');
    check('beacon was recovered', roverEnd && roverEnd.recovered === true);
    check('battery survives the round trip', roverEnd && roverEnd.battery > 0, `battery=${roverEnd?.battery}`);

    await cdp.tap('Enter', 'Enter');
    check('fragment reveal shows', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "fragment"', 5000, 'fragment'));
    const frags = await cdp.eval('window.DEAD_SIGNAL.state().fragments');
    check('one fragment banked', frags === 1, `fragments=${frags}`);
    const tri = await cdp.eval('window.DEAD_SIGNAL.state().triangulation');
    check('triangulation bonus earned', tri > 0 && tri <= 300, `triangulation=${tri}`);

    await cdp.tap('Enter', 'Enter');
    check('return to chart', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "map"', 4000, 'map again'));

    await cdp.tap('l', 'KeyL');
    await sleep(300);
    const logbookOpen = await cdp.eval('window.DEAD_SIGNAL.G.showLogbook');
    check('logbook opens', logbookOpen === true);
    await cdp.tap('Escape', 'Escape');
    await sleep(200);

    // Second world: fly it in hot on purpose and confirm the crash path.
    await cdp.tap('Enter', 'Enter');
    await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "landing"', 8000, 'second landing');
    await flyLanding(cdp, { crash: true });
    await waitFor(cdp, 'window.DEAD_SIGNAL.state().landing && window.DEAD_SIGNAL.state().landing.outcome === "crash"', 10000, 'crash');
    await cdp.tap('Enter', 'Enter');
    check('crash ends the survey', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "end"', 6000, 'end'));
    const endState = await cdp.eval('window.DEAD_SIGNAL.state()');
    check('fragments survive the crash', endState.fragments === 1, `fragments=${endState.fragments}`);

    await cdp.tap('r', 'KeyR');
    check('restart opens a new survey', await waitFor(cdp, 'window.DEAD_SIGNAL.state().state === "map"', 5000, 'restart map'));

    const errors = cdp.events.filter((e) =>
      (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
      e.method === 'Runtime.exceptionThrown' ||
      (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
    check('no console errors', errors.length === 0, errors.length ? JSON.stringify(errors[0]).slice(0, 200) : '');

    const requests = cdp.events.filter((e) => e.method === 'Network.requestWillBeSent').map((e) => e.params.request.url);
    const external = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:'));
    check('no network requests leave the game', external.length === 0, external.join(', '));
    check('game files loaded from game/', requests.length >= 8, `${requests.length} requests`);

    ws.close();
  } finally {
    chrome.kill();
  }
  console.log(failures === 0 ? '\nPLAYTEST: ALL CHECKS PASSED' : `\nPLAYTEST: ${failures} FAILURE(S)`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('playtest crashed:', err);
  process.exit(1);
});
