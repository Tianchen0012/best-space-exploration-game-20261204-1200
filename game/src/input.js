// Keyboard and mouse: what the player is holding, and what they just pressed.
// The game reads it once a frame; actions are consumed so a keypress fires once.
import { CAMERA } from './config.js';

export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_MUTE = 1 << 2;
export const ACTION_AUTOPILOT = 1 << 3;
export const ACTION_ZOOM_IN = 1 << 4;
export const ACTION_ZOOM_OUT = 1 << 5;

const TURN_KEYS = new Set(['ArrowLeft', 'KeyA']);
const TURN_RIGHT_KEYS = new Set(['ArrowRight', 'KeyD']);
const THRUST_KEYS = new Set(['ArrowUp', 'KeyW']);
const BRAKE_KEYS = new Set(['ArrowDown', 'KeyS']);
const SCAN_KEYS = new Set(['KeyE']);

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let zoom = 1;
  // Converts a screen pixel into world coordinates; main.js sets it once the
  // camera exists, so a click on the map can become a waypoint.
  let toWorld = (x, y) => ({ x, y });
  let waypoint = null;
  let waypointSet = false;

  function keyDown(event) {
    // Arrows and Space would scroll the page; the game owns them instead.
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space' || event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'Escape' || event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyF') actions |= ACTION_AUTOPILOT;
    if (event.code === 'Equal' || event.code === 'NumpadAdd') actions |= ACTION_ZOOM_IN;
    if (event.code === 'Minus' || event.code === 'NumpadSubtract') actions |= ACTION_ZOOM_OUT;
  }

  function keyUp(event) {
    keys.delete(event.code);
  }

  function mouseDown(event) {
    const rect = canvas.getBoundingClientRect();
    waypoint = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    waypointSet = true;
  }

  function wheel(event) {
    event.preventDefault();
    zoom = Math.min(CAMERA.zoomMax, Math.max(CAMERA.zoomMin, zoom + (event.deltaY < 0 ? CAMERA.zoomStep : -CAMERA.zoomStep)));
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousedown', mouseDown);
  canvas.addEventListener('wheel', wheel, { passive: false });

  /** Held keys as flight controls for this frame. */
  function controls() {
    let turn = 0;
    for (const code of keys) {
      if (TURN_KEYS.has(code)) turn -= 1;
      if (TURN_RIGHT_KEYS.has(code)) turn += 1;
    }
    let thrust = false;
    let brake = false;
    let scan = false;
    for (const code of keys) {
      if (THRUST_KEYS.has(code)) thrust = true;
      if (BRAKE_KEYS.has(code)) brake = true;
      if (SCAN_KEYS.has(code)) scan = true;
    }
    return { thrust, brake, turn, scan, dock: false };
  }

  /** Actions pressed since the last call; each fires once. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** A waypoint the player clicked since the last call, or null. */
  function takeWaypoint() {
    if (!waypointSet) return null;
    waypointSet = false;
    return waypoint;
  }

  return {
    controls,
    takeActions,
    takeWaypoint,
    setToWorld(fn) {
      toWorld = fn;
    },
    getZoom() {
      return zoom;
    },
    setZoom(value) {
      zoom = value;
    },
  };
}
