/**
 * Minimap renderer showing the diagonal lane, structures, minions, champions,
 * and active camera viewport box.
 */

import { TEAMS } from '../data/constants.js';
import { MAP_CONFIG, WORLD_SIZE } from '../data/map-config.js';

export class MinimapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(world, camera) {
    const ctx = this.ctx;
    const size = this.canvas.width;
    const scale = size / WORLD_SIZE;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#090e17';
    ctx.fillRect(0, 0, size, size);

    // Lane corridor
    const a = MAP_CONFIG.fountains.blue;
    const b = MAP_CONFIG.fountains.red;
    ctx.strokeStyle = '#25364d';
    ctx.lineCap = 'round';
    ctx.lineWidth = MAP_CONFIG.laneHalfWidth * 2 * scale;
    ctx.beginPath();
    ctx.moveTo(a.x * scale, a.y * scale);
    ctx.lineTo(b.x * scale, b.y * scale);
    ctx.stroke();

    // Structures
    for (const s of world.structures) {
      if (!s.alive) continue;
      ctx.fillStyle = s.team === TEAMS.BLUE ? '#49b6ff' : '#ff5768';
      const r = s.structureKind === 'nexus' ? 6 : 4;
      ctx.fillRect(s.x * scale - r / 2, s.y * scale - r / 2, r, r);
    }

    // Minions
    for (const m of world.minions) {
      if (!m.alive) continue;
      ctx.fillStyle = m.team === TEAMS.BLUE ? '#80d0ff' : '#ff94a0';
      ctx.fillRect(m.x * scale - 1.5, m.y * scale - 1.5, 3, 3);
    }

    // Champions
    for (const c of world.champions) {
      if (!c.alive) continue;
      ctx.fillStyle = c.isPlayer ? '#4cff9a' : c.team === TEAMS.BLUE ? '#3faeff' : '#ff475a';
      ctx.beginPath();
      ctx.arc(c.x * scale, c.y * scale, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Camera viewport box
    const vx = (camera.x - camera.width * 0.5) * scale;
    const vy = (camera.y - camera.height * 0.5) * scale;
    const vw = camera.width * scale;
    const vh = camera.height * scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vx, vy, vw, vh);
  }
}
