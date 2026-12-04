// All drawing: the starfield, the system, the ship, the HUD, the log and the
// menus. It never changes the world; it only paints what the world holds.
import { BEACON, BODIES, CAMERA, LOW_FUEL, SHIP, SOL_SECONDS, STAR, WORLD_RADIUS } from './config.js';
import { beaconPosition, bodyPosition } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_COMPLETE = 'complete';

const RESOURCE_LABELS = {
  helium: 'He-3',
  biomass: 'Flora',
  crystal: 'Crystal',
  ore: 'Ore',
  data: 'Data',
  relic: 'Relic',
  gas: 'Gas',
};

function hashString(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A tiny deterministic pseudo-random from an integer seed. */
function seeded(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createRenderer(canvas, stars, dust) {
  const ctx = canvas.getContext('2d');
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  function drawStarfield(camera, time) {
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, width, height);
    for (const star of stars) {
      // Parallax: far stars barely move with the camera, near ones track it.
      const px = star.x - camera.x * star.layer;
      const py = star.y - camera.y * star.layer;
      const sx = ((px % 5200) + 5200) % 5200 - 2600 + width / 2;
      const sy = ((py % 5200) + 5200) % 5200 - 2600 + height / 2;
      if (sx < -4 || sx > width + 4 || sy < -4 || sy > height + 4) continue;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.4 + star.twinkle);
      ctx.globalAlpha = tw * (0.4 + star.layer * 0.6);
      ctx.fillStyle = '#e8ecff';
      ctx.fillRect(sx, sy, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    // A faint nebula wash so the dark is never flat black.
    const neb = ctx.createRadialGradient(width * 0.78, height * 0.2, 40, width * 0.78, height * 0.2, 420);
    neb.addColorStop(0, 'rgba(90, 60, 160, 0.10)');
    neb.addColorStop(1, 'rgba(90, 60, 160, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, width, height);
    const neb2 = ctx.createRadialGradient(width * 0.15, height * 0.85, 30, width * 0.15, height * 0.85, 380);
    neb2.addColorStop(0, 'rgba(40, 110, 140, 0.09)');
    neb2.addColorStop(1, 'rgba(40, 110, 140, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, width, height);
  }

  function drawBody(ctx2, body, pos, time, discovered, scanning) {
    // Orbit ring, faint, so the map reads as a system.
    ctx2.strokeStyle = 'rgba(160, 180, 230, 0.13)';
    ctx2.lineWidth = 1;
    ctx2.beginPath();
    ctx2.arc(0, 0, body.orbit, 0, Math.PI * 2);
    ctx2.stroke();

    const glow = ctx2.createRadialGradient(pos.x, pos.y, body.radius * 0.4, pos.x, pos.y, body.radius * 2.1);
    glow.addColorStop(0, body.colour + '55');
    glow.addColorStop(1, body.colour + '00');
    ctx2.fillStyle = glow;
    ctx2.beginPath();
    ctx2.arc(pos.x, pos.y, body.radius * 2.1, 0, Math.PI * 2);
    ctx2.fill();

    // The planet itself: shaded disc, a few craters, a lit limb facing the star.
    const shade = ctx2.createRadialGradient(
      pos.x - body.radius * 0.35, pos.y - body.radius * 0.35, body.radius * 0.1,
      pos.x, pos.y, body.radius,
    );
    shade.addColorStop(0, lighten(body.colour, 0.45));
    shade.addColorStop(0.6, body.colour);
    shade.addColorStop(1, darken(body.colour, 0.45));
    ctx2.fillStyle = shade;
    ctx2.beginPath();
    ctx2.arc(pos.x, pos.y, body.radius, 0, Math.PI * 2);
    ctx2.fill();
    const seed = hashString(body.id);
    ctx2.fillStyle = 'rgba(0,0,0,0.18)';
    for (let i = 0; i < 5; i += 1) {
      const a = seeded(seed + i) * Math.PI * 2;
      const r = seeded(seed + i + 50) * body.radius * 0.55;
      const cr = body.radius * (0.08 + seeded(seed + i + 90) * 0.12);
      ctx2.beginPath();
      ctx2.arc(pos.x + Math.cos(a) * r, pos.y + Math.sin(a) * r, cr, 0, Math.PI * 2);
      ctx2.fill();
    }
    if (body.id === 'halo') {
      ctx2.strokeStyle = 'rgba(200, 180, 255, 0.55)';
      ctx2.lineWidth = 5;
      ctx2.beginPath();
      ctx2.ellipse(pos.x, pos.y, body.radius * 1.7, body.radius * 0.42, -0.35, 0, Math.PI * 2);
      ctx2.stroke();
    }
    if (body.id === 'drift') {
      // The derelict: a broken ring, drawn as an arc with a gap.
      ctx2.strokeStyle = '#e8c85a';
      ctx2.lineWidth = 4;
      ctx2.beginPath();
      ctx2.arc(pos.x, pos.y, body.radius * 0.55, 0.3, Math.PI * 1.7);
      ctx2.stroke();
    }

    // Name label, and a check once charted.
    ctx2.font = '600 13px system-ui, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = discovered ? '#8fe3a0' : '#dfe6ff';
    ctx2.fillText(discovered ? `✓ ${body.name}` : body.name, pos.x, pos.y - body.radius - 10);
    if (!discovered) {
      ctx2.font = '11px system-ui, sans-serif';
      ctx2.fillStyle = 'rgba(223, 230, 255, 0.65)';
      ctx2.fillText(`${body.resourceLabel} · uncharted`, pos.x, pos.y + body.radius + 16);
    }
    if (scanning) {
      ctx2.strokeStyle = '#8fe3a0';
      ctx2.lineWidth = 4;
      ctx2.beginPath();
      ctx2.arc(pos.x, pos.y, body.radius + 14, -Math.PI / 2, -Math.PI / 2 + scanning.progress * Math.PI * 2);
      ctx2.stroke();
      ctx2.font = '600 12px system-ui, sans-serif';
      ctx2.fillStyle = '#8fe3a0';
      ctx2.fillText(`SCANNING ${Math.round(scanning.progress * 100)}%`, pos.x, pos.y - body.radius - 28);
    }
  }

  function drawStar(ctx2, time) {
    const pulse = 1 + Math.sin(time * 0.8) * 0.02;
    const glow = ctx2.createRadialGradient(0, 0, STAR.radius * 0.2, 0, 0, STAR.radius * 3.2);
    glow.addColorStop(0, 'rgba(255, 210, 122, 0.55)');
    glow.addColorStop(0.35, 'rgba(255, 170, 80, 0.16)');
    glow.addColorStop(1, 'rgba(255, 170, 80, 0)');
    ctx2.fillStyle = glow;
    ctx2.beginPath();
    ctx2.arc(0, 0, STAR.radius * 3.2, 0, Math.PI * 2);
    ctx2.fill();
    const core = ctx2.createRadialGradient(-STAR.radius * 0.25, -STAR.radius * 0.25, 10, 0, 0, STAR.radius * pulse);
    core.addColorStop(0, '#fff6d8');
    core.addColorStop(0.55, '#ffd27a');
    core.addColorStop(1, '#e8912f');
    ctx2.fillStyle = core;
    ctx2.beginPath();
    ctx2.arc(0, 0, STAR.radius * pulse, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.font = '600 14px system-ui, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = '#ffe9b0';
    ctx2.fillText('AURELIA', 0, -STAR.radius - 14);
  }

  function drawBeacon(ctx2, pos, docked, time, showLabel = true) {
    ctx2.strokeStyle = docked ? '#8fe3a0' : '#9fc4ff';
    ctx2.lineWidth = 2.5;
    ctx2.beginPath();
    ctx2.arc(pos.x, pos.y, BEACON.radius, 0, Math.PI * 2);
    ctx2.stroke();
    ctx2.fillStyle = '#22304a';
    ctx2.beginPath();
    ctx2.arc(pos.x, pos.y, BEACON.radius - 4, 0, Math.PI * 2);
    ctx2.fill();
    // Spinning docking arms.
    ctx2.strokeStyle = '#cfe0ff';
    ctx2.lineWidth = 3;
    for (let i = 0; i < 3; i += 1) {
      const a = time * 0.5 + (i * Math.PI * 2) / 3;
      ctx2.beginPath();
      ctx2.moveTo(pos.x + Math.cos(a) * (BEACON.radius - 6), pos.y + Math.sin(a) * (BEACON.radius - 6));
      ctx2.lineTo(pos.x + Math.cos(a) * (BEACON.radius + 12), pos.y + Math.sin(a) * (BEACON.radius + 12));
      ctx2.stroke();
    }
    const blink = Math.sin(time * 4) > 0;
    ctx2.fillStyle = blink ? '#ff6b5e' : '#7a2a24';
    ctx2.beginPath();
    ctx2.arc(pos.x, pos.y - BEACON.radius - 8, 3, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.font = '600 13px system-ui, sans-serif';
    ctx2.textAlign = 'center';
    ctx2.fillStyle = docked ? '#8fe3a0' : '#dfe6ff';
    if (showLabel) ctx2.fillText(docked ? '✓ Beacon Station — docked' : 'Beacon Station · home', pos.x, pos.y - BEACON.radius - 20);
  }

  function drawShip(ctx2, ship, thrusting, time) {
    ctx2.save();
    ctx2.translate(ship.x, ship.y);
    ctx2.rotate(ship.angle);
    if (thrusting) {
      const flick = 18 + Math.sin(time * 40) * 7;
      const flame = ctx2.createLinearGradient(-SHIP.radius, 0, -SHIP.radius - flick - 14, 0);
      flame.addColorStop(0, 'rgba(255, 220, 130, 0.95)');
      flame.addColorStop(0.5, 'rgba(255, 140, 60, 0.7)');
      flame.addColorStop(1, 'rgba(255, 80, 40, 0)');
      ctx2.fillStyle = flame;
      ctx2.beginPath();
      ctx2.moveTo(-SHIP.radius + 2, -6);
      ctx2.lineTo(-SHIP.radius - flick - 12, 0);
      ctx2.lineTo(-SHIP.radius + 2, 6);
      ctx2.closePath();
      ctx2.fill();
    }
    // The Wayfarer: a dart hull with a gold stripe, readable at any zoom.
    ctx2.fillStyle = '#e8ecf4';
    ctx2.beginPath();
    ctx2.moveTo(SHIP.radius + 6, 0);
    ctx2.lineTo(-SHIP.radius, -10);
    ctx2.lineTo(-SHIP.radius + 5, 0);
    ctx2.lineTo(-SHIP.radius, 10);
    ctx2.closePath();
    ctx2.fill();
    ctx2.strokeStyle = '#f2c14e';
    ctx2.lineWidth = 2;
    ctx2.beginPath();
    ctx2.moveTo(SHIP.radius - 2, 0);
    ctx2.lineTo(-SHIP.radius + 4, 0);
    ctx2.stroke();
    ctx2.fillStyle = '#7fd4ff';
    ctx2.beginPath();
    ctx2.arc(SHIP.radius - 4, 0, 3.4, 0, Math.PI * 2);
    ctx2.fill();
    ctx2.restore();
  }

  function lighten(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, ((n >> 16) & 255) + 255 * amount);
    const g = Math.min(255, ((n >> 8) & 255) + 255 * amount);
    const b = Math.min(255, (n & 255) + 255 * amount);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function darken(hex, amount) {
    const n = parseInt(hex.slice(1), 16);
    const r = ((n >> 16) & 255) * (1 - amount);
    const g = ((n >> 8) & 255) * (1 - amount);
    const b = (n & 255) * (1 - amount);
    return `rgb(${r | 0},${g | 0},${b | 0})`;
  }

  function bar(x, y, w, h, frac, colour, label, text) {
    ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
    ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, Math.max(0, w * Math.min(1, Math.max(0, frac))), h);
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8ecf4';
    ctx.fillText(label, x, y - 8);
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w, y - 8);
  }

  function drawHud(state, discovered, best) {
    const sol = Math.floor(state.time / SOL_SECONDS) + 1;
    const pad = 16;
    // Top bar: mission facts, left to right.
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('★ STARLIGHT CARTOGRAPHER', pad, 26);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText(`SOL ${sol}   SCORE ${state.score}   BEST ${best}`, pad, 48);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#8fe3a0';
    ctx.fillText(`CHARTED ${discovered} / ${BODIES.length}`, width - pad, 26);
    ctx.fillStyle = '#dfe6ff';
    const total = Object.values(state.resources).reduce((s, v) => s + v, 0);
    ctx.fillText(`CARGO ${total} units`, width - pad, 48);

    // Fuel and hull, top-left under the title.
    bar(pad, 66, 210, 10, state.ship.fuel / SHIP.fuelMax, state.ship.fuel < 25 ? '#ff6b5e' : '#f2c14e', 'FUEL', `${Math.ceil(state.ship.fuel)}`);
    bar(pad, 96, 210, 10, state.ship.hull / SHIP.hullMax, state.ship.hull < 30 ? '#ff6b5e' : '#7fd4ff', 'HULL', `${Math.ceil(state.ship.hull)}`);

    // Cargo breakdown, top-right under the counts.
    let cy = 66;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    for (const [key, label] of Object.entries(RESOURCE_LABELS)) {
      const amount = state.resources[key];
      if (amount <= 0) continue;
      ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
      ctx.fillRect(width - pad - 150, cy - 12, 150, 17);
      ctx.fillStyle = '#dfe6ff';
      ctx.fillText(`${label}: ${amount}`, width - pad - 6, cy);
      cy += 20;
    }

    // Hint line, bottom centre: the next thing worth doing.
    let hint = '';
    if (state.complete) hint = 'Survey complete — welcome home, Cartographer.';
    else if (state.docked) hint = 'Docked — refuelling and repairing. Fly out when ready.';
    else if (state.scanning) hint = 'Hold position — the surveyor is working.';
    else if (state.ship.fuel < LOW_FUEL) hint = '⚠ Fuel low — return to Beacon Station (blue ring) to refuel.';
    else hint = 'WASD / arrows to fly · E to scan near a planet · click the map to set a waypoint · F autopilot';
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.72)';
    ctx.fillRect(width / 2 - tw / 2 - 10, height - 34, tw + 20, 24);
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText(hint, width / 2, height - 17);
  }

  function drawLog(state) {
    const pad = 16;
    const lineH = 19;
    const panelW = 380;
    const panelH = 34 + state.log.length * lineH;
    const y0 = height - panelH - 48;
    ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
    ctx.fillRect(pad, y0, panelW, panelH);
    ctx.strokeStyle = 'rgba(160, 180, 230, 0.25)';
    ctx.strokeRect(pad + 0.5, y0 + 0.5, panelW, panelH);
    ctx.font = '700 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f2c14e';
    ctx.fillText('SURVEY LOG', pad + 12, y0 + 20);
    ctx.font = '12px system-ui, sans-serif';
    state.log.forEach((entry, i) => {
      ctx.fillStyle = i === 0 ? '#ffffff' : 'rgba(223, 230, 255, 0.75)';
      const text = `Sol ${entry.sol} — ${entry.text}`;
      ctx.fillText(text.length > 62 ? text.slice(0, 61) + '…' : text, pad + 12, y0 + 20 + (i + 1) * lineH, panelW - 24);
    });
  }

  function drawMinimap(state, time) {
    const size = 168;
    const x0 = width - size - 16;
    const y0 = height - size - 48;
    const scale = size / (WORLD_RADIUS * 2);
    ctx.fillStyle = 'rgba(8, 12, 24, 0.78)';
    ctx.fillRect(x0, y0, size, size);
    ctx.strokeStyle = 'rgba(160, 180, 230, 0.35)';
    ctx.strokeRect(x0 + 0.5, y0 + 0.5, size, size);
    const cx = x0 + size / 2;
    const cy = y0 + size / 2;
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
    const bp = beaconPosition(time);
    ctx.fillStyle = '#9fc4ff';
    ctx.beginPath();
    ctx.arc(cx + bp.x * scale, cy + bp.y * scale, 3, 0, Math.PI * 2);
    ctx.fill();
    for (const body of BODIES) {
      const p = bodyPosition(body, time);
      ctx.fillStyle = state.discovered[body.id] ? '#8fe3a0' : body.colour;
      ctx.beginPath();
      ctx.arc(cx + p.x * scale, cy + p.y * scale, state.discovered[body.id] ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx + state.ship.x * scale, cy + state.ship.y * scale, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#dfe6ff';
    ctx.fillText('AURELIA SYSTEM', x0, y0 - 6);
  }

  function drawOverlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(4, 6, 14, 0.72)';
    ctx.fillRect(0, 0, width, height);
    const panelW = 620;
    const panelH = 150 + lines.length * 26;
    const x0 = (width - panelW) / 2;
    const y0 = (height - panelH) / 2;
    ctx.fillStyle = 'rgba(10, 16, 32, 0.95)';
    ctx.fillRect(x0, y0, panelW, panelH);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(x0 + 1, y0 + 1, panelW - 2, panelH - 2);
    ctx.textAlign = 'center';
    ctx.font = '700 30px system-ui, sans-serif';
    ctx.fillStyle = accent;
    ctx.fillText(title, width / 2, y0 + 56);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#dfe6ff';
    lines.forEach((line, i) => ctx.fillText(line, width / 2, y0 + 96 + i * 26));
  }

  function drawTitle(state, best, time) {
    drawOverlay(
      'STARLIGHT CARTOGRAPHER',
      [
        'Pilot the survey ship Wayfarer across the Aurelia system.',
        'Chart all seven bodies — Ember, Verdant, Shard, Rust, Pale, the Drift and Halo —',
        'then bring the survey home to Beacon Station.',
        '',
        'WASD / arrows — fly      E — scan (hold position)',
        'Click — set waypoint      F — autopilot      + / − — zoom',
        'Fuel burns when you thrust. Dock at Beacon to refuel and repair.',
        best > 0 ? `Best survey so far: ${best} points` : 'Your first survey awaits.',
        '',
        'Press SPACE or click to launch',
      ],
      '#f2c14e',
    );
  }

  /** Paint one frame. `view` carries the camera, zoom, waypoint and flags. */
  function draw(state, screen, best, view) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const time = state.time;
    const camera = screen === SCREEN_TITLE ? { x: 0, y: 0 } : { x: state.ship.x, y: state.ship.y };
    const zoom = screen === SCREEN_TITLE ? 0.55 : view.zoom;
    drawStarfield(camera, time);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    // Dust motes drift with the world, so speed is visible even in the dark.
    ctx.fillStyle = 'rgba(200, 215, 255, 0.25)';
    for (const mote of dust) {
      ctx.fillRect(mote.x, mote.y, mote.size, mote.size);
    }
    drawStar(ctx, time);
    const beacon = beaconPosition(time);
    // The beacon's name hides when it drifts under the cargo panel, top-right.
    const beaconScreenX = (beacon.x - camera.x) * zoom + width / 2;
    const beaconScreenY = (beacon.y - camera.y) * zoom + height / 2;
    const beaconLabelClear = !(beaconScreenX > width - 280 && beaconScreenY < 150);
    for (const body of BODIES) {
      const pos = bodyPosition(body, time);
      drawBody(ctx, body, pos, time, !!state.discovered[body.id], state.scanning && state.scanning.id === body.id ? state.scanning : null);
    }
    drawBeacon(ctx, beacon, state.docked, time, beaconLabelClear);
    // Waypoint: a dotted line and a pulsing marker where the ship is headed.
    if (view.waypoint) {
      ctx.strokeStyle = 'rgba(127, 212, 255, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(state.ship.x, state.ship.y);
      ctx.lineTo(view.waypoint.x, view.waypoint.y);
      ctx.stroke();
      ctx.setLineDash([]);
      const pulse = 6 + Math.sin(time * 5) * 2;
      ctx.strokeStyle = '#7fd4ff';
      ctx.beginPath();
      ctx.arc(view.waypoint.x, view.waypoint.y, pulse + 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(view.waypoint.x - 8, view.waypoint.y);
      ctx.lineTo(view.waypoint.x + 8, view.waypoint.y);
      ctx.moveTo(view.waypoint.x, view.waypoint.y - 8);
      ctx.lineTo(view.waypoint.x, view.waypoint.y + 8);
      ctx.stroke();
    }
    drawShip(ctx, state.ship, view.thrusting, time);
    // Scan beam: a line from the ship to the body being surveyed.
    if (state.scanning) {
      const body = BODIES.find((b) => b.id === state.scanning.id);
      const pos = bodyPosition(body, time);
      ctx.strokeStyle = `rgba(143, 227, 160, ${0.35 + 0.4 * Math.abs(Math.sin(state.scanPulse * 6))})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(state.ship.x, state.ship.y);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    }
    ctx.restore();

    // Screen-space layers: HUD, log, minimap, then the menu overlays.
    if (screen === SCREEN_TITLE) {
      drawTitle(state, best, time);
      return;
    }
    drawHud(state, BODIES.filter((b) => state.discovered[b.id]).length, best);
    drawLog(state);
    drawMinimap(state, time);
    if (state.hitFlash > 0) {
      ctx.fillStyle = `rgba(255, 60, 40, ${state.hitFlash * 0.18})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (screen === SCREEN_PAUSED) {
      drawOverlay('PAUSED', ['The Wayfarer holds position.', 'Press ESC or SPACE to resume.'], '#7fd4ff');
    } else if (screen === SCREEN_OVER) {
      const why = state.wrecked ? 'The Wayfarer broke apart.' : 'Fuel exhausted — adrift in the dark.';
      drawOverlay('SURVEY ENDED', [
        why,
        `Bodies charted: ${BODIES.filter((b) => state.discovered[b.id]).length} of ${BODIES.length} · Cargo: ${Object.values(state.resources).reduce((s, v) => s + v, 0)} units`,
        `Final score: ${state.score} · Best: ${Math.max(best, state.score)}`,
        '',
        'Press SPACE to fly again',
      ], '#ff6b5e');
    } else if (screen === SCREEN_COMPLETE) {
      drawOverlay('SURVEY COMPLETE', [
        'All seven bodies of the Aurelia system are charted.',
        `Cargo brought home: ${Object.values(state.resources).reduce((s, v) => s + v, 0)} units · Final score: ${state.score}`,
        `Best: ${Math.max(best, state.score)}`,
        '',
        'Press SPACE to chart it again',
      ], '#8fe3a0');
    }
  }

  return { draw, resize };
}
