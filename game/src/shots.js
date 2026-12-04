// Screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by the same
// autopilot a player could use, so every frame is what a short game really
// looks like and the same seed always gives the same frame.
import { BODIES, SHIP, STEP } from './config.js';
import { beaconPosition, beaconVelocity, bodyPosition, bodyVelocity, EVENT_DISCOVERED } from './world.js';
import { arrivedAt, steerToward } from './ship.js';
import { SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 4;
const PLAY_SECONDS = 240;
const END_LIMIT_SECONDS = 900;
// Below this fuel the autopilot goes home to Beacon before the next leg.
const REFUEL_BELOW = 35;
const REFUEL_UNTIL = 90;

/** Pick the next leg: the nearest uncharted body, or Beacon once all are done. */
function nextTarget(world) {
  const state = world.state;
  const body = world.nearestUndiscovered();
  if (body) {
    const pos = bodyPosition(body, state.time);
    const vel = bodyVelocity(body, state.time);
    const stopAt = body.radius + SHIP.scanRange * 0.7;
    return { kind: 'body', id: body.id, x: pos.x, y: pos.y, vx: vel.x, vy: vel.y, stopAt, scanRadius: stopAt };
  }
  const pos = beaconPosition(state.time);
  const vel = beaconVelocity(state.time);
  return { kind: 'beacon', x: pos.x, y: pos.y, vx: vel.x, vy: vel.y, stopAt: 60, scanRadius: 60 };
}

/** One autopilot step: fly the current leg, scan on arrival, then move on.
 * `ctx` carries the departure leg: after a scan the ship sits close beside a
 * planet, and the direct line to the next body can run straight through it,
 * so the pilot first flies clear of the body it just charted. */
export function autopilotStep(world, ctx = {}) {
  const state = world.state;
  // Departing: fly radially away from the body just charted until clear.
  if (ctx.depart) {
    const body = BODIES.find((b) => b.id === ctx.depart);
    if (body) {
      const pos = bodyPosition(body, state.time);
      const dist = Math.hypot(state.ship.x - pos.x, state.ship.y - pos.y);
      if (dist < body.radius + 300) {
        const away = { x: state.ship.x - pos.x, y: state.ship.y - pos.y };
        const len = Math.hypot(away.x, away.y) || 1;
        const clear = {
          x: pos.x + (away.x / len) * (body.radius + 350),
          y: pos.y + (away.y / len) * (body.radius + 350),
        };
        return steerToward(state.ship, clear, 40);
      }
    }
    ctx.depart = null;
  }
  // While a scan runs, hold station beside the body so it never slips out
  // of range: match its velocity and only correct the drift from it.
  if (state.scanning) {
    const body = BODIES.find((b) => b.id === state.scanning.id);
    const pos = bodyPosition(body, state.time);
    const vel = bodyVelocity(body, state.time);
    const follow = steerToward(state.ship, { x: pos.x, y: pos.y, vx: vel.x, vy: vel.y, follow: true, holdAt: body.radius + 120 }, 0);
    return { ...follow, scan: true };
  }
  // Low on fuel: go home, dock, and wait until the tanks are full again.
  if (state.ship.fuel < REFUEL_BELOW || (state.docked && state.ship.fuel < REFUEL_UNTIL)) {
    if (state.docked) return { thrust: false, brake: true, turn: 0, scan: false, dock: false };
    const pos = beaconPosition(state.time);
    const vel = beaconVelocity(state.time);
    return steerToward(state.ship, { x: pos.x, y: pos.y, vx: vel.x, vy: vel.y, stopAt: 60 }, 60);
  }
  const target = nextTarget(world);
  if (!target) return { thrust: false, brake: false, turn: 0, scan: false, dock: false };
  const controls = steerToward(state.ship, target, target.scanRadius);
  // Arrived at a body: hold still and scan.
  if (target.kind === 'body' && arrivedAt(state.ship, target, target.scanRadius)) {
    return { thrust: false, brake: true, turn: 0, scan: true, dock: false };
  }
  return controls;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { thrust: false, brake: false, turn: 0, scan: false, dock: false });
    return { screen: SCREEN_TITLE, best: 0, zoom: 0.55, waypoint: null };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let events = 0;
  const ctx = { depart: null };
  const seen = new Set();
  for (let i = 0; i < limit / STEP; i += 1) {
    events = world.step(STEP, autopilotStep(world, ctx));
    // A discovery leaves the ship beside a planet: depart clear of it first.
    if (events & EVENT_DISCOVERED) {
      for (const body of BODIES) {
        if (world.state.discovered[body.id] && !seen.has(body.id)) {
          seen.add(body.id);
          ctx.depart = body.id;
        }
      }
    }
    if (world.state.complete || world.state.stranded || world.state.wrecked) break;
    // Mid-play stops the moment the second body is charted, so the frame shows
    // the ship beside a planet it just surveyed, log and cargo already growing.
    if (name === 'play' && world.discoveredCount() >= 2) break;
  }
  const state = world.state;
  if (state.complete) return { screen: SCREEN_COMPLETE, best: state.score, zoom: 0.8, waypoint: null };
  if (state.stranded || state.wrecked) return { screen: SCREEN_OVER, best: state.score, zoom: 0.8, waypoint: null };
  // Mid-play: show the ship near its next target with a waypoint line.
  const target = nextTarget(world);
  return { screen: SCREEN_PLAY, best: state.score, zoom: 0.85, waypoint: target ? { x: target.x, y: target.y } : null };
}
