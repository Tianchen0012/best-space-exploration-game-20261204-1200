// The world: where everything is, what has been found, and what happens next.
// The world advances in fixed steps. It knows nothing about the canvas or keys.
import { BEACON, BODIES, SCORE, SHIP, SOL_SECONDS, STAR, WORLD_RADIUS } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_DISCOVERED = 1 << 0;
export const EVENT_SCAN_START = 1 << 1;
export const EVENT_DOCKED = 1 << 2;
export const EVENT_STRANDED = 1 << 3;
export const EVENT_WRECKED = 1 << 4;
export const EVENT_COMPLETE = 1 << 5;
export const EVENT_HIT = 1 << 6;

export const MAX_LOG = 7;

/** A body's live position on its orbit at time `t` (seconds). */
export function bodyPosition(body, t) {
  const angle = body.startAngle + body.orbitSpeed * t;
  return { x: Math.cos(angle) * body.orbit, y: Math.sin(angle) * body.orbit };
}

export function beaconPosition(t) {
  const angle = BEACON.orbitSpeed * t + BEACON.startAngle;
  return { x: Math.cos(angle) * BEACON.orbit, y: Math.sin(angle) * BEACON.orbit };
}

/** The velocity of a body on its orbit at time `t` (units/second). */
export function bodyVelocity(body, t) {
  const angle = body.startAngle + body.orbitSpeed * t;
  const speed = body.orbitSpeed * body.orbit;
  return { x: -Math.sin(angle) * speed, y: Math.cos(angle) * speed };
}

export function beaconVelocity(t) {
  const angle = BEACON.orbitSpeed * t + BEACON.startAngle;
  const speed = BEACON.orbitSpeed * BEACON.orbit;
  return { x: -Math.sin(angle) * speed, y: Math.cos(angle) * speed };
}

function freshState() {
  return {
    time: 0,
    ship: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      fuel: SHIP.fuelMax,
      hull: SHIP.hullMax,
    },
    waypoint: null,
    autopilot: false,
    scanning: null,
    discovered: {},
    resources: { helium: 0, biomass: 0, crystal: 0, ore: 0, data: 0, relic: 0, gas: 0 },
    log: [],
    score: 0,
    docked: false,
    stranded: false,
    wrecked: false,
    complete: false,
    returned: false,
    hitFlash: 0,
    scanPulse: 0,
  };
}

export function createWorld(random) {
  const state = freshState();
  const stars = [];
  for (let i = 0; i < 420; i += 1) {
    stars.push({
      x: random.range(-WORLD_RADIUS, WORLD_RADIUS),
      y: random.range(-WORLD_RADIUS, WORLD_RADIUS),
      size: random.range(0.6, 2.2),
      twinkle: random.range(0, Math.PI * 2),
      layer: random.pick([0.25, 0.5, 0.8]),
    });
  }
  // A few drifting dust motes near the shipping lanes, for speed to read against.
  const dust = [];
  for (let i = 0; i < 160; i += 1) {
    dust.push({
      x: random.range(-WORLD_RADIUS, WORLD_RADIUS),
      y: random.range(-WORLD_RADIUS, WORLD_RADIUS),
      size: random.range(1, 2.4),
    });
  }

  function addLog(text) {
    const sol = Math.floor(state.time / SOL_SECONDS) + 1;
    state.log.unshift({ sol, time: state.time, text });
    if (state.log.length > MAX_LOG) state.log.length = MAX_LOG;
  }

  function reset() {
    const keep = freshState();
    Object.assign(state, keep);
    const start = beaconPosition(0);
    state.ship.x = start.x + BEACON.radius + SHIP.radius + 26;
    state.ship.y = start.y;
    addLog('Wayfarer launched from Beacon Station. Chart all seven bodies, then come home.');
  }

  function discoveredCount() {
    return BODIES.filter((b) => state.discovered[b.id]).length;
  }

  function resourceTotal() {
    return Object.values(state.resources).reduce((sum, v) => sum + v, 0);
  }

  function scoreNow() {
    const sols = Math.floor(state.time / SOL_SECONDS);
    return (
      discoveredCount() * SCORE.perDiscovery +
      resourceTotal() * SCORE.perResourceUnit +
      (state.returned ? SCORE.returnBonus : 0) -
      sols * SCORE.perSol
    );
  }

  /** Nearest undiscovered body to the ship, for the autopilot and the hint line. */
  function nearestUndiscovered() {
    let best = null;
    let bestDist = Infinity;
    for (const body of BODIES) {
      if (state.discovered[body.id]) continue;
      const p = bodyPosition(body, state.time);
      const d = Math.hypot(p.x - state.ship.x, p.y - state.ship.y);
      if (d < bestDist) {
        bestDist = d;
        best = body;
      }
    }
    return best;
  }

  /** One fixed step. `controls` is { thrust, brake, turn, scan, dock } from input. */
  function step(dt, controls) {
    if (state.complete || state.stranded || state.wrecked) return EVENT_NONE;
    let events = EVENT_NONE;
    state.time += dt;
    const ship = state.ship;

    // Steering: turn, then thrust along the nose. Fuel only burns while thrusting.
    ship.angle += controls.turn * 2.6 * dt;
    const thrusting = controls.thrust && ship.fuel > 0;
    if (thrusting) {
      ship.vx += Math.cos(ship.angle) * SHIP.thrust * dt;
      ship.vy += Math.sin(ship.angle) * SHIP.thrust * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuel * dt);
    }
    if (controls.brake) {
      const speed = Math.hypot(ship.vx, ship.vy);
      if (speed > 0) {
        const cut = Math.min(speed, SHIP.brake * dt);
        ship.vx -= (ship.vx / speed) * cut;
        ship.vy -= (ship.vy / speed) * cut;
      }
    }
    // Gentle drag and a speed cap keep the ship flyable instead of ballistic.
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.vx *= 1 - 0.02 * dt;
    ship.vy *= 1 - 0.02 * dt;
    ship.x += ship.vx * dt;
    ship.y += ship.vy * dt;

    // The star burns: drift too close and the hull cooks, a little at a time.
    // The scrape sets hitFlash low so the thud only sounds on a hard impact.
    const starDist = Math.hypot(ship.x, ship.y);
    if (starDist < STAR.radius + SHIP.radius + 8) {
      ship.hull -= SHIP.scrapeHull * dt;
      state.hitFlash = Math.max(state.hitFlash, 0.4);
      events |= EVENT_HIT;
    }
    // Bodies are solid: bump one and the hull pays, then bounce off.
    for (const body of BODIES) {
      const p = bodyPosition(body, state.time);
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      const min = body.radius + SHIP.radius;
      if (d < min && d > 0.01) {
        const nx = (ship.x - p.x) / d;
        const ny = (ship.y - p.y) / d;
        const into = ship.vx * nx + ship.vy * ny;
        if (into < 0) {
          ship.vx -= 1.7 * into * nx;
          ship.vy -= 1.7 * into * ny;
          if (into < -60) {
            ship.hull -= SHIP.impactHull;
            state.hitFlash = 1;
            events |= EVENT_HIT;
          }
        }
        ship.x = p.x + nx * min;
        ship.y = p.y + ny * min;
      }
    }
    if (ship.hull <= 0) {
      ship.hull = 0;
      state.wrecked = true;
      addLog('Hull failure. The Wayfarer is lost among the stars.');
      state.score = scoreNow();
      return events | EVENT_WRECKED;
    }

    // Docking at Beacon: close, slow, and the station does the rest.
    const beacon = beaconPosition(state.time);
    const beaconDist = Math.hypot(ship.x - beacon.x, ship.y - beacon.y);
    const wasDocked = state.docked;
    state.docked = beaconDist < SHIP.dockRange && speed < 60;
    if (state.docked && !wasDocked) {
      events |= EVENT_DOCKED;
      addLog('Docked at Beacon Station. Refuelling and repairs underway.');
    }
    if (state.docked) {
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.refuelRate * dt);
      ship.hull = Math.min(SHIP.hullMax, ship.hull + SHIP.repairRate * dt);
      if (discoveredCount() === BODIES.length && !state.returned) {
        state.returned = true;
        state.complete = true;
        state.score = scoreNow();
        addLog(`Survey complete. All seven bodies charted — ${resourceTotal()} units brought home.`);
        return events | EVENT_COMPLETE;
      }
    }

    // Scanning: hold near a body and the surveyor does its work.
    if (state.scanning) {
      const body = BODIES.find((b) => b.id === state.scanning.id);
      const p = bodyPosition(body, state.time);
      const d = Math.hypot(ship.x - p.x, ship.y - p.y);
      if (d > SHIP.scanRange + body.radius) {
        state.scanning = null;
        addLog(`Scan of ${body.name} interrupted — drifted out of range.`);
      } else {
        state.scanning.progress += dt / SHIP.scanSeconds;
        state.scanPulse += dt;
        if (state.scanning.progress >= 1) {
          state.discovered[body.id] = true;
          state.resources[body.resource] += body.amount;
          state.scanning = null;
          addLog(`${body.name} charted: +${body.amount} ${body.resourceLabel}. ${body.blurb}`);
          events |= EVENT_DISCOVERED;
        }
      }
    } else if (controls.scan) {
      for (const body of BODIES) {
        if (state.discovered[body.id]) continue;
        const p = bodyPosition(body, state.time);
        const d = Math.hypot(ship.x - p.x, ship.y - p.y);
        if (d < SHIP.scanRange + body.radius) {
          state.scanning = { id: body.id, progress: 0 };
          state.scanPulse = 0;
          events |= EVENT_SCAN_START;
          addLog(`Scanning ${body.name}… hold position.`);
          break;
        }
      }
    }

    // Out of fuel and out of reach: the mission ends where the ship stops.
    if (ship.fuel <= 0 && !state.docked && speed < 8) {
      state.stranded = true;
      addLog('Fuel exhausted, adrift in the dark. The survey ends here.');
      state.score = scoreNow();
      return events | EVENT_STRANDED;
    }
    state.score = scoreNow();
    state.hitFlash = Math.max(0, state.hitFlash - dt * 2);
    return events;
  }

  reset();
  return {
    state,
    stars,
    dust,
    reset,
    step,
    addLog,
    discoveredCount,
    resourceTotal,
    nearestUndiscovered,
    scoreNow,
  };
}
