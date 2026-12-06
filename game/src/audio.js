// Tiny WebAudio synth: no audio files, every sound is an oscillator.
// The context starts on the first user gesture, as browsers require.

let ctx = null;
let muted = false;
let thrustNodes = null;

export function setMuted(value) {
  muted = value;
  if (muted) stopThrust();
}

export function isMuted() {
  return muted;
}

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.08, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function blip() {
  tone(880, 0.07, 'square', 0.03);
}

export function select() {
  tone(620, 0.06, 'sine', 0.05);
  tone(930, 0.08, 'sine', 0.04, null, 0.05);
}

export function launch() {
  tone(180, 0.5, 'sawtooth', 0.05, 520);
}

export function fragmentChime() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.22, 'sine', 0.06, null, i * 0.09));
}

// Rover triangulation sounds: a deploy clunk, a beacon ping whose pitch
// climbs with signal strength, and the dig-out chirp over the beacon.
export function roverDeploy() {
  tone(140, 0.16, 'square', 0.05, 90);
  tone(520, 0.1, 'sine', 0.045, null, 0.12);
}

export function roverPing(strength) {
  const s = Math.max(0, Math.min(100, strength));
  tone(640 + s * 5.2, 0.09, 'sine', 0.028 + s * 0.00035);
}

export function beaconFound() {
  [784, 1046, 1318].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, null, i * 0.08));
}

export function alarm() {
  tone(440, 0.12, 'square', 0.045);
  tone(440, 0.12, 'square', 0.045, null, 0.16);
}

export function thud(hard) {
  tone(hard ? 70 : 110, hard ? 0.4 : 0.2, 'sine', 0.16, 38);
  if (hard) tone(240, 0.25, 'sawtooth', 0.05, 60);
}

export function winFanfare() {
  [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, null, i * 0.11));
}

export function startThrust() {
  if (muted || thrustNodes) return;
  const ac = ensure();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = 55;
  g.gain.value = 0.035;
  osc.connect(g).connect(ac.destination);
  osc.start();
  thrustNodes = { osc, g };
}

export function stopThrust() {
  if (!thrustNodes) return;
  try {
    thrustNodes.g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08);
    thrustNodes.osc.stop(ctx.currentTime + 0.1);
  } catch {
    // Already stopped; nothing to clean up.
  }
  thrustNodes = null;
}
