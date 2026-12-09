/**
 * Canvas 2D world renderer: diagonal single lane, structures, units,
 * health/mana/status bars, ability indicators, and VFX.
 */

import { TEAMS } from '../data/constants.js';
import { MAP_CONFIG, WORLD_SIZE } from '../data/map-config.js';
import { MAP_VISUAL_ASSETS } from '../../assets/sprites/map-props.js';
import { getChampionAsset } from '../../assets/sprites/champions.js';
import { computeUnitStats } from '../engine/stats.js';
import { isImmobilized, isUntargetable } from '../engine/status-effects.js';
import { isStructureProtected } from '../engine/combat.js';
import { dist } from '../engine/math.js';
import { TERRAIN, UNIT_SHEET, drawSheetCell } from '../../assets/sprites/visual-assets.js';
import { AnnalitaSprite } from './annalita-sprite.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

export class WorldRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.annalitaSprite = new AnnalitaSprite();
  }

  render(world, camera, uiState = {}) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.fillStyle = MAP_VISUAL_ASSETS.voidColor;
    ctx.fillRect(0, 0, w, h);

    // Apply camera transform
    ctx.translate(w * 0.5 - camera.x, h * 0.5 - camera.y * GROUND_Y_SCALE);
    ctx.scale(1, GROUND_Y_SCALE);

    this.drawMapTerrain(ctx, camera, world);
    this.drawZones(ctx, world);
    this.drawTurretRanges(ctx, world);
    this.drawAbilityPreview(ctx, world, uiState);

    // Draw structures, minions, champions sorted by Y for crisp overlap
    const units = [
      ...world.structures,
      ...world.minions.filter((m) => m.alive),
      ...world.champions.filter((c) => c.alive ||
        (c.championId === 'annalita' && world.elapsedTime - c.visualEvent?.time < 2.4)),
    ].sort((a, b) => a.y - b.y);

    for (const u of units) {
      if (u.id === world.selectedTargetId) {
        this.drawSelectionRing(ctx, u);
      }
      ctx.save();
      keepArtworkUpright(ctx, u.x, u.y);
      if (u.kind === 'structure') this.drawStructure(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinion(ctx, world, u);
      else if (u.kind === 'champion') this.drawChampion(ctx, world, u);
      ctx.restore();
    }

    this.drawProjectiles(ctx, world);
    this.drawVfx(ctx, world);

    // Overhead unit bars rendered on top of sprites
    for (const u of units) {
      if (!u.alive) continue;
      ctx.save();
      keepArtworkUpright(ctx, u.x, u.y);
      if (u.kind === 'structure') this.drawStructureBar(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinionBar(ctx, u);
      else if (u.kind === 'champion') this.drawChampionBar(ctx, world, u);
      ctx.restore();
    }

    ctx.restore();
  }

  drawMapTerrain(ctx, camera, world) {
    ctx.drawImage(TERRAIN.image, 0, 0, WORLD_SIZE, WORLD_SIZE);

    // Healing ground remains readable while preserving the plaza's stonework.
    for (const team of ['blue', 'red']) {
      const fountain = MAP_CONFIG.fountains[team];
      const rgb = team === 'blue' ? '75,185,255' : '255,85,105';
      const glow = ctx.createRadialGradient(fountain.x, fountain.y, 10, fountain.x, fountain.y, fountain.radius);
      glow.addColorStop(0, `rgba(${rgb},0.14)`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(fountain.x, fountain.y, fountain.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Slow drifting motes, fixed in world space so camera motion stays natural.
    ctx.fillStyle = '#dbf4d0';
    for (let i = 0; i < 48; i++) {
      const x = (i * 487.3 + Math.sin(world.elapsedTime * 0.2 + i) * 24) % WORLD_SIZE;
      const y = (i * 653.7 - world.elapsedTime * 3 % WORLD_SIZE + WORLD_SIZE) % WORLD_SIZE;
      ctx.globalAlpha = 0.15 + (Math.sin(world.elapsedTime + i) + 1) * 0.12;
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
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

        // Three faceted spires rise from the spell's ground footprint.
        ctx.save();
        keepArtworkUpright(ctx, z.x, z.y);
        for (let i = -1; i <= 1; i++) {
          const x = z.x + i * 22;
          const height = (i === 0 ? 112 : 72) * Math.min(1, z.elapsed * 5);
          const gradient = ctx.createLinearGradient(x - 17, z.y, x + 18, z.y - height);
          gradient.addColorStop(0, '#297baf');
          gradient.addColorStop(0.5, '#71d3ef');
          gradient.addColorStop(1, '#e1fbff');
          ctx.fillStyle = gradient;
          ctx.strokeStyle = '#b9f4ff';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(x - 19, z.y);
          ctx.lineTo(x - 13, z.y - height * 0.65);
          ctx.lineTo(x + 2, z.y - height);
          ctx.lineTo(x + 19, z.y - height * 0.25);
          ctx.lineTo(x + 13, z.y + 7);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(x + 2, z.y - height);
          ctx.lineTo(x, z.y + 4);
          ctx.stroke();
        }
        ctx.restore();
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

  drawStructure(ctx, world, structure) {
    const nexus = structure.structureKind === 'nexus';
    const width = nexus ? 185 : 150;
    const height = nexus ? 185 : 208;
    const color = structure.team === TEAMS.BLUE ? '#62d5ff' : '#ff687b';
    ctx.save();
    ctx.translate(structure.x, structure.y);
    this.drawShadow(ctx, width * 0.38);
    if (!structure.alive) {
      ctx.globalAlpha = 0.45;
      ctx.filter = 'grayscale(1) brightness(0.55)';
      ctx.scale(1, 0.28);
    }
    drawSheetCell(ctx, UNIT_SHEET.image, nexus ? 1 : 0,
      structure.team === TEAMS.BLUE ? 0 : 1, 4, 2, width, height);
    ctx.filter = 'none';
    if (structure.alive) {
      const glow = ctx.createRadialGradient(0, -height * 0.65, 0, 0, -height * 0.65, 35);
      glow.addColorStop(0, color + '65');
      glow.addColorStop(1, color + '00');
      ctx.fillStyle = glow;
      ctx.globalAlpha = 0.7 + Math.sin(world.elapsedTime * 2) * 0.2;
      ctx.fillRect(-35, -height * 0.65 - 35, 70, 70);
      if (isStructureProtected(world, structure)) {
        ctx.strokeStyle = color + '70';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, -height * 0.34, width * 0.42, height * 0.48, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawShadow(ctx, radius) {
    const shadow = ctx.createRadialGradient(0, 0, 1, 0, 0, radius);
    shadow.addColorStop(0, 'rgba(0,0,0,0.48)');
    shadow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1, GROUND_Y_SCALE);
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawMinion(ctx, world, minion) {
    const event = minion.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const attacking = event?.type === 'attack' && age < event.duration;
    const cadence = world.elapsedTime * 11 + Number(minion.id.split('_').at(-1));
    const bob = attacking ? Math.sin(age / event.duration * Math.PI) * 5 : Math.sin(cadence) * 1.4;
    ctx.save();
    ctx.translate(minion.x, minion.y);
    this.drawShadow(ctx, 22);
    ctx.scale(Math.cos(minion.facing) < 0 ? -1 : 1, 1);
    ctx.translate(attacking ? Math.sin(age / event.duration * Math.PI) * 5 : 0, -bob);
    ctx.rotate(Math.sin(cadence) * 0.025);
    drawSheetCell(ctx, UNIT_SHEET.image, minion.minionType === 'melee' ? 2 : 3,
      minion.team === TEAMS.BLUE ? 0 : 1, 4, 2, 52, 61);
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
    ctx.ellipse(c.x, c.y, c.radius + 4, (c.radius + 4) * GROUND_Y_SCALE, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (c.championId === 'annalita') {
      ctx.save();
      ctx.translate(c.x, c.y);
      this.drawShadow(ctx, 33);
      ctx.restore();
      this.annalitaSprite.draw(ctx, world, c);
      if (stasis) {
        ctx.strokeStyle = '#b8f3ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y - 43, 37, 57, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (rooted) {
        ctx.strokeStyle = '#ffd266';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.radius + 8, 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }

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
    const y = m.y - 61;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = m.team === TEAMS.BLUE ? '#39a3ff' : '#f24b5c';
    ctx.fillRect(x, y, w * Math.max(0, m.hp / m.maxHp), h);
  }

  drawStructureBar(ctx, world, s) {
    const w = s.structureKind === 'nexus' ? 110 : 78;
    const h = 9;
    const x = s.x - w / 2;
    const y = s.y - (s.structureKind === 'nexus' ? 177 : 200);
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
    const y = c.championId === 'annalita' ? c.y - 111 : c.y - c.radius - 30;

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
        for (let i = 0; i <= 10; i++) {
          const ratio = i / 10;
          const x = v.x1 + (v.x2 - v.x1) * ratio;
          const y = v.y1 + (v.y2 - v.y1) * ratio;
          const height = (22 + ratio * 32) * Math.sin(Math.PI * Math.min(0.95, t + 0.15));
          ctx.fillStyle = i > 7 ? '#dcfaff' : '#71cde9';
          ctx.strokeStyle = '#efffff';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x - 10, y);
          ctx.lineTo(x + 2, y - height);
          ctx.lineTo(x + 11, y + 3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (v.type === 'lineBeam') {
        ctx.strokeStyle = v.color;
        ctx.lineWidth = v.width;
        ctx.beginPath();
        ctx.moveTo(v.x1, v.y1);
        ctx.lineTo(v.x2, v.y2);
        ctx.stroke();
      } else if (v.type === 'floatingText') {
        keepArtworkUpright(ctx, v.x, v.y);
        ctx.fillStyle = v.color;
        ctx.font = 'bold 14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v.text, v.x, v.y - t * 24);
      }

      ctx.restore();
    }
  }
}
