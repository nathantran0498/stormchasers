import { VFX_SHEET } from '../../assets/sprites/visual-assets.js';

// VFX rows are frost impact, stone/sparks, alchemy vapor, and ice enclosure.
export function drawVfxTexture(ctx, row, progress, x, y, width, height, anchor = 0.9) {
  const image = VFX_SHEET.image;
  const frame = Math.min(5, Math.max(0, Math.floor(progress * 6)));
  const cellWidth = image.naturalWidth / 6;
  const cellHeight = image.naturalHeight / 4;
  ctx.drawImage(image, frame * cellWidth, row * cellHeight, cellWidth, cellHeight,
    x - width / 2, y - height * anchor, width, height);
}
