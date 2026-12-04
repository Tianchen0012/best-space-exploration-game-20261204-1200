// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play,
// paused, survey ended and survey complete.
//
// ?seed=N fixes the starfield. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPLETE, EVENT_DISCOVERED, EVENT_DOCKED, EVENT_HIT, EVENT_STRANDED, EVENT_WRECKED } from './world.js';
import { ACTION_AUTOPILOT, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_ZOOM_IN, ACTION_ZOOM_OUT, createInput } from './input.js';
import { createAudio } from './audio.js';
import { arrivedAt, steerToward } from './ship.js';
import { createRenderer, SCREEN_COMPLETE, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, world.stars, world.dust);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts one visit.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, {
      zoom: scene.zoom,
      waypoint: scene.waypoint,
      thrusting: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let zoom = 0.85;
  let waypoint = null;
  let autopilot = false;
  let muted = false;

  // The camera's screen-to-world map, so a click on the map becomes a waypoint.
  input.setToWorld((sx, sy) => {
    const rect = canvas.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    return {
      x: world.state.ship.x + (sx - cx) / zoom,
      y: world.state.ship.y + (sy - cy) / zoom,
    };
  });

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    waypoint = null;
    autopilot = false;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Chart all seven bodies, then return to Beacon Station.');
  }

  function endGame(complete) {
    screen = complete ? SCREEN_COMPLETE : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(complete ? `Survey complete. Score ${world.state.score}.` : `Survey ended. Score ${world.state.score}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (actions & ACTION_ZOOM_IN) zoom = Math.min(1.4, zoom + 0.12);
    if (actions & ACTION_ZOOM_OUT) zoom = Math.max(0.45, zoom - 0.12);
    if (actions & ACTION_AUTOPILOT && screen === SCREEN_PLAY) {
      autopilot = !autopilot;
      announce(autopilot ? 'Autopilot on — flying to the waypoint.' : 'Autopilot off — manual control.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_COMPLETE)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { thrust: false, brake: false, turn: 0, scan: false, dock: false });
      return;
    }
    const clicked = input.takeWaypoint();
    if (clicked) {
      waypoint = clicked;
      autopilot = true;
      announce('Waypoint set. Autopilot engaged.');
    }
    let controls = input.controls();
    if (autopilot && waypoint && screen === SCREEN_PLAY) {
      const leg = steerToward(world.state.ship, waypoint, 60);
      controls = { ...leg, scan: controls.scan };
      if (arrivedAt(world.state.ship, waypoint, 60)) {
        waypoint = null;
        autopilot = false;
      }
    }
    const events = world.step(STEP, controls);
    audio.thrust(screen === SCREEN_PLAY && controls.thrust && world.state.ship.fuel > 0);
    if (events & EVENT_DISCOVERED) audio.discovered();
    // Only a hard impact thuds: scraping the star sets the flash low on purpose.
    if ((events & EVENT_HIT) && world.state.hitFlash >= 0.95) audio.hit();
    if (events & EVENT_DOCKED) audio.docked();
    if (events & EVENT_COMPLETE) {
      audio.complete();
      endGame(true);
    } else if (events & (EVENT_STRANDED | EVENT_WRECKED)) {
      endGame(false);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { zoom, waypoint, thrusting: input.controls().thrust });
  }

  // Leaving the tab pauses a running game rather than letting the ship drift unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Cartographer. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
