import { ANNALITA_SHEET, SLAYTHER_SHEET, REEVA_SHEET } from '../../assets/sprites/visual-assets.js';
import { CHAMPION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { resolveSpriteFacing } from './sprite-direction.js';
import { hasStatus } from '../engine/status-effects.js';

import { CHAMPION_ACTION_ROWS as ACTION_ROWS, CHAMPION_FRAME_COUNT as COLUMNS, championActionPhase } from './champion-animation.js';
import { prepareChampionFrames } from './champion-frames.js';
const SHEETS = { annalita: ANNALITA_SHEET, slayther: SLAYTHER_SHEET, reeva: REEVA_SHEET };
const CAST_ROWS = ACTION_ROWS;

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
    const state = previous ?? {};
    Object.assign(state, { x: unit.x, y: unit.y, stride, direction });
    this.states.set(unit, state);
    const event = unit.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const active = event && age < event.duration;
    let row = moving ? 1 : 0;
    let phase = moving ? stride % COLUMNS : world.elapsedTime * 7 % COLUMNS;
    let looping = true;
    let lift = moving ? Math.abs(Math.sin(phase * Math.PI / 5)) * 1.5 : 0;

    if (!unit.alive) {
      row = ACTION_ROWS.death;
      phase = Math.min(9, age / 0.95 * 9);
      looping = false;
    } else if (hasStatus(unit, 'stun') || hasStatus(unit, 'stasis')) {
      row = ACTION_ROWS.stun;
      phase = world.elapsedTime * 8 % COLUMNS;
    } else if (active) {
      looping = false;
      row = event.type === 'cast' ? CAST_ROWS[event.slot] : 2;
      if (event.type === 'hit') {
        row = ACTION_ROWS.hit;
        phase = Math.min(9, age / event.duration * 9);
      } else if (event.phase === 'windup') {
        phase = championActionPhase('windup', age, event.windup);
      } else {
        phase = championActionPhase('release', age, event.duration);
      }
    }
    if (unit.activeLeap) {
      row = 6;
      phase = championActionPhase('release', unit.activeLeap.elapsed, unit.activeLeap.duration);
      looping = false;
      lift += Math.sin(Math.PI * unit.activeLeap.elapsed / unit.activeLeap.duration) * 70;
    }

    const frame = Math.floor(phase);
    const next = looping ? (frame + 1) % COLUMNS : Math.min(frame + 1, 9);
    const mix = phase - frame;
    const image = SHEETS[unit.championId].image;
    this.blendFrames(prepareChampionFrames(image, unit.championId), row, frame, next, mix);
    this.blendTransition(state, row, world.elapsedTime);
    ctx.save();
    ctx.translate(unit.x, unit.y - lift);
    ctx.scale(direction, 1);
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.4));
    ctx.drawImage(this.blendCanvas, -CHAMPION_DRAW_HEIGHT / 2, -CHAMPION_DRAW_HEIGHT * 0.9,
      CHAMPION_DRAW_HEIGHT, CHAMPION_DRAW_HEIGHT);
    ctx.restore();
    if (hasStatus(unit, 'stun')) this.drawStun(ctx, unit, world.elapsedTime);
  }

  blendFrames(frames, row, frame, next, mix) {
    const ctx = this.blendContext;
    const eased = mix * mix * (3 - 2 * mix);
    ctx.clearRect(0, 0, 192, 192);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - eased;
    ctx.drawImage(frames[row * COLUMNS + frame], 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = eased;
    ctx.drawImage(frames[row * COLUMNS + next], 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  blendTransition(state, row, time) {
    if (!state.pose) {
      state.pose = document.createElement('canvas');
      state.from = document.createElement('canvas');
      state.pose.width = state.pose.height = state.from.width = state.from.height = 192;
    } else if (state.row !== row) {
      const from = state.from.getContext('2d');
      from.clearRect(0, 0, 192, 192);
      from.drawImage(state.pose, 0, 0);
      state.changedAt = time;
    }
    const transition = Math.min(1, (time - (state.changedAt ?? -Infinity)) / 0.08);
    if (transition < 1) {
      const ctx = this.blendContext;
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = transition;
      ctx.fillRect(0, 0, 192, 192);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - transition;
      ctx.drawImage(state.from, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    const pose = state.pose.getContext('2d');
    pose.clearRect(0, 0, 192, 192);
    pose.drawImage(this.blendCanvas, 0, 0);
    state.row = row;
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
