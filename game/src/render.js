// Everything the eye sees: the track and its decoration, the cars, the particles,
// the HUD and every screen. The canvas is the fixed 1280x720 logical field, drawn
// 1:1. No frame depends on wall-clock time — only on the world — so a staged
// screenshot is the same every run.

import { CARS, FIELD, FONT, LAPS_TO_WIN, PALETTE, ROAD_HALF, TRACKS } from './config.js';
import { PHASE_COUNTDOWN, PHASE_RACE, PHASE_RESULTS, PHASE_TITLE, playerLap } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const NUMBERS = { ember: 7, comet: 12, bull: 27, wasp: 44 };
const W = FIELD.width;
const H = FIELD.height;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hash(n) {
  let t = (n * 2654435761) % 4294967296;
  t = Math.imul(t ^ (t >>> 15), 2246822519);
  t = Math.imul(t ^ (t >>> 13), 3266489917);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawGrass(track) {
    const pal = PALETTE[track.def.palette];
    ctx.fillStyle = pal.grass;
    ctx.fillRect(0, 0, W, H);
    // Mown patches: big soft rectangles in alternating grass tones.
    for (let i = 0; i < 24; i += 1) {
      const x = hash(i * 3 + 1) * W;
      const y = 60 + hash(i * 3 + 2) * (H - 60);
      ctx.fillStyle = i % 2 === 0 ? pal.grassDark : pal.grassLight;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(x - 90, y - 40, 180, 80);
    }
    ctx.globalAlpha = 1;
    // Sand run-off beside the start straight.
    ctx.fillStyle = pal.sand;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.ellipse(640, 690, 420, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawRoad(track) {
    const pal = PALETTE[track.def.palette];
    const pts = track.samples;
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
    };
    // Shoulder, then asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    path();
    ctx.strokeStyle = pal.asphaltEdge;
    ctx.lineWidth = ROAD_HALF * 2 + 20;
    ctx.stroke();
    path();
    ctx.strokeStyle = pal.asphalt;
    ctx.lineWidth = ROAD_HALF * 2;
    ctx.stroke();
    // Kerbs on the corners: short red/white dashes along both edges.
    let seg = 0;
    for (let i = 0; i < pts.length; i += 4) {
      if (track.curvature[i] > 0.05) {
        const h = track.headings[i];
        const nx = Math.cos(h + Math.PI / 2);
        const ny = Math.sin(h + Math.PI / 2);
        const j = (i + 4) % pts.length;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(pts[i][0] + nx * side * (ROAD_HALF + 4), pts[i][1] + ny * side * (ROAD_HALF + 4));
          ctx.lineTo(pts[j][0] + nx * side * (ROAD_HALF + 4), pts[j][1] + ny * side * (ROAD_HALF + 4));
          ctx.strokeStyle = seg % 2 === 0 ? pal.kerbRed : pal.kerbWhite;
          ctx.lineWidth = 9;
          ctx.stroke();
        }
        seg += 1;
      }
    }
    // Centre dashes.
    path();
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 3;
    ctx.setLineDash([20, 30]);
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  function drawStartLine(track) {
    const pal = PALETTE[track.def.palette];
    const p = track.startPoint;
    const h = track.startHeading;
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(h);
    const cols = 8;
    const rows = 2;
    const cw = (ROAD_HALF * 2) / cols;
    const ch = 9;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? pal.flagWhite : pal.flagBlack;
        ctx.fillRect(-ROAD_HALF + c * cw, -rows * ch + r * ch, cw, ch);
      }
    }
    // Start gantry: two posts and a banner across the road.
    ctx.fillStyle = '#22262e';
    ctx.fillRect(-ROAD_HALF - 8, -rows * ch - 26, 6, 26);
    ctx.fillRect(ROAD_HALF + 2, -rows * ch - 26, 6, 26);
    ctx.fillStyle = '#f2c94c';
    ctx.fillRect(-ROAD_HALF - 8, -rows * ch - 34, ROAD_HALF * 2 + 16, 10);
    ctx.fillStyle = '#14181f';
    ctx.font = 'bold 9px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SUNSET GRAND PRIX', 0, -rows * ch - 29);
    ctx.restore();
  }

  function drawDecor(track) {
    const pal = PALETTE[track.def.palette];
    // Tyre stacks outside the corners.
    for (const t of track.tyres) {
      ctx.fillStyle = '#1d2126';
      for (let s = 0; s < t.stack; s += 1) {
        ctx.beginPath();
        ctx.arc(t.x + s * 2, t.y - s * 7, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a3f4a';
        ctx.beginPath();
        ctx.arc(t.x + s * 2, t.y - s * 7, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1d2126';
      }
    }
    // Bushes, then trees.
    for (const b of track.bushes) {
      ctx.fillStyle = pal.bush;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const t of track.trees) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(t.x + 4, t.y + 5, t.r, t.r * 0.85, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.treeDark;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.tree;
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grandstand beside the start straight, crowd dots in rows.
    const g = track.grandstand;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.angle);
    ctx.fillStyle = pal.stand;
    roundRect(ctx, -70, -26, 140, 52, 6);
    ctx.fill();
    ctx.fillStyle = pal.standRoof;
    roundRect(ctx, -74, -32, 148, 12, 5);
    ctx.fill();
    for (let row = 0; row < 3; row += 1) {
      for (let c = 0; c < 12; c += 1) {
        ctx.fillStyle = pal.crowd[Math.floor(hash(row * 31 + c * 7) * pal.crowd.length)];
        ctx.beginPath();
        ctx.arc(-60 + c * 11, -14 + row * 13, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSkids(world) {
    for (const car of world.cars) {
      for (const mark of car.skid) {
        if (mark.life <= 0) continue;
        ctx.strokeStyle = `rgba(20,20,24,${0.45 * mark.life})`;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(mark.x1, mark.y1);
        ctx.lineTo(mark.x2, mark.y2);
        ctx.stroke();
      }
    }
  }

  function drawParticles(world) {
    for (const p of world.particles) {
      if (p.kind === 'dust') {
        ctx.fillStyle = `rgba(201,168,106,${0.5 * Math.max(0, p.life)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin * p.life);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawCar(car, isPlayer) {
    const s = car.spec;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow, offset down-right.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(3, 4, s.length / 2 + 2, s.width / 2 + 3, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels.
    ctx.fillStyle = '#14181f';
    const wy = s.width / 2 - 1;
    const wx = s.length / 2 - 9;
    ctx.fillRect(-wx - 5, -wy - 3, 12, 5);
    ctx.fillRect(-wx - 5, wy - 2, 12, 5);
    ctx.fillRect(wx - 7, -wy - 3, 12, 5);
    ctx.fillRect(wx - 7, wy - 2, 12, 5);
    // Body: a tapered nose, a wide tail, a spoiler that differs per car.
    ctx.fillStyle = s.dark;
    ctx.beginPath();
    ctx.moveTo(s.length / 2, 0);
    ctx.lineTo(s.length / 2 - 10, -s.width / 2);
    ctx.lineTo(-s.length / 2 + 6, -s.width / 2);
    ctx.lineTo(-s.length / 2, -s.width / 2 + 5);
    ctx.lineTo(-s.length / 2, s.width / 2 - 5);
    ctx.lineTo(-s.length / 2 + 6, s.width / 2);
    ctx.lineTo(s.length / 2 - 10, s.width / 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(s.length / 2 - 2, 0);
    ctx.lineTo(s.length / 2 - 11, -s.width / 2 + 2);
    ctx.lineTo(-s.length / 2 + 7, -s.width / 2 + 2);
    ctx.lineTo(-s.length / 2 + 2, -s.width / 2 + 6);
    ctx.lineTo(-s.length / 2 + 2, s.width / 2 - 6);
    ctx.lineTo(-s.length / 2 + 7, s.width / 2 - 2);
    ctx.lineTo(s.length / 2 - 11, s.width / 2 - 2);
    ctx.closePath();
    ctx.fill();
    // Centre stripe.
    ctx.fillStyle = s.stripe;
    ctx.fillRect(-s.length / 2 + 4, -2.5, s.length - 16, 5);
    // Windshield and roof.
    ctx.fillStyle = '#1b2a3a';
    roundRect(ctx, 2, -s.width / 2 + 4, 12, s.width - 8, 3);
    ctx.fill();
    ctx.fillStyle = s.dark;
    roundRect(ctx, -12, -s.width / 2 + 5, 13, s.width - 10, 3);
    ctx.fill();
    // Number on the roof.
    ctx.fillStyle = '#f5f1e6';
    ctx.font = `bold ${Math.round(s.width * 0.62)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(NUMBERS[s.id] ?? 0), -5.5, 0.5);
    // Spoiler: comet runs a wide wing, bull a short ducktail.
    const spoilerW = s.id === 'comet' ? s.width + 8 : s.id === 'bull' ? s.width - 8 : s.width + 2;
    ctx.fillStyle = s.dark;
    ctx.fillRect(-s.length / 2 - 3, -spoilerW / 2, 5, spoilerW);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(s.length / 2 - 4, -s.width / 2 + 4, 3, 4);
    ctx.fillRect(s.length / 2 - 4, s.width / 2 - 8, 3, 4);
    // The player's car wears a white ring, so it is findable at a glance.
    if (isPlayer) {
      ctx.strokeStyle = 'rgba(245,241,230,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, s.length / 2 + 6, s.width / 2 + 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${m}:${s.toFixed(2).padStart(5, '0')}`;
  }

  function speedKmh(car) {
    return Math.max(0, Math.round(Math.abs(car.speed) * 0.42));
  }

  function drawHud(world) {
    const player = world.cars[world.playerIndex];
    const lap = playerLap(world);
    const pos = world.positions[world.playerIndex];
    const kmh = speedKmh(player);
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(0, 0, W, 58);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(0, 58, W, 3);
    ctx.textBaseline = 'middle';
    // Left: lap counter.
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${lap}/${LAPS_TO_WIN}`, 18, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(world.track.def.name, 18, 50);
    // Centre: position.
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`P${pos}`, 640, 30);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`/ 4  ·  ${formatTime(world.time)}`, 640, 50);
    // Right: speed.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 34px ${FONT}`;
    ctx.fillText(String(kmh), 1196, 28);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('km/h', 1252, 30);
    // Speed bar under the number.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(1080, 46, 172, 6);
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(1080, 46, 172 * Math.min(1, Math.abs(player.speed) / player.spec.topSpeed), 6);
    // Bottom: lap-progress strip — the mini track with one dot per car.
    const stripY = 694;
    ctx.fillStyle = 'rgba(16,20,27,0.55)';
    roundRect(ctx, 440, stripY - 12, 400, 26, 12);
    ctx.fill();
    const xs = world.track.samples.map((p) => 460 + ((p[0] - 40) / 1200) * 360);
    const ys = world.track.samples.map((p) => stripY + ((p[1] - 80) / 600) * 18 - 2);
    ctx.strokeStyle = 'rgba(245,241,230,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xs[0], ys[0]);
    for (let i = 1; i < xs.length; i += 1) ctx.lineTo(xs[i], ys[i]);
    ctx.closePath();
    ctx.stroke();
    for (let i = 0; i < world.cars.length; i += 1) {
      const idx = world.cars[i].sample;
      ctx.fillStyle = world.cars[i].spec.color;
      ctx.beginPath();
      ctx.arc(xs[idx], ys[idx], i === world.playerIndex ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (i === world.playerIndex) {
        ctx.strokeStyle = '#f5f1e6';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawSpeedLines(world) {
    const player = world.cars[world.playerIndex];
    if (Math.abs(player.speed) < 330) return;
    const strength = Math.min(1, (Math.abs(player.speed) - 330) / 120);
    ctx.strokeStyle = `rgba(245,241,230,${0.35 * strength})`;
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      const side = i % 2 === 0;
      const y = 90 + hash(i * 13 + Math.floor(world.time * 18)) * 560;
      const len = 40 + hash(i * 7 + 2) * 90;
      const x0 = side ? 0 : W;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(side ? len : W - len, y);
      ctx.stroke();
    }
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10,14,20,0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('M A K E . F U N   ·   B E S T   R A C I N G   G A M E', 640, 92);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText('SUNSET GRAND PRIX', 640, 140);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `17px ${FONT}`;
    ctx.fillText('3 laps · 4 cars · brake early, carry speed out of every corner', 640, 176);
    // Track cards.
    for (let t = 0; t < TRACKS.length; t += 1) {
      const x = 300 + t * 360;
      const selected = world.trackIndex === t;
      ctx.fillStyle = selected ? 'rgba(242,201,76,0.16)' : 'rgba(16,20,27,0.85)';
      roundRect(ctx, x, 208, 320, 92, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? PALETTE.gold : 'rgba(245,241,230,0.25)';
      ctx.lineWidth = selected ? 3 : 1;
      roundRect(ctx, x, 208, 320, 92, 10);
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 22px ' + FONT;
      ctx.fillText(`${t + 1} · ${TRACKS[t].name}`, 640 - 320 + t * 360 + 160, 238);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '14px ' + FONT;
      ctx.fillText(TRACKS[t].subtitle, 640 - 320 + t * 360 + 160, 268);
    }
    // Car cards.
    ctx.fillStyle = PALETTE.muted;
    ctx.font = 'bold 14px ' + FONT;
    ctx.fillText('PICK YOUR CAR  (click, or press 1–4)', 640, 330);
    for (let i = 0; i < CARS.length; i += 1) {
      const spec = CARS[i];
      const x = 240 + i * 210;
      const picked = world.cars[world.playerIndex].spec.id === spec.id;
      ctx.fillStyle = picked ? 'rgba(242,201,76,0.16)' : 'rgba(16,20,27,0.85)';
      roundRect(ctx, x, 352, 190, 96, 10);
      ctx.fill();
      ctx.strokeStyle = picked ? PALETTE.gold : 'rgba(245,241,230,0.25)';
      ctx.lineWidth = picked ? 3 : 1;
      roundRect(ctx, x, 352, 190, 96, 10);
      ctx.stroke();
      // Mini car, top-down, parked in the card.
      ctx.save();
      ctx.translate(x + 95, 384);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = spec.color;
      roundRect(ctx, -23, -12, 46, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#1b2a3a';
      roundRect(ctx, -6, -8, 12, 16, 3);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 17px ' + FONT;
      ctx.fillText(spec.name, x + 95, 414);
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '12px ' + FONT;
      ctx.fillText(spec.blurb, x + 95, 434);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 22px ' + FONT;
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', 640, 492);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '14px ' + FONT;
    ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → steer · SPACE drift · P pause · M mute', 640, 522);
    if (best && best > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = 'bold 15px ' + FONT;
      ctx.fillText(`BEST FINISH: P${best}`, 640, 552);
    }
  }

  function drawCountdown(world) {
    drawHud(world);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lights = world.lights;
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.arc(580 + i * 60, 300, 26, 0, Math.PI * 2);
      ctx.fillStyle = i < lights ? '#e8443c' : 'rgba(20,24,31,0.85)';
      ctx.fill();
      ctx.strokeStyle = '#f5f1e6';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (lights >= 3) {
      ctx.fillStyle = '#37b06a';
      ctx.font = 'bold 64px ' + FONT;
      ctx.fillText('GO!', 640, 400);
    } else {
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 26px ' + FONT;
      ctx.fillText('GET READY…', 640, 400);
    }
  }

  function drawResults(world) {
    const rows = world.results;
    ctx.fillStyle = 'rgba(10,14,20,0.66)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const playerRow = rows.findIndex((r) => r.isPlayer);
    const playerPos = playerRow + 1;
    ctx.fillStyle = PALETTE.gold;
    ctx.font = 'bold 44px ' + FONT;
    ctx.fillText(playerPos === 1 ? 'YOU WIN!' : `YOU FINISHED P${playerPos}`, 640, 120);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '18px ' + FONT;
    ctx.fillText(`${world.track.def.name}  ·  ${LAPS_TO_WIN} laps  ·  ${formatTime(world.time)}`, 640, 158);
    // Table.
    const tableY = 200;
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const y = tableY + i * 54;
      ctx.fillStyle = i === playerRow ? 'rgba(242,201,76,0.16)' : 'rgba(16,20,27,0.85)';
      roundRect(ctx, 380, y, 520, 44, 8);
      ctx.fill();
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(412, y + 22, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = 'bold 20px ' + FONT;
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}.  ${r.name}`, 434, y + 23);
      ctx.textAlign = 'right';
      ctx.fillStyle = r.isPlayer ? PALETTE.gold : PALETTE.muted;
      ctx.font = 'bold 18px ' + FONT;
      ctx.fillText(r.isPlayer ? 'YOU' : '', 760, y + 23);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '18px ' + FONT;
      ctx.fillText(r.finished ? formatTime(r.time) : '—', 880, y + 23);
      ctx.textAlign = 'center';
    }
    // Lap times.
    if (world.lapTimes.length > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = '15px ' + FONT;
      ctx.fillText(
        `Your laps: ${world.lapTimes.map((t) => formatTime(t)).join('  ·  ')}`,
        640,
        tableY + rows.length * 54 + 30,
      );
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 20px ' + FONT;
    ctx.fillText('PRESS R TO RACE AGAIN', 640, tableY + rows.length * 54 + 66);
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10,14,20,0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'bold 44px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PAUSED', 640, 340);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '18px ' + FONT;
    ctx.fillText('Press P to resume · R to restart', 640, 386);
  }

  function draw(world, screen, best) {
    const track = world.track;
    drawGrass(track);
    drawRoad(track);
    drawStartLine(track);
    drawDecor(track);
    drawSkids(world);
    drawParticles(world);
    // Cars, slowest first so the leader paints on top.
    const order = world.cars.map((_, i) => i).sort((a, b) => world.progress[a] - world.progress[b]);
    for (const i of order) drawCar(world.cars[i], i === world.playerIndex);
    drawSpeedLines(world);
    if (screen === SCREEN_TITLE) drawTitle(world, best);
    else if (screen === SCREEN_COUNTDOWN) drawCountdown(world);
    else if (screen === SCREEN_RESULTS) { drawHud(world); drawResults(world); }
    else if (screen === SCREEN_PAUSED) { drawHud(world); drawPaused(); }
    else {
      drawHud(world);
      if (world.message) {
        ctx.fillStyle = '#e8443c';
        ctx.font = 'bold 40px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.6 + 0.4 * Math.sin(world.time * 10);
        ctx.fillText(world.message, 640, 130);
        ctx.globalAlpha = 1;
      }
    }
  }

  return { draw };
}
