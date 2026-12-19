import { TerrainTiles } from './terrain-tiles.js';
import { RAVINE, TERRAIN } from '../../assets/sprites/visual-assets.js';
import { ORIGINAL_WORLD_SIZE, WORLD_SIZE, LANE_LENGTH_SCALE, LANE_WIDTH_SCALE } from '../data/map-config.js';

// Stretch along/across the diagonal lane, matching its playable geometry.
// Shared by the battlefield and minimap so their artwork stays registered.
export function drawTerrainArt(ctx, left = 0, top = 0, right = WORLD_SIZE, bottom = WORLD_SIZE) {
  // Reflect adjacent valley tiles so their riverbanks and treelines meet at each edge.
  const tile = 3000;
  const offsetX = 1100, offsetY = 1120;
  for (let row = Math.floor((top + offsetY) / tile); row < Math.ceil((bottom + offsetY) / tile); row++) {
    for (let col = Math.floor((left + offsetX) / tile); col < Math.ceil((right + offsetX) / tile); col++) {
      const flipX = Math.abs(col % 2), flipY = Math.abs(row % 2);
      ctx.save();
      ctx.translate((col + flipX) * tile - offsetX, (row + flipY) * tile - offsetY);
      ctx.scale(1 - 2 * flipX, 1 - 2 * flipY);
      ctx.drawImage(RAVINE.image, 0, 0, tile + 1, tile + 1);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.translate(WORLD_SIZE / 2, WORLD_SIZE / 2);
  ctx.rotate(-Math.PI / 4);
  ctx.scale(LANE_LENGTH_SCALE, LANE_WIDTH_SCALE);
  ctx.rotate(Math.PI / 4);
  ctx.drawImage(TERRAIN.image, -ORIGINAL_WORLD_SIZE / 2, -ORIGINAL_WORLD_SIZE / 2, ORIGINAL_WORLD_SIZE, ORIGINAL_WORLD_SIZE);
  ctx.restore();
}

// Three courses of dressed stone face the lane on each ancient platform.
const stepTiles = new Map();

function createStepTile(radius) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = radius * 2 + 2;
  const ctx = tile.getContext('2d');
  ctx.translate(tile.width / 2, tile.height / 2);
  const span = Math.PI * 0.94;
  for (let course = 0; course < 3; course++) {
    const outer = radius - course * 17;
    const inner = outer - 16;
    const count = 14 - course;
    for (let block = 0; block < count; block++) {
      const a = -span / 2 + span * block / count;
      const b = a + span / count - 0.006;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, outer, a, b);
      ctx.arc(0, 0, inner, b, a, true);
      ctx.closePath();
      ctx.clip();
      const middle = (a + b) / 2;
      const x = (outer - 8) * Math.cos(middle) - 36;
      const y = (outer - 8) * Math.sin(middle) - 36;
      const sample = 580 + (block * 7 + course * 9) % 47;
      const scale = TERRAIN.image.naturalWidth / 1254;
      ctx.drawImage(TERRAIN.image, sample * scale, (1254 - sample) * scale, 18 * scale, 18 * scale, x, y, 72, 72);
      ctx.beginPath();
      ctx.arc(0, 0, outer - 2, a, b);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#413d32';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, outer - 5, a, b);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#c7bc98';
      ctx.stroke();
      ctx.restore();
    }
  }
  return tile;
}

export function drawFountainSteps(ctx, fountain, blue) {
  let tile = stepTiles.get(fountain.radius);
  if (!tile) {
    tile = createStepTile(fountain.radius);
    stepTiles.set(fountain.radius, tile);
  }
  ctx.save();
  ctx.translate(fountain.x, fountain.y);
  ctx.rotate(blue ? -Math.PI / 4 : 3 * Math.PI / 4);
  ctx.drawImage(tile, -tile.width / 2, -tile.height / 2);
  ctx.restore();
}

export class TerrainCache extends TerrainTiles {
  constructor() { super(drawTerrainArt); }
}
