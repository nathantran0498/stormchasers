import { drawFog } from './fog.js';
import { visibleTo, visionSources } from '../engine/vision.js';
/**
 * Minimap renderer showing the diagonal lane, structures, minions, champions,
 * and active camera viewport box.
 */

import { drawTerrainArt } from './terrain-art.js';
import { TEAMS } from '../data/constants.js';
import { WORLD_SIZE } from '../data/map-config.js';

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

    if (this.background?.width !== size) {
      this.background = document.createElement('canvas');
      this.background.width = this.background.height = size;
      const layer = this.background.getContext('2d');
      layer.scale(scale, scale);
      drawTerrainArt(layer);
    }
    ctx.drawImage(this.background, 0, 0);
    ctx.save();
    ctx.scale(scale, scale);
    const sources = visionSources(world,world.player.team);
    drawFog(ctx,sources); ctx.restore();
    const seen = u => visibleTo(world,world.player.team,u,sources);

    // Structures
    for (const s of world.structures) {
      if (!s.alive) continue;
      if (s.team !== world.player.team && s.structureKind === 'turret') {
        ctx.beginPath();
        ctx.arc(s.x * scale, s.y * scale, s.attackRange * scale, 0, 2 * Math.PI);
        ctx.strokeStyle = 'rgba(255, 145, 145, .5)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = s.team === TEAMS.BLUE ? '#49b6ff' : '#ff5768';
      const r = s.structureKind === 'nexus' ? 6 : 4;
      ctx.fillRect(s.x * scale - r / 2, s.y * scale - r / 2, r, r);
    }

    // Minions
    for (const m of world.minions) {
      if (!m.alive || !seen(m)) continue;
      ctx.fillStyle = m.team === TEAMS.BLUE ? '#80d0ff' : '#ff94a0';
      ctx.fillRect(m.x * scale - 1.5, m.y * scale - 1.5, 3, 3);
    }

    for (const unit of [...world.minions,...world.champions]) {
      if (!unit.alive || unit.effects?.some(e=>e.type==='invisible') ||
          !unit.effects?.some(e=>e.type==='revealed' && e.tag===world.player.team)) continue;
      ctx.beginPath();
      const size=unit.kind==='champion'?13:7;
      ctx.rect(unit.x*scale-size/2,unit.y*scale-size/2,size,size);
      ctx.strokeStyle='#e5bd7a'; ctx.lineWidth=1.5; ctx.stroke();
    }

    // Champions
    for (const c of world.champions) {
      if (!c.alive || !seen(c)) continue;
      ctx.fillStyle = c.isPlayer ? '#4cff9a' : c.team === TEAMS.BLUE ? '#3faeff' : '#ff475a';
      ctx.beginPath();
      ctx.arc(c.x * scale, c.y * scale, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Camera viewport box
    const topLeft = camera.screenToWorld(0, 0);
    const bottomRight = camera.screenToWorld(camera.width, camera.height);
    const vx = topLeft.x * scale;
    const vy = topLeft.y * scale;
    const vw = (bottomRight.x - topLeft.x) * scale;
    const vh = (bottomRight.y - topLeft.y) * scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(vx, vy, vw, vh);
  }
}
