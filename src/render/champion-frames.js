import { CHAMPION_ATLAS_GUIDES } from './champion-animation.js';
import { createIdleBreathingFrames } from './idle-breathing.js';
import { getSpriteBounds } from './sprite-bounds.js';
export { getSpriteBounds } from './sprite-bounds.js';
const cache = new WeakMap();
export const CHAMPION_SPRITE_SIZE = 320;
export const CHAMPION_FOOT_Y = 288;
const SIZE = CHAMPION_SPRITE_SIZE;

function retainBodyComponent(data, width, height) {
  const labels = new Int32Array(width * height);
  const queue = new Int32Array(width * height);
  let label = 0, largest = 0, largestSize = 0;
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] || data[pixel * 4 + 3] < 20) continue;
    label++;
    let head = 0, tail = 1;
    queue[0] = pixel; labels[pixel] = label;
    while (head < tail) {
      const current = queue[head++];
      const x = current % width, y = Math.floor(current / width);
      for (let ny = Math.max(0,y-1); ny <= Math.min(height-1,y+1); ny++) {
        for (let nx = Math.max(0,x-1); nx <= Math.min(width-1,x+1); nx++) {
          const next = ny * width + nx;
          if (!labels[next] && data[next * 4 + 3] >= 20) {
            labels[next] = label; queue[tail++] = next;
          }
        }
      }
    }
    if (tail > largestSize) { largest = label; largestSize = tail; }
  }
  // The largest connected silhouette is the actor; disconnected edge fragments
  // belong to neighboring cells. Preserve soft antialiasing next to the body.
  for (let pixel = 0; pixel < labels.length; pixel++) {
    if (labels[pixel] === largest) continue;
    const x = pixel % width, y = Math.floor(pixel / width);
    let adjacent = false;
    for (let ny = Math.max(0,y-1); ny <= Math.min(height-1,y+1); ny++) {
      for (let nx = Math.max(0,x-1); nx <= Math.min(width-1,x+1); nx++) {
        if (labels[ny * width + nx] === largest) adjacent = true;
      }
    }
    if (!adjacent) data[pixel * 4 + 3] = 0;
  }
}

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
  const neutralBounds = frames[0].spriteBounds;
  frames.splice(0, 10, ...createIdleBreathingFrames(frames[0], championId, neutralBounds));
  frames.neutralBounds = neutralBounds;
  cache.set(image, frames);
  return frames;
}
