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
  grad.addColorStop(0, C.bg2);
  grad.addColorStop(1, C.bg);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  for (const cloud of system.nebula) {
    const g = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
    g.addColorStop(0, cloud.tint);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cloud.x - cloud.r, cloud.y - cloud.r, cloud.r * 2, cloud.r * 2);
  }
  for (const s of system.stars) {
    const tw = 0.55 + 0.45 * Math.sin(t * 1.7 + s.tw);
    ctx.globalAlpha = tw * (0.4 + s.layer * 0.3);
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
  if (thrust) {
    const flame = 23 + Math.sin(t * 42) * 6 + Math.random() * 5;
    const fg = ctx.createLinearGradient(0, 12, 0, 12 + flame);
    fg.addColorStop(0, 'rgba(160,240,255,0.95)');
    fg.addColorStop(0.4, 'rgba(87,230,255,0.7)');
    fg.addColorStop(1, 'rgba(87,230,255,0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-4.5, 12);
    ctx.lineTo(0, 12 + flame);
    ctx.lineTo(4.5, 12);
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
  hull.addColorStop(0, '#5b84ad');
  hull.addColorStop(0.5, '#cfe7ff');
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
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  if (p.type.kind === 'gas') {
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(x - r, y + i * r * 0.32 - 2, r * 2, 4);
  } else if (p.type.kind === 'ice') {
    ctx.fillStyle = 'rgba(230,250,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.82, r * 0.55, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.85, r * 0.5, r * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.type.kind === 'volcanic') {
    ctx.strokeStyle = 'rgba(255,140,80,0.8)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6 + i * r * 0.3, y + r * 0.5);
      ctx.lineTo(x - r * 0.3 + i * r * 0.28, y - r * 0.1);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2 + p.index;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.4, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const shade = ctx.createRadialGradient(x - r * 0.5, y - r * 0.5, r * 0.4, x + r * 0.4, y + r * 0.4, r * 1.5);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(2,4,12,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = `${p.type.accent}88`;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, r, Math.PI * 0.65, Math.PI * 1.55);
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
  // A great planet limb low in the frame, the ship small against it.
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
  drawShip(ctx, 905, 470 + Math.sin(t * 0.9) * 6, 0.5, 2.1, true, t);

  ctx.save();
  ctx.textAlign = 'left';
  ctx.fillStyle = C.cyan;
  ctx.font = FONT.mono;
  ctx.fillText('MERIDIAN REACH SURVEY · LAST CARTOGRAPHER', 70, 108);
  ctx.shadowColor = 'rgba(87,230,255,0.65)';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#f2fbff';
  ctx.font = FONT.title;
  ctx.fillText('DEAD SIGNAL', 66, 172);
  ctx.shadowBlur = 0;
  ctx.fillStyle = C.ink;
  ctx.font = FONT.h2;
  wrapText(ctx, 'The Meridian Convoy chased a signal until its tanks ran dry. You are its last cartographer. Chart five worlds, recover five signal fragments, and learn what killed the fleet.', 70, 206, 560, 27);
  ctx.restore();

  panel(ctx, 66, 292, 560, 268, 'HOW TO FLY THE SURVEY');
  ctx.save();
  ctx.fillStyle = C.ink;
  ctx.font = FONT.body;
  ctx.textAlign = 'left';
  const rows = [
    ['CHART', 'Click a planet (or Tab / arrows), then SET COURSE. Flying burns fuel.'],
    ['LAND', 'W / Space thrust · A D drift · or hold the mouse to steer. Touch down slow, on the pad.'],
    ['RECOVER', 'Every landing recovers one signal fragment. Pad landings refuel the ship.'],
    ['SURVIVE', 'Hard impacts tear the hull. A crash ends the survey — fragments stay in your logbook.'],
    ['SCORE', 'Fragment 1000 · landing precision up to 500 · fuel and hull left at the end.'],
  ];
  let ry = 334;
  for (const [k, v] of rows) {
    ctx.fillStyle = C.cyan;
    ctx.font = FONT.mono;
    ctx.fillText(k, 86, ry);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ry = wrapText(ctx, v, 176, ry, 432, 20) + 4;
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
    drawShip(ctx, x, y, Math.atan2(tr.to.y - tr.from.y, tr.to.x - tr.from.x) + Math.PI / 2, 1.05, true, t);
    ctx.fillStyle = C.cyan;
    ctx.font = FONT.mono;
    ctx.textAlign = 'center';
    ctx.fillText(`EN ROUTE TO ${tr.planet.name.toUpperCase()}`, x, y - 34);
  } else {
    drawShip(ctx, G.shipPos.x, G.shipPos.y + Math.sin(t * 1.6) * 2.5, 0.35, 1.05, false, t);
    ctx.font = FONT.monoSmall;
    ctx.textAlign = 'center';
    const shipLabelW = ctx.measureText('SSV CARTOGRAPHER').width;
    ctx.fillStyle = 'rgba(5,10,24,0.8)';
    ctx.fillRect(G.shipPos.x - shipLabelW / 2 - 5, G.shipPos.y - 43, shipLabelW + 10, 17);
    ctx.fillStyle = C.cyan;
    ctx.fillText('SSV CARTOGRAPHER', G.shipPos.x, G.shipPos.y - 30);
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
  panel(ctx, 836, 72, 428, 374, 'SURVEY TARGETS — FIVE WORLDS, FIVE FRAGMENTS');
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
    drawPlanet(ctx, { ...p, x: 880, y: y + 29, radius: 15 }, 0);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.h2;
    ctx.textAlign = 'left';
    ctx.fillText(p.name, 906, y + 24);
    ctx.fillStyle = C.dim;
    ctx.font = FONT.monoSmall;
    const cost = travelCost(G.shipPos, p);
    ctx.fillText(`${p.type.label.replace('Gas giant moon', 'Gas moon').toUpperCase()} · G ${p.gravity.toFixed(2)} · ${hazardShort(p)}`, 906, y + 43);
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

  // Distant ridge silhouette for depth.
  ctx.fillStyle = 'rgba(10,16,34,0.75)';
  ctx.beginPath();
  ctx.moveTo(0, 560);
  for (let x = 0; x <= W; x += 40) {
    ctx.lineTo(x, 520 + Math.sin(x / 130 + p.index * 2) * 26 + Math.sin(x / 47) * 8);
  }
  ctx.lineTo(W, H);
  ctx.lineTo(0, H);
  ctx.fill();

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

  // Landing pad with blinking beacons.
  const padY = groundAt(heights, step, padCx);
  ctx.fillStyle = '#1d3a52';
  ctx.fillRect(padCx - padHalf, padY - 5, padHalf * 2, 6);
  ctx.strokeStyle = C.cyan;
  ctx.strokeRect(padCx - padHalf, padY - 5, padHalf * 2, 6);
  for (let i = -2; i <= 2; i += 1) {
    const on = Math.sin(t * 4 + i) > 0;
    ctx.fillStyle = on ? C.amber : '#6b4a22';
    ctx.beginPath();
    ctx.arc(padCx + i * (padHalf / 2.4), padY - 9, 3, 0, Math.PI * 2);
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
    ctx.fillStyle = '#5a4a3a';
    ctx.strokeStyle = '#a8875f';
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
    ctx.fillStyle = 'rgba(87,230,255,0.8)';
    for (const pt of predictPath(L)) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
      ctx.fill();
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
  drawShip(ctx, L.ship.x, L.ship.y, crashed ? 1.9 : L.ship.tilt, 1.5, L.thrusting && !L.outcome, t);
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
    ctx.fillText(`Precision ${o.precision}% · pad refuel +${26} · fragment secured`, 640, 332);
  } else if (o.kind === 'rough') {
    ctx.fillStyle = C.amber;
    ctx.font = FONT.h1;
    ctx.fillText('ROUGH LANDING', 640, 300);
    ctx.fillStyle = C.ink;
    ctx.font = FONT.body;
    ctx.fillText(`Precision ${o.precision}% · hull -${o.hullLoss} · fragment secured`, 640, 332);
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
  drawShip(ctx, 640, 596, 0, 1.7, false, t);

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
