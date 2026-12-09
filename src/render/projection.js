// Orthographic ground projection, with a camera elevation of approximately 40°.
// Vertical artwork remains upright at its projected ground anchor.
export const GROUND_Y_SCALE = Math.sin(40 * Math.PI / 180);

export function keepArtworkUpright(ctx, x, y) {
  ctx.translate(x, y);
  ctx.scale(1, 1 / GROUND_Y_SCALE);
  ctx.translate(-x, -y);
}
