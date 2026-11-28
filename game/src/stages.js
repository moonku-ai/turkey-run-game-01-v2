// stages.js — the four-stage room graph: Farmyard -> Barn -> Kitchen -> Dining Room.
// Each stage is data only: walls, hide spots, ovens, gravy, pickups, enemy spawns,
// patrol routes, player spawn, exit gate, and the stage objective.
// Coordinates are in the 1280x720 playfield. Border walls are added by buildStage().
import { mulberry32 } from './util.js';

const W = 1280, H = 720, B = 24; // border thickness

function border() {
  return [
    { x: 0, y: 0, w: W, h: B },
    { x: 0, y: H - B, w: W, h: B },
    { x: 0, y: 0, w: B, h: H },
    { x: W - B, y: 0, w: B, h: H },
  ];
}

// Pickup factory helpers.
const corn = (x, y) => ({ kind: 'corn', x, y, taken: false });
const feather = (x, y) => ({ kind: 'feather', x, y, taken: false });
const heart = (x, y) => ({ kind: 'heart', x, y, taken: false });
const pie = (x, y) => ({ kind: 'pie', x, y, taken: false });

const STAGE_DEFS = [
  {
    name: 'Farmyard',
    sub: 'Stage 1 — Senja di halaman peternakan',
    floor: 'yard',
    quota: 5,
    objective: 'Kumpulkan 5 jagung, lalu kabur ke gerbang timur',
    playerSpawn: { x: 90, y: 360 },
    exit: { x: 1212, y: 300, w: 44, h: 120 },
    walls: [
      { x: 300, y: 90, w: 190, h: 26 },   // fence pen A
      { x: 300, y: 90, w: 26, h: 150 },
      { x: 300, y: 214, w: 120, h: 26 },
      { x: 640, y: 470, w: 220, h: 26 },  // fence pen B
      { x: 640, y: 470, w: 26, h: 130 },
      { x: 640, y: 574, w: 130, h: 26 },
      { x: 880, y: 110, w: 26, h: 190 },  // silo wall
      { x: 880, y: 110, w: 150, h: 26 },
    ],
    hides: [
      { kind: 'hay', x: 360, y: 330, r: 42 },
      { kind: 'barrel', x: 980, y: 560, r: 34 },
    ],
    ovens: [],
    gravy: [],
    pickups: [
      corn(200, 160), corn(430, 150), corn(560, 330), corn(760, 620),
      corn(1020, 220), corn(1120, 470), corn(180, 560), feather(520, 620),
    ],
    enemies: [
      {
        kind: 'farmer', x: 700, y: 200, dir: 0,
        patrol: [{ x: 700, y: 200 }, { x: 1000, y: 200 }, { x: 1000, y: 480 }, { x: 700, y: 480 }],
      },
    ],
  },
  {
    name: 'Barn',
    sub: 'Stage 2 — Malam di dalam lumbung',
    floor: 'barn',
    quota: 4,
    objective: 'Kumpulkan 4 jagung — awas anjing penjaga!',
    playerSpawn: { x: 90, y: 360 },
    exit: { x: 1212, y: 300, w: 44, h: 120 },
    walls: [
      { x: 280, y: 90, w: 26, h: 220 },   // stall 1
      { x: 280, y: 90, w: 200, h: 26 },
      { x: 280, y: 284, w: 150, h: 26 },
      { x: 620, y: 420, w: 26, h: 180 },  // stall 2
      { x: 620, y: 420, w: 220, h: 26 },
      { x: 620, y: 574, w: 140, h: 26 },
      { x: 900, y: 90, w: 26, h: 200 },   // hay loft wall
      { x: 900, y: 90, w: 160, h: 26 },
      { x: 480, y: 200, w: 26, h: 180 },
    ],
    hides: [
      { kind: 'hay', x: 380, y: 420, r: 42 },
      { kind: 'pumpkin', x: 1080, y: 560, r: 38 },
      { kind: 'barrel', x: 160, y: 130, r: 34 },
    ],
    ovens: [],
    gravy: [],
    pickups: [
      corn(200, 620), corn(420, 170), corn(760, 300), corn(1010, 420),
      corn(1140, 150), feather(560, 560), heart(1120, 620),
    ],
    enemies: [
      {
        kind: 'farmer', x: 560, y: 150, dir: Math.PI / 2,
        patrol: [{ x: 560, y: 150 }, { x: 560, y: 520 }, { x: 980, y: 520 }, { x: 980, y: 150 }],
      },
      {
        kind: 'dog', x: 900, y: 380, dir: Math.PI,
        patrol: [{ x: 900, y: 380 }, { x: 420, y: 380 }, { x: 420, y: 560 }, { x: 900, y: 560 }],
      },
    ],
  },
  {
    name: 'Kitchen',
    sub: 'Stage 3 — Dapur: oven panas & koki',
    floor: 'kitchen',
    quota: 4,
    objective: 'Kumpulkan 4 jagung — jauhi oven yang menyala!',
    playerSpawn: { x: 90, y: 360 },
    exit: { x: 1212, y: 300, w: 44, h: 120 },
    walls: [
      { x: 260, y: 90, w: 260, h: 26 },   // counter A
      { x: 260, y: 90, w: 26, h: 150 },
      { x: 260, y: 214, w: 120, h: 26 },
      { x: 700, y: 470, w: 260, h: 26 },  // counter B
      { x: 700, y: 470, w: 26, h: 130 },
      { x: 700, y: 574, w: 140, h: 26 },
      { x: 920, y: 90, w: 26, h: 200 },   // pantry
      { x: 920, y: 90, w: 140, h: 26 },
    ],
    hides: [
      { kind: 'barrel', x: 180, y: 560, r: 34 },
      { kind: 'pumpkin', x: 1060, y: 150, r: 38 },
    ],
    ovens: [
      { x: 560, y: 96, w: 110, h: 70, heat: 0 },
      { x: 1060, y: 480, w: 110, h: 70, heat: 0 },
    ],
    gravy: [
      { x: 480, y: 380, w: 150, h: 70 },
    ],
    pickups: [
      corn(200, 160), corn(430, 330), corn(760, 180), corn(1000, 330),
      corn(1150, 620), feather(620, 620), heart(170, 300),
    ],
    enemies: [
      {
        kind: 'chef', x: 620, y: 300, dir: 0,
        patrol: [{ x: 620, y: 300 }, { x: 1000, y: 300 }, { x: 1000, y: 520 }, { x: 620, y: 520 }],
      },
      {
        kind: 'farmer', x: 400, y: 520, dir: -Math.PI / 2,
        patrol: [{ x: 400, y: 520 }, { x: 400, y: 150 }, { x: 900, y: 150 }],
      },
    ],
  },
  {
    name: 'Dining Room',
    sub: 'Stage 4 — Meja Thanksgiving terakhir',
    floor: 'dining',
    quota: 3,
    objective: 'Ambil 3 jagung, rebut pie, lalu lari ke hutan!',
    playerSpawn: { x: 90, y: 360 },
    exit: { x: 1212, y: 300, w: 44, h: 120 },
    walls: [
      { x: 430, y: 240, w: 420, h: 34 },  // long dining table
      { x: 430, y: 240, w: 34, h: 200 },
      { x: 816, y: 240, w: 34, h: 200 },
      { x: 430, y: 440, w: 420, h: 34 },
      { x: 980, y: 90, w: 26, h: 190 },   // sideboard
      { x: 980, y: 90, w: 120, h: 26 },
      { x: 240, y: 520, w: 200, h: 26 },  // chairs row
    ],
    hides: [
      { kind: 'pumpkin', x: 90, y: 90, r: 38 },
      { kind: 'barrel', x: 1120, y: 600, r: 34 },
      { kind: 'hay', x: 150, y: 600, r: 42 },
    ],
    ovens: [
      { x: 1060, y: 96, w: 110, h: 70, heat: 0 },
    ],
    gravy: [
      { x: 300, y: 330, w: 90, h: 120 },
      { x: 900, y: 480, w: 130, h: 80 },
    ],
    pickups: [
      corn(200, 200), corn(640, 150), corn(1050, 400), corn(180, 620),
      feather(640, 560), pie(900, 340), heart(1120, 200),
    ],
    enemies: [
      {
        kind: 'chef', x: 640, y: 120, dir: Math.PI / 2,
        patrol: [{ x: 640, y: 120 }, { x: 1080, y: 120 }, { x: 1080, y: 560 }, { x: 640, y: 560 }],
      },
      {
        // Patrol shifted east (x=420): the west strip is the turkey's safe
        // pocket — both west hide spots sit >200px from every patrol leg,
        // so hiding there actually works instead of leading the searcher in.
        kind: 'farmer', x: 420, y: 120, dir: Math.PI / 2,
        patrol: [{ x: 420, y: 120 }, { x: 420, y: 620 }, { x: 900, y: 620 }],
      },
      {
        kind: 'dog', x: 1000, y: 300, dir: Math.PI,
        patrol: [{ x: 1000, y: 300 }, { x: 500, y: 300 }],
      },
    ],
  },
];

export const STAGE_COUNT = STAGE_DEFS.length;
export const PLAY_W = W;
export const PLAY_H = H;

// Build a fresh, mutable stage instance (deep copy of the definition).
export function buildStage(index, seed) {
  const def = STAGE_DEFS[index];
  const rng = mulberry32(seed + index * 7919);
  const stage = JSON.parse(JSON.stringify(def));
  stage.walls = [...border(), ...stage.walls];
  // Scatter a few deterministic falling leaves (visual only, seeded).
  stage.leaves = [];
  for (let i = 0; i < 26; i++) {
    stage.leaves.push({
      x: rng() * W, y: rng() * H,
      s: 2 + rng() * 3, v: 12 + rng() * 18, drift: (rng() - 0.5) * 20,
      ph: rng() * Math.PI * 2, hue: rng(),
    });
  }
  stage.index = index;
  return stage;
}
