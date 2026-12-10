/**
 * Pure 2D geometry and math helpers for simulation.
 */

import { MAP_CONFIG, WORLD_SIZE, BASE_PLAZA_RADIUS } from '../data/map-config.js';

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distSq(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return dx * dx + dy * dy;
}

export function dist(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function angleBetween(a, b) {
  return Math.atan2(b.y - a.y, b.x - a.x);
}

export function normalize(dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: 0, y: 0, len: 0 };
  return { x: dx / len, y: dy / len, len };
}

/**
 * Projects point P onto segment AB, returning normalized t in [0, 1],
 * closest point, and perpendicular distance.
 */
export function projectPointOntoSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-6) {
    return { t: 0, x: ax, y: ay, dist: Math.hypot(px - ax, py - ay) };
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  return { t, x: cx, y: cy, dist: Math.hypot(px - cx, py - cy) };
}

/**
 * Checks whether a point (x, y) is inside the diagonal lane corridor or team base plazas,
 * and clamps it back inside the playable lane boundary if outside.
 */
export function constrainToPlayableLane(x, y, radius = 0) {
  const pad = Math.max(0, radius);
  const minBound = pad + 24;
  const maxBound = WORLD_SIZE - pad - 24;
  const cx = clamp(x, minBound, maxBound);
  const cy = clamp(y, minBound, maxBound);

  const a = MAP_CONFIG.fountains.blue;
  const b = MAP_CONFIG.fountains.red;
  const laneProj = projectPointOntoSegment(cx, cy, a.x, a.y, b.x, b.y);
  const maxLaneDist = Math.max(40, MAP_CONFIG.laneHalfWidth - pad);

  const bluePlaza = MAP_CONFIG.laneStart;
  const redPlaza = MAP_CONFIG.laneEnd;
  const plazaRadius = BASE_PLAZA_RADIUS - pad;

  const dBlue = Math.hypot(cx - bluePlaza.x, cy - bluePlaza.y);
  const dRed = Math.hypot(cx - redPlaza.x, cy - redPlaza.y);

  if (laneProj.dist <= maxLaneDist || dBlue <= plazaRadius || dRed <= plazaRadius) {
    return { x: cx, y: cy };
  }

  // Push toward nearest valid region (lane corridor or base plaza)
  const candidates = [
    {
      overflow: laneProj.dist - maxLaneDist,
      point: pushToward(cx, cy, laneProj.x, laneProj.y, maxLaneDist),
    },
    {
      overflow: dBlue - plazaRadius,
      point: pushToward(cx, cy, bluePlaza.x, bluePlaza.y, plazaRadius),
    },
    {
      overflow: dRed - plazaRadius,
      point: pushToward(cx, cy, redPlaza.x, redPlaza.y, plazaRadius),
    },
  ];
  candidates.sort((p, q) => p.overflow - q.overflow);
  return candidates[0].point;
}

function pushToward(px, py, tx, ty, maxAllowedDist) {
  const n = normalize(px - tx, py - ty);
  if (n.len < 1e-6) return { x: tx, y: ty };
  return {
    x: tx + n.x * maxAllowedDist,
    y: ty + n.y * maxAllowedDist,
  };
}

/** First contact of a swept point with a circle, or null if the segment misses. */
export function segmentCircleEntry(start, end, center, radius) {
  const ox = start.x - center.x;
  const oy = start.y - center.y;
  const c = ox * ox + oy * oy - radius * radius;
  if (c <= 0) return 0;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const a = dx * dx + dy * dy;
  if (a < 1e-12) return null;
  const b = 2 * (ox * dx + oy * dy);
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const t = (-b - Math.sqrt(discriminant)) / (2 * a);
  return t >= 0 && t <= 1 ? t : null;
}
