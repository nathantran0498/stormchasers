import { CHAMPION_ATLAS_GUIDES } from './champion-animation.js';
const cache = new WeakMap();
const SIZE = 192;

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

// Register feet and isolate frames once, so unequal atlas gutters cannot jitter
// the character or sample a neighboring pose during texture filtering.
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
      let bottom = 0, top = source.height;
      for (let sy = 0; sy < source.height; sy++) {
        for (let sx = 0; sx < source.width; sx++) {
          const index = (sy * source.width + sx) * 4 + 3;
          const alpha = data.data[index];
          const factor = Math.max(0, Math.min(1, (alpha - 12) / 24));
          data.data[index] = alpha * factor;
          if (data.data[index] > 96) { bottom = Math.max(bottom, sy); top = Math.min(top, sy); }
        }
      }
      ctx.putImageData(data, 0, 0);
      poses.push({ source, width, height, bottom, top });
    }
  }
  const idleHeights = poses.slice(0, 10).map(p => p.bottom - p.top).sort((a,b) => a-b);
  const scale = Math.min(160 / idleHeights[5], 184 / Math.max(...poses.map(p => p.width)), 174 / Math.max(...poses.map(p => p.bottom - p.top)));
  const frames = poses.map(pose => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(pose.source, SIZE / 2 - pose.width * scale / 2, SIZE * 0.9 - pose.bottom * scale,
      pose.width * scale, pose.height * scale);
    return canvas;
  });
  cache.set(image, frames);
  return frames;
}
