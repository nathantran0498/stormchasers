import { REEVA_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { retainBodyComponent } from './sprite-isolation.js';
import { CHAMPION_ATLAS_GUIDES } from './champion-animation.js';
import { createIdleBreathingFrames } from './idle-breathing.js';
import { getSpriteBounds } from './sprite-bounds.js';
export { getSpriteBounds } from './sprite-bounds.js';
const cache = new WeakMap();
export const CHAMPION_SPRITE_SIZE = 320;
export const CHAMPION_FOOT_Y = 288;
const SIZE = CHAMPION_SPRITE_SIZE;

// Strip all transparent cell margins, preserve a common body scale across
// actions, and register the bottom of each silhouette at the same ground point.
export function prepareChampionFrames(image, championId) {
  if (cache.has(image)) return cache.get(image);
  const guides = CHAMPION_ATLAS_GUIDES[championId];
  const columns = guides.columns ?? Array.from({ length: 11 }, (_, i) => i * 125.4);
  const poses = [];
  for (let row = 0; row < 10; row++) {
    for (let column = 0; column < 10; column++) {
      const x = columns[column] / 1254 * image.naturalWidth;
      const y = guides.rows[row] / 1254 * image.naturalHeight;
      const width = (columns[column + 1] - columns[column]) / 1254 * image.naturalWidth;
      const height = (guides.rows[row + 1] - guides.rows[row]) / 1254 * image.naturalHeight;
      const source = document.createElement('canvas');
      source.width = Math.ceil(width); source.height = Math.ceil(height);
      const ctx = source.getContext('2d');
      ctx.drawImage(image, x, y, width, height, 0, 0, width, height);
      const data = ctx.getImageData(0, 0, source.width, source.height);
      retainBodyComponent(data.data, source.width, source.height);
      for (let index = 3; index < data.data.length; index += 4) {
        const alpha = data.data[index];
        data.data[index] = alpha * Math.max(0, Math.min(1, (alpha - 12) / 24));
      }
      ctx.putImageData(data, 0, 0);
      poses.push({ source, width, bounds: getSpriteBounds(source) });
    }
  }
  // Never shrink a champion because a weapon pose uses a wider atlas cell.
  const scale = 192 / poses[0].bounds.height;
  const frames = poses.map(pose => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    const b = pose.bounds;
    ctx.drawImage(pose.source, b.left, b.top, b.width, b.height,
      SIZE / 2 + (b.left - pose.width / 2) * scale,
      CHAMPION_FOOT_Y - b.height * scale, b.width * scale, b.height * scale);
    canvas.spriteBounds = getSpriteBounds(canvas);
    return canvas;
  });
  if (championId === 'reeva') registerReevaActions(frames);
  const neutralBounds = frames[0].spriteBounds;
  frames.splice(0, 10, ...createIdleBreathingFrames(frames[0], championId, neutralBounds));
  frames.neutralBounds = neutralBounds;
  cache.set(image, frames);
  return frames;
}


// Slots 0–4 are windup, slot 5 is release. E readies the rifle and each
// subsequent empowered shot uses the same firing sequence as a basic attack.
function registerReevaActions(frames) {
  const sourceRows = [0, 1, 2, 2, 3, 2, 4];
  const registered = new Map();
  sourceRows.forEach((sourceRow, row) => {
    const count = row === 0 ? 1 : 10;
    for (let column = 0; column < count; column++) {
      const tile = sourceRow * 10 + column;
      if (!registered.has(tile)) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = SIZE;
        canvas.getContext('2d').drawImage(REEVA_ACTIONS.image,
          column * 240, sourceRow * 240, 240, 240,
          SIZE / 2 - 120, CHAMPION_FOOT_Y - 216, 240, 240);
        canvas.spriteBounds = getSpriteBounds(canvas);
        registered.set(tile, canvas);
      }
      frames[row * 10 + column] = registered.get(tile);
    }
  });
}
