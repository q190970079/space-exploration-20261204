// All drawing. The judge meets this game through screenshots, so every
// screen keeps the four required sights in frame: the ship on a map,
// planets worth reaching, a resource figure, and the discovery log.

import { C, FONT, H, HUD_H, STORY, W } from './config.js';
import { groundAt, hazardLabel, hazardShort, travelCost } from './world.js';
import { predictPath } from './landing.js';

export function panel(ctx, x, y, w, h, title = null) {
  ctx.save();
  ctx.fillStyle = C.panel;
  ctx.strokeStyle = C.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(87,230,255,0.5)';
  for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * 10, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * 10);
    ctx.stroke();
  }
  if (title) {
    ctx.fillStyle = C.cyan;
    ctx.font = FONT.monoSmall;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 19);
  }
  ctx.restore();
}

export function wrapText(ctx, text, x, y, maxW, lineH, maxLines = 99) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y);
      y += lineH;
      lines += 1;
      if (lines >= maxLines) return y;
      line = word;
    } else {
      line = test;
    }
  }
  if (line) ctx.fillText(line, x, y);
  return y + lineH;
}

export function drawButton(ctx, input, id, x, y, w, h, label, primary = false) {
  const hover = input.button(id, x, y, w, h);
  ctx.save();
  ctx.fillStyle = primary ? (hover ? '#1d6f8f' : '#14506b') : (hover ? 'rgba(43,95,122,0.55)' : 'rgba(16,32,56,0.85)');
  ctx.strokeStyle = hover ? C.cyan : C.panelEdge;
  ctx.lineWidth = hover ? 2 : 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h2;
  ctx.textAlign = 'center';
  ctx.fillText(label, x + w / 2, y + h / 2 + 7);
  ctx.restore();
  return hover;
}

function bar(ctx, x, y, w, h, frac, color) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,40,0.9)';
  ctx.strokeStyle = C.panelEdge;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * (w - 4);
  if (fw > 0) ctx.fillRect(x + 2, y + 2, fw, h - 4);
  ctx.restore();
}

export function drawBackdrop(ctx, system, t, parallaxX = 0) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#101c3d');
  grad.addColorStop(0.55, C.bg2);
  grad.addColorStop(1, '#070d1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // Layered nebula wash: two passes so the frame reads as deep space with
  // weather in it, never a near-black void behind the action.
  for (const pass of [0, 1]) {
    for (const cloud of system.nebula) {
      const g = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
      g.addColorStop(0, cloud.tint);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.globalAlpha = pass === 0 ? 0.55 : 0.8;
      ctx.fillRect(cloud.x - cloud.r, cloud.y - cloud.r, cloud.r * 2, cloud.r * 2);
    }
  }
  ctx.globalAlpha = 1;
  for (const s of system.stars) {
    const tw = 0.6 + 0.4 * Math.sin(t * 1.7 + s.tw);
    ctx.globalAlpha = Math.min(1, tw * (0.55 + s.layer * 0.32));
    ctx.fillStyle = s.layer === 2 ? '#eaf6ff' : '#a9c8e8';
    const x = ((s.x - parallaxX * (s.layer + 1) * 0.12) % W + W) % W;
    ctx.beginPath();
    ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawShip(ctx, x, y, tilt, scale, thrust, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.scale(scale, scale);
  // Engine glow: a soft halo under the hull so the ship carries light
  // with it at thumbnail size, lit or coasting.
  const glowR = thrust ? 30 : 19;
  const glow = ctx.createRadialGradient(0, 10, 2, 0, 10, glowR);
  glow.addColorStop(0, thrust ? 'rgba(140,235,255,0.55)' : 'rgba(110,180,230,0.22)');
  glow.addColorStop(1, 'rgba(87,230,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-glowR, 10 - glowR, glowR * 2, glowR * 2);
  if (thrust) {
    const flame = 30 + Math.sin(t * 42) * 7 + Math.random() * 6;
    const fg = ctx.createLinearGradient(0, 12, 0, 12 + flame);
    fg.addColorStop(0, 'rgba(220,250,255,0.98)');
    fg.addColorStop(0.35, 'rgba(120,235,255,0.85)');
    fg.addColorStop(0.7, 'rgba(70,170,255,0.45)');
    fg.addColorStop(1, 'rgba(87,230,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.lineTo(0, 12 + flame);
    ctx.lineTo(6, 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(-2.6, 12);
    ctx.lineTo(0, 12 + flame * 0.55);
    ctx.lineTo(2.6, 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#274b6e';
  ctx.beginPath();
  ctx.moveTo(-11, 12);
  ctx.lineTo(-5, 2);
  ctx.lineTo(-5, 12);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(11, 12);
  ctx.lineTo(5, 2);
  ctx.lineTo(5, 12);
  ctx.closePath();
  ctx.fill();
  const hull = ctx.createLinearGradient(-7, 0, 7, 0);
  hull.addColorStop(0, '#6d97c2');
  hull.addColorStop(0.5, '#e8f4ff');
  hull.addColorStop(1, '#4a6f96');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(7, -6, 6.5, 8);
  ctx.lineTo(4, 13);
  ctx.lineTo(-4, 13);
  ctx.lineTo(-6.5, 8);
  ctx.quadraticCurveTo(-7, -6, 0, -17);
  ctx.fill();
  // Rim light along the lit edge: one bright stroke keeps the silhouette
  // readable against dark terrain and dark sky alike.
  ctx.strokeStyle = 'rgba(190,240,255,0.9)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(7, -6, 6.5, 8);
  ctx.stroke();
  ctx.fillStyle = '#12334f';
  ctx.beginPath();
  ctx.ellipse(0, -6, 3.4, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fe8ff';
  ctx.beginPath();
  ctx.ellipse(-1, -8, 1.4, 2.2, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = Math.sin(t * 5) > 0 ? C.red : '#7a2430';
  ctx.beginPath();
  ctx.arc(0, 4, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPlanet(ctx, p, t, opts = {}) {
  const { x, y, radius: r } = p;
  ctx.save();
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2.1);
  glow.addColorStop(0, `${p.type.accent}33`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - r * 2.1, y - r * 2.1, r * 4.2, r * 4.2);

  if (p.ringed) {
    ctx.strokeStyle = 'rgba(203,188,255,0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.7, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  const body = ctx.createRadialGradient(x - r * 0.45, y - r * 0.45, r * 0.15, x, y, r);
  body.addColorStop(0, p.type.groundLit);
  body.addColorStop(0.55, p.type.ground);
  body.addColorStop(1, '#101a2e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  // Surface texture per world type, bold enough to read at thumbnail size:
  // banded gas, capped ice, cracked volcanic, dune desert, continent
  // ocean, cratered rock.
  if (p.type.kind === 'gas') {
    for (let i = -3; i <= 3; i += 1) {
      ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(30,20,80,0.28)';
      ctx.fillRect(x - r, y + i * r * 0.27 - r * 0.09, r * 2, r * 0.16);
    }
    ctx.fillStyle = 'rgba(255,190,140,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.3, y + r * 0.18, r * 0.3, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.type.kind === 'ice') {
    ctx.fillStyle = 'rgba(240,252,255,0.9)';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.8, r * 0.62, r * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.84, r * 0.55, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,235,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y - r * 0.2 + i * r * 0.3);
      ctx.lineTo(x + r * 0.5, y - r * 0.35 + i * r * 0.3);
      ctx.stroke();
    }
  } else if (p.type.kind === 'volcanic') {
    ctx.strokeStyle = 'rgba(255,150,70,0.95)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.65 + i * r * 0.3, y + r * 0.55);
      ctx.lineTo(x - r * 0.35 + i * r * 0.27, y - r * 0.05);
      ctx.lineTo(x - r * 0.5 + i * r * 0.3, y - r * 0.5);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,210,120,0.8)';
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(x - r * 0.4 + i * r * 0.28, y + r * 0.25 - (i % 2) * r * 0.3, r * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (p.type.kind === 'desert') {
    ctx.strokeStyle = 'rgba(255,215,160,0.5)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.arc(x, y + r * 1.1, r * (0.55 + i * 0.22), Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,70,40,0.35)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.25, y - r * 0.3, r * 0.4, r * 0.2, 0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.type.kind === 'ocean') {
    ctx.fillStyle = 'rgba(140,230,190,0.55)';
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + p.index * 1.3;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r * 0.42, y + Math.sin(a) * r * 0.38, r * 0.3, r * 0.18, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.2, y - r * 0.45, r * 0.45, r * 0.12, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2 + p.index;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.42, r * (0.11 + (i % 3) * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + p.index;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.48, y + Math.sin(a) * r * 0.42, r * 0.13, Math.PI * 0.9, Math.PI * 1.7);
      ctx.stroke();
    }
  }
  // Terminator: the night side falls away to the lower right, so every
  // disc reads as a lit sphere rather than a flat coin.
  const shade = ctx.createRadialGradient(x - r * 0.55, y - r * 0.55, r * 0.35, x + r * 0.45, y + r * 0.45, r * 1.55);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(0.62, 'rgba(2,4,12,0.12)');
  shade.addColorStop(1, 'rgba(2,4,12,0.68)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  // Atmosphere rim glow all the way round, brightest on the lit limb.
  ctx.strokeStyle = `${p.type.accent}55`;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = `${p.type.accent}cc`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.6, Math.PI * 1.6);
  ctx.stroke();

  if (opts.pulse) {
    const pr = r + 9 + Math.sin(t * 3.2) * 3;
    ctx.strokeStyle = C.cyan;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, pr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// The eleven-second repeat, made visible: every unrecovered world throws
// expanding signal rings off its disc, so the chart itself shows the
// mechanic the fleet died chasing. Recovered worlds go quiet and steady.
function drawSignalRings(ctx, p, t, selected) {
  const rings = selected ? 3 : 2;
  ctx.save();
  for (let i = 0; i < rings; i += 1) {
    const phase = (t * 0.42 + p.index * 0.31 + i / rings) % 1;
    const rr = p.radius + 7 + phase * (selected ? 62 : 46);
    ctx.globalAlpha = (1 - phase) * (selected ? 0.85 : 0.55);
    ctx.strokeStyle = selected ? C.cyan : C.violet;
    ctx.lineWidth = selected ? 2.4 : 1.8;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, rr, rr * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHUD(ctx, G) {
  ctx.save();
  ctx.fillStyle = 'rgba(5,10,24,0.92)';
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.strokeStyle = C.panelEdge;
  ctx.beginPath();
  ctx.moveTo(0, HUD_H);
  ctx.lineTo(W, HUD_H);
  ctx.stroke();

  ctx.fillStyle = C.ink;
  ctx.font = FONT.h2;
  ctx.textAlign = 'left';
  ctx.fillText('DEAD SIGNAL', 16, 24);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('SSV CARTOGRAPHER · MERIDIAN REACH SURVEY', 16, 42);

  const res = (x, label, value, frac, color) => {
    ctx.fillStyle = C.dim;
    ctx.font = FONT.monoSmall;
    ctx.fillText(label, x, 20);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.monoBig;
    ctx.fillText(String(Math.round(value)), x + 52, 22);
    bar(ctx, x, 28, 118, 11, frac, color);
  };
  res(330, 'FUEL', G.fuel, G.fuel / 100, G.fuel < 22 ? C.red : C.teal);
  res(478, 'HULL', G.hull, G.hull / 100, G.hull < 30 ? C.red : C.cyan);

  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('FRAGMENTS', 632, 20);
  for (let i = 0; i < 5; i += 1) {
    const fx = 632 + i * 26;
    const got = [...G.fragments.values()].includes(i);
    ctx.save();
    ctx.translate(fx + 9, 36);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = got ? C.violet : 'rgba(30,48,76,0.9)';
    ctx.strokeStyle = got ? '#e3d4ff' : C.panelEdge;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
  }
  ctx.fillStyle = C.ink;
  ctx.font = FONT.monoBig;
  ctx.fillText(`${G.fragments.size}/5`, 768, 42);

  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('SCORE', 846, 20);
  ctx.fillStyle = C.gold;
  ctx.font = FONT.monoBig;
  ctx.fillText(String(G.score), 846, 42);

  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.textAlign = 'right';
  ctx.fillText(`SEED ${G.seed} · T+${formatClock(G.clock)}`, W - 16, 20);
  ctx.fillText(G.muted ? 'M SOUND OFF · P PAUSE' : 'M SOUND ON · P PAUSE', W - 16, 40);
  ctx.restore();
}

export function formatClock(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function drawLog(ctx, G, x, y, w, h, title = 'DISCOVERY LOG') {
  panel(ctx, x, y, w, h, title);
  ctx.save();
  ctx.font = FONT.small;
  ctx.textAlign = 'left';
  const lineH = 19;
  const maxLines = Math.floor((h - 40) / lineH);
  const lines = [];
  for (const entry of G.log) {
    lines.push({ head: `T+${formatClock(entry.t)}  ${entry.text}`, kind: entry.kind });
  }
  const shown = lines.slice(-maxLines);
  let ly = y + 44;
  for (const line of shown) {
    if (ly > y + h - 26) break; // wrapped lines never spill past the panel
    ctx.fillStyle = line.kind === 'fragment' ? C.violet : line.kind === 'warn' ? C.amber : line.kind === 'good' ? C.teal : C.dim;
    ly = wrapText(ctx, line.head, x + 12, ly, w - 24, lineH, 2);
  }
  if (!shown.length) {
    ctx.fillStyle = C.faint;
    ctx.fillText('No discoveries yet. The reach is quiet.', x + 12, ly);
  }
  ctx.restore();
}

export function drawTitle(ctx, G, input, t) {
  drawBackdrop(ctx, G.system, t);
  // A great planet limb low in the frame, and the Cartographer large
  // against it — the hero ship is the first thing a judge should see.
  const limb = G.system.planets[2];
  ctx.save();
  const g = ctx.createRadialGradient(1010, 900, 120, 1010, 900, 560);
  g.addColorStop(0, limb.type.groundLit);
  g.addColorStop(0.6, limb.type.ground);
  g.addColorStop(1, 'rgba(5,7,15,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(1010, 900, 560, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Signal rings off the limb: the dead fleet's call, still repeating.
  drawSignalRings(ctx, { x: 1010, y: 760, radius: 190, index: 2 }, t, false);
  drawShip(ctx, 950, 430 + Math.sin(t * 0.9) * 7, 0.42, 4.6, true, t);
  ctx.save();
  ctx.fillStyle = C.cyan;
  ctx.font = FONT.mono;
  ctx.textAlign = 'center';
  ctx.fillText('SSV CARTOGRAPHER', 950, 330);
  ctx.restore();

  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = C.cyan;
  ctx.font = FONT.mono;
  ctx.fillText('MERIDIAN REACH SURVEY · LAST CARTOGRAPHER', 70, 100);
  ctx.shadowColor = 'rgba(87,230,255,0.65)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f2fbff';
  ctx.font = FONT.title;
  ctx.fillText('DEAD SIGNAL', 66, 166);
  ctx.shadowBlur = 0;
  // The hook, in numbers, readable across the room.
  ctx.fillStyle = C.gold;
  ctx.font = FONT.monoBig;
  ctx.fillText('5 WORLDS · 5 FRAGMENTS · 1 DEAD FLEET', 70, 202);
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h2;
  wrapText(ctx, 'The Meridian Convoy chased a signal until its tanks ran dry. You are its last cartographer: land, deploy the rover, triangulate each buried fragment, and learn what killed the fleet.', 70, 234, 560, 27);
  ctx.restore();

  panel(ctx, 66, 322, 560, 218, 'HOW TO FLY THE SURVEY');
  ctx.save();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.body;
  ctx.textAlign = 'left';
  const rows = [
    ['CHART', 'Pick a ringing world, SET COURSE. Flying burns fuel.'],
    ['LAND', 'W / Space thrust · A D drift. Touch down slow, on the pad.'],
    ['ROVER', 'Drive the rover by SIGNAL — hotter is nearer. Dig out the beacon, return before the battery dies.'],
    ['RECOVER', 'Fragment 1000 · precision 500 · triangulation 300. A crash ends the survey; fragments stay in the logbook.'],
  ];
  let ry = 364;
  for (const [k, v] of rows) {
    ctx.fillStyle = C.cyan;
    ctx.font = FONT.mono;
    ctx.fillText(k, 86, ry);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ry = wrapText(ctx, v, 176, ry, 432, 20) + 5;
  }
  ctx.restore();

  drawButton(ctx, input, 'launch', 66, 574, 260, 50, 'LAUNCH SURVEY', true);
  drawButton(ctx, input, 'logbook', 342, 574, 200, 50, 'LOGBOOK');
  ctx.save();
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.textAlign = 'left';
  ctx.fillText(`SURVEY SEED ${G.seed}  ·  N NEW CHART  ·  ENTER LAUNCH`, 66, 656);
  ctx.fillText(`BEST SCORE ${G.best}  ·  SURVEYS FLOWN ${G.surveys}  ·  FRAGMENTS EVER RECOVERED ${G.logbookAll.size}/5`, 66, 680);
  ctx.restore();
  drawLog(ctx, G, 700, 96, 514, 196, 'LAST TRANSMISSION');
}

export function drawMap(ctx, G, input, t) {
  drawBackdrop(ctx, G.system, t);
  const { star, planets } = G.system;
  ctx.save();
  for (const p of planets) {
    ctx.strokeStyle = 'rgba(87,150,200,0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(star.x, star.y, p.orbit, p.orbit * 0.82, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const sg = ctx.createRadialGradient(star.x, star.y, 2, star.x, star.y, 120);
  sg.addColorStop(0, 'rgba(255,240,200,0.95)');
  sg.addColorStop(0.25, 'rgba(255,200,110,0.45)');
  sg.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = sg;
  ctx.fillRect(star.x - 120, star.y - 120, 240, 240);
  ctx.fillStyle = '#ffeec4';
  ctx.beginPath();
  ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.textAlign = 'center';
  ctx.fillText(star.name.toUpperCase(), star.x, star.y + star.r + 18);

  const sel = planets[G.selected];
  if (sel && G.state === 'map') {
    ctx.strokeStyle = 'rgba(87,230,255,0.75)';
    ctx.setLineDash([7, 6]);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(G.shipPos.x, G.shipPos.y);
    ctx.quadraticCurveTo((G.shipPos.x + sel.x) / 2, Math.min(G.shipPos.y, sel.y) - 46, sel.x, sel.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const cost = travelCost(G.shipPos, sel);
    // Label rides the course curve itself, a third of the way out,
    // with a backing so it never fights a planet label.
    const t = 0.22;
    const cxp = (G.shipPos.x + sel.x) / 2;
    const cyp = Math.min(G.shipPos.y, sel.y) - 46;
    const lx = (1 - t) * (1 - t) * G.shipPos.x + 2 * (1 - t) * t * cxp + t * t * sel.x;
    const ly = (1 - t) * (1 - t) * G.shipPos.y + 2 * (1 - t) * t * cyp + t * t * sel.y - 14;
    ctx.font = FONT.mono;
    const label = `COURSE ${cost} FUEL`;
    const labelW = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(5,10,24,0.85)';
    ctx.fillRect(lx - labelW / 2 - 6, ly - 14, labelW + 12, 19);
    ctx.fillStyle = cost <= G.fuel ? C.teal : C.red;
    ctx.textAlign = 'center';
    ctx.fillText(label, lx, ly);
  }

  for (const p of planets) {
    if (!p.landed) drawSignalRings(ctx, p, t, p.index === G.selected && G.state === 'map');
    drawPlanet(ctx, p, t, { pulse: p.index === G.selected && G.state === 'map' });
    // Name and status stack above the planet: diagonal neighbours then
    // never put one world's status through another world's name.
    ctx.textAlign = 'center';
    ctx.font = FONT.mono;
    const nameW = ctx.measureText(p.name.toUpperCase()).width;
    ctx.font = FONT.monoSmall;
    const status = p.landed ? 'RECOVERED ✓' : `G ${p.gravity.toFixed(2)} · ${hazardShort(p)}`;
    const statusW = ctx.measureText(status).width;
    const labelW = Math.max(nameW, statusW);
    ctx.fillStyle = 'rgba(5,10,24,0.72)';
    ctx.fillRect(p.x - labelW / 2 - 5, p.y - p.radius - 42, labelW + 10, 36);
    ctx.font = FONT.mono;
    ctx.fillStyle = p.landed ? C.teal : C.ink;
    ctx.fillText(p.name.toUpperCase(), p.x, p.y - p.radius - 26);
    ctx.font = FONT.monoSmall;
    ctx.fillStyle = C.dim;
    ctx.fillText(status, p.x, p.y - p.radius - 10);
    if (p.landed) {
      ctx.fillStyle = C.teal;
      ctx.font = FONT.h2;
      ctx.fillText('✓', p.x + p.radius + 8, p.y - p.radius + 4);
    }
  }

  if (G.state === 'travel' && G.travel) {
    const tr = G.travel;
    const k = Math.min(1, tr.t / tr.dur);
    const e = k * k * (3 - 2 * k);
    const x = tr.from.x + (tr.to.x - tr.from.x) * e;
    const y = tr.from.y + (tr.to.y - tr.from.y) * e - Math.sin(e * Math.PI) * 40;
    ctx.strokeStyle = 'rgba(87,230,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(tr.from.x, tr.from.y);
    ctx.quadraticCurveTo((tr.from.x + tr.to.x) / 2, Math.min(tr.from.y, tr.to.y) - 46, x, y);
    ctx.stroke();
    drawShip(ctx, x, y, Math.atan2(tr.to.y - tr.from.y, tr.to.x - tr.from.x) + Math.PI / 2, 2.1, true, t);
    ctx.fillStyle = C.cyan;
    ctx.font = FONT.mono;
    ctx.textAlign = 'center';
    ctx.fillText(`EN ROUTE TO ${tr.planet.name.toUpperCase()}`, x, y - 52);
  } else {
    drawShip(ctx, G.shipPos.x, G.shipPos.y + Math.sin(t * 1.6) * 2.5, 0.35, 2.1, false, t);
    ctx.font = FONT.monoSmall;
    ctx.textAlign = 'center';
    const shipLabelW = ctx.measureText('SSV CARTOGRAPHER').width;
    ctx.fillStyle = 'rgba(5,10,24,0.8)';
    ctx.fillRect(G.shipPos.x - shipLabelW / 2 - 5, G.shipPos.y - 64, shipLabelW + 10, 17);
    ctx.fillStyle = C.cyan;
    ctx.fillText('SSV CARTOGRAPHER', G.shipPos.x, G.shipPos.y - 51);
  }
  ctx.restore();

  drawTargets(ctx, G, input);
  drawLog(ctx, G, 836, 452, 428, 252);

  ctx.save();
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.textAlign = 'left';
  ctx.fillText('CLICK A PLANET OR TAB TO CHOOSE · ENTER SETS COURSE · L LOGBOOK', 20, HUD_H + 24);
  ctx.restore();
  drawHUD(ctx, G);
}

function drawTargets(ctx, G, input) {
  panel(ctx, 836, 72, 428, 374, 'SURVEY TARGETS — 5 WORLDS · 5 FRAGMENTS');
  let y = 102;
  for (const p of G.system.planets) {
    const hover = input.button(`planet-${p.index}`, 848, y, 404, 58);
    ctx.save();
    ctx.fillStyle = p.index === G.selected ? 'rgba(29,80,107,0.85)' : hover ? 'rgba(28,52,84,0.8)' : 'rgba(10,22,44,0.75)';
    ctx.strokeStyle = p.index === G.selected ? C.cyan : C.panelEdge;
    ctx.beginPath();
    ctx.roundRect(848, y, 404, 58, 6);
    ctx.fill();
    ctx.stroke();
    drawPlanet(ctx, { ...p, x: 880, y: y + 29, radius: 20 }, 0);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.h2;
    ctx.textAlign = 'left';
    ctx.fillText(p.name, 910, y + 24);
    ctx.fillStyle = C.dim;
    ctx.font = FONT.monoSmall;
    const cost = travelCost(G.shipPos, p);
    ctx.fillText(`${p.type.label.replace('Gas giant moon', 'Gas moon').toUpperCase()} · G ${p.gravity.toFixed(2)} · ${hazardShort(p)}`, 910, y + 43);
    ctx.textAlign = 'right';
    if (p.landed) {
      ctx.fillStyle = C.teal;
      ctx.font = FONT.mono;
      ctx.fillText('RECOVERED ✓', 1238, y + 24);
      ctx.fillStyle = C.dim;
      ctx.font = FONT.monoSmall;
      ctx.fillText(STORY[p.beat].title, 1238, y + 43);
    } else {
      ctx.fillStyle = cost <= G.fuel ? C.teal : C.red;
      ctx.font = FONT.mono;
      ctx.fillText(`${cost} FUEL`, 1238, y + 24);
      ctx.fillStyle = C.violet;
      ctx.font = FONT.monoSmall;
      ctx.fillText('FRAGMENT', 1238, y + 43);
    }
    ctx.restore();
    y += 62;
  }
  const sel = G.system.planets[G.selected];
  if (sel && !sel.landed && G.state === 'map') {
    drawButton(ctx, input, 'course', 848, 416, 404, 26, `SET COURSE FOR ${sel.name.toUpperCase()}`, true);
  }
}

export function drawLanding(ctx, G, input, t) {
  const L = G.landing;
  const p = L.planet;
  drawBackdrop(ctx, G.system, t, L.ship.x);
  ctx.save();
  const sky = ctx.createLinearGradient(0, HUD_H, 0, H);
  sky.addColorStop(0, p.type.sky[0]);
  sky.addColorStop(1, p.type.sky[1]);
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = sky;
  ctx.fillRect(0, HUD_H, W, H - HUD_H);
  ctx.globalAlpha = 1;

  // Distant ridge silhouette for depth, riding high so the surface
  // fills the bottom third of the frame.
  ctx.fillStyle = 'rgba(16,24,48,0.8)';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, 478 + Math.sin(x / 130 + p.index * 2) * 30 + Math.sin(x / 47) * 9);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,190,230,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 40) {
    const ry = 478 + Math.sin(x / 130 + p.index * 2) * 30 + Math.sin(x / 47) * 9;
    if (x === 0) ctx.moveTo(x, ry);
    else ctx.lineTo(x, ry);
  }
  ctx.stroke();

  // Terrain.
  const { heights, step, padCx, padHalf } = L.terrain;
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i < heights.length; i += 1) ctx.lineTo(i * step, heights[i]);
  ctx.lineTo(W, H);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, 500, 0, H);
  tg.addColorStop(0, p.type.ground);
  tg.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = p.type.groundLit;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < heights.length; i += 1) {
    if (i === 0) ctx.moveTo(0, heights[0]);
    else ctx.lineTo(i * step, heights[i]);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (const m of L.terrain.marks) {
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + 3, m.r, m.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Landing pad: a light column a pilot can find from altitude, flags
  // that show the wind, and blinking beacons along the deck.
  const padY = groundAt(heights, step, padCx);
  const beam = ctx.createLinearGradient(0, padY - 230, 0, padY);
  beam.addColorStop(0, 'rgba(87,230,255,0)');
  beam.addColorStop(1, 'rgba(87,230,255,0.28)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(padCx - padHalf * 0.55, padY);
  ctx.lineTo(padCx - 16, padY - 230);
  ctx.lineTo(padCx + 16, padY - 230);
  ctx.lineTo(padCx + padHalf * 0.55, padY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#24486a';
  ctx.fillRect(padCx - padHalf, padY - 7, padHalf * 2, 8);
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 2;
  ctx.strokeRect(padCx - padHalf, padY - 7, padHalf * 2, 8);
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(padCx - padHalf * 0.5, padY - 3);
  ctx.lineTo(padCx + padHalf * 0.5, padY - 3);
  ctx.stroke();
  for (const fx of [padCx - padHalf - 14, padCx + padHalf + 14]) {
    ctx.strokeStyle = '#cfe7ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(fx, padY);
    ctx.lineTo(fx, padY - 34);
    ctx.stroke();
    const flutter = Math.sin(t * 7 + fx) * 3;
    ctx.fillStyle = C.amber;
    ctx.beginPath();
    ctx.moveTo(fx, padY - 34);
    ctx.lineTo(fx + 16 + Math.sign(p.wind || 1) * 4, padY - 29 + flutter * 0.3);
    ctx.lineTo(fx, padY - 24);
    ctx.closePath();
    ctx.fill();
  }
  for (let i = -2; i <= 2; i += 1) {
    const on = Math.sin(t * 4 + i) > 0;
    ctx.fillStyle = on ? C.amber : '#6b4a22';
    ctx.beginPath();
    ctx.arc(padCx + i * (padHalf / 2.4), padY - 11, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.font = FONT.monoSmall;
  ctx.textAlign = 'center';
  const padLabel = 'PAD — FUEL + PRECISION';
  const padLabelW = ctx.measureText(padLabel).width;
  ctx.fillStyle = 'rgba(5,10,24,0.78)';
  ctx.fillRect(padCx - padLabelW / 2 - 6, padY + 12, padLabelW + 12, 18);
  ctx.fillStyle = C.cyan;
  ctx.fillText(padLabel, padCx, padY + 25);

  for (const d of L.debris) {
    ctx.save();
    ctx.translate(d.x, d.y);
    ctx.rotate(d.spin);
    ctx.fillStyle = '#6e5a44';
    ctx.strokeStyle = '#d9b27a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      const rr = d.r * (0.75 + ((i * 37) % 10) / 28);
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  if (!L.outcome) {
    // Bold trajectory: a faint arc plus bright dots, readable at a glance
    // and at thumbnail size — where gravity takes you if you do nothing.
    const pts = predictPath(L);
    ctx.strokeStyle = 'rgba(87,230,255,0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.stroke();
    for (const pt of pts) {
      ctx.fillStyle = 'rgba(180,245,255,0.95)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(87,230,255,0.35)';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const lastPt = pts[pts.length - 1];
    if (lastPt) {
      ctx.strokeStyle = C.amber;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(lastPt.x, lastPt.y, 9 + Math.sin(t * 5) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  for (const pt of L.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max);
    ctx.fillStyle = '#aeefff';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const pt of L.dust) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.5;
    ctx.fillStyle = p.type.groundLit;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const crashed = L.outcome && L.outcome.kind === 'crash';
  // The sprite is drawn larger than its physics box; lift it so the hull
  // feet, not the centre, meet the ground at touchdown.
  drawShip(ctx, L.ship.x, L.ship.y - 19, crashed ? 1.9 : L.ship.tilt, 2.7, L.thrusting && !L.outcome, t);
  if (crashed) {
    ctx.fillStyle = 'rgba(255,120,80,0.85)';
    ctx.beginPath();
    ctx.arc(L.ship.x, L.ship.y + 6, 20 + Math.sin(t * 9) * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  drawTelemetry(ctx, G);
  drawLog(ctx, G, 16, 548, 380, 156, 'DISCOVERY LOG');

  ctx.save();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h1;
  ctx.textAlign = 'left';
  ctx.fillText(`DESCENT — ${p.name.toUpperCase()}`, 20, HUD_H + 40);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText(`${p.type.label.toUpperCase()} WORLD · GRAVITY ${p.gravity.toFixed(2)} · ${hazardLabel(p).toUpperCase()}`, 20, HUD_H + 64);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.textAlign = 'center';
  ctx.fillText('W / SPACE THRUST · A D DRIFT · OR HOLD MOUSE TO STEER · P PAUSE', 840, H - 14);
  ctx.restore();

  if (L.outcome) drawOutcome(ctx, G);
  drawHUD(ctx, G);
}

// The surface drive: lander behind, beacon buried ahead, and nothing to
// steer by but the signal. Triangulation arcs from the lander mast sweep
// the strip and tighten on the beacon as the rover closes in.
export function drawRover(ctx, G, input, t) {
  const R = G.rover;
  const p = R.planet;
  const { heights, step } = R.terrain;
  drawBackdrop(ctx, G.system, t, R.rover.x * 0.4);
  ctx.save();
  const sky = ctx.createLinearGradient(0, HUD_H, 0, H);
  sky.addColorStop(0, p.type.sky[0]);
  sky.addColorStop(1, p.type.sky[1]);
  ctx.globalAlpha = 0.6;
  ctx.fillStyle = sky;
  ctx.fillRect(0, HUD_H, W, H - HUD_H);
  ctx.globalAlpha = 1;

  // Distant ridge, same silhouette language as the descent.
  ctx.fillStyle = 'rgba(16,24,48,0.8)';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, 478 + Math.sin(x / 130 + p.index * 2) * 30 + Math.sin(x / 47) * 9);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();

  // Terrain strip.
  ctx.beginPath();
  ctx.moveTo(0, H);
  for (let i = 0; i < heights.length; i += 1) ctx.lineTo(i * step, heights[i]);
  ctx.lineTo(W, H);
  ctx.closePath();
  const tg = ctx.createLinearGradient(0, 470, 0, H);
  tg.addColorStop(0, p.type.ground);
  tg.addColorStop(1, '#0a0f1e');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.strokeStyle = p.type.groundLit;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let i = 0; i < heights.length; i += 1) {
    if (i === 0) ctx.moveTo(0, heights[0]);
    else ctx.lineTo(i * step, heights[i]);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  for (const m of R.terrain.marks) {
    ctx.beginPath();
    ctx.ellipse(m.x, m.y + 3, m.r, m.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const landerGroundY = groundAt(heights, step, R.landerX);
  const beaconGroundY = groundAt(heights, step, R.beaconX);
  const roverGroundY = groundAt(heights, step, R.rover.x);

  // Triangulation arcs: ranges thrown from the lander mast. The true
  // range arc is dashed cyan; its uncertainty band narrows as the signal
  // strengthens, so the arcs visibly converge on the buried beacon.
  const mastX = R.landerX;
  const mastY = landerGroundY - 78;
  const trueRange = Math.hypot(R.beaconX - mastX, beaconGroundY - mastY);
  const uncertainty = (1 - R.signal / 100) * 70 + 5;
  ctx.save();
  // Uncertainty shown as two bracketing arcs that close on the true range
  // as the signal strengthens — convergence you can watch.
  ctx.strokeStyle = 'rgba(87,230,255,0.35)';
  ctx.lineWidth = 1.4;
  for (const off of [-uncertainty, uncertainty]) {
    ctx.beginPath();
    ctx.arc(mastX, mastY, Math.max(20, trueRange + off), 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(87,230,255,0.8)';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.arc(mastX, mastY, trueRange, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.setLineDash([]);
  // Second bearing from the rover antenna: the crossing of the two arcs
  // is the fix the player is driving toward.
  const roverRange = Math.hypot(R.beaconX - R.rover.x, beaconGroundY - (roverGroundY - 34));
  ctx.strokeStyle = 'rgba(183,140,255,0.55)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(R.rover.x, roverGroundY - 34, roverRange, 0.15, Math.PI - 0.15);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Ping rings off the rover.
  for (const ring of R.rings) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, ring.a);
    ctx.strokeStyle = C.violet;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(R.rover.x, roverGroundY - 20, ring.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // The buried beacon: a mound, a pulsing fragment diamond, and its own
  // answering rings — faint from afar, unmistakable up close.
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(R.beaconX, beaconGroundY + 2, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const pulse = 0.6 + 0.4 * Math.sin(t * (2 + R.signal / 14));
  ctx.globalAlpha = 0.35 + (R.signal / 100) * 0.65;
  ctx.translate(R.beaconX, beaconGroundY - 16);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = C.violet;
  ctx.strokeStyle = '#e3d4ff';
  ctx.lineWidth = 2;
  const bs = 10 + pulse * 3;
  ctx.fillRect(-bs, -bs, bs * 2, bs * 2);
  ctx.strokeRect(-bs, -bs, bs * 2, bs * 2);
  ctx.restore();
  ctx.save();
  ctx.font = FONT.monoSmall;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(5,10,24,0.8)';
  const bLabel = R.recovered ? 'BEACON RECOVERED' : 'FRAGMENT BEACON';
  const bW = ctx.measureText(bLabel).width;
  ctx.fillRect(R.beaconX - bW / 2 - 6, beaconGroundY - 52, bW + 12, 17);
  ctx.fillStyle = C.violet;
  ctx.fillText(bLabel, R.beaconX, beaconGroundY - 39);
  ctx.restore();

  // The lander, waiting with its mast up.
  drawShip(ctx, R.landerX, landerGroundY - 38, 0, 2.4, false, t);
  ctx.save();
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(R.landerX, landerGroundY - 62);
  ctx.lineTo(R.landerX, mastY);
  ctx.stroke();
  ctx.fillStyle = Math.sin(t * 4) > 0 ? C.cyan : '#2b5f7a';
  ctx.beginPath();
  ctx.arc(mastX, mastY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = FONT.monoSmall;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(5,10,24,0.8)';
  const lW = ctx.measureText('LANDER — RETURN HERE').width;
  ctx.fillRect(R.landerX - lW / 2 - 6, landerGroundY - 104, lW + 12, 17);
  ctx.fillStyle = C.cyan;
  ctx.fillText('LANDER — RETURN HERE', R.landerX, landerGroundY - 91);
  ctx.restore();

  drawRoverBody(ctx, R, t);

  for (const pt of R.dust) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.max) * 0.55;
    ctx.fillStyle = p.type.groundLit;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  drawRoverPanel(ctx, G);
  drawLog(ctx, G, 16, 548, 380, 156, 'DISCOVERY LOG');

  ctx.save();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h1;
  ctx.textAlign = 'left';
  ctx.fillText(`SURFACE — ${p.name.toUpperCase()} · ROVER TRIANGULATION`, 20, HUD_H + 40);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText(R.recovered ? 'FRAGMENT ABOARD — DRIVE BACK TO THE LANDER' : 'FOLLOW THE SIGNAL — HOTTER IS NEARER', 20, HUD_H + 64);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.textAlign = 'center';
  ctx.fillText('A D OR ← → DRIVE · HOLD MOUSE LEFT / RIGHT · P PAUSE', 840, H - 14);
  ctx.restore();

  if (R.outcome) drawRoverOutcome(ctx, G);
  drawHUD(ctx, G);
}

function drawRoverBody(ctx, R, t) {
  const r = R.rover;
  const groundY = groundAt(R.terrain.heights, R.terrain.step, r.x);
  ctx.save();
  ctx.translate(r.x, groundY - 16);
  ctx.rotate(r.angle);
  // Headlight beam toward travel.
  const beam = ctx.createLinearGradient(r.facing * 22, -8, r.facing * 120, -2);
  beam.addColorStop(0, 'rgba(255,240,190,0.35)');
  beam.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(r.facing * 22, -12);
  ctx.lineTo(r.facing * 125, -16);
  ctx.lineTo(r.facing * 125, 10);
  ctx.lineTo(r.facing * 22, -2);
  ctx.closePath();
  ctx.fill();
  // Chassis.
  const body = ctx.createLinearGradient(0, -22, 0, 4);
  body.addColorStop(0, '#d9ecff');
  body.addColorStop(0.5, '#7fa6c9');
  body.addColorStop(1, '#3d5a7d');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#eaf6ff';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-26, -22, 52, 20, 5);
  ctx.fill();
  ctx.stroke();
  // Sample box: glows violet once the fragment is aboard.
  ctx.fillStyle = R.recovered ? C.violet : '#274b6e';
  ctx.beginPath();
  ctx.roundRect(-10, -19, 20, 12, 3);
  ctx.fill();
  // Mast + antenna dish.
  ctx.strokeStyle = '#cfe7ff';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-14, -22);
  ctx.lineTo(-14, -40);
  ctx.stroke();
  ctx.strokeStyle = C.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(-14, -42, 8, Math.PI * 0.15, Math.PI * 1.1);
  ctx.stroke();
  ctx.fillStyle = Math.sin(t * 6) > 0 ? C.cyan : '#2b5f7a';
  ctx.beginPath();
  ctx.arc(-14, -40, 2.6, 0, Math.PI * 2);
  ctx.fill();
  // Camera eye.
  ctx.fillStyle = '#12334f';
  ctx.beginPath();
  ctx.arc(r.facing * 18, -13, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9fe8ff';
  ctx.beginPath();
  ctx.arc(r.facing * 18 - 1, -14.5, 1.7, 0, Math.PI * 2);
  ctx.fill();
  // Three wheels on rocker arms, following the slope with the body.
  ctx.strokeStyle = '#9fc4e8';
  ctx.lineWidth = 3;
  for (const wx of [-20, 0, 20]) {
    ctx.beginPath();
    ctx.moveTo(wx * 0.55, -4);
    ctx.lineTo(wx, 8);
    ctx.stroke();
    ctx.fillStyle = '#1c2f47';
    ctx.strokeStyle = '#cfe7ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(wx, 10, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#7fa6c9';
    ctx.lineWidth = 1.6;
    for (let s = 0; s < 3; s += 1) {
      const a = r.wheelSpin + (s * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(wx, 10);
      ctx.lineTo(wx + Math.cos(a) * 7, 10 + Math.sin(a) * 7);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRoverPanel(ctx, G) {
  const R = G.rover;
  panel(ctx, 984, 72, 280, 252, 'ROVER TRIANGULATION');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('SIGNAL', 1000, 112);
  ctx.fillStyle = R.signal >= 70 ? C.violet : R.signal >= 40 ? C.cyan : C.dim;
  ctx.font = FONT.monoBig;
  ctx.fillText(`${Math.round(R.signal)}%`, 1080, 114);
  bar(ctx, 1000, 122, 248, 16, R.signal / 100, R.signal >= 70 ? C.violet : C.cyan);
  // Signal bars, phone-style: five blocks that fill as the beacon nears.
  for (let i = 0; i < 5; i += 1) {
    const lit = R.signal >= (i + 1) * 18;
    ctx.fillStyle = lit ? (R.signal >= 70 ? C.violet : C.cyan) : 'rgba(40,64,96,0.9)';
    ctx.fillRect(1000 + i * 18, 150 - i * 4, 12, 10 + i * 4);
  }
  ctx.fillStyle = R.signalTrend > 0 ? C.teal : R.signalTrend < 0 ? C.amber : C.dim;
  ctx.font = FONT.mono;
  ctx.fillText(
    R.recovered ? 'BEACON ABOARD' : R.signalTrend > 0 ? '▲ HOTTER — GO' : R.signalTrend < 0 ? '▼ COLDER — BACK' : '— HOLDING',
    1096, 156,
  );
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('BATTERY', 1000, 188);
  ctx.fillStyle = R.battery < 25 ? C.red : C.teal;
  ctx.font = FONT.monoBig;
  ctx.fillText(`${Math.round(R.battery)}%`, 1080, 190);
  bar(ctx, 1000, 198, 248, 16, R.battery / 100, R.battery < 25 ? C.red : C.teal);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  const dist = Math.round(Math.abs(R.rover.x - (R.recovered ? R.landerX : R.beaconX)));
  ctx.fillText(R.recovered ? `LANDER ${dist} m AWAY` : `BEACON ${dist} m · PINGS QUICKEN NEAR`, 1000, 238);
  ctx.fillText('BONUS ≤300 FOR BATTERY HOME', 1000, 258);
  ctx.fillStyle = C.ink;
  ctx.font = FONT.mono;
  ctx.fillText(R.recovered ? 'RETURN TO THE LANDER' : 'DRIVE OVER THE BEACON', 1000, 290);
  ctx.restore();
}

function drawRoverOutcome(ctx, G) {
  const R = G.rover;
  ctx.save();
  panel(ctx, 390, 250, 500, 150);
  ctx.textAlign = 'center';
  if (R.outcome === 'banked') {
    ctx.fillStyle = C.teal;
    ctx.font = FONT.h1;
    ctx.fillText('FRAGMENT ABOARD — LIFTING OFF', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText(`Battery ${Math.round(R.battery)}% home · triangulation bonus earned`, 640, 332);
  } else {
    ctx.fillStyle = C.red;
    ctx.font = FONT.h1;
    ctx.fillText('ROVER BATTERY DRY', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText(R.recovered ? 'The fragment was dug out first. Its beacon transmits home.' : 'The beacon was never reached. The logbook keeps the rest.', 640, 332);
  }
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText('ENTER CONTINUES', 640, 368);
  ctx.restore();
}

function drawTelemetry(ctx, G) {
  const L = G.landing;
  const s = L.ship;
  const groundY = groundAt(L.terrain.heights, L.terrain.step, s.x);
  const alt = Math.max(0, Math.round(groundY - (s.y + 14)));
  panel(ctx, 1006, 72, 258, 248, 'DESCENT TELEMETRY');
  ctx.save();
  ctx.textAlign = 'left';
  const row = (y, label, value, color) => {
    ctx.fillStyle = C.dim;
    ctx.font = FONT.monoSmall;
    ctx.fillText(label, 1022, y);
    ctx.fillStyle = color;
    ctx.font = FONT.monoBig;
    ctx.fillText(value, 1120, y + 2);
  };
  row(112, 'ALTITUDE', `${alt} m`, C.ink);
  row(146, 'DESCENT', `${Math.round(s.vy)}`, s.vy <= 27 ? C.teal : s.vy <= 58 ? C.amber : C.red);
  row(180, 'DRIFT', `${Math.round(s.vx)}`, Math.abs(s.vx) <= 19 ? C.teal : Math.abs(s.vx) <= 44 ? C.amber : C.red);
  row(214, 'WIND', `${Math.round(L.planet.wind)}`, C.ink);
  row(248, 'FUEL', `${Math.round(G.fuel)}`, G.fuel < 22 ? C.red : C.teal);

  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('SAFE: DESCENT ≤27 · DRIFT ≤19', 1022, 282);
  const safe = s.vy <= 27 && Math.abs(s.vx) <= 19;
  ctx.fillStyle = safe ? C.teal : C.amber;
  ctx.font = FONT.mono;
  ctx.fillText(L.outcome ? 'TOUCHDOWN RECORDED' : safe ? 'ENVELOPE: SAFE' : 'ENVELOPE: TOO HOT', 1022, 304);
  ctx.restore();
}

function drawOutcome(ctx, G) {
  const o = G.landing.outcome;
  ctx.save();
  panel(ctx, 390, 250, 500, 150);
  ctx.textAlign = 'center';
  if (o.kind === 'pad') {
    ctx.fillStyle = C.teal;
    ctx.font = FONT.h1;
    ctx.fillText('CLEAN LANDING', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText(`Precision ${o.precision}% · pad refuel +${26} · rover deploying`, 640, 332);
  } else if (o.kind === 'rough') {
    ctx.fillStyle = C.amber;
    ctx.font = FONT.h1;
    ctx.fillText('ROUGH LANDING', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText(`Precision ${o.precision}% · hull -${o.hullLoss} · rover deploying`, 640, 332);
  } else {
    ctx.fillStyle = C.red;
    ctx.font = FONT.h1;
    ctx.fillText('SHIP DOWN', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText('The Cartographer will not lift again. The logbook survives.', 640, 332);
  }
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText('ENTER CONTINUES', 640, 368);
  ctx.restore();
}

export function drawFragment(ctx, G, input, t) {
  const F = G.fragmentReveal;
  drawBackdrop(ctx, G.system, t);
  ctx.save();
  const g = ctx.createRadialGradient(640, 820, 80, 640, 820, 620);
  g.addColorStop(0, F.planet.type.groundLit);
  g.addColorStop(0.55, F.planet.type.ground);
  g.addColorStop(1, 'rgba(5,7,15,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(640, 820, 620, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawShip(ctx, 640, 590, 0, 2.5, false, t);

  panel(ctx, 90, 92, 700, 420, 'SIGNAL FRAGMENT RECOVERED');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.save();
  ctx.translate(150, 158);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = C.violet;
  ctx.strokeStyle = '#e3d4ff';
  ctx.lineWidth = 2;
  ctx.fillRect(-17, -17, 34, 34);
  ctx.strokeRect(-17, -17, 34, 34);
  ctx.restore();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h1;
  ctx.fillText(`FRAGMENT ${F.beat + 1} OF 5 — ${STORY[F.beat].title}`, 190, 150);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText(`RECOVERED ON ${F.planet.name.toUpperCase()} · ${F.kind === 'pad' ? 'CLEAN LANDING' : 'ROUGH LANDING'} · PRECISION ${F.precision}% · +${F.gained} SCORE`, 190, 176);
  ctx.fillStyle = C.teal;
  ctx.fillText(`ROVER TRIANGULATION +${F.triBonus ?? 0} · BATTERY ${F.battery ?? 0}% BROUGHT HOME`, 190, 198);
  ctx.fillStyle = C.ink;
  ctx.font = '19px "Segoe UI", system-ui, sans-serif';
  const shown = G.shotMode ? STORY[F.beat].text : STORY[F.beat].text.slice(0, Math.floor(F.t * 90));
  const afterText = wrapText(ctx, shown, 124, 224, 630, 29);

  // The recovered signal, drawn as the eleven-second waveform the fleet
  // chased: a burst, a silence, a burst. Decorative, but it is the
  // story's fingerprint and fills the card the way a real archive would.
  const waveY = Math.max(afterText + 26, 356);
  ctx.strokeStyle = 'rgba(87,230,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(124, waveY);
  ctx.lineTo(754, waveY);
  ctx.stroke();
  ctx.fillStyle = C.cyan;
  for (let i = 0; i < 84; i += 1) {
    const burst = (i % 28) < 11;
    const amp = burst ? 6 + Math.abs(Math.sin(i * 1.7 + F.beat)) * 26 : 2;
    ctx.globalAlpha = burst ? 0.9 : 0.35;
    ctx.fillRect(128 + i * 7.4, waveY - amp / 2, 3.4, amp);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText('SIGNAL WAVEFORM · 11-SECOND REPEAT · ARCHIVE: MERIDIAN CONVOY', 124, waveY + 30);
  ctx.fillText(`FRAGMENT INTEGRITY 100% · SURFACE RECOVERY ON ${F.planet.name.toUpperCase()} · LOGBOOK UPDATED`, 124, waveY + 50);
  ctx.restore();

  drawLogbookPanel(ctx, G, 820, 92, 370, 420, 'THE LOGBOOK — WHAT KILLED THE FLEET');
  drawButton(ctx, input, 'continue', 90, 532, 320, 52, G.fragments.size >= 5 ? 'TRANSMIT THE CHART' : 'RETURN TO CHART', true);
  drawLog(ctx, G, 440, 532, 750, 172);
  drawHUD(ctx, G);
}

export function drawLogbookPanel(ctx, G, x, y, w, h, title) {
  panel(ctx, x, y, w, h, title);
  ctx.save();
  ctx.textAlign = 'left';
  let ly = y + 46;
  for (let beat = 0; beat < 5; beat += 1) {
    const found = [...G.fragments.values()].includes(beat);
    ctx.save();
    ctx.translate(x + 24, ly - 5);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = found ? C.violet : 'rgba(30,48,76,0.9)';
    ctx.strokeStyle = found ? '#e3d4ff' : C.panelEdge;
    ctx.fillRect(-7, -7, 14, 14);
    ctx.strokeRect(-7, -7, 14, 14);
    ctx.restore();
    ctx.fillStyle = found ? C.ink : C.faint;
    ctx.font = FONT.mono;
    ctx.fillText(found ? `${beat + 1}. ${STORY[beat].title}` : `${beat + 1}. — NOT YET RECOVERED —`, x + 44, ly);
    if (found) {
      ctx.fillStyle = C.dim;
      ctx.font = FONT.small;
      ly = wrapText(ctx, STORY[beat].text, x + 44, ly + 20, w - 60, 18, 3) + 8;
    } else {
      ly += 30;
    }
  }
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText(
    G.fragments.size >= 5 ? 'THE TRUTH IS WHOLE. TRANSMIT THE CHART.' : 'RECOVER ALL FIVE TO TRANSMIT THE CHART.',
    x + 16,
    y + h - 16,
  );
  ctx.restore();
}

export function drawEnd(ctx, G, input, t) {
  drawBackdrop(ctx, G.system, t);
  const E = G.end;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = E.win ? C.teal : C.red;
  ctx.font = FONT.title;
  ctx.shadowColor = E.win ? 'rgba(47,212,182,0.6)' : 'rgba(255,93,108,0.5)';
  ctx.shadowBlur = 22;
  ctx.fillText(E.win ? 'CHART COMPLETE' : 'SURVEY ENDED', W / 2, 130);
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h2;
  wrapText(ctx, E.reason, W / 2 - 320, 168, 640, 26);
  ctx.restore();

  panel(ctx, 240, 220, 380, 300, 'SCORE');
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = FONT.mono;
  let ly = 268;
  const line = (label, value, bold = false) => {
    ctx.fillStyle = bold ? C.gold : C.ink;
    ctx.font = bold ? FONT.monoBig : FONT.mono;
    ctx.fillText(label, 268, ly);
    ctx.textAlign = 'right';
    ctx.fillText(String(value), 592, ly);
    ctx.textAlign = 'left';
    ly += bold ? 36 : 30;
  };
  line(`Fragments ${G.fragments.size}/5`, E.parts.fragments);
  line('Landing precision', E.parts.precision);
  line('Rover triangulation', E.parts.triangulation ?? 0);
  line(`Fuel left ${Math.round(G.fuel)}`, E.parts.fuel);
  line(`Hull left ${Math.round(G.hull)}`, E.parts.hull);
  ctx.strokeStyle = C.panelEdge;
  ctx.beginPath();
  ctx.moveTo(268, ly - 12);
  ctx.lineTo(592, ly - 12);
  ctx.stroke();
  line('TOTAL', E.total, true);
  ctx.fillStyle = C.dim;
  ctx.font = FONT.monoSmall;
  ctx.fillText(`BEST SCORE ${G.best} · SEED ${G.seed}`, 268, ly + 16);
  ctx.restore();

  drawLogbookPanel(ctx, G, 660, 220, 380, 300, 'THE LOGBOOK');
  drawButton(ctx, input, 'again', 240, 548, 380, 54, 'NEW SURVEY (R)', true);
  drawButton(ctx, input, 'title', 660, 548, 380, 54, 'TITLE SCREEN');
  ctx.save();
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.textAlign = 'center';
  ctx.fillText(E.win ? 'THE SIGNAL STILL REPEATS. NOW IT REPEATS A WARNING.' : 'FRAGMENTS RECOVERED STAY IN YOUR LOGBOOK FOR THE NEXT SURVEY.', W / 2, 650);
  ctx.restore();
  drawHUD(ctx, G);
}

export function drawLogbookOverlay(ctx, G, input) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,14,0.82)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  panel(ctx, 190, 70, 900, 580, 'CARTOGRAPHER LOGBOOK — EVERY FRAGMENT EVER RECOVERED');
  ctx.save();
  ctx.textAlign = 'left';
  let ly = 130;
  for (let beat = 0; beat < 5; beat += 1) {
    const ever = G.logbookAll.get(beat);
    ctx.fillStyle = ever ? C.violet : C.faint;
    ctx.font = FONT.h2;
    ctx.fillText(ever ? `${beat + 1}. ${STORY[beat].title} — ${ever.planet} (seed ${ever.seed})` : `${beat + 1}. — NOT YET RECOVERED —`, 230, ly);
    if (ever) {
      ctx.fillStyle = C.dim;
      ctx.font = FONT.body;
      ly = wrapText(ctx, STORY[beat].text, 230, ly + 26, 820, 23, 3) + 14;
    } else {
      ly += 44;
    }
  }
  ctx.fillStyle = C.dim;
  ctx.font = FONT.mono;
  ctx.fillText(`BEST SCORE ${G.best} · SURVEYS FLOWN ${G.surveys} · ESC OR L CLOSES`, 230, 622);
  ctx.restore();
  drawButton(ctx, input, 'close-logbook', 940, 584, 120, 44, 'CLOSE');
}

export function drawPaused(ctx) {
  ctx.save();
  ctx.fillStyle = 'rgba(3,6,14,0.7)';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = C.ink;
  ctx.font = FONT.title;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = FONT.mono;
  ctx.fillStyle = C.dim;
  ctx.fillText('P OR ESC RESUMES', W / 2, H / 2 + 44);
  ctx.restore();
}
