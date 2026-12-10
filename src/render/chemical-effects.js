import { CHEMICAL_ART } from '../../assets/sprites/visual-assets.js';
import { clipEffectStrip } from './fx-textures.js';
import { GROUND_Y_SCALE } from './projection.js';

function stamp(ctx, tile, x, y, width, height) {
  ctx.drawImage(CHEMICAL_ART.image, tile % 2 * 256, Math.floor(tile / 2) * 256, 256, 256,
    x - width / 2, y - height / 2, width, height);
}

export function drawChemicalRound(ctx, projectile, length, time) {
  const piercing = projectile.reevaEActive;
  const toxic = piercing || projectile.abilityKey === 'reeva_Q';
  ctx.shadowBlur = 0;
  if (toxic && length > 0) {
    const wave = Math.sin(time * 32);
    stamp(ctx, 1, -length / 2, wave, length, piercing ? 9 : 5);
    if (piercing) stamp(ctx, 1, -length * .42, -wave * 2, length * .82, 5);
  }
  stamp(ctx, toxic ? 3 : 2, -1, 0, piercing ? 23 : 16, toxic ? 6 : 5);
}

export function drawChemicalPierce(ctx, effect, t) {
  clipEffectStrip(ctx, effect.x1, effect.y1, effect.x2, effect.y2, effect.width / 2);
  const dx = effect.x2 - effect.x1, dy = effect.y2 - effect.y1;
  ctx.translate(effect.x1, effect.y1);
  ctx.rotate(Math.atan2(dy, dx));
  const reach = Math.hypot(dx, dy) * Math.min(1, t * 3.8 + .08);
  stamp(ctx, 1, reach / 2, 0, reach, effect.width * (.2 + .36 * t));
  stamp(ctx, 3, reach - 6, 0, 22, 6);
}

export function drawGasCloud(ctx, effect, t) {
  const radius = effect.radius;
  const spread = 1 - (1 - t) ** 2;
  ctx.save();
  ctx.globalAlpha *= .5;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + spread * .22;
    const reach = radius * (.13 + .67 * spread) * (.55 + .45 * (i % 4) / 3);
    const size = radius * (.19 + spread * (.25 + (i % 3) * .07));
    stamp(ctx, 0, Math.cos(a) * reach, Math.sin(a) * reach, size, size * .85);
  }
  ctx.restore();

  // Endpoints are sampled during hit resolution, including lethal hits.
  const originY = -55 / GROUND_Y_SCALE;
  const front = Math.min(1, t / .28);
  const tail = Math.max(0, (t - .64) / .36);
  for (const hit of effect.hits ?? []) {
    const dx = hit.x - effect.x;
    const dy = hit.y - effect.y - originY - (hit.kind === 'minion' ? 20 : 40) / GROUND_Y_SCALE;
    const distance = Math.hypot(dx, dy);
    ctx.save();
    ctx.translate(0, originY);
    ctx.rotate(Math.atan2(dy, dx));
    const length = distance * (front - tail);
    const center = distance * tail + length / 2;
    const width = 28 + 14 * Math.sin(t * Math.PI);
    ctx.globalAlpha = Math.sqrt(ctx.globalAlpha);
    ctx.shadowColor = '#254719';
    ctx.shadowBlur = 3;
    stamp(ctx, 1, center, 0, length, width);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'screen';
    stamp(ctx, 1, center, 0, length, width * .65);
    ctx.globalCompositeOperation = 'source-over';
    const size = 18 + 25 * t;
    stamp(ctx, 0, distance * front, 0, size, size);
    ctx.restore();
  }
}

// Split the ellipse at eye level so the head occludes its far half.
export function drawToxinOrbit(ctx, unit, toxin, height, time, front) {
  const radius = height * .17;
  const depth = radius * .31;
  const bead = Math.max(2.1, height * .027);
  ctx.save();
  ctx.translate(unit.x, unit.y - height * .88);
  ctx.beginPath();
  ctx.rect(-radius - bead - 1, front ? 0 : -depth - bead - 1,
    2 * (radius + bead + 1), depth + bead + 1);
  ctx.clip();
  ctx.globalAlpha *= Math.min(1, toxin.remaining / .35) * (front ? 1 : .76);
  ctx.lineCap = 'round';
  for (let i = 0; i < toxin.stacks; i++) {
    const angle = time * 2.25 + i * Math.PI * 2 / toxin.stacks;
    const x = Math.cos(angle) * radius, y = Math.sin(angle) * depth;
    const trail = ctx.createLinearGradient(Math.cos(angle - .72) * radius,
      Math.sin(angle - .72) * depth, x, y);
    trail.addColorStop(0, 'rgba(116,182,51,0)');
    trail.addColorStop(.6, 'rgba(130,209,57,.55)');
    trail.addColorStop(1, '#d5f681');
    ctx.strokeStyle = trail;
    ctx.lineWidth = bead * .92;
    ctx.beginPath();
    ctx.ellipse(0, 0, radius, depth, 0, angle - .72, angle);
    ctx.stroke();
    const glass = ctx.createRadialGradient(x - bead * .36, y - bead * .42, 0, x, y, bead);
    glass.addColorStop(0, '#f6ffcd');
    glass.addColorStop(.4, '#c5ef62');
    glass.addColorStop(.78, '#75b138');
    glass.addColorStop(1, '#435f29');
    ctx.fillStyle = glass;
    ctx.beginPath();
    ctx.arc(x, y, bead, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
