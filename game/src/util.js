// util.js — math, deterministic RNG, and geometry helpers (no DOM here).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
export const angDiff = (a, b) => {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
export const TAU = Math.PI * 2;

// Circle vs rect collision: push the circle out, return corrected position.
export function circleVsRects(x, y, r, rects) {
  let px = x, py = y;
  for (const rc of rects) {
    const cx = clamp(px, rc.x, rc.x + rc.w);
    const cy = clamp(py, rc.y, rc.y + rc.h);
    const dx = px - cx, dy = py - cy;
    const d2 = dx * dx + dy * dy;
    if (d2 < r * r) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        px = cx + (dx / d) * r;
        py = cy + (dy / d) * r;
      } else {
        // Center inside rect: push out along the smallest penetration axis.
        const left = px - rc.x, right = rc.x + rc.w - px;
        const top = py - rc.y, bottom = rc.y + rc.h - py;
        const m = Math.min(left, right, top, bottom);
        if (m === left) px = rc.x - r;
        else if (m === right) px = rc.x + rc.w + r;
        else if (m === top) py = rc.y - r;
        else py = rc.y + rc.h + r;
      }
    }
  }
  return [px, py];
}

// Does segment (x1,y1)-(x2,y2) cross rect rc?
function segHitsRect(x1, y1, x2, y2, rc) {
  const dx = x2 - x1, dy = y2 - y1;
  let t0 = 0, t1 = 1;
  for (const [p, q] of [[-dx, x1 - rc.x], [dx, rc.x + rc.w - x1], [-dy, y1 - rc.y], [dy, rc.y + rc.h - y1]]) {
    if (p === 0) { if (q < 0) return false; }
    else {
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
      else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
  }
  return true;
}

// Line of sight: true when no wall blocks the segment.
export function hasLineOfSight(x1, y1, x2, y2, rects) {
  for (const rc of rects) {
    if (segHitsRect(x1, y1, x2, y2, rc)) return false;
  }
  return true;
}

// Point inside any rect of the list.
export function pointInRects(x, y, rects) {
  for (const rc of rects) {
    if (x >= rc.x && x <= rc.x + rc.w && y >= rc.y && y <= rc.y + rc.h) return rc;
  }
  return null;
}
