import { ANNALITA_SHEET, drawSheetCell } from '../../assets/sprites/visual-assets.js';
import { hasStatus } from '../engine/status-effects.js';

// Four key poses per locomotion/casting cycle, interpolated with a short dissolve.
const CAST_POSES = {
  Q: [8, 9, 10, 11],
  W: [8, 9, 9, 11],
  E: [8, 10, 10, 11],
  R: [9, 9, 10, 11],
};

export class AnnalitaSprite {
  constructor() {
    this.positions = new WeakMap();
  }

  draw(ctx, world, unit) {
    const previous = this.positions.get(unit);
    const moving = previous && Math.hypot(unit.x - previous.x, unit.y - previous.y) > 0.05;
    this.positions.set(unit, { x: unit.x, y: unit.y });
    const event = unit.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const active = event && age < event.duration;
    const disabled = hasStatus(unit, 'stun') || hasStatus(unit, 'stasis');
    let poses = moving ? [4, 5, 6, 7] : [0, 1, 2, 3];
    let phase = world.elapsedTime * (moving ? 8 : 2);
    let lift = moving ? Math.abs(Math.sin(phase * Math.PI / 2)) * 2 : Math.sin(phase) * 0.6;

    if (!unit.alive) {
      poses = [12, 14, 15, 15];
      phase = Math.min(3, age * 3);
      lift = 0;
    } else if (disabled) {
      poses = [13];
      phase = 0;
      lift = 0;
    } else if (active) {
      poses = event.type === 'cast' ? CAST_POSES[event.slot] : [8, 10, 11, 0];
      if (event.type === 'hit') poses = [12, 0];
      phase = Math.min(poses.length - 1, age / event.duration * poses.length);
    }

    ctx.save();
    ctx.translate(unit.x, unit.y - lift);
    ctx.scale(Math.cos(unit.facing) < 0 ? -1 : 1, 1);
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.4));
    const index = Math.floor(phase) % poses.length;
    const mix = (phase % 1);
    const frame = poses[index];
    const next = poses[(index + 1) % poses.length];
    drawSheetCell(ctx, ANNALITA_SHEET.image, frame % 4, Math.floor(frame / 4), 4, 4, 112, 112);
    if (next !== frame) {
      ctx.globalAlpha *= mix * mix * (3 - 2 * mix);
      drawSheetCell(ctx, ANNALITA_SHEET.image, next % 4, Math.floor(next / 4), 4, 4, 112, 112);
    }
    ctx.restore();
    if (unit.alive && active && event.type === 'cast') this.drawCast(ctx, unit, age, event);
    if (hasStatus(unit, 'stun')) this.drawStun(ctx, unit, world.elapsedTime);
  }

  drawCast(ctx, unit, age, event) {
    const progress = age / event.duration;
    const radius = { Q: 22, W: 42, E: 30, R: 64 }[event.slot];
    ctx.save();
    ctx.translate(unit.x, unit.y - 30);
    ctx.globalAlpha = Math.sin(progress * Math.PI) * 0.8;
    ctx.strokeStyle = '#bcefff';
    ctx.lineWidth = event.slot === 'R' ? 3 : 1.5;
    ctx.shadowColor = '#3ebeff';
    ctx.shadowBlur = 12;
    for (let i = 0; i < 8; i++) {
      const angle = i * Math.PI / 4 + progress * 2;
      const distance = radius * (0.4 + progress);
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance * 0.5;
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 3, y);
      ctx.lineTo(x, y + 4);
      ctx.lineTo(x - 3, y);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawStun(ctx, unit, time) {
    ctx.save();
    ctx.fillStyle = '#ffe3a1';
    ctx.shadowColor = '#ffc756';
    ctx.shadowBlur = 8;
    for (let i = 0; i < 3; i++) {
      const angle = time * 3 + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.arc(unit.x + Math.cos(angle) * 19, unit.y - 93 + Math.sin(angle) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
