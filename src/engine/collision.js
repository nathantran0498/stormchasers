import { constrainToPlayableLane, dist, projectPointOntoSegment } from './math.js';

const BODY_GAP = 6;

function placeOnLane(unit, x, y) {
  const position = constrainToPlayableLane(x, y, unit.radius);
  unit.x = position.x;
  unit.y = position.y;
}

function* solidObstacles(world) {
  for (const structure of world.structures) if (structure.alive) yield structure;
  for (const zone of world.zones ?? []) {
    if (zone.kind === 'pillar_of_ice' && zone.alive && zone.elapsed < zone.duration) {
      yield { id: zone.id, x: zone.x, y: zone.y, radius: zone.coreRadius };
    }
  }
}

// If the outward normal points through the lane boundary, try the nearest
// free arc on either side. Clamping the same normal repeatedly can trap a unit.
function pushOutside(actor, obstacle, separation, angle) {
  for (let i = 0; i <= 16; i++) {
    const offset = Math.ceil(i / 2) * Math.PI / 8 * (i % 2 ? 1 : -1);
    const p = constrainToPlayableLane(obstacle.x + Math.cos(angle + offset) * separation,
      obstacle.y + Math.sin(angle + offset) * separation, actor.radius);
    if (dist(p, obstacle) >= separation - .001) {
      actor.x = p.x;
      actor.y = p.y;
      return;
    }
  }
}

export function resolveBodyCollisions(world) {
  const actors = [...world.champions, ...world.minions].filter(unit => unit.alive && !unit.possession && !unit.activeLeap && !unit.reeling);
  const obstacles = [...solidObstacles(world)];
  // Several local passes handle a newly spawned group and contacts beside walls.
  for (let pass = 0; pass < 8; pass++) {
    let contacts = 0;
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i];
      for (const obstacle of obstacles) {
        const separation = actor.radius + obstacle.radius + BODY_GAP;
        const dx = actor.x - obstacle.x;
        const dy = actor.y - obstacle.y;
        const limit = separation - .001;
        if (dx*dx + dy*dy >= limit*limit) continue;
        const distance = Math.hypot(dx, dy);
        const angle = distance > 0.001 ? Math.atan2(dy, dx) : (actor.facing ?? 0) + i * 2.399963;
        pushOutside(actor, obstacle, separation, angle);
        contacts++;
      }
      for (let j = i + 1; j < actors.length; j++) {
        const other = actors[j];
        const separation = actor.radius + other.radius + BODY_GAP;
        const dx = other.x - actor.x;
        const dy = other.y - actor.y;
        const limit = separation - .001;
        if (dx*dx + dy*dy >= limit*limit) continue;
        const distance = Math.hypot(dx, dy);
        // A deterministic normal separates identical spawn positions without jitter.
        const angle = distance > 0.001 ? Math.atan2(dy, dx) : (i + j * 7) * 2.399963;
        const overlap = separation - distance;
        const firstWeight = actor.kind === 'champion' ? 0.5 : 1;
        const secondWeight = other.kind === 'champion' ? 0.5 : 1;
        const firstPush = overlap * firstWeight / (firstWeight + secondWeight);
        const secondPush = overlap - firstPush;
        const nx = Math.cos(angle);
        const ny = Math.sin(angle);
        placeOnLane(actor, actor.x - nx * firstPush, actor.y - ny * firstPush);
        placeOnLane(other, other.x + nx * secondPush, other.y + ny * secondPush);
        contacts++;
      }
    }
    if (contacts === 0) break;
  }
  for (const zone of world.zones ?? []) {
    if (zone.kind !== 'pillar_of_ice' || !zone.alive || zone.elapsed >= zone.duration) continue;
    for (const actor of actors) {
      const clearance = zone.coreRadius + actor.radius;
      if (dist(actor, zone) < clearance)
        pushOutside(actor, zone, clearance, Math.atan2(actor.y - zone.y, actor.x - zone.x));
    }
  }
}

export function getMovementDestination(world, unit, x, y) {
  let goal = constrainToPlayableLane(x, y, unit.radius);
  for (const structure of solidObstacles(world)) {
    const radius = structure.radius + unit.radius + BODY_GAP + 8;
    if (dist(goal, structure) >= radius) continue;
    const dx = goal.x - structure.x;
    const dy = goal.y - structure.y;
    const angle = Math.hypot(dx, dy) > 0.001
      ? Math.atan2(dy, dx) : Math.atan2(unit.y - structure.y, unit.x - structure.x);
    goal = constrainToPlayableLane(structure.x + Math.cos(angle) * radius,
      structure.y + Math.sin(angle) * radius, unit.radius);
  }
  return goal;
}

export function steerAroundStructures(world, unit, goal) {
  let obstacle = null;
  let closestDistance = Infinity;
  for (const structure of solidObstacles(world)) {
    const radius = structure.radius + unit.radius + BODY_GAP + 4;
    const projection = projectPointOntoSegment(structure.x, structure.y, unit.x, unit.y, goal.x, goal.y);
    const distance = dist(unit, structure);
    if (projection.t <= 0 || projection.dist >= radius || distance >= closestDistance) continue;
    obstacle = structure;
    closestDistance = distance;
  }
  if (!obstacle) {
    unit.obstacleAvoidance = null;
    return goal;
  }
  const dx = goal.x - unit.x;
  const dy = goal.y - unit.y;
  const length = Math.hypot(dx, dy) || 1;
  let side = unit.obstacleAvoidance?.id === obstacle.id ? unit.obstacleAvoidance.side : 0;
  if (!side) {
    const cross = dx * (obstacle.y - unit.y) - dy * (obstacle.x - unit.x);
    side = cross >= 0 ? -1 : 1;
    unit.obstacleAvoidance = { id: obstacle.id, side };
  }
  const radius = (obstacle.radius + unit.radius + BODY_GAP + 4) * 1.3;
  const waypoint = direction => constrainToPlayableLane(
    obstacle.x - dy / length * radius * direction,
    obstacle.y + dx / length * radius * direction, unit.radius);
  const chosen = waypoint(side);
  if (dist(chosen, obstacle) < obstacle.radius + unit.radius + BODY_GAP) {
    const alternate = waypoint(-side);
    if (dist(alternate, obstacle) > dist(chosen, obstacle)) {
      unit.obstacleAvoidance.side = -side;
      return alternate;
    }
  }
  return chosen;
}
