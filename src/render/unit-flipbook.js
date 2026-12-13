import { getSpriteBounds } from './sprite-bounds.js';
import { retainBodyComponent } from './sprite-isolation.js';

export const UNIT_FRAME_COUNT = 10;
export const UNIT_FRAME_SIZE = 448;
export const UNIT_BODY_HEIGHT = 224;
export const UNIT_FOOT_Y = 332;
const cache = new WeakMap();

// Extract and align once, with transparent gutters and a constant neutral-body scale.
// Corpse/rubble frames retain their naturally reduced height, never stretched upright.
export function prepareUnitFrames(image, rows, team = 'blue', start = 0, count = 30) {
  let variants = cache.get(image);
  if (!variants) { variants = new Map(); cache.set(image, variants); }
  const key = `${rows}:${team}:${start}:${count}`;
  if (variants.has(key)) return variants.get(key);
  const cw = image.naturalWidth / 5;
  // Measured transparent row gutters in the generated sheets; preserve full feet
  // and avoid extracting fragments from the action above/below the current cell.
  const rowGuide = rows === 4 ? [0, 264, 539, 818, 1122] : [0, 1, 2, 3, 4, 5, 6];
  const sourceHeight = rowGuide[rows];
  const sources = [];
  for (let index = start; index < start + count; index++) {
    const row = Math.floor(index / 5);
    const sourceY = rowGuide[row] / sourceHeight * image.naturalHeight;
    const ch = (rowGuide[row + 1] - rowGuide[row]) / sourceHeight * image.naturalHeight;
    const cell = document.createElement('canvas');
    cell.width = Math.ceil(cw); cell.height = Math.ceil(ch);
    const ctx = cell.getContext('2d');
    ctx.drawImage(image, index % 5 * cw, sourceY, cw, ch, 0, 0, cw, ch);
    const pixels = ctx.getImageData(0, 0, cell.width, cell.height);
    for (let y = 0; y < cell.height; y++) for (let x = 0; x < cell.width; x++) {
      const i = (y * cell.width + x) * 4, alpha = pixels.data[i + 3];
      const edge = Math.max(0, Math.min(1, Math.min(x, y, cell.width - 1 - x, cell.height - 1 - y) / 5));
      pixels.data[i + 3] = alpha * Math.max(0, Math.min(1, (alpha - 12) / 24)) * edge;
      // Recolor cobalt cloth/crystals, retaining neutral metal, skin and shading.
      if (team === 'red' && rows === 6) {
        const r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
        if (b > r * 1.16 && b > g * 0.94) {
          pixels.data[i] = Math.min(255, b * 1.1);
          pixels.data[i + 1] = r * .6;
          pixels.data[i + 2] = r * .7;
        }
      }
    }
    if (rows === 6) retainBodyComponent(pixels.data, cell.width, cell.height);
    ctx.putImageData(pixels, 0, 0);
    sources.push({ canvas: cell, bounds: getSpriteBounds(cell, 96) });
  }
  const neutral = sources[0].bounds;
  const scale = UNIT_BODY_HEIGHT / neutral.height;
  const anchorX = neutral.left + neutral.width / 2;
  const frames = sources.map(({ canvas, bounds }) => {
    // Minions display at ~75 px. A 112 px body retains oversampling
    // while quartering the space and blend area of the 120 cached poses.
    const density = rows===6 ? .5 : 1;
    const frame = document.createElement('canvas');
    frame.width = frame.height = UNIT_FRAME_SIZE * density;
    const bodyAnchor = rows === 6 ? cw / 2 : anchorX;
    const x = Math.max(6 - bounds.left * scale, Math.min(UNIT_FRAME_SIZE / 2 - bodyAnchor * scale, UNIT_FRAME_SIZE - 6 - (bounds.left + bounds.width) * scale));
    const layer = frame.getContext('2d');
    layer.imageSmoothingQuality = 'high';
    layer.scale(density,density);
    layer.drawImage(canvas, x,
      UNIT_FOOT_Y - (bounds.top + bounds.height) * scale, canvas.width * scale, canvas.height * scale);
    layer.resetTransform();
    frame.spriteBounds = getSpriteBounds(frame);
    return frame;
  });
  variants.set(key, frames);
  return frames;
}

// Premultiplied-alpha interpolation is composited onto the battlefield only once.
export function drawUnitFrames(ctx, blend, frames, offset, phase, height, loop = false) {
  const position = Math.max(0, Math.min(loop ? 9.99999 : 9, phase));
  const first = Math.floor(position), mix = position - first;
  const next = loop ? (first + 1) % UNIT_FRAME_COUNT : Math.min(9, first + 1);
  const a = frames[offset + first], b = frames[offset + next];
  const size = a.width;
  const density = size / UNIT_FRAME_SIZE;
  const foot = UNIT_FOOT_Y * density;
  const scale = height / (UNIT_BODY_HEIGHT * density);
  if (!mix || a === b) {
    ctx.drawImage(a, -size / 2 * scale, -foot * scale,
      size * scale, size * scale);
    return;
  }
  // Only composite the occupied area, including a transparent sampling gutter.
  const p = a.spriteBounds, q = b.spriteBounds;
  const x = Math.max(0, Math.min(p.left, q.left) - 2);
  const y = Math.max(0, Math.min(p.top, q.top) - 2);
  const w = Math.min(size, Math.max(p.left+p.width, q.left+q.width) + 2) - x;
  const h = Math.min(size, Math.max(p.top+p.height, q.top+q.height) + 2) - y;
  const target = blend.getContext('2d');
  target.clearRect(x, y, w, h);
  target.globalCompositeOperation = 'source-over'; target.globalAlpha = 1 - mix;
  target.drawImage(a, x,y,w,h, x,y,w,h);
  target.globalCompositeOperation = 'lighter'; target.globalAlpha = mix;
  target.drawImage(b, x,y,w,h, x,y,w,h);
  target.globalAlpha = 1; target.globalCompositeOperation = 'source-over';
  ctx.drawImage(blend, x,y,w,h, (x - size/2) * scale,
    (y - foot) * scale, w * scale, h * scale);
}

export function createUnitBlendCanvas() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = UNIT_FRAME_SIZE;
  return canvas;
}
