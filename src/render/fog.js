import { sightRadius } from '../engine/vision.js';

const layers = new WeakMap();
const softness = 42;

export function drawFog(ctx, sources) {
  let mask = layers.get(ctx);
  if (!mask) {
    mask = document.createElement('canvas').getContext('2d');
    layers.set(ctx, mask);
  }

  // Blur the union once so overlapping allies don't leave individual halos.
  // Pad the viewport to keep the blur continuous while the camera pans.
  const { a, d, e, f } = ctx.getTransform();
  const step = Math.max(7, 1 / Math.min(a, d));
  const blur = softness / step;
  const pad = Math.ceil(blur * 4);
  const width = Math.ceil(ctx.canvas.width / (a * step)) + 2 * pad;
  const height = Math.ceil(ctx.canvas.height / (d * step)) + 2 * pad;
  if (mask.canvas.width !== width || mask.canvas.height !== height) {
    mask.canvas.width = width;
    mask.canvas.height = height;
  }

  // Keep the blur kernel clear of the viewport edge. Distant allies
  // still grant vision on the minimap and in the simulation.
  const left = -e / a - pad * step, top = -f / d - pad * step;
  const right = left + width * step, bottom = top + height * step;
  mask.fillStyle = '#2d3036';
  mask.fillRect(0, 0, width, height);
  mask.save();
  mask.setTransform(1 / step, 0, 0, 1 / step, pad + e / (a * step), pad + f / (d * step));
  mask.globalCompositeOperation = 'destination-out';
  mask.filter = `blur(${blur}px)`;
  mask.beginPath();
  for (const unit of sources) {
    const radius = sightRadius(unit);
    if (unit.x + radius < left || unit.x - radius > right ||
        unit.y + radius < top || unit.y - radius > bottom) continue;
    mask.moveTo(unit.x + radius, unit.y);
    mask.arc(unit.x, unit.y, radius, 0, 2 * Math.PI);
  }
  mask.fill();
  mask.restore();

  ctx.save();
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = .79;
  ctx.drawImage(mask.canvas, -pad * a * step, -pad * d * step, width * a * step, height * d * step);
  ctx.restore();
}
