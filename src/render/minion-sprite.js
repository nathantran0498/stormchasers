import { MELEE_MINION_SHEET, CASTER_MINION_SHEET } from '../../assets/sprites/visual-assets.js';
import { MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { MINION_DEATH_DURATION } from '../data/constants.js';
import { resolveSpriteFacing } from './sprite-direction.js';
import { prepareUnitFrames, drawUnitFrames, createUnitBlendCanvas } from './unit-flipbook.js';

export function prepareMinionFrames(type, team) {
  return prepareUnitFrames((type === 'caster' ? CASTER_MINION_SHEET : MELEE_MINION_SHEET).image, 6, team);
}

export class MinionSprite {
  constructor() {
    this.states = new WeakMap();
    this.blendCanvas = createUnitBlendCanvas();
  }

  draw(ctx, world, minion) {
    const previous = this.states.get(minion);
    const distance = previous ? Math.hypot(minion.x - previous.x, minion.y - previous.y) : 0;
    const stride = (previous?.stride ?? 0) + distance / 140 * 10;
    let direction = resolveSpriteFacing(minion.facing, previous?.direction ?? (minion.team === 'blue' ? 1 : -1));
    const event = minion.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const attacking = event?.type === 'attack' && age < event.duration;
    if (attacking && event.phase === 'release') direction = Math.cos(event.shotFacing ?? minion.facing) < 0 ? -1 : 1;
    let offset = 0, phase = 0, loop = false;
    if (!minion.alive) {
      offset = 20; phase = Math.min(9, age / MINION_DEATH_DURATION * 9);
    } else if (attacking) {
      offset = 10;
      phase = event.phase === 'windup'
        ? Math.min(4.999, age / event.windup * 5)
        : Math.min(9, 5 + age / event.duration * 4);
    } else if (distance > .02) {
      phase = stride % 10; loop = true;
    }
    // Keep the weapon a single crisp silhouette across the fast attack poses.
    if (attacking && minion.alive) phase = event.phase === 'windup' ? Math.floor(phase) : Math.round(phase);
    this.states.set(minion, { x: minion.x, y: minion.y, stride, direction, offset, phase });
    ctx.save(); ctx.translate(minion.x, minion.y); ctx.scale(direction, 1);
    if (!minion.alive) ctx.globalAlpha *= Math.max(0, Math.min(1, (MINION_DEATH_DURATION - age) / .25));
    drawUnitFrames(ctx, this.blendCanvas, prepareMinionFrames(minion.minionType, minion.team), offset, phase, MINION_DRAW_HEIGHT, loop);
    ctx.restore();
  }
}
