import { drawHellishField, drawGaze, drawGoldClaw, drawLuciusEvent, drawHex } from './lucius-effects.js';
import { drawBlaze, drawInfernoEvent, drawInfernoGround } from './inferno.js';
import { drawFog } from './fog.js';
import { visibleTo, visionSources } from '../engine/vision.js';
import {drawVoidGround,drawVoidGroundEvent,drawVoidBody,drawIncubation,drawVoidBurst} from './void-effects.js';
import {drawLockOn,drawTempoBuff,drawTempoPlate,drawSurveyMarker,drawFrontierEvent,drawSeekingTrail} from './frontier-effects.js';
import { drawFrenzyPetals, drawFlourishEmblem, drawCrescendoSlow, drawBallroom, drawFencingEvent, drawFencingStance } from './fencing-effects.js';
import { drawSweepGround, drawSolarSeal, drawRadiantStatus, drawRadiantEvent, drawRadiantMark } from './radiant-effects.js';
import { drawCleanseGround, drawWardStream, drawAmulet, drawBlightMark, drawRitualStatus, drawExorcism } from './exorcist-effects.js';
import { drawSpearhook, drawTempleGround, drawTempleImpact, drawTempleArmor } from './temple-effects.js';
import { drawKamaPull, drawShadowProjectile, drawShadowStatus, drawShadowSlash, drawPhantom } from './shadow-effects.js';
import { drawRecallAura, drawRecallCircle, drawRecallTransit } from './recall-effects.js';
import { drawChemicalPierce, drawToxinOrbit } from './chemical-effects.js';
/**
 * Canvas 2D world renderer: diagonal single lane, structures, units,
 * health/mana/status bars, ability indicators, and VFX.
 */

import { NEXUS_ANCHOR_Y, NEXUS_DRAW_SIZE, getChampionDrawHeight, TURRET_DRAW_HEIGHT, MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { TEAMS, MINION_SIZE_RANGE_SCALE } from '../data/constants.js';
import { MAP_CONFIG, WORLD_SIZE } from '../data/map-config.js';
import { MAP_VISUAL_ASSETS } from '../../assets/sprites/map-props.js';
import { computeUnitStats } from '../engine/stats.js';
import { isImmobilized, isUntargetable } from '../engine/status-effects.js';
import { isStructureProtected } from '../engine/combat.js';
import { UNIT_SHEET, drawSheetCell } from '../../assets/sprites/visual-assets.js';
import { drawCombatProjectile, drawImpact, drawAbilityEffect, drawChampionBuffs, drawWindup, drawMeleeSwing, drawMuzzleFlash } from './combat-effects.js';
import { MinionSprite } from './minion-sprite.js';
import { drawVfxTexture, clipEffectDisk, clipEffectStrip } from './fx-textures.js';
import { drawChemicalPool } from './chemical-pool.js';
import { ChampionSprite } from './champion-sprite.js';
import { drawTurretSprite, drawTurretDestruction } from './structure-sprite.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';
import { drawTerrainArt, drawFountainSteps } from './terrain-art.js';

import { drawRime, drawSolidPillar } from './frost-magic.js';

export class WorldRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.championSprite = new ChampionSprite();
    this.minionSprite = new MinionSprite();
  }

  render(world, camera, uiState = {}) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();
    ctx.fillStyle = MAP_VISUAL_ASSETS.voidColor;
    ctx.fillRect(0, 0, w, h);

    // Apply camera transform
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(camera.zoom, camera.zoom * GROUND_Y_SCALE);
    ctx.translate(-camera.x, -camera.y);

    this.drawMapTerrain(ctx, camera, world);
    const actual = world;
    const team = world.player.team;
    const sources = visionSources(world,team);
    drawFog(ctx,sources);
    const seen = unit => visibleTo(actual,team,unit,sources);
    world = Object.create(actual);
    for (const key of ['champions','minions','structures','voidStones','zones','vfx','projectiles']) {
      world[key] = actual[key].filter(unit => seen(unit) ||
        (key === 'vfx' && seen({x:unit.x1 ?? unit.startX,y:unit.y1 ?? unit.startY})));
    }
    world.findUnitById = id => actual.findUnitById(id);
    this.drawZones(ctx, world);
    const flourishMarks=new Map();
    for (const c of world.champions) {
      const mark=c.alive && c.effects.find(e=>e.type==='flourish');
      if (mark?.targetId != null) {
        const other = flourishMarks.get(mark.targetId);
        if (!other || mark.stacks > other.stacks ||
            (mark.stacks === other.stacks && mark.fullSince > other.fullSince)) {
          flourishMarks.set(mark.targetId, mark);
        }
      }
    }
    for (const event of world.vfx) {
      if (event.type === 'ballroom' || event.type === 'duetCrossing') drawBallroom(ctx,event);
    }
    for (const c of world.champions) {
      if(c.ascension) drawHellishField(ctx,c,world.elapsedTime);
      if(c.pendingAction?.slot==='W' && c.championId==='lucius') drawHex(ctx,world,c);
      drawVoidGround(ctx,world,c);
      if (c.alive && c.championId==='verosa' && c.pendingAction?.slot==='R')
        drawSolarSeal(ctx,c,world.elapsedTime);
    }
    for (const effect of world.vfx) {
      if(effect.type==='lucius' && effect.style==='gaze') drawGaze(ctx,effect);
      if(effect.type==='void' && (effect.style==='cone' || effect.style==='shift'))drawVoidGroundEvent(ctx,effect,effect.elapsed/effect.duration);
      if (effect.type==='radiant' && effect.style==='E') drawSweepGround(ctx,effect);
      if (effect.type==='exorcism' && effect.slot==='R') drawCleanseGround(ctx,effect);
      if (effect.type === 'templeImpact') drawTempleGround(ctx,effect);
    }
    this.drawTurretRanges(ctx, world);
    this.drawAbilityPreview(ctx, world, uiState);
    for (const champ of world.champions) {
      if (champ.alive && champ.recallEnd != null) drawRecallCircle(ctx, champ, world.elapsedTime);
    }

    // Draw structures, minions, champions sorted by Y for crisp overlap
    const units = [
      ...world.structures,...world.voidStones,
      ...world.zones.filter(z => z.kind === 'pillar_of_ice'),
      ...world.minions.filter((m) => m.alive || world.elapsedTime - m.visualEvent?.time < m.visualEvent?.duration),
      ...world.champions.filter((c) => (!c.possession || world.elapsedTime-c.possession.start<.2) && (c.alive ||
        (world.elapsedTime - c.visualEvent?.time < 2.4))),
    ].sort((a, b) => a.y - b.y);

    for (const c of world.champions) if (c.alive && c.phantom) drawPhantom(ctx,c,world.elapsedTime);
    for (const u of units) {
      if (u.id === world.selectedTargetId) {
        this.drawSelectionRing(ctx, u);
      }
      ctx.save();
      keepArtworkUpright(ctx, u.x, u.y);
      const air=u.effects?.find(e=>e.type==='airborne');
      if (air) ctx.translate(0,-48*Math.sin(Math.PI*air.remaining/air.duration));
      if (u.templeLeap) ctx.translate(0,-70*Math.sin(Math.PI*(world.elapsedTime-u.templeLeap.start)/u.templeLeap.duration));
      if(u.kind==='voidStone'){
        drawIncubation(ctx,u,world.elapsedTime);
      }else if (u.kind === 'pillar_of_ice') drawSolidPillar(ctx, u);
      else if (u.kind === 'structure') this.drawStructure(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinion(ctx, world, u);
      else if (u.kind === 'champion') this.drawChampion(ctx, world, u);
      if (u.alive && u.effects?.some(e=>e.type==='taunt' || (e.type==='stun' && world.findUnitById(e.sourceId)?.championId==='verosa')))
        drawRadiantMark(ctx,u,u.kind==='champion' ? getChampionDrawHeight(u.championId) : 52);
      const slowed = u.alive && u.effects?.find(e => e.type === 'slow' && e.crescendo);
      if (slowed) drawCrescendoSlow(ctx,u,slowed,world.elapsedTime);
      if (u.alive) drawBlaze(ctx,u,this.championSprite.states.get(u),world.elapsedTime);
      drawSurveyMarker(ctx,u,world);
      drawShadowStatus(ctx,world,u,u.kind === 'champion' ? getChampionDrawHeight(u.championId) : 55);
      ctx.restore();
    }

    this.drawProjectiles(ctx, world);
    this.drawVfx(ctx, world);

    // Overhead unit bars rendered on top of sprites
    for (const u of units) {
      if (!u.alive || u.possession) continue;
      ctx.save();
      keepArtworkUpright(ctx, u.x, u.y);
      if(u.kind==='voidStone'){
        ctx.fillStyle='#22172c';ctx.fillRect(u.x-20,u.y-55,40,4);
        ctx.fillStyle='#bb8ce9';ctx.fillRect(u.x-20,u.y-55,40*u.hp/u.maxHp,4);
      }else if (u.kind === 'structure') this.drawStructureBar(ctx, world, u);
      else if (u.kind === 'minion') this.drawMinionBar(ctx, u);
      else if (u.kind === 'champion') this.drawChampionBar(ctx, world, u);
      ctx.restore();
    }

    drawLockOn(ctx,world,this.championSprite.states,actual.champions);
    // Paint above every unit plate so a nearby unit cannot obscure the blades.
    for (const unit of units) {
      const mark = flourishMarks.get(unit.id);
      if (!unit.alive || !mark) continue;
      ctx.save();
      keepArtworkUpright(ctx, unit.x, unit.y);
      this.drawFlourishMark(ctx, unit, mark, world.elapsedTime);
      ctx.restore();
    }
    ctx.restore();
  }

  drawFlourishMark(ctx, unit, mark, time) {
    let right = 18, rise = MINION_DRAW_HEIGHT;
    if (unit.kind === 'champion') {
      right = 42;
      rise = getChampionDrawHeight(unit.championId) + 12;
    } else if (unit.kind === 'structure') {
      const nexus = unit.structureKind === 'nexus';
      right = nexus ? 55 : 39;
      rise = nexus ? NEXUS_DRAW_SIZE * NEXUS_ANCHOR_Y + 8 : TURRET_DRAW_HEIGHT + 12;
    }
    const zoom = ctx.getTransform().a;
    ctx.translate(unit.x + right + 20 / zoom, unit.y - rise + 3);
    ctx.scale(1 / zoom, 1 / zoom);
    drawFlourishEmblem(ctx,mark.stacks,Math.max(0,time-(mark.fullSince ?? time)));

  }

  drawMapTerrain(ctx, camera, world) {
    const halfWidth = this.canvas.width / (2 * camera.zoom);
    const halfHeight = this.canvas.height / (2 * camera.zoom * GROUND_Y_SCALE);
    drawTerrainArt(ctx, camera.x - halfWidth, camera.y - halfHeight,
      camera.x + halfWidth, camera.y + halfHeight);

    // Healing ground remains readable while preserving the plaza's stonework.
    for (const team of ['blue', 'red']) {
      const fountain = MAP_CONFIG.fountains[team];
      drawFountainSteps(ctx, fountain, team === TEAMS.BLUE);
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
    drawInfernoGround(ctx,world);
    for (const z of world.zones) {
      ctx.save();

      if (z.kind === 'pillar_of_ice') {
        clipEffectDisk(ctx, z.x, z.y, z.radius);
        drawRime(ctx, z);
      } else if (z.kind === 'chemical_strand') {
        drawChemicalPool(ctx, z);
      }

      ctx.restore();
    }
  }

  drawTurretRanges(ctx, world) {
    const player = world.player;
    for (const s of world.structures) {
      if (!s.alive || s.structureKind !== 'turret') continue;
      if (s.team === player.team) continue;
      const targetingPlayer = player && s.attackTargetId === player.id;
      ctx.save();
      ctx.setLineDash([14, 8]);
      ctx.lineCap = 'round';
      ctx.strokeStyle = targetingPlayer
        ? 'rgba(255, 72, 88, 0.72)'
        : 'rgba(255, 135, 130, 0.76)';
      ctx.lineWidth = (targetingPlayer ? 2.4 : 1.5) / ctx.getTransform().a;
      ctx.shadowColor = '#420d17';
      ctx.shadowBlur = 3;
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
      if (player.championId==='lucius' && (slot==='E'||slot==='Q')) {
        ctx.translate(player.x,player.y);
        ctx.rotate(Math.atan2(mw.y-player.y,mw.x-player.x));
        ctx.strokeStyle='rgba(155,230,255,.85)';
        ctx.beginPath();
        if(slot==='Q'){
          ctx.moveTo(0,0);
          ctx.arc(0,0,range,-ab.halfAngle,ab.halfAngle);
          ctx.closePath();
        } else ctx.rect(0,-ab.projectileRadius,range,2*ab.projectileRadius);
        ctx.fill();
        ctx.stroke();
      }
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
    const width = nexus ? NEXUS_DRAW_SIZE : 150;
    const height = nexus ? NEXUS_DRAW_SIZE : TURRET_DRAW_HEIGHT;
    const color = structure.team === TEAMS.BLUE ? '#62d5ff' : '#ff687b';
    ctx.save();
    ctx.translate(structure.x, structure.y);
    this.drawShadow(ctx, width * 0.38);
    if (!nexus && !structure.alive) {
      drawTurretDestruction(ctx, structure.team, world.elapsedTime - (structure.visualEvent?.time ?? -Infinity));
      ctx.restore();
      return;
    }
    if (!structure.alive) {
      ctx.globalAlpha = 0.45;
      ctx.filter = 'grayscale(1) brightness(0.55)';
      ctx.scale(1, 0.28);
    }
    if (nexus) drawSheetCell(ctx, UNIT_SHEET.image, 1, structure.team === TEAMS.BLUE ? 0 : 1, 4, 2, width, height, NEXUS_ANCHOR_Y);
    else drawTurretSprite(ctx, UNIT_SHEET.image, structure.team);
    ctx.filter = 'none';
    if (structure.alive) {
      if (nexus) ctx.translate(0, height * (0.92 - NEXUS_ANCHOR_Y));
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
    ctx.save();
    ctx.translate(minion.x, minion.y);
    this.drawShadow(ctx, 22 * MINION_SIZE_RANGE_SCALE);
    ctx.restore();
    const toxin = minion.alive && minion.effects?.find(effect => effect.type === 'toxin');
    const height = MINION_DRAW_HEIGHT;
    if (toxin) drawToxinOrbit(ctx, minion, toxin, height, world.elapsedTime, false);
    this.minionSprite.draw(ctx, world, minion);
    if (toxin) drawToxinOrbit(ctx, minion, toxin, height, world.elapsedTime, true);
  }

  drawChampion(ctx, world, c) {
    const rooted = isImmobilized(c) && !isUntargetable(c);

    ctx.save();

    if (c.alive && c.recallEnd != null) drawRecallAura(ctx, c, world.elapsedTime, getChampionDrawHeight(c.championId));

    // Base team ring
    ctx.strokeStyle = c.team === TEAMS.BLUE ? '#4db8ff' : '#ff596a';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.radius + 4, (c.radius + 4) * GROUND_Y_SCALE, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(c.x, c.y);
    this.drawShadow(ctx, 33);
    ctx.restore();
    const toxin = c.alive && c.effects?.find(effect => effect.type === 'toxin');
    const height = getChampionDrawHeight(c.championId);
    if (toxin) drawToxinOrbit(ctx, c, toxin, height, world.elapsedTime, false);
    ctx.save();
    if (c.championId==='verosa' && c.pendingAction?.slot==='R') {
      const progress=1-Math.max(0,c.pendingAction.releaseAt-world.elapsedTime)/c.def.abilities.R.castTime;
      ctx.translate(c.x,c.y); ctx.scale(1,1-.08*Math.sin(Math.PI*progress)); ctx.translate(-c.x,-c.y);
      ctx.filter='brightness('+(1+.42*progress)+')';
    }
    if(c.championId==='lesley') drawTempoBuff(ctx,c,world.elapsedTime);
    this.championSprite.draw(ctx, world, c);
    ctx.restore();
    if (c.alive && c.championId==='verosa') drawRadiantStatus(ctx,c,world.elapsedTime,this.championSprite.states.get(c)?.direction ?? 1);
    drawVoidBody(ctx,c,world,this.championSprite.states.get(c));
    drawRitualStatus(ctx,c,height,world.elapsedTime);
    if(c.championId==='antares') drawTempleArmor(ctx,world,c,this.championSprite);
    if (toxin) drawToxinOrbit(ctx, c, toxin, height, world.elapsedTime, true);
    drawChampionBuffs(ctx, world, c);
    if (c.championId === 'ciara') drawFencingStance(ctx, world, c, this.championSprite.states.get(c));
    else if (c.championId!=='lucius' && c.championId!=='freya' && c.championId!=='barnard' && !(c.championId==='lesley' && c.pendingAction?.slot==='E')) drawWindup(ctx, world, c);
    if (rooted) {
      ctx.strokeStyle = '#ffd266';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.radius + 8, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawMinionBar(ctx, m) {
    const w = 36;
    const h = 5;
    const transform = ctx.getTransform();
    const sx = transform.a, sy = transform.d;
    const x = (Math.round((m.x - w / 2) * sx + transform.e) - transform.e) / sx;
    const y = (Math.round((m.y - MINION_DRAW_HEIGHT) * sy + transform.f) - transform.f) / sy;
    const screenWidth = Math.round(w * sx), height = Math.round(h * sy) / sy;
    ctx.fillStyle = 'rgba(8, 12, 20, 0.85)';
    ctx.fillRect(x - 1 / sx, y - 1 / sy, (screenWidth + 2) / sx, height + 2 / sy);
    ctx.fillStyle = m.team === TEAMS.BLUE ? '#39a3ff' : '#f24b5c';
    ctx.fillRect(x, y, Math.round(screenWidth * Math.max(0, Math.min(1, m.hp / m.maxHp))) / sx, height);
  }

  drawStructureBar(ctx, world, s) {
    const w = s.structureKind === 'nexus' ? 110 : 78;
    const h = 9;
    const x = s.x - w / 2;
    const y = s.y - (s.structureKind === 'nexus' ? NEXUS_DRAW_SIZE * NEXUS_ANCHOR_Y + 8 : TURRET_DRAW_HEIGHT + 12);
    ctx.fillStyle = 'rgba(8, 12, 20, 0.9)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
    ctx.fillStyle = s.team === TEAMS.BLUE ? '#3aa8ff' : '#ff4d5e';
    ctx.fillRect(x, y, w * Math.max(0, s.hp / s.maxHp), h);

    if (isStructureProtected(world, s)) {
      ctx.fillStyle = '#dbe7f3';
      ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('INVULNERABLE', s.x, y - 5);
    }
  }

  drawChampionBar(ctx, world, c) {
    const stats = computeUnitStats(c);
    const w = 84;
    const x = c.x - w / 2;
    const height = getChampionDrawHeight(c.championId);
    const y = c.y - height - (c.championId==='lucius' ? 32 : c.championId === 'freya' ? 24 : 12);

    const action = c.pendingAction;
    if (action && c.visualEvent?.windup) {
      const progress = Math.min(1, (world.elapsedTime - c.visualEvent.time) / c.visualEvent.windup);
      ctx.fillStyle = '#152738';
      ctx.fillRect(x, y - 6, w, 3);
      ctx.fillStyle = c.championId === 'slayther' ? '#ffbe88' : c.championId === 'reeva' ? '#e8cc78' : '#99ecff';
      ctx.fillRect(x, y - 6, w * progress, 3);
    }

    // Center the name over the complete plate, including its level medallion.
    ctx.font = 'bold 11px "Be Vietnam Pro", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.75;
    ctx.strokeStyle = '#0b121b';
    const nameY = y - (action ? 9 : 5);
    ctx.strokeText(c.name, c.x - 6, nameY);
    ctx.fillStyle = '#fff2d6';
    ctx.fillText(c.name, c.x - 6, nameY);

    const rim = ctx.createLinearGradient(0, y - 2, 0, y + 16);
    rim.addColorStop(0, '#efdaa9');
    rim.addColorStop(.35, '#978666');
    rim.addColorStop(1, '#544937');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 2, w + 6, stats.maxMana?18:13, [4, 2, 4, 2]);
    ctx.fill();
    ctx.fillStyle = '#101c25';
    ctx.fillRect(x - 1, y - 1, w + 2, stats.maxMana?16:11);

    const hpRatio = Math.max(0, Math.min(1, c.hp / stats.maxHp));
    const health = ctx.createLinearGradient(0, y, 0, y + 9);
    const blue = c.team === TEAMS.BLUE;
    health.addColorStop(0, blue ? '#8aefae' : '#ff9a95');
    health.addColorStop(.35, blue ? '#3bc184' : '#ef5660');
    health.addColorStop(1, blue ? '#21734f' : '#962e41');
    ctx.fillStyle = health;
    ctx.fillRect(x, y, w * hpRatio, 9);

    const frenzy = c.championId === 'ciara' && c.effects.find(effect => effect.type === 'frenzy');
    if (frenzy) drawFrenzyPetals(ctx, x + w, y + 16, frenzy.charges);
    const blight = c.effects.find(e => e.type === 'blight');
    if (blight) {
      const petalWidth = frenzy ? frenzy.charges * 12 / ctx.getTransform().a : 0;
      drawBlightMark(ctx, x + w - 7 - petalWidth, y + 32, blight.remaining);
    }

    if(c.championId==='lesley' && c.ranks.R>0)drawTempoPlate(ctx,world,c,x+w,y+1);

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

    ctx.beginPath();
    ctx.arc(x - 8, y + 7, 10, 0, Math.PI * 2);
    ctx.fillStyle = rim;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x - 8, y + 7, 8.2, 0, Math.PI * 2);
    ctx.fillStyle = '#112631';
    ctx.fill();
    ctx.fillStyle = '#fae8bd';
    ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
    ctx.fillText(String(c.level), x - 8, y + 10.5);

    // Status Badges (Frostbite / Toxin)
    this.drawStatusBadges(ctx, c, x, y + 17);
  }

  drawStatusBadges(ctx, unit, x, y) {
    const frost = unit.effects.find((e) => e.type === 'frostbite');

    if (frost) {
      ctx.fillStyle = frost.isUnstable ? '#d9faff' : '#53c8ff';
      ctx.font = 'bold 10px "Be Vietnam Pro", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(frost.isUnstable ? '❄ UNSTABLE' : '❄ Frostbite', x, y + 8);
    }

  }

  drawProjectiles(ctx, world) {
    for (const caster of world.champions) {
      const target=caster.spearLink && world.findUnitById(caster.spearLink.targetId);
      if (!target) continue;
      const ax=caster.x, ay=caster.y-72/GROUND_Y_SCALE;
      const bx=target.x, by=target.y-42/GROUND_Y_SCALE;
      const tension=Math.min(1,(world.elapsedTime-caster.spearLink.start)*8);
      const slack=(1-tension)*16;
      ctx.save();
      const strand=ctx.createLinearGradient(ax,ay,bx+.01,by);
      strand.addColorStop(0,'#648975');strand.addColorStop(.38,'#d2efdb');strand.addColorStop(.58,'#42877c');strand.addColorStop(1,'#a1d6ce');
      ctx.strokeStyle=strand;ctx.shadowColor='#6ad8b6';ctx.shadowBlur=3;
      for (let i=0;i<3;i++) {
        ctx.lineWidth=i===0?2.5:.85;ctx.globalAlpha=i===0?.80:.35;
        ctx.beginPath();ctx.moveTo(ax,ay);
        ctx.bezierCurveTo(ax+(bx-ax)*.32,ay+(by-ay)*.32+slack+i*3,
          ax+(bx-ax)*.72,ay+(by-ay)*.72+slack-i*3,bx,by);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const target of [...world.champions,...world.minions]) {
      if (!target.chainPull) continue;
      const owner = world.champions.find(c => c.id === target.chainPull.sourceId);
      if (owner?.alive) drawKamaPull(ctx,owner,target,this.championSprite.states.get(owner));
    }
    for (const projectile of world.projectiles) {
      if(projectile.abilityKey==='lesley_Q')drawSeekingTrail(ctx,projectile);
      if (projectile.abilityKey==='lucius_E') drawGoldClaw(ctx,projectile);
      else if (projectile.abilityKey==='barnard_Q') drawAmulet(ctx,projectile);
      else if (projectile.abilityKey==='antares_Q') drawSpearhook(ctx,projectile);
      else if (projectile.abilityKey?.startsWith('arin_')) drawShadowProjectile(ctx,world,projectile,this.championSprite.states.get(world.champions.find(c=>c.id===projectile.ownerId)));
      else drawCombatProjectile(ctx, world, projectile);
    }
  }

  drawVfx(ctx, world) {
    for (const v of world.vfx) {
      if (v.type==='radiant' && v.style==='E') continue;
      const t = Math.min(1, v.elapsed / v.duration);
      const alpha = 1 - t;
      ctx.save();
      ctx.globalAlpha = alpha;

      if (v.type==='lucius') drawLuciusEvent(ctx,world,v,t);
      else if (v.type==='inferno' || (v.type==='impact' && v.style==='freya')) drawInfernoEvent(ctx,world,v,t);
      else if(v.type==='void')drawVoidBurst(ctx,world,v,t);
      else if (v.type==='frontier') drawFrontierEvent(ctx,v,t);
      else if (v.type === 'fencing') drawFencingEvent(ctx,v,t);
      else if (v.type==='radiant') drawRadiantEvent(ctx,world,v,t);
      else if (v.type==='wardStream') drawWardStream(ctx,v,t);
      else if (v.type === 'exorcism') drawExorcism(ctx,v,t);
      else if (v.type === 'templeImpact') drawTempleImpact(ctx,v,t);
      else if (v.type === 'shadowSlash') drawShadowSlash(ctx,v,t,world);
      else if (v.type === 'recallDeparture' || v.type === 'recallArrival') {
        drawRecallTransit(ctx, v, t);
      } else if (v.type === 'ability') {
        drawAbilityEffect(ctx, v, t);
      } else if (v.type === 'impact') {
        drawImpact(ctx, v, t);
      } else if (v.type === 'moveClick') {
        clipEffectDisk(ctx, v.x, v.y, v.radius);
        ctx.strokeStyle = v.color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(v.x, v.y, v.radius * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.stroke();
      } else if (v.type === 'ring') {
        clipEffectDisk(ctx, v.x, v.y, v.radius);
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
        drawImpact(ctx, v, t);
      } else if (v.type === 'slash') {
        drawMeleeSwing(ctx, v, t);
      } else if (v.type === 'muzzle') {
        drawMuzzleFlash(ctx, v, t);
      } else if (v.type === 'spikeLine') {
        clipEffectStrip(ctx, v.x1, v.y1, v.x2, v.y2, v.width / 2);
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
      } else if (v.type === 'chemicalPierce') {
        drawChemicalPierce(ctx, v, t);
      } else if (v.type === 'lineBeam') {
        clipEffectStrip(ctx, v.x1, v.y1, v.x2, v.y2, v.width / 2);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = v.color;
        ctx.lineWidth = v.width;
        ctx.beginPath();
        ctx.moveTo(v.x1, v.y1);
        ctx.lineTo(v.x2, v.y2);
        ctx.stroke();
      } else if (v.type === 'floatingText') {
        keepArtworkUpright(ctx, v.x, v.y);
        ctx.fillStyle = v.color;
        ctx.font = 'bold 14px "Be Vietnam Pro", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v.text, v.x, v.y - t * 24);
      }

      ctx.restore();
    }
  }
}
