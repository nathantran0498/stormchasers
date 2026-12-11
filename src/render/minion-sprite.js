import { SIEGE_ACTIONS, MELEE_MINION_SHEET, CASTER_MINION_SHEET } from '../../assets/sprites/visual-assets.js';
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
    if (minion.minionType === 'siege') {
      let row = 0, frame = Math.floor(stride) % 8;
      if (!minion.alive) {
        row = 2;
        frame = Math.min(7, Math.floor(age / MINION_DEATH_DURATION * 8));
      } else if (attacking) {
        row = 1;
        const duration = event.phase === 'windup' ? event.windup : event.duration;
        const step = Math.min(3, Math.floor(age / duration * 4));
        frame = event.phase === 'windup' ? step : 4 + step;
      }
      const image = SIEGE_ACTIONS[minion.team].image;
      const cw = image.naturalWidth / 8, ch = image.naturalHeight / 3;
      // Frames share a 210 px standing height and a ground line at y=254.
      const scale = MINION_DRAW_HEIGHT / 210;
      if (row === 1) {
        // Brace over the axle, recoil on the release frame, then settle.
        const lean = [0, -.018, -.031, -.043, -.075, -.034, .012, 0];
        const shift = [0, .4, .8, 1.1, -4.5, -2.5, -.5, 0];
        ctx.translate(shift[frame], 0);
        ctx.rotate(lean[frame]);
      }
      ctx.drawImage(image, frame * cw, row * ch, cw, ch,
        -cw / 2 * scale, -254 * scale, cw * scale, ch * scale);
      ctx.restore();
      return;
    }
    drawUnitFrames(ctx, this.blendCanvas, prepareMinionFrames(minion.minionType, minion.team), offset, phase, MINION_DRAW_HEIGHT, loop);
    ctx.restore();
  }
}
