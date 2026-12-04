// DEAD SIGNAL screenshot driver: renders each ?shot= state in headless
// Chromium at exactly 1280x720 and writes JPEGs into screenshots/,
// stepping quality down until each file fits the 256 KiB gate cap.
// Usage: node shoot.mjs

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';

const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1255/chrome-linux/chrome`;
const CDP_PORT = 9232;
const GAME_PORT = 8098;
const BASE = `http://127.0.0.1:${GAME_PORT}`;
const MAX_BYTES = 262144;
const shots = JSON.parse(readFileSync('shots.json', 'utf8'));

async function httpJson(path) {
  const r = await fetch(`http://127.0.0.1:${CDP_PORT}${path}`);
  return r.json();
}

function jpegSize(buf) {
  let i = 2;
  while (i < buf.length - 9) {
    if (buf[i] !== 0xff) break;
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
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
    let id = 0;
    const pending = new Map();
    ws.onmessage = (msg) => {
      const data = JSON.parse(msg.data);
      if (data.id && pending.has(data.id)) {
        pending.get(data.id)(data.result);
        pending.delete(data.id);
      }
    };
    const send = (method, params = {}) => new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });

    for (const shot of shots) {
      await send('Page.navigate', { url: `${BASE}/${shot.query}` });
      await sleep(1600);
      let buf = null;
      for (const quality of [88, 78, 66, 54]) {
        const r = await send('Page.captureScreenshot', { format: 'jpeg', quality, captureBeyondViewport: false });
        buf = Buffer.from(r.data, 'base64');
        if (buf.length <= MAX_BYTES) break;
      }
      const path = `screenshots/${shot.name}`;
      writeFileSync(path, buf);
      const dims = jpegSize(buf);
      const bytes = statSync(path).size;
      const ok = bytes <= MAX_BYTES && dims && Math.max(dims.w, dims.h) <= 1280 && Math.min(dims.w, dims.h) >= 480;
      console.log(`${ok ? 'OK  ' : 'BAD '} ${shot.name}  ${dims ? `${dims.w}x${dims.h}` : 'dims?'}  ${bytes} bytes`);
      if (!ok) process.exitCode = 1;
    }
    ws.close();
  } finally {
    chrome.kill();
  }
}

main().catch((err) => {
  console.error('shoot crashed:', err);
  process.exit(1);
});
