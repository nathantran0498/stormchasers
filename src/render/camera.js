/**
 * 2D Camera controller with lock/unlock toggle and viewport projection.
 */

import { WORLD_SIZE } from '../data/map-config.js';
import { clamp, lerp } from '../engine/math.js';
import { GROUND_Y_SCALE } from './projection.js';

export class Camera {
  constructor() {
    this.x = 400;
    this.y = WORLD_SIZE - 400;
    this.width = 1280;
    this.height = 720;
    this.locked = true;
    this.zoom = 0.88;
    this.panSpeed = 950;
  }

  resize(width, height) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.clampPosition();
  }

  snapTo(target) {
    if (!target) return;
    this.x = target.x;
    this.y = target.y;
    this.clampPosition();
  }

  update(dt, target, panKeys = { up: false, down: false, left: false, right: false }, spaceHeld = false) {
    if ((this.locked || spaceHeld) && target) {
      const alpha = Math.min(1, dt * 12);
      this.x = lerp(this.x, target.x, alpha);
      this.y = lerp(this.y, target.y, alpha);
    } else {
      let dx = 0;
      let dy = 0;
      if (panKeys.left) dx -= 1;
      if (panKeys.right) dx += 1;
      if (panKeys.up) dy -= 1;
      if (panKeys.down) dy += 1;
      if (dx !== 0 || dy !== 0) {
        const len = Math.hypot(dx, dy);
        this.x += (dx / len) * this.panSpeed * dt;
        this.y += (dy / len) * this.panSpeed * dt / GROUND_Y_SCALE;
      }
    }
    this.clampPosition();
  }

  clampPosition() {
    const halfWidth = Math.min(this.width / this.zoom, WORLD_SIZE) / 2;
    const halfHeight = Math.min(this.height / (GROUND_Y_SCALE * this.zoom), WORLD_SIZE) / 2;
    this.x = clamp(this.x, halfWidth, WORLD_SIZE - halfWidth);
    this.y = clamp(this.y, halfHeight, WORLD_SIZE - halfHeight);
  }

  worldToScreen(wx, wy) {
    return {
      x: (wx - this.x) * this.zoom + this.width * 0.5,
      y: (wy - this.y) * GROUND_Y_SCALE * this.zoom + this.height * 0.5,
    };
  }

  screenToWorld(sx, sy) {
    return {
      x: (sx - this.width * 0.5) / this.zoom + this.x,
      y: (sy - this.height * 0.5) / (GROUND_Y_SCALE * this.zoom) + this.y,
    };
  }
}
