import { TURRET_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { getSpriteBounds } from './sprite-bounds.js';
import { TURRET_DESTRUCTION_SHEET } from '../../assets/sprites/visual-assets.js';
import { TURRET_DESTRUCTION_DURATION } from '../data/constants.js';
import { prepareUnitFrames, drawUnitFrames, createUnitBlendCanvas } from './unit-flipbook.js';
const cache = new WeakMap();
let destructionBlend;

export function prepareTurretDestruction(team) {
  return prepareUnitFrames(TURRET_DESTRUCTION_SHEET.image, 4, team, team === 'blue' ? 0 : 10, 10);
}

export function drawTurretDestruction(ctx, team, age) {
  destructionBlend ??= createUnitBlendCanvas();
  const phase = Math.min(9, Math.max(0, age) / TURRET_DESTRUCTION_DURATION * 9);
  drawUnitFrames(ctx, destructionBlend, prepareTurretDestruction(team), 0, phase, TURRET_DRAW_HEIGHT);
}

export function prepareTurretSprite(image, team) {
  let teams = cache.get(image);
  if (!teams) { teams = new Map(); cache.set(image, teams); }
  if (teams.has(team)) return teams.get(team);
  const width = image.naturalWidth / 4, height = image.naturalHeight / 2;
  const source = document.createElement('canvas');
  source.width = width; source.height = height;
  const ctx = source.getContext('2d');
  ctx.drawImage(image, 0, team === 'blue' ? 0 : height, width, height, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height);
  for (let index = 3; index < pixels.data.length; index += 4) {
    const alpha = pixels.data[index];
    pixels.data[index] = alpha * Math.max(0, Math.min(1, (alpha - 12) / 24));
  }
  ctx.putImageData(pixels, 0, 0);
  // Baked ground haze is not part of the tower's physical height or foot anchor.
  const bounds = getSpriteBounds(source, 96);
  const sprite = document.createElement('canvas');
  sprite.width = bounds.width; sprite.height = bounds.height;
  sprite.getContext('2d').drawImage(source, bounds.left, bounds.top, bounds.width, bounds.height, 0, 0, bounds.width, bounds.height);
  teams.set(team, sprite);
  return sprite;
}

export function drawTurretSprite(ctx, image, team) {
  const sprite = prepareTurretSprite(image, team);
  const width = sprite.width / sprite.height * TURRET_DRAW_HEIGHT;
  ctx.drawImage(sprite, -width / 2, -TURRET_DRAW_HEIGHT, width, TURRET_DRAW_HEIGHT);
}
