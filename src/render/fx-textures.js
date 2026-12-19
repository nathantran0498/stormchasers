import { VFX_SHEET, CHEMICAL_POOL_SHEET } from '../../assets/sprites/visual-assets.js';

const SIZE = 256;
const cache = new WeakMap();
let blend;
function smoothstep(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

// Isolate cells before filtering. Transparent gutters prevent atlas bleeding.
// Remove low-alpha matte and feather to transparent before compositing.
export function prepareEffectFrames(image, columns, rows) {
  if (cache.has(image)) return cache.get(image);
  const frames = [];
  const cw = image.naturalWidth / columns;
  const ch = image.naturalHeight / rows;
  // Every cell uses the same radial mask. Compute it once per sheet,
  // without allocating a typed-array slice for every pixel of every pose.
  const feather = new Float64Array(SIZE * SIZE);
  const mist = image === CHEMICAL_POOL_SHEET.image ? new Uint8Array(feather.length) : null;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const radius = Math.hypot(x + .5 - SIZE / 2, y + .5 - SIZE / 2) / (SIZE / 2);
      feather[y * SIZE + x] = 1 - smoothstep((radius - .78) / .20);
      if (mist) mist[y * SIZE + x] = radius > .55;
    }
  }
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, column * cw + 1, row * ch + 1, cw - 2, ch - 2, 2, 2, SIZE - 4, SIZE - 4);
      const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
      const data = pixels.data;
      for (let i = 0; i < feather.length; i++) {
        const index = i * 4;
        const alpha = data[index + 3];
        if (!alpha) continue;
        let poolMist = 1;
        if (mist?.[i]) {
          const r = data[index], g = data[index + 1], b = data[index + 2];
          const maximum = Math.max(r, g, b);
          const chroma = (maximum - Math.min(r, g, b)) / Math.max(1, maximum);
          poolMist = Math.max(.08, Math.min(1, chroma * 4));
        }
        data[index + 3] = alpha * smoothstep((alpha - 6) / 20) * feather[i] * poolMist;
      }
      ctx.putImageData(pixels, 0, 0);
      frames.push(canvas);
    }
  }
  cache.set(image, frames);
  return frames;
}

function drawFlipbook(ctx, image, columns, rows, row, progress, x, y, width, height, anchor, loop) {
  const frames = prepareEffectFrames(image, columns, rows);
  const position = loop ? ((progress % 1 + 1) % 1) * columns * rows : Math.max(0, Math.min(1, progress)) * (columns - 1);
  const first = Math.floor(position);
  const next = loop ? (first + 1) % frames.length : row * columns + Math.min(columns - 1, first + 1);
  const current = loop ? first : row * columns + first;
  if (!blend) {
    blend = document.createElement('canvas');
    blend.width = blend.height = SIZE;
  }
  const target = blend.getContext('2d');
  const mix = smoothstep(position - first);
  target.clearRect(0, 0, SIZE, SIZE);
  // Weighted premultiplied-alpha sum, then one source-over stamp on the world.
  target.globalCompositeOperation = 'source-over';
  target.globalAlpha = 1 - mix;
  target.drawImage(frames[current], 0, 0);
  target.globalCompositeOperation = 'lighter';
  target.globalAlpha = mix;
  target.drawImage(frames[next], 0, 0);
  target.globalCompositeOperation = 'source-over';
  target.globalAlpha = 1;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(blend, x - width / 2, y - height * anchor, width, height);
  ctx.restore();
}
export function drawVfxTexture(ctx, row, progress, x, y, width, height, anchor = 0.9) {
  drawFlipbook(ctx, VFX_SHEET.image, 6, 4, row, progress, x, y, width, height, anchor, false);
}
export function drawPoolTexture(ctx, progress, x, y, diameter) {
  drawFlipbook(ctx, CHEMICAL_POOL_SHEET.image, 5, 2, 0, progress, x, y, diameter, diameter, 0.5, true);
}
export function clipEffectDisk(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0, radius), 0, Math.PI * 2);
  ctx.clip();
}

export function clipEffectStrip(ctx, x1, y1, x2, y2, halfWidth) {
  const dx = x2 - x1, dy = y2 - y1;
  const length = Math.max(0.0001, Math.hypot(dx, dy));
  const nx = -dy / length * halfWidth, ny = dx / length * halfWidth;
  ctx.beginPath();
  ctx.moveTo(x1 + nx, y1 + ny);
  ctx.lineTo(x2 + nx, y2 + ny);
  ctx.lineTo(x2 - nx, y2 - ny);
  ctx.lineTo(x1 - nx, y1 - ny);
  ctx.closePath();
  ctx.clip();
}
