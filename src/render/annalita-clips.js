import { ANNALITA_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';
import { annalitaTile } from './annalita-motion.js';

export function drawAnnalitaClip(ctx, state, row, time, event, stride) {
  if (state.row !== row) {
    state.braking = state.row === rows.run && row === rows.idle;
    state.clipStart = time;
    state.row = row;
  }
  const elapsed = time - state.clipStart;
  state.transitionMix = state.braking ? Math.min(1, elapsed / .2) : 1;
  state.fromLift = 0;
  const tile = state.transitionMix < 1
    ? 6 + Math.floor(state.transitionMix * 4)
    : annalitaTile(row, elapsed, time - (event?.time ?? time), event, stride);
  const image = ANNALITA_ACTIONS.image;
  const width = image.width / ANNALITA_ACTIONS.density / 10, height = image.height / ANNALITA_ACTIONS.density / 11;
  if (state.cachedTile !== tile || state.sheet !== image) {
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ANNALITA_ACTIONS.draw(ctx, (tile % 10) * width, Math.floor(tile / 10) * height,
      width, height, 0, 0, width, height);
    state.sheet = image;
    state.cachedTile = tile;
  }
  return tile < 6 ? { left: 86, top: 96, width: 126, height: 192 }
    : { left: 0, top: 0, width, height };
}
