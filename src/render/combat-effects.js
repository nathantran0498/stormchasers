import { drawIceFacet, frostSocket, frostArt } from './frost-magic.js';
import { drawVfxTexture, clipEffectDisk, clipEffectStrip } from './fx-textures.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

import { MINION_SIZE_RANGE_SCALE } from '../data/constants.js';

const TAU = Math.PI * 2;

export function drawCombatProjectile(ctx, world, projectile) {
  if (projectile.kind === 'frostWave') {
    drawFrostWave(ctx, projectile);
    return;
  }
  const owner = world.findUnitById(projectile.ownerId);
  const target = world.findUnitById(projectile.targetId);
  const ice = owner?.championId === 'annalita';
  const chemical = owner?.championId === 'reeva';
  const dx = target ? target.x - projectile.x : projectile.vx ?? Math.cos(owner?.facing ?? 0);
  const dy = target ? target.y - projectile.y : projectile.vy ?? Math.sin(owner?.facing ?? 0);
  const angle = Math.atan2(dy * GROUND_Y_SCALE, dx);
  const color = ice ? '#93e9ff' : chemical ? '#ffc76b' : projectile.color ?? '#d8efff';
  const startX = projectile.startX ?? owner?.x ?? projectile.x;
  const startY = projectile.startY ?? owner?.y ?? projectile.y;
  const distance = target ? Math.hypot(target.x - startX, target.y - startY) : 1;
  const progress = target ? Math.min(1, Math.hypot(projectile.x - startX, projectile.y - startY) / Math.max(1, distance)) : 0;
  const launchHeight = owner?.kind === 'structure' ? 125 : owner?.kind === 'minion' ? 27 * MINION_SIZE_RANGE_SCALE : getChampionDrawHeight(owner?.championId) * 0.36;
  const socket = ice ? frostSocket(getChampionDrawHeight('annalita'),
    Math.cos(projectile.launchFacing ?? owner.facing) < 0 ? -1 : 1) : null;
  const targetHeight = target?.kind === 'structure' ? 65 : target?.kind === 'minion' ? 25 * MINION_SIZE_RANGE_SCALE : getChampionDrawHeight(target?.championId) * 0.36;

  ctx.save();
  keepArtworkUpright(ctx, projectile.x, projectile.y);
  ctx.translate(projectile.x + (socket?.x ?? 0) * (1 - progress),
    projectile.y + (socket?.y ?? -launchHeight) * (1 - progress) - targetHeight * progress);
  ctx.rotate(angle);
  const radius = projectile.radius ?? 7;
  const traveled = Math.hypot(projectile.x - startX, projectile.y - startY);
  const length = Math.min(traveled, chemical ? (projectile.reevaEActive ? 54 : 32) : ice ? 34 : 24);
  ctx.beginPath();
  ctx.rect(-length - radius, -radius, length + radius * 2, radius * 2);
  ctx.clip();
  ctx.shadowColor = color;
  ctx.shadowBlur = projectile.reevaEActive ? 18 : 9;
  const gradient = ctx.createLinearGradient(-length, 0, 10, 0);
  gradient.addColorStop(0, 'transparent');
  gradient.addColorStop(1, color);
  ctx.strokeStyle = gradient;
  ctx.lineCap = 'round';
  ctx.lineWidth = chemical ? 3 : 5;
  ctx.beginPath();
  ctx.moveTo(-length, 0);
  ctx.lineTo(6, 0);
  ctx.stroke();

  if (ice) {
    const shard = projectile.abilityKey === 'annalita_E';
    const blade = Math.min(length + radius, shard ? 72 : 22);
    const thickness = Math.min(radius * 1.35, blade * .27);
    frostArt(ctx, 'shard', radius * .75 - blade, -thickness / 2, blade, thickness);
  } else if (chemical) {
    ctx.fillStyle = '#f9b548';
    ctx.strokeStyle = '#fff1b8';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(-9, -3, 18, 6, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#91d251';
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = 0.7 - i * 0.15;
      ctx.beginPath();
      ctx.arc(-12 - i * 9, Math.sin(world.elapsedTime * 18 - i) * 3, 2 + i * 0.4, 0, TAU);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#eefcff';
    ctx.beginPath();
    ctx.ellipse(0, 0, owner?.kind === 'structure' ? 12 : 6, 4, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawImpact(ctx, effect, progress) {
  ctx.save();
  keepArtworkUpright(ctx, effect.x, effect.y);
  ctx.translate(effect.x, effect.y - 25);
  const ice = effect.style === 'annalita';
  const chemical = effect.style === 'reeva';
  const radius = effect.radius ?? 36;
  clipEffectDisk(ctx, 0, 0, radius);
  const expansion = 0.45 + Math.sin(Math.min(1, progress * 2) * Math.PI / 2) * 0.55;
  const size = radius * 2 * expansion;
  if (ice) {
    ctx.save();
    ctx.rotate(progress * .22);
    frostArt(ctx, 'shatter', -size/2, -size/2, size, size);
    ctx.restore();
  } else drawVfxTexture(ctx, chemical ? 2 : 1, progress, 0, 0, size, size, 0.5);
  const flash = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * 0.7);
  flash.addColorStop(0, ice ? 'rgba(226,253,255,0.8)' : 'rgba(255,226,153,0.65)');
  flash.addColorStop(1, 'rgba(255,220,150,0)');
  ctx.save();
  ctx.globalAlpha *= Math.pow(1 - progress, 4);
  ctx.fillStyle = flash;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
  const color = ice ? '#b6f2ff' : chemical ? '#efc274' : '#ffd3a0';
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 7;
  ctx.lineWidth = 2 * (1 - progress) + 0.5;
  for (let i = 0; i < 9; i++) {
    const angle = i * TAU / 9 + 0.3;
    const distance = radius * (0.12 + (1 - Math.pow(1 - progress, 2)) * 0.66);
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance + progress * progress * radius * 0.18;
    ctx.beginPath();
    if (chemical) {
      ctx.arc(x, y, 0.5 + (1 - progress) * 1.2, 0, TAU);
      ctx.fill();
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * (ice ? 8 : 13), y + Math.sin(angle) * 8);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawAbilityEffect(ctx, effect, progress) {
  const key = effect.abilityKey;
  ctx.save();
  if (effect.radius > 0 && key !== 'reeva_W') clipEffectDisk(ctx, effect.x, effect.y, effect.radius);
  if (key === 'slayther_Q' || key === 'slayther_E' || (key === 'slayther_R' && effect.landing)) {
    ctx.save();
    keepArtworkUpright(ctx, effect.x, effect.y);
    ctx.globalAlpha *= 0.75;
    drawVfxTexture(ctx, 1, progress, effect.x, effect.y, effect.radius * 2, effect.radius * 1.15, 0.5);
    ctx.restore();
  } else if (key === 'reeva_R') {
    ctx.save();
    keepArtworkUpright(ctx, effect.x, effect.y);
    drawVfxTexture(ctx, 2, progress, effect.x, effect.y, effect.radius * 2, effect.radius * 1.25, 0.5);
    ctx.restore();
  }
  ctx.translate(effect.x, effect.y);
  if (key === 'slayther_Q') {
    ctx.rotate(progress * TAU * 1.5);
    ctx.strokeStyle = '#f9d8a0';
    ctx.shadowColor = '#de7d43';
    ctx.shadowBlur = 14;
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 6 - i * 2;
      ctx.beginPath();
      ctx.arc(0, 0, effect.radius * (0.78 + i * 0.09), i * 0.25, Math.PI * 1.35 + i * 0.25);
      ctx.stroke();
    }
  } else if (key === 'slayther_E') {
    ctx.strokeStyle = '#ff956f';
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 3 - i * 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, effect.radius * Math.max(0, progress - i * 0.13), 0, TAU);
      ctx.stroke();
    }
  } else if (key === 'slayther_R' && effect.landing) {
    ctx.strokeStyle = '#ffc294';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const angle = i * TAU / 12;
      const radius = effect.radius * progress;
      ctx.beginPath();
      ctx.moveTo(Math.cos(angle) * radius * 0.4, Math.sin(angle) * radius * 0.4);
      ctx.lineTo(Math.cos(angle + 0.08) * radius, Math.sin(angle + 0.08) * radius);
      ctx.stroke();
    }
  } else if (key === 'reeva_R') {
    ctx.globalAlpha *= 0.65;
    for (let i = 0; i < 24; i++) {
      const angle = i * TAU / 24;
      const distance = effect.radius * progress;
      const size = (1 - progress) * 4 + 1;
      ctx.fillStyle = i % 2 ? '#b4c765' : '#dfb45a';
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, size, 0, TAU);
      ctx.fill();
    }
  } else if (key === 'reeva_W') {
    ctx.restore();
    ctx.save();
    const x = effect.x + (effect.targetX - effect.x) * progress;
    const y = effect.y + (effect.targetY - effect.y) * progress;
    keepArtworkUpright(ctx, x, y);
    ctx.translate(x, y - 40 - Math.sin(progress * Math.PI) * 85);
    ctx.rotate(progress * TAU);
    ctx.fillStyle = '#dba747';
    ctx.strokeStyle = '#ffe5ac';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-6, -9, 12, 20, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#795638';
    ctx.fillRect(-4, -13, 8, 5);
  }
  ctx.restore();
}

export function drawChampionBuffs(ctx, world, champion) {
  if (!champion.alive) return;
  const time = world.elapsedTime;
  for (const effect of champion.effects) {
    ctx.save();
    ctx.translate(champion.x, champion.y);
    if (effect.type === 'stasis') {
      const progress = Math.min(0.4, (2 - effect.remaining) * 2);
      const height = getChampionDrawHeight(champion.championId) + 40;
      const thaw = Math.min(1, Math.max(0, effect.remaining / .32));
      ctx.globalAlpha *= thaw;
      if (effect.tag === 'annalita_r_stasis') {
        const shell = height * (.72 + .28 * Math.min(1, progress / .4));
        frostArt(ctx, 'prison', -height*.32, 9-shell, height*.64, shell);
      } else drawVfxTexture(ctx, 3, Math.max(0, progress), 0, 9, height * 112 / 143, height);
      if (effect.tag === 'annalita_r_stasis') {
        const grow = Math.min(1, Math.max(0, (2 - effect.remaining) / .23));
        for (let i = 0; i < 7; i++) {
          const a = i * TAU / 7;
          drawIceFacet(ctx, Math.cos(a) * height * .22, -height * (.28 + .30 * grow) + 8 * Math.sin(a),
            height * .31 * grow, 3.5, -Math.PI / 2 + .26 * Math.cos(a));
        }
      }
    } else if (effect.type === 'slaytherW' || effect.type === 'reevaE') {
      const chemical = effect.type === 'reevaE';
      ctx.strokeStyle = chemical ? '#e7c573' : '#ffb47e';
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.55 + Math.sin(time * 7) * 0.2;
      ctx.beginPath();
      ctx.ellipse(0, -33, 40, 22, Math.sin(time) * 0.2, -Math.PI * 0.9, Math.PI * 0.7);
      ctx.stroke();
    } else if (effect.type === 'frostbite' || effect.type === 'toxin') {
      const ice = effect.type === 'frostbite';
      const count = ice ? 6 : effect.stacks;
      ctx.fillStyle = ice ? (effect.isUnstable ? '#f3ffff' : '#8edcff') : '#b5d55e';
      for (let i = 0; i < count; i++) {
        const angle = time * 1.4 + i * TAU / count;
        const x = Math.cos(angle) * 25, y = -40 + Math.sin(angle) * 25;
        if (ice) {
          const size = effect.isUnstable ? 12 : 7;
          frostArt(ctx, 'flake', x-size/2, y-size/2, size, size);
        } else {
          ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill();
        }
      }
    }
    ctx.restore();
  }
}

function drawFrostWave(ctx, projectile) {
  ctx.save();
  const dx = projectile.x - projectile.startX;
  const dy = projectile.y - projectile.startY;
  const length = Math.hypot(dx, dy);
  if (length < 0.01) { ctx.restore(); return; }
  clipEffectStrip(ctx, projectile.startX, projectile.startY, projectile.x, projectile.y, projectile.radius);
  const gradient = ctx.createLinearGradient(projectile.startX, projectile.startY, projectile.x + 0.01, projectile.y + 0.01);
  gradient.addColorStop(0, 'rgba(100,216,255,0)');
  gradient.addColorStop(1, 'rgba(148,234,255,0.42)');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = projectile.radius * 2;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(projectile.startX, projectile.startY);
  ctx.lineTo(projectile.x, projectile.y);
  ctx.stroke();
  ctx.save();
  // The crest stays behind the leading hit plane, inside the swept strip.
  ctx.translate(projectile.x, projectile.y);
  ctx.rotate(Math.atan2(dy, dx));
  for (let i = 0; i < 12; i++) {
    const trail = Math.min(length, 5 + i * 4.7);
    drawIceFacet(ctx, -trail, Math.sin(i * 2.4) * projectile.radius * .65,
      12 + (i % 3) * 4, 2.7, Math.sin(i * 1.8) * .45);
  }
  const crest = Math.min(length, projectile.radius * 2.9);
  frostArt(ctx, 'crest', -crest, -projectile.radius, crest, projectile.radius * 2);
  ctx.restore();

  ctx.restore();
}

export function drawWindup(ctx, world, champion) {
  const action = champion.pendingAction;
  const event = champion.visualEvent;
  if (!action || !event?.windup) return;
  const progress = Math.min(1, (world.elapsedTime - event.time) / event.windup);
  const side = Math.cos(champion.facing) < 0 ? -1 : 1;
  const color = champion.championId === 'annalita' ? '#8cddff' : champion.championId === 'reeva' ? '#e7bb65' : '#f3aa73';
  ctx.save();
  ctx.translate(champion.x + side * 16, champion.y - getChampionDrawHeight(champion.championId) * 0.42);
  clipEffectDisk(ctx, 0, 0, 28);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.globalAlpha = 0.3 + progress * 0.5;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 12 - progress * 6, 0, TAU * progress);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const angle = world.elapsedTime * 4 + i * TAU / 6;
    const radius = 18 * (1 - progress) + 3;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * radius, Math.sin(angle) * radius, 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawMeleeSwing(ctx, effect, progress) {
  ctx.save();
  clipEffectDisk(ctx, effect.x, effect.y, effect.radius);
  ctx.translate(effect.x, effect.y);
  const angle = effect.angle - 0.8 + progress * 1.2;
  ctx.strokeStyle = effect.color;
  ctx.shadowColor = effect.color;
  ctx.shadowBlur = 9;
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.lineWidth = 7 - i * 2;
    ctx.globalAlpha *= 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1, effect.radius - 5 - i * 7), angle - 0.7, angle + 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawMuzzleFlash(ctx, effect, progress) {
  ctx.save();
  keepArtworkUpright(ctx, effect.x, effect.y);
  const height = getChampionDrawHeight(effect.championId);
  const socket = effect.championId === 'annalita'
    ? frostSocket(height, Math.cos(effect.angle) < 0 ? -1 : 1)
    : { x: 0, y: -height * .36 };
  ctx.translate(effect.x + socket.x, effect.y + socket.y);
  clipEffectDisk(ctx, 0, 0, 28);
  ctx.rotate(Math.atan2(Math.sin(effect.angle) * GROUND_Y_SCALE, Math.cos(effect.angle)));
  ctx.fillStyle = effect.color;
  ctx.shadowColor = effect.color;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(28 * (1 - progress), 0);
  ctx.lineTo(-4, -7 * (1 - progress));
  ctx.lineTo(6, 0);
  ctx.lineTo(-4, 7 * (1 - progress));
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
