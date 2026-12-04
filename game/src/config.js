// Starlight Cartographer — tuning and the shape of the Aurelia system.
// All distances are world units, all times seconds, all speeds units/second.
export const STEP = 1 / 60;
export const WORLD_RADIUS = 2600;
export const BEST_KEY = 'starlight-cartographer-best';

// The ship: how it flies, how much it carries, how fast it breaks.
export const SHIP = {
  radius: 14,
  turnRate: 2.6,
  thrust: 260,
  brake: 200,
  maxSpeed: 320,
  // Cruise speed: the autopilot only burns to hold this, so a leg costs a
  // few units of fuel instead of the whole tank; full thrust is for the pilot.
  cruiseSpeed: 200,
  fuelMax: 100,
  // Fuel burned per second of full thrust; coasting is free.
  thrustFuel: 2.6,
  hullMax: 100,
  // Hull lost per second while scraping a body, and per hard impact.
  scrapeHull: 14,
  impactHull: 22,
  // Docking range around Beacon Station: refuel and repair happen here.
  dockRange: 130,
  // How close the ship must be to start a scan, and how long a scan takes.
  // The range is generous on purpose: a body drifts while it is scanned.
  scanRange: 190,
  scanSeconds: 2.0,
  // Refuel / repair rates per second while docked.
  refuelRate: 22,
  repairRate: 18,
};

// Mission clock: one sol is 90 seconds of flight time.
export const SOL_SECONDS = 90;

// Fuel below this line is a warning: the HUD says so and the pilot should head home.
export const LOW_FUEL = 25;

// A body worth reaching: name, colour, orbit, size, what it yields.
export const BODIES = [
  {
    id: 'ember',
    name: 'Ember',
    kind: 'planet',
    colour: '#e8703a',
    orbit: 620,
    orbitSpeed: 0.055,
    startAngle: 0.4,
    radius: 64,
    resource: 'helium',
    resourceLabel: 'Helium-3',
    amount: 42,
    blurb: 'A scorched ember world. Its thin air glows with Helium-3 — the fuel the outer system runs on.',
  },
  {
    id: 'verdant',
    name: 'Verdant',
    kind: 'planet',
    colour: '#4fae5f',
    orbit: 980,
    orbitSpeed: 0.038,
    startAngle: 2.2,
    radius: 78,
    resource: 'biomass',
    resourceLabel: 'Xenoflora samples',
    amount: 35,
    blurb: 'Clouds part over green seas. Spore forests drift in the shallows — living samples worth more than ore.',
  },
  {
    id: 'shard',
    name: 'Shard',
    kind: 'planet',
    colour: '#7fb2e8',
    orbit: 1340,
    orbitSpeed: 0.028,
    startAngle: 4.1,
    radius: 58,
    resource: 'crystal',
    resourceLabel: 'Sky crystals',
    amount: 28,
    blurb: 'A cracked ice giant. Crystal spires jut from frozen methane seas and hum when the scanners pass.',
  },
  {
    id: 'rust',
    name: 'Rust',
    kind: 'planet',
    colour: '#c05a3c',
    orbit: 1680,
    orbitSpeed: 0.021,
    startAngle: 1.1,
    radius: 70,
    resource: 'ore',
    resourceLabel: 'Ferric ore',
    amount: 50,
    blurb: 'Red dunes under a thin sky. Ancient riverbeds, rich in ferric ore — the bones of old industry.',
  },
  {
    id: 'pale',
    name: 'Pale',
    kind: 'moon',
    colour: '#cfd6e4',
    orbit: 1990,
    orbitSpeed: 0.016,
    startAngle: 5.3,
    radius: 46,
    resource: 'data',
    resourceLabel: 'Old survey data',
    amount: 30,
    blurb: 'A pale moon with a dead beacon. Its black box still holds the last survey of the outer dark.',
  },
  {
    id: 'drift',
    name: 'The Drift',
    kind: 'station',
    colour: '#e8c85a',
    orbit: 2260,
    orbitSpeed: 0.012,
    startAngle: 3.0,
    radius: 40,
    resource: 'relic',
    resourceLabel: 'Precursor relic',
    amount: 24,
    blurb: 'A derelict ring station, cold for a century. Something inside still answers a ping — a precursor relic.',
  },
  {
    id: 'halo',
    name: 'Halo',
    kind: 'planet',
    colour: '#9a7fe8',
    orbit: 2480,
    orbitSpeed: 0.009,
    startAngle: 0.05,
    radius: 88,
    resource: 'gas',
    resourceLabel: 'Halo gases',
    amount: 38,
    blurb: 'A ringed giant at the edge of the chart. Its halo siphons rare gases found nowhere else in Aurelia.',
  },
];

// The star at the system's heart, and the home station that orbits close to it.
export const STAR = { name: 'Aurelia', radius: 150, colour: '#ffd27a' };
export const BEACON = {
  name: 'Beacon Station',
  orbit: 330,
  orbitSpeed: 0.09,
  startAngle: 1.8,
  radius: 34,
};

// What a finished survey is worth, and what a lost ship costs.
export const SCORE = {
  perDiscovery: 100,
  perResourceUnit: 2,
  returnBonus: 250,
  // A sol costs a little score, so dawdling is a real decision.
  perSol: 5,
};

// How far the camera may zoom, and how fast the starfield drifts behind it.
export const CAMERA = { zoomMin: 0.45, zoomMax: 1.4, zoomStep: 0.12 };
export const STARFIELD_COUNT = 420;
