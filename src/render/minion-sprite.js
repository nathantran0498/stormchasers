import { MINION_SHEET, drawSheetCell } from '../../assets/sprites/visual-assets.js';
import { MINION_DRAW_WIDTH, MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { MINION_SIZE_RANGE_SCALE } from '../data/constants.js';
import { resolveSpriteFacing } from './sprite-direction.js';

export class MinionSprite {
  constructor() {
    this.states = new WeakMap();
  }

  draw(ctx, world, minion) {
    const previous = this.states.get(minion);
    const distance = previous ? Math.hypot(minion.x - previous.x, minion.y - previous.y) : 0;
    const stride = (previous?.stride ?? 0) + distance / 22;
    const direction = resolveSpriteFacing(minion.facing, previous?.direction ?? (minion.team === 'blue' ? 1 : -1));
    this.states.set(minion, { x: minion.x, y: minion.y, stride, direction });
    const event = minion.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const attacking = event?.type === 'attack' && age < event.duration;
    let frame = 0;
    if (attacking) {
      frame = event.phase === 'windup'
        ? Math.min(2, Math.floor(age / event.windup * 3))
        : Math.min(5, 3 + Math.floor(age / event.duration * 3));
    }
    const row = (minion.minionType === 'caster' ? 2 : 0) + (minion.team === 'red' ? 1 : 0);
    const moving = distance > 0.02 && !attacking;
    ctx.save();
    ctx.translate(minion.x, minion.y - (moving ? Math.abs(Math.sin(stride)) * 1.5 * MINION_SIZE_RANGE_SCALE : 0));
    ctx.scale(direction, 1);
    if (moving) ctx.rotate(Math.sin(stride) * 0.025);
    drawSheetCell(ctx, MINION_SHEET.image, frame, row, 6, 4, MINION_DRAW_WIDTH, MINION_DRAW_HEIGHT);
    ctx.restore();
  }
}
