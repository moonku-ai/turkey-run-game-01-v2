// boot.js — browser glue: canvas, fixed-timestep loop, input, URL params, debug hooks.
// The simulation itself lives in sim.js and runs identically in Node tests.
import { createGame, step, STEP, snapshot } from './sim.js';
import { drawGame } from './draw.js';
import { poseGame } from './poses.js';
import { playSound, soundForEvent, unlockAudio } from './sounds.js';

const params = new URLSearchParams(location.search);
const seed = params.get('seed') || 'turkey';
const shot = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let game;
if (shot) {
  game = poseGame(shot, seed);
} else {
  game = createGame(seed);
}

// --- input ---
const keys = {};
const input = {
  up: false, down: false, left: false, right: false, dash: false,
  hidePressed: false, gobblePressed: false, click: null,
  pause: false, restart: false, start: false,
};
let clickQueued = null;

function syncKeys() {
  input.up = !!(keys['ArrowUp'] || keys['KeyW']);
  input.down = !!(keys['ArrowDown'] || keys['KeyS']);
  input.left = !!(keys['ArrowLeft'] || keys['KeyA']);
  input.right = !!(keys['ArrowRight'] || keys['KeyD']);
  input.dash = !!(keys['ShiftLeft'] || keys['ShiftRight']);
}

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  unlockAudio();
  if (e.code === 'KeyE') input.hidePressed = true;
  if (e.code === 'KeyQ') input.gobblePressed = true;
  if (e.code === 'KeyP' || e.code === 'Escape') input.pause = true;
  if (e.code === 'KeyR') input.restart = true;
  if (e.code === 'Enter' || e.code === 'Space') {
    input.start = true;
    input.restart = true;
  }
  syncKeys();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  syncKeys();
});
canvas.addEventListener('mousedown', (e) => {
  unlockAudio();
  const r = canvas.getBoundingClientRect();
  clickQueued = {
    x: (e.clientX - r.left) * (canvas.width / r.width),
    y: (e.clientY - r.top) * (canvas.height / r.height),
  };
});
canvas.addEventListener('click', () => { input.start = true; });

// --- debug hooks (guizang pattern): frame-step + state inspection ---
window.G = {
  game,
  step(n = 1) {
    for (let i = 0; i < n; i++) step(game, { up: false, down: false, left: false, right: false, dash: false, hidePressed: false, gobblePressed: false, click: null, pause: false, restart: false, start: false });
    drawGame(ctx, game);
    return snapshot(game);
  },
  state() { return JSON.parse(snapshot(game)); },
  teleport(x, y) { game.player.x = x; game.player.y = y; return snapshot(game); },
};

// --- fixed-timestep loop ---
let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) {
    const frameInput = { ...input, click: clickQueued };
    clickQueued = null;
    const before = game.screen;
    step(game, frameInput);
    for (const ev of game.events) {
      const s = soundForEvent(ev);
      if (s) playSound(s);
    }
    input.hidePressed = false;
    input.gobblePressed = false;
    input.pause = false;
    input.restart = false;
    input.start = false;
    acc -= STEP;
    n += 1;
    if (game.screen !== before) break;
  }
  if (n === 5) acc = 0;
  drawGame(ctx, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
