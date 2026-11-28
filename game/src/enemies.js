// enemies.js — enemy AI: one perception pass, one FSM decide, one steering step.
// Layers (game-ai skill): perceive -> decide -> path (waypoints) -> steer -> animate.
// States: patrol | suspicious | chase | search | investigate | flee | converge.
// Kinds: farmer (knife), dog (fast, hears dash, ignores decoys), chef (cleaver).
import { clamp, dist, angDiff, hasLineOfSight, circleVsRects, TAU } from './util.js';

export const ENEMY_STATS = {
  farmer: {
    radius: 20, patrolSpeed: 120, chaseSpeed: 232, turnRate: 5.5,
    visionRange: 270, visionHalfAngle: 0.65, hearRange: 130, giveUp: 1.6,
    throwKind: 'knife', throwSpeed: 520, throwMin: 180, throwMax: 430, throwCd: 2.3, windup: 0.38,
  },
  dog: {
    radius: 15, patrolSpeed: 150, chaseSpeed: 272, turnRate: 7.0,
    visionRange: 200, visionHalfAngle: 0.9, hearRange: 260, giveUp: 1.1,
    throwKind: null, throwSpeed: 0, throwMin: 0, throwMax: 0, throwCd: 0, windup: 0,
  },
  chef: {
    radius: 20, patrolSpeed: 110, chaseSpeed: 205, turnRate: 5.0,
    visionRange: 260, visionHalfAngle: 0.6, hearRange: 120, giveUp: 1.6,
    throwKind: 'cleaver', throwSpeed: 420, throwMin: 150, throwMax: 380, throwCd: 2.8, windup: 0.45,
  },
};

export function spawnEnemy(def, id) {
  const st = ENEMY_STATS[def.kind];
  return {
    id, kind: def.kind, x: def.x, y: def.y, dir: def.dir || 0,
    spawnX: def.x, spawnY: def.y, spawnDir: def.dir || 0,
    state: 'patrol', wpIdx: 0, patrol: def.patrol,
    lastSeen: null, seenTimer: 0, searchTimer: 0, investigateAt: null,
    throwCd: 1 + id * 0.4, winding: 0, windupTarget: null,
    fleeTimer: 0, stuckTimer: 0, lastX: def.x, lastY: def.y,
    perceiveTimer: 0, canSee: false, heardAt: null,
    speed: 0, radius: st.radius, flash: 0,
  };
}

// --- perception: runs at 8 Hz per enemy, writes facts to the enemy object ---
function perceive(e, player, stage, dt) {
  e.perceiveTimer -= dt;
  if (e.perceiveTimer > 0) return;
  e.perceiveTimer = 1 / 8;
  const st = ENEMY_STATS[e.kind];
  e.canSee = false;
  e.heardAt = null;
  if (player.hidden || player.caught) return;
  const d = dist(e.x, e.y, player.x, player.y);
  if (d < st.visionRange) {
    const ang = Math.atan2(player.y - e.y, player.x - e.x);
    if (Math.abs(angDiff(e.dir, ang)) < st.visionHalfAngle + 0.35) {
      if (hasLineOfSight(e.x, e.y, player.x, player.y, stage.walls)) {
        e.canSee = true;
        e.lastSeen = { x: player.x, y: player.y };
        e.seenTimer = 0;
      }
    }
  }
  // Hearing: dashing turkey is loud; the dog hears far.
  if (!e.canSee && player.dashing && d < st.hearRange) {
    e.heardAt = { x: player.x, y: player.y };
  }
}

function steerToward(e, tx, ty, speed, dt, stage) {
  const targetAng = Math.atan2(ty - e.y, tx - e.x);
  const st = ENEMY_STATS[e.kind];
  e.dir += clamp(angDiff(e.dir, targetAng), -st.turnRate * dt, st.turnRate * dt);
  e.speed = speed;
  const nx = e.x + Math.cos(e.dir) * speed * dt;
  const ny = e.y + Math.sin(e.dir) * speed * dt;
  const [cx, cy] = circleVsRects(nx, ny, e.radius, stage.walls);
  e.x = cx; e.y = cy;
}

function moveAlongPatrol(e, dt, stage) {
  const st = ENEMY_STATS[e.kind];
  const wp = e.patrol[e.wpIdx % e.patrol.length];
  const d = dist(e.x, e.y, wp.x, wp.y);
  if (d < 14) {
    e.wpIdx = (e.wpIdx + 1) % e.patrol.length;
    return;
  }
  steerToward(e, wp.x, wp.y, st.patrolSpeed, dt, stage);
}

// --- one FSM tick for one enemy; returns events for the sim to score/sound ---
export function stepEnemy(e, player, stage, dt, game) {
  const st = ENEMY_STATS[e.kind];
  const events = [];
  perceive(e, player, stage, dt);
  const dPlayer = dist(e.x, e.y, player.x, player.y);

  // Stuck guard: if barely moving toward a waypoint for 2s, skip to next waypoint.
  if (dist(e.x, e.y, e.lastX, e.lastY) < 1) e.stuckTimer += dt;
  else e.stuckTimer = 0;
  e.lastX = e.x; e.lastY = e.y;
  if (e.stuckTimer > 2 && (e.state === 'patrol' || e.state === 'investigate' || e.state === 'search')) {
    e.wpIdx = (e.wpIdx + 1) % e.patrol.length;
    e.stuckTimer = 0;
    if (e.state === 'search' || e.state === 'investigate') e.state = 'patrol';
  }

  // Dog flees on gobble.
  if (e.kind === 'dog' && e.fleeTimer > 0) {
    e.fleeTimer -= dt;
    const away = Math.atan2(e.y - player.y, e.x - player.x);
    e.x += Math.cos(away) * 260 * dt;
    e.y += Math.sin(away) * 260 * dt;
    const [cx, cy] = circleVsRects(e.x, e.y, e.radius, stage.walls);
    e.x = cx; e.y = cy;
    e.dir = away;
    e.state = 'flee';
    return events;
  }

  // FULL ALERT: everyone converges on the player.
  if (game.fullAlert > 0 && e.state !== 'chase' && !player.hidden) {
    e.state = 'converge';
  }

  switch (e.state) {
    case 'patrol': {
      moveAlongPatrol(e, dt, stage);
      if (e.canSee) {
        e.state = 'chase';
        events.push({ type: 'spotted', enemy: e });
      } else if (e.heardAt) {
        e.state = 'suspicious';
        e.investigateAt = e.heardAt;
        e.searchTimer = 2.5;
      } else if (game.decoy && e.kind !== 'dog') {
        // Corn decoy landing distracts farmer and chef, never the dog.
        e.state = 'investigate';
        e.investigateAt = { x: game.decoy.x, y: game.decoy.y };
        e.searchTimer = 3;
      }
      break;
    }
    case 'suspicious': {
      e.searchTimer -= dt;
      if (e.investigateAt) steerToward(e, e.investigateAt.x, e.investigateAt.y, st.patrolSpeed * 1.2, dt, stage);
      if (e.canSee) { e.state = 'chase'; events.push({ type: 'spotted', enemy: e }); }
      else if (e.searchTimer <= 0) e.state = 'patrol';
      break;
    }
    case 'chase': {
      if (player.hidden) { e.state = 'search'; e.searchTimer = 4; break; }
      if (e.canSee) {
        e.seenTimer = 0;
        steerToward(e, player.x, player.y, st.chaseSpeed, dt, stage);
      } else {
        e.seenTimer += dt;
        if (e.lastSeen) steerToward(e, e.lastSeen.x, e.lastSeen.y, st.chaseSpeed * 0.9, dt, stage);
        if (e.seenTimer > (st.giveUp ?? 1.6)) { e.state = 'search'; e.searchTimer = 5; }
      }
      // Ranged attack: telegraphed windup, then throw.
      if (st.throwKind && e.winding <= 0) {
        e.throwCd -= dt;
        if (e.throwCd <= 0 && dPlayer > st.throwMin && dPlayer < st.throwMax && e.canSee) {
          e.winding = st.windup;
          e.windupTarget = { x: player.x, y: player.y };
          events.push({ type: 'windup', enemy: e });
        }
      } else if (st.throwKind && e.winding > 0) {
        e.winding -= dt;
        // Track the player during the first half of the windup only (fair dodge).
        if (e.winding > st.windup / 2 && e.windupTarget) {
          e.windupTarget = { x: player.x, y: player.y };
        }
        if (e.winding <= 0) {
          events.push({ type: 'throw', enemy: e, target: e.windupTarget });
          e.throwCd = st.throwCd;
          e.windupTarget = null;
        }
      }
      break;
    }
    case 'search': {
      e.searchTimer -= dt;
      // Sweep the last-seen spot, then check the nearest hide spot (no free hiding).
      const target = e.lastSeen || { x: e.x, y: e.y };
      steerToward(e, target.x, target.y, st.patrolSpeed * 1.3, dt, stage);
      if (dist(e.x, e.y, target.x, target.y) < 30) {
        const near = nearestHide(e, stage);
        if (near && dist(e.x, e.y, near.x, near.y) < 180 && player.hidden) {
          steerToward(e, near.x, near.y, st.patrolSpeed * 1.3, dt, stage);
          if (dist(e.x, e.y, near.x, near.y) < near.r + 10) {
            events.push({ type: 'foundHiding', enemy: e });
          }
        }
      }
      if (e.canSee) { e.state = 'chase'; events.push({ type: 'spotted', enemy: e }); }
      else if (e.searchTimer <= 0) e.state = 'patrol';
      break;
    }
    case 'investigate': {
      e.searchTimer -= dt;
      if (e.investigateAt) steerToward(e, e.investigateAt.x, e.investigateAt.y, st.patrolSpeed * 1.4, dt, stage);
      if (e.canSee) { e.state = 'chase'; events.push({ type: 'spotted', enemy: e }); }
      else if (e.searchTimer <= 0 || (e.investigateAt && dist(e.x, e.y, e.investigateAt.x, e.investigateAt.y) < 24)) {
        e.state = 'patrol';
        e.investigateAt = null;
      }
      break;
    }
    case 'converge': {
      if (game.fullAlert <= 0) { e.state = 'patrol'; break; }
      // A hidden turkey is lost, not tracked: fall back to searching the
      // last-seen point like a chase does (never steer at the hidden player).
      if (player.hidden) { e.state = 'search'; e.searchTimer = 4; break; }
      if (e.canSee) { e.state = 'chase'; events.push({ type: 'spotted', enemy: e }); break; }
      steerToward(e, player.x, player.y, st.chaseSpeed, dt, stage);
      break;
    }
    default:
      e.state = 'patrol';
  }

  // Touch catch: enemy reaches the turkey.
  if (!player.hidden && player.invuln <= 0 && dPlayer < e.radius + 15) {
    events.push({ type: 'caught', enemy: e });
  }
  if (e.flash > 0) e.flash -= dt;
  return events;
}

function nearestHide(e, stage) {
  let best = null, bd = Infinity;
  for (const h of stage.hides) {
    const d = dist(e.x, e.y, h.x, h.y);
    if (d < bd) { bd = d; best = h; }
  }
  return best;
}

// Vision cone polygon points (for rendering).
export function visionCone(e) {
  const st = ENEMY_STATS[e.kind];
  const pts = [{ x: e.x, y: e.y }];
  const steps = 14;
  for (let i = 0; i <= steps; i++) {
    const a = e.dir - st.visionHalfAngle + (2 * st.visionHalfAngle * i) / steps;
    pts.push({ x: e.x + Math.cos(a) * st.visionRange, y: e.y + Math.sin(a) * st.visionRange });
  }
  return pts;
}

export { TAU };
