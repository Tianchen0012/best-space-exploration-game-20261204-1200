// Ship handling: turning toward a point and knowing when to burn.
// Used by the mouse waypoint autopilot and by the screenshot autopilot,
// so both fly the ship the same way a player would.
import { SHIP } from './config.js';

/** Shortest signed angle from `from` to `to`, in (-PI, PI]. */
export function angleDifference(from, to) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Controls that fly the ship to `target` ({x, y}, optionally {vx, vy} for a
 * moving body) and arrive gently: the ship's velocity blends into the
 * target's as it closes, so it coasts in and stops instead of circling its
 * target at full speed. Thrust fires only when the nose points along the
 * velocity the ship still needs, so a leg costs a few units of fuel instead
 * of the whole tank.
 *
 * `target.stopAt` is the distance from the target's centre where the ship
 * should already be slow (a planet's surface, a station's ring): the closing
 * speed is counted from there, so the ship never flips around at full speed
 * and slams into the body it came to scan.
 *
 * `target.follow` instead matches the target's velocity and only corrects
 * the drift from it, so the ship holds station beside a moving body while
 * a scan runs. Returns { thrust, brake, turn }.
 */
export function steerToward(ship, target, arriveRadius) {
  // The line to the target's current position: the direction the ship must
  // close along. A lead point would only make the ship trail a moving body
  // at the same speed and never close the last gap.
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);

  let desVx;
  let desVy;
  if (target.follow) {
    // Hold station: the body's velocity, plus a radial correction that keeps
    // the ship at `holdAt` from the body's centre — pulled in when it drifts
    // out, pushed off when it drifts too close, never into the surface.
    const holdAt = target.holdAt ?? 0;
    const radial = dist - holdAt;
    const pullMag = Math.abs(radial) < 5 ? 0 : Math.min(50, Math.abs(radial) * 0.3);
    const pullDir = radial > 0 ? 1 : -1;
    desVx = (target.vx ?? 0) + (dist > 0.01 ? (dx / dist) * pullMag * pullDir : 0);
    desVy = (target.vy ?? 0) + (dist > 0.01 ? (dy / dist) * pullMag * pullDir : 0);
  } else {
    // Rendezvous: the body's velocity plus a closing speed along the line
    // to it, shrinking with the distance. The closing speed is counted from
    // `stopAt` (a planet's surface, a station's ring), so the ship is
    // already slow when it gets there instead of flipping around at full
    // speed and slamming into the body it came to scan. The floor stays
    // low and the deadband tight: a ship trailing a planet on the same
    // orbit must still close the last few dozen units.
    const stopAt = target.stopAt ?? 0;
    // Capped well below cruise speed: at high speed the ship cannot turn
    // fast enough to track a moving planet and clips its limb instead.
    const closing = Math.min(120, Math.max(15, (dist - stopAt) * 0.6));
    desVx = (target.vx ?? 0) + (dist > 0.01 ? (dx / dist) * closing : 0);
    desVy = (target.vy ?? 0) + (dist > 0.01 ? (dy / dist) * closing : 0);
  }
  const errX = desVx - ship.vx;
  const errY = desVy - ship.vy;
  const err = Math.hypot(errX, errY);
  if (err < 3) {
    return { thrust: false, brake: dist < arriveRadius && speed > 40, turn: 0, scan: false, dock: false };
  }
  const wanted = Math.atan2(errY, errX);
  const diff = angleDifference(ship.angle, wanted);
  const turn = Math.abs(diff) < 0.1 ? 0 : diff > 0 ? 1 : -1;
  // No separate brake here: the velocity match already slows the ship by
  // thrusting backwards, and a brake would only cut the steering that keeps
  // the nose on a moving planet while it does so.
  const thrust = Math.abs(diff) < 0.7;
  return { thrust, brake: false, turn, scan: false, dock: false };
}

/** True when the ship is close enough to `point` to call the leg done. */
export function arrivedAt(ship, point, radius) {
  return Math.hypot(ship.x - point.x, ship.y - point.y) < radius;
}
