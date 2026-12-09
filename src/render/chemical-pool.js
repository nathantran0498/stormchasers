import { clipEffectDisk, drawPoolTexture } from './fx-textures.js';
const TAU = Math.PI * 2;

// Liquid, vapor, bubbles and boundary cues share the damaging ground disk.
export function drawChemicalPool(ctx, zone) {
  const remaining = zone.duration - zone.elapsed;
  const fade = Math.min(1, zone.elapsed / 0.28, remaining / 0.65);
  const radius = zone.radius;
  ctx.save();
  clipEffectDisk(ctx, zone.x, zone.y, radius);
  ctx.translate(zone.x, zone.y);
  ctx.globalAlpha *= Math.max(0, fade) * 0.78;
  drawPoolTexture(ctx, zone.elapsed / 3.6, 0, 0, radius * 2);
  // Fixed seeds and continuous phases prevent particle teleportation.
  for (let i = 0; i < 23; i++) {
    const angle = i * 2.399963 + Math.sin(zone.elapsed * 0.2 + i) * 0.035;
    const distance = radius * Math.sqrt((i + 0.5) / 24) * 0.83;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    const cycle = (zone.elapsed * (0.32 + (i % 5) * 0.035) + i * 0.618034) % 1;
    const size = 1.2 + Math.sin(Math.PI * cycle) * (2 + i % 3);
    ctx.save();
    ctx.globalAlpha *= Math.sin(Math.PI * cycle) * 0.45;
    ctx.strokeStyle = '#d7d79b';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    ctx.ellipse(x, y, size, size * 0.72, 0, 0, TAU);
    ctx.stroke();
    const vapor = ctx.createRadialGradient(x, y - cycle * 11, 0, x, y - cycle * 11, 9 + cycle * 13);
    vapor.addColorStop(0, 'rgba(181,195,112,0.2)');
    vapor.addColorStop(1, 'rgba(181,195,112,0)');
    ctx.fillStyle = vapor;
    ctx.fillRect(x - 23, y - cycle * 11 - 23, 46, 46);
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(183,207,130,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius - 1, 0, TAU);
  ctx.stroke();
  ctx.restore();
}
