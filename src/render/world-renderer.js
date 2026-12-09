/**
 * Canvas 2D world renderer: diagonal single lane, structures, units,
 * health/mana/status bars, ability indicators, and VFX.
 */

import { TEAMS } from '../data/constants.js';
import { LANE_HALF_WIDTH, MAP_CONFIG, WORLD_SIZE } from '../data/map-config.js';
import { MAP_VISUAL_ASSETS } from '../../assets/sprites/map-props.js';
import { STRUCTURE_ASSETS } from '../../assets/sprites/structures.js';
import { MINION_ASSETS } from '../../assets/sprites/minions.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { computeUnitStats } from '../engine/stats.js';
import { isImmobilized, isUntargetable } from '../engine/status-effects.js';
import { isStructureProtected } from '../engine/combat.js';
import { dist } from '../engine/math.js';

export class WorldRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  render(world, camera, uiState = {}) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.fillStyle = MAP_VISUAL_ASSETS.voidColor;
    ctx.fillRect(0, 0, w, h);

    // Apply camera transform
    ctx.translate(w * 0.5 - camera.x, h * 0.5 - camera.y);

    this.drawMapTerrain(ctx, camera);
    this.drawZones(ctx, world);
    this.drawTurretRanges(ctx, world);
    this.drawAbilityPreview(ctx, world, uiState);

    // Draw structures, minions, champions sorted by Y for crisp overlap
    const units = [
      ...world.structures.filter((s) => s.alive),
      ...world.minions.filter((m) => m.alive),
      ...world.champions.filter((c) => c.alive),
    ].sort((a, b) => a.y - b.y);

    for (const u of units) {
      if (u.id === world.selectedTargetId) {
        this.drawSelectionRing(ctx, u);
      }
      if (u.kind === 'structure') this.drawStructure(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinion(ctx, u);
      else if (u.kind === 'champion') this.drawChampion(ctx, world, u);
    }

    this.drawProjectiles(ctx, world);
    this.drawVfx(ctx, world);

    // Overhead unit bars rendered on top of sprites
    for (const u of units) {
      if (u.kind === 'structure') this.drawStructureBar(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinionBar(ctx, u);
      else if (u.kind === 'champion') this.drawChampionBar(ctx, world, u);
    }

    ctx.restore();
  }

  drawMapTerrain(ctx, camera) {
    // Subtle background grid inside visible bounds
    const step = 140;
    const startX = Math.max(0, Math.floor((camera.x - camera.width * 0.6) / step) * step);
    const endX = Math.min(WORLD_SIZE, camera.x + camera.width * 0.6);
    const startY = Math.max(0, Math.floor((camera.y - camera.height * 0.6) / step) * step);
    const endY = Math.min(WORLD_SIZE, camera.y + camera.height * 0.6);

    ctx.strokeStyle = MAP_VISUAL_ASSETS.voidGridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    const a = MAP_CONFIG.fountains.blue;
    const b = MAP_CONFIG.fountains.red;

    // Outer lane border
    ctx.lineCap = 'round';
    ctx.strokeStyle = MAP_VISUAL_ASSETS.laneBorderColor;
    ctx.lineWidth = LANE_HALF_WIDTH * 2 + 18;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Base Plazas (Blue bottom-left, Red top-right)
    for (const plaza of [
      { pos: MAP_CONFIG.laneStart, tint: MAP_VISUAL_ASSETS.blueBaseTint },
      { pos: MAP_CONFIG.laneEnd, tint: MAP_VISUAL_ASSETS.redBaseTint },
    ]) {
      ctx.fillStyle = MAP_VISUAL_ASSETS.laneBorderColor;
      ctx.beginPath();
      ctx.arc(plaza.pos.x, plaza.pos.y, 360, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = MAP_VISUAL_ASSETS.laneFloorColor;
      ctx.beginPath();
      ctx.arc(plaza.pos.x, plaza.pos.y, 350, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = plaza.tint;
      ctx.beginPath();
      ctx.arc(plaza.pos.x, plaza.pos.y, 350, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main diagonal lane floor
    ctx.strokeStyle = MAP_VISUAL_ASSETS.laneFloorColor;
    ctx.lineWidth = LANE_HALF_WIDTH * 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    // Lane center guide line
    ctx.save();
    ctx.setLineDash([28, 22]);
    ctx.strokeStyle = MAP_VISUAL_ASSETS.laneCenterLineColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(MAP_CONFIG.laneStart.x, MAP_CONFIG.laneStart.y);
    ctx.lineTo(MAP_CONFIG.laneEnd.x, MAP_CONFIG.laneEnd.y);
    ctx.stroke();
    ctx.restore();

    // Fountains
    this.drawFountain(ctx, MAP_CONFIG.fountains.blue, MAP_VISUAL_ASSETS.fountainBlueColor, '#5cc8ff');
    this.drawFountain(ctx, MAP_CONFIG.fountains.red, MAP_VISUAL_ASSETS.fountainRedColor, '#ff6e7d');
  }

  drawFountain(ctx, fountain, fill, stroke) {
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(fountain.x, fountain.y, fountain.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = stroke;
    ctx.font = 'bold 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FOUNTAIN', fountain.x, fountain.y + 4);
    ctx.restore();
  }

  drawZones(ctx, world) {
    for (const z of world.zones) {
      const progress = Math.min(1, z.elapsed / z.duration);
      ctx.save();

      if (z.kind === 'pillar_of_ice') {
        ctx.fillStyle = 'rgba(92, 218, 255, 0.16)';
        ctx.strokeStyle = 'rgba(130, 236, 255, 0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Ice pillar core
        ctx.fillStyle = '#a3f0ff';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const ang = (i * Math.PI) / 3;
          const px = z.x + Math.cos(ang) * z.coreRadius;
          const py = z.y + Math.sin(ang) * z.coreRadius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (z.kind === 'chemical_strand') {
        ctx.fillStyle = 'rgba(72, 224, 92, 0.22)';
        ctx.strokeStyle = 'rgba(142, 255, 130, 0.72)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(z.x, z.y, z.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Dissipation countdown ring
        ctx.strokeStyle = '#d4ff8a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(
          z.x,
          z.y,
          z.radius - 6,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * (1 - progress)
        );
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  drawTurretRanges(ctx, world) {
    const player = world.player;
    for (const s of world.structures) {
      if (!s.alive || s.structureKind !== 'turret') continue;
      if (s.team === TEAMS.BLUE) continue;
      const d = player && player.alive ? dist(player, s) : Infinity;
      if (d > s.attackRange + 260) continue;

      const targetingPlayer = player && s.attackTargetId === player.id;
      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = targetingPlayer
        ? 'rgba(255, 72, 88, 0.72)'
        : 'rgba(255, 150, 150, 0.28)';
      ctx.lineWidth = targetingPlayer ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.attackRange, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  drawAbilityPreview(ctx, world, uiState) {
    const player = world.player;
    if (!player || !player.alive) return;
    const slot = uiState.pendingCastSlot || uiState.hoveredAbilitySlot;
    if (!slot || slot === 'P') return;
    const ab = player.def.abilities[slot];
    if (!ab) return;

    ctx.save();
    const range = ab.range || ab.radius || 0;
    if (range > 0) {
      ctx.strokeStyle = 'rgba(130, 215, 255, 0.35)';
      ctx.fillStyle = 'rgba(130, 215, 255, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(player.x, player.y, range, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (uiState.pendingCastSlot && uiState.mouseWorld) {
      const mw = uiState.mouseWorld;
      if (ab.radius && (ab.targetType === 'point')) {
        ctx.strokeStyle = 'rgba(130, 235, 255, 0.75)';
        ctx.fillStyle = 'rgba(130, 235, 255, 0.16)';
        ctx.beginPath();
        ctx.arc(mw.x, mw.y, ab.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawSelectionRing(ctx, unit) {
    ctx.save();
    ctx.strokeStyle = '#ffd966';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(unit.x, unit.y, unit.radius + 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawStructure(ctx, world, s) {
    const palette = STRUCTURE_ASSETS[s.team];
    const protectedFlag = isStructureProtected(world, s);
    ctx.save();

    if (s.structureKind === 'nexus') {
      ctx.fillStyle = palette.nexusBody;
      ctx.strokeStyle = palette.turretTrim;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 8; i += 1) {
        const ang = (i * Math.PI) / 4;
        const px = s.x + Math.cos(ang) * s.radius;
        const py = s.y + Math.sin(ang) * s.radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.nexusCrystal;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = palette.turretBody;
      ctx.strokeStyle = palette.turretTrim;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = palette.turretCore;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    if (protectedFlag) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMinion(ctx, m) {
    const palette = MINION_ASSETS[m.team];
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.facing);

    if (m.minionType === 'melee') {
      ctx.fillStyle = palette.meleeFill;
      ctx.strokeStyle = palette.meleeStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(m.radius, 0);
      ctx.lineTo(-m.radius * 0.75, m.radius * 0.85);
      ctx.lineTo(-m.radius * 0.75, -m.radius * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = palette.casterFill;
      ctx.strokeStyle = palette.casterStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  drawChampion(ctx, world, c) {
    const asset = getChampionAsset(c.championId);
    const stasis = isUntargetable(c);
    const rooted = isImmobilized(c) && !stasis;

    ctx.save();

    // Base team ring
    ctx.strokeStyle = c.team === TEAMS.BLUE ? '#4db8ff' : '#ff596a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius + 4, 0, Math.PI * 2);
    ctx.stroke();

    // Body circle
    ctx.fillStyle = stasis ? '#b5ecff' : asset.bodyColor;
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
    ctx.fill();

    // Inner emblem & facing pointer
    ctx.fillStyle = asset.coreColor;
    ctx.beginPath();
    ctx.arc(
      c.x + Math.cos(c.facing) * (c.radius * 0.52),
      c.y + Math.sin(c.facing) * (c.radius * 0.52),
      6.5,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Status overlays
    if (stasis) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius + 9, 0, Math.PI * 2);
      ctx.stroke();
    } else if (rooted) {
      ctx.strokeStyle = '#ffd266';
      ctx.setLineDash([5, 4]);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.radius + 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  drawMinionBar(ctx, m) {
    const w = 36;
    const h = 5;
    const x = m.x - w / 2;
    const y = m.y - m.radius - 13;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = m.team === TEAMS.BLUE ? '#39a3ff' : '#f24b5c';
    ctx.fillRect(x, y, w * Math.max(0, m.hp / m.maxHp), h);
  }

  drawStructureBar(ctx, world, s) {
    const w = s.structureKind === 'nexus' ? 110 : 78;
    const h = 9;
    const x = s.x - w / 2;
    const y = s.y - s.radius - 20;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.9)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = s.team === TEAMS.BLUE ? '#3aa8ff' : '#ff4d5e';
    ctx.fillRect(x, y, w * Math.max(0, s.hp / s.maxHp), h);

    if (isStructureProtected(world, s)) {
      ctx.fillStyle = '#dbe7f3';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('INVULNERABLE', s.x, y - 5);
    }
  }

  drawChampionBar(ctx, world, c) {
    const stats = computeUnitStats(c);
    const w = 84;
    const x = c.x - w / 2;
    const y = c.y - c.radius - 30;

    // Name & Level
    ctx.fillStyle = '#e8f1fa';
    ctx.font = 'bold 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`Lv.${c.level} ${c.name}`, c.x, y - 5);

    // Frame
    ctx.fillStyle = 'rgba(7, 11, 18, 0.92)';
    ctx.fillRect(x - 1, y - 1, w + 2, 16);

    // HP bar
    const hpRatio = Math.max(0, Math.min(1, c.hp / stats.maxHp));
    ctx.fillStyle = c.team === TEAMS.BLUE ? '#38d178' : '#f24b5c';
    ctx.fillRect(x, y, w * hpRatio, 9);

    // Slayther R Execute Threshold Marker on enemy champion
    if (
      world.player &&
      world.player.championId === 'slayther' &&
      world.player.ranks.R > 0 &&
      c.team !== world.player.team
    ) {
      const pStats = computeUnitStats(world.player);
      const abR = world.player.def.abilities.R;
      const threshold = abR.baseThreshold[world.player.ranks.R - 1] + abR.adRatio * pStats.attackDamage;
      const tickRatio = Math.min(1, threshold / stats.maxHp);
      const tx = x + w * tickRatio;
      ctx.fillStyle = c.hp < threshold ? '#ff2942' : '#ffe380';
      ctx.fillRect(tx - 1, y - 1, 2.5, 11);
    }

    // Mana bar
    const manaRatio = stats.maxMana > 0 ? Math.max(0, Math.min(1, c.mana / stats.maxMana)) : 0;
    ctx.fillStyle = '#3399ff';
    ctx.fillRect(x, y + 10, w * manaRatio, 4);

    // Status Badges (Frostbite / Toxin)
    this.drawStatusBadges(ctx, c, x, y + 17);
  }

  drawStatusBadges(ctx, unit, x, y) {
    const frost = unit.effects.find((e) => e.type === 'frostbite');
    const toxin = unit.effects.find((e) => e.type === 'toxin');

    let offsetX = x;
    if (frost) {
      ctx.fillStyle = frost.isUnstable ? '#d9faff' : '#53c8ff';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(frost.isUnstable ? '❄ UNSTABLE' : '❄ Frostbite', offsetX, y + 8);
      offsetX += 64;
    }
    if (toxin) {
      ctx.fillStyle = '#85ff7a';
      ctx.font = 'bold 10px Inter, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`☠x${toxin.stacks}`, offsetX, y + 8);
    }
  }

  drawProjectiles(ctx, world) {
    for (const p of world.projectiles) {
      ctx.save();
      ctx.fillStyle = p.color || '#ffffff';
      ctx.shadowColor = p.color || '#ffffff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  drawVfx(ctx, world) {
    for (const v of world.vfx) {
      const t = Math.min(1, v.elapsed / v.duration);
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;

      if (v.type === 'moveClick') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius * (0.4 + t * 0.9), 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.type === 'ring') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius * (0.65 + t * 0.35), 0, Math.PI * 2);
        if (v.fillAlpha) {
          ctx.fillStyle = v.color;
          ctx.globalAlpha = alpha * v.fillAlpha;
          ctx.fill();
          ctx.globalAlpha = alpha;
        }
        ctx.stroke();
      } else if (v.type === 'burst') {
        ctx.fillStyle = v.color;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius * (0.35 + t * 0.65), 0, Math.PI * 2);
        ctx.fill();
      } else if (v.type === 'slash') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius, v.angle - 0.8, v.angle + 0.8);
        ctx.stroke();
      } else if (v.type === 'spikeLine') {
        const tipX = v.x1 + (v.x2 - v.x1) * v.tipStartRatio;
        const tipY = v.y1 + (v.y2 - v.y1) * v.tipStartRatio;
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(108, 227, 255, 0.45)';
        ctx.lineWidth = v.width;
        ctx.beginPath();
        ctx.moveTo(v.x1, v.y1);
        ctx.lineTo(v.x2, v.y2);
        ctx.stroke();

        // Highlighted end-of-path root zone
        ctx.strokeStyle = '#d6f9ff';
        ctx.lineWidth = v.width * 0.85;
        ctx.beginPath();
        ctx.moveTo(tipX, tipY);
        ctx.lineTo(v.x2, v.y2);
        ctx.stroke();
      } else if (v.type === 'lineBeam') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = v.width;
        ctx.beginPath();
        ctx.moveTo(v.x1, v.y1);
        ctx.lineTo(v.x2, v.y2);
        ctx.stroke();
      } else if (v.type === 'floatingText') {
        ctx.fillStyle = v.color;
        ctx.font = 'bold 14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v.text, v.x, v.y - t * 24);
      }

      ctx.restore();
    }
  }
}
