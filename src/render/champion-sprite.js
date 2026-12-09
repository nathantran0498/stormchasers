import { ANNALITA_SHEET, SLAYTHER_SHEET, REEVA_SHEET } from '../../assets/sprites/visual-assets.js';
import { CHAMPION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { resolveSpriteFacing } from './sprite-direction.js';
import { hasStatus } from '../engine/status-effects.js';

const SHEETS = { annalita: ANNALITA_SHEET, slayther: SLAYTHER_SHEET, reeva: REEVA_SHEET };
const CAST_ROWS = { Q: 3, W: 4, E: 5, R: 6 };
const COLUMNS = 6;
const ROWS = 8;

export class ChampionSprite {
  constructor() {
    this.states = new WeakMap();
    this.blendCanvas = document.createElement('canvas');
    this.blendCanvas.width = this.blendCanvas.height = 192;
    this.blendContext = this.blendCanvas.getContext('2d');
  }

  draw(ctx, world, unit) {
    const previous = this.states.get(unit);
    const distance = previous ? Math.hypot(unit.x - previous.x, unit.y - previous.y) : 0;
    const moving = distance > 0.05 && !unit.activeLeap;
    const stride = (previous?.stride ?? 0) + distance / 90 * COLUMNS;
    const direction = resolveSpriteFacing(unit.facing, previous?.direction ?? (unit.team === 'blue' ? 1 : -1));
    this.states.set(unit, { x: unit.x, y: unit.y, stride, direction });
    const event = unit.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const active = event && age < event.duration;
    let row = moving ? 1 : 0;
    let phase = moving ? stride % COLUMNS : world.elapsedTime * 2 % COLUMNS;
    let looping = true;
    let lift = moving ? Math.abs(Math.sin(phase * Math.PI / 3)) * 1.5 : 0;

    if (!unit.alive) {
      row = 7;
      phase = Math.min(5, 2 + age * 4);
      looping = false;
    } else if (hasStatus(unit, 'stun') || hasStatus(unit, 'stasis')) {
      row = 7;
      phase = 1;
      looping = false;
    } else if (active) {
      looping = false;
      row = event.type === 'cast' ? CAST_ROWS[event.slot] : 2;
      if (event.type === 'hit') {
        row = 7;
        phase = 0;
      } else if (event.phase === 'windup') {
        phase = Math.min(2, age / Math.max(0.001, event.windup) * 3);
      } else {
        phase = Math.min(5, 3 + age / event.duration * 3);
      }
    }
    if (unit.activeLeap) {
      row = 6;
      phase = 3 + Math.min(2, unit.activeLeap.elapsed / unit.activeLeap.duration * 2);
      looping = false;
      lift += Math.sin(Math.PI * unit.activeLeap.elapsed / unit.activeLeap.duration) * 70;
    }

    const frame = Math.floor(phase);
    const next = looping ? (frame + 1) % COLUMNS : Math.min(frame + 1, 5);
    const mix = phase - frame;
    const image = SHEETS[unit.championId].image;
    this.blendFrames(image, row, frame, next, mix);
    ctx.save();
    ctx.translate(unit.x, unit.y - lift);
    ctx.scale(direction, 1);
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.4));
    ctx.drawImage(this.blendCanvas, -CHAMPION_DRAW_HEIGHT / 2, -CHAMPION_DRAW_HEIGHT * 0.9,
      CHAMPION_DRAW_HEIGHT, CHAMPION_DRAW_HEIGHT);
    ctx.restore();
    if (hasStatus(unit, 'stun')) this.drawStun(ctx, unit, world.elapsedTime);
  }

  blendFrames(image, row, frame, next, mix) {
    const ctx = this.blendContext;
    const width = image.naturalWidth / COLUMNS;
    const height = image.naturalHeight / ROWS;
    const eased = mix * mix * (3 - 2 * mix);
    ctx.clearRect(0, 0, 192, 192);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - eased;
    ctx.drawImage(image, frame * width, row * height, width, height, 0, 0, 192, 192);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = eased;
    ctx.drawImage(image, next * width, row * height, width, height, 0, 0, 192, 192);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  drawStun(ctx, unit, time) {
    ctx.save();
    ctx.fillStyle = '#ffe3a1';
    ctx.shadowColor = '#ffc756';
    ctx.shadowBlur = 8;
    for (let i = 0; i < 3; i++) {
      const angle = time * 3 + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.arc(unit.x + Math.cos(angle) * 19, unit.y - CHAMPION_DRAW_HEIGHT * 0.9 + Math.sin(angle) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
