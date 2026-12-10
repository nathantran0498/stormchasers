import { ORIGINAL_WORLD_SIZE, WORLD_SIZE, LANE_LENGTH_SCALE, LANE_WIDTH_SCALE, MAP_REVISION } from '../data/map-config.js';

export function migrateMapSnapshot(snapshot) {
  if ((snapshot.mapRevision ?? 1) >= MAP_REVISION) return;
  const pairs = [['x', 'y'], ['startX', 'startY'], ['endX', 'endY'], ['x1', 'y1'], ['x2', 'y2']];
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    for (const [x, y] of pairs) {
      if (!Number.isFinite(value[x]) || !Number.isFinite(value[y])) continue;
      const dx = value[x] - ORIGINAL_WORLD_SIZE / 2, dy = value[y] - ORIGINAL_WORLD_SIZE / 2;
      const along = (dx - dy) * LANE_LENGTH_SCALE / 2;
      const across = (dx + dy) * LANE_WIDTH_SCALE / 2;
      value[x] = WORLD_SIZE / 2 + along + across;
      value[y] = WORLD_SIZE / 2 - along + across;
    }
    for (const child of Object.values(value)) visit(child);
  }
  visit(snapshot);
  for (const projectile of snapshot.projectiles) {
    if (!Number.isFinite(projectile.vx) || !Number.isFinite(projectile.vy)) continue;
    const along = (projectile.vx - projectile.vy) * LANE_LENGTH_SCALE / 2;
    const across = (projectile.vx + projectile.vy) * LANE_WIDTH_SCALE / 2;
    const length = Math.hypot(along + across, across - along) || 1;
    projectile.vx = (along + across) / length;
    projectile.vy = (across - along) / length;
    // Preserve distance already traveled and remaining skill range, in world units.
    if (Number.isFinite(projectile.traveled) && Number.isFinite(projectile.startX)) {
      projectile.startX = projectile.x - projectile.vx * projectile.traveled;
      projectile.startY = projectile.y - projectile.vy * projectile.traveled;
    }
  }
  snapshot.mapRevision = MAP_REVISION;
}
