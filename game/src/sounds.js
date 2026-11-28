// sounds.js — real earshot SFX (game/sfx/*.ogg), played on user gestures.
// No synth fallback: a missing file simply stays silent (never crashes the game).
const FILES = {
  gobble: 'sfx/gobble.ogg',
  pickup: 'sfx/pickup.ogg',
  alarm: 'sfx/alarm.ogg',
  whoosh: 'sfx/whoosh.ogg',
  win: 'sfx/win.ogg',
  caught: 'sfx/caught.ogg',
  stage: 'sfx/stage.ogg',
};

let cache = {};
let unlocked = false;

export function unlockAudio() {
  unlocked = true;
}

function getAudio(name) {
  if (!cache[name]) {
    try {
      const a = new Audio(FILES[name]);
      a.preload = 'auto';
      a.volume = 0.7;
      cache[name] = a;
    } catch (e) {
      return null;
    }
  }
  return cache[name];
}

export function playSound(name) {
  if (!unlocked) return;
  const a = getAudio(name);
  if (!a) return;
  try {
    a.currentTime = 0;
    const p = a.play();
    if (p && p.catch) p.catch(() => {});
  } catch (e) { /* silent */ }
}

// Map sim events to sounds (called from boot.js each frame).
export function soundForEvent(ev) {
  switch (ev.type) {
    case 'pickup': return 'pickup';
    case 'gobble': return 'gobble';
    case 'spotted': case 'fullAlert': return 'alarm';
    case 'throw': case 'windup': return 'whoosh';
    case 'stageClear': return 'stage';
    case 'escaped': return 'win';
    case 'lifeLost': case 'gameOver': case 'ovenBurn': return 'caught';
    default: return null;
  }
}

export function sfxFiles() { return Object.values(FILES); }
