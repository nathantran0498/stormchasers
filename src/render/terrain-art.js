import { TERRAIN } from '../../assets/sprites/visual-assets.js';
import { ORIGINAL_WORLD_SIZE, WORLD_SIZE, LANE_LENGTH_SCALE, LANE_WIDTH_SCALE } from '../data/map-config.js';

// Stretch along/across the diagonal lane, matching its playable geometry.
// Shared by the battlefield and minimap so their artwork stays registered.
export function drawTerrainArt(ctx) {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, WORLD_SIZE, WORLD_SIZE); ctx.clip();
  ctx.translate(WORLD_SIZE / 2, WORLD_SIZE / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(LANE_LENGTH_SCALE, LANE_WIDTH_SCALE);
  ctx.rotate(Math.PI / 4);
  ctx.drawImage(TERRAIN.image, -ORIGINAL_WORLD_SIZE / 2, -ORIGINAL_WORLD_SIZE / 2, ORIGINAL_WORLD_SIZE, ORIGINAL_WORLD_SIZE);
  ctx.restore();
}
