import { drawButchBody } from './butch-effects.js';
import { BUTCH_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { BUTCH_HEIGHT, butchTile } from './butch-motion.js';
import { MEIKO_HEIGHT, meikoTile } from './meiko-motion.js';
import { MEIKO_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { VEROSA_HEIGHT, verosaTile } from './verosa-motion.js';
import { REEVA_HEIGHT, reevaTile } from './reeva-motion.js';
import { LESLEY_HEIGHT, lesleyTile } from './lesley-motion.js';
import { FREYA_HEIGHT, freyaTile } from './freya-motion.js';
import { BARNARD_HEIGHT, barnardTile } from './barnard-motion.js';
import { AZZANN_HEIGHT, azzannTile, dissolveSpectre, REFORM_DURATION } from './azzann-motion.js';
import { ARIN_HEIGHT, arinTile } from './arin-motion.js';
import { ANTARES_HEIGHT, antaresTile } from './antares-motion.js';
import { LUCIUS_ACTIONS, LUCIUS_POLYMORPH } from '../../assets/sprites/visual-assets.js';
import { ascensionLift, luciusTile, LUCIUS_HEIGHT } from './lucius-motion.js';
import { drawRitualFist } from './exorcist-effects.js';
import { drawFreya } from './inferno.js';
import { drawRifleCharge } from './lesley-rifle.js';
import { GROUND_Y_SCALE } from './projection.js';
import { CIARA_HEIGHT, ciaraTile, trackRapier } from './ciara-motion.js';
import { drawReevaCharge } from './reeva-rifle.js';
import { drawIronGrip } from './axe-effects.js';
import { SLAYTHER_HEIGHT, slaytherTile, axeGrip } from './slayther-clips.js';
import { drawAnnalitaClip } from './annalita-clips.js';
import { FREYA_ACTIONS, AZZANN_ACTIONS, LESLEY_ACTIONS, CIARA_ACTIONS, VEROSA_ACTIONS, BARNARD_ACTIONS, ANTARES_ACTIONS, ARIN_ACTIONS, ANNALITA_SHEET, SLAYTHER_ACTIONS, REEVA_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { resolveSpriteFacing } from './sprite-direction.js';
import { hasStatus } from '../engine/status-effects.js';

import { CHAMPION_ACTION_ROWS as ACTION_ROWS, CHAMPION_FRAME_COUNT as COLUMNS, championActionPhase } from './champion-animation.js';
import { prepareChampionFrames, CHAMPION_SPRITE_SIZE as SIZE, CHAMPION_FOOT_Y } from './champion-frames.js';
import { IDLE_BREATH_PERIOD } from './idle-breathing.js';
const SHEETS = { annalita: ANNALITA_SHEET };
const CAST_ROWS = ACTION_ROWS;
const FULL_BODY_CLIPS = {
  butch: {sheet:BUTCH_ACTIONS, height:BUTCH_HEIGHT, select:butchTile, foot:224, rows:24},
  meiko: {sheet:MEIKO_ACTIONS, height:MEIKO_HEIGHT, select:meikoTile, foot:224, rows:21},
  verosa: {sheet:VEROSA_ACTIONS, height:VEROSA_HEIGHT, select:verosaTile, foot:224},
  slayther: {sheet:SLAYTHER_ACTIONS, height:SLAYTHER_HEIGHT, select:slaytherTile, foot:224},
  reeva: {sheet:REEVA_ACTIONS, height:REEVA_HEIGHT, select:reevaTile, foot:224},
  lucius: {sheet:LUCIUS_ACTIONS, height:LUCIUS_HEIGHT, select:luciusTile, rows:31, foot:224},
  lesley: {sheet:LESLEY_ACTIONS, height:LESLEY_HEIGHT, select:lesleyTile, foot:224},
  freya: {sheet:FREYA_ACTIONS, height:FREYA_HEIGHT, select:freyaTile, foot:224},
  ciara: {sheet:CIARA_ACTIONS, height:CIARA_HEIGHT, select:ciaraTile, rows:23, foot:224},
  barnard: {sheet:BARNARD_ACTIONS, height:BARNARD_HEIGHT, select:barnardTile},
  azzann: {sheet:AZZANN_ACTIONS, height:AZZANN_HEIGHT, select:azzannTile},
  arin: {sheet:ARIN_ACTIONS, height:ARIN_HEIGHT, select:arinTile},
  antares: {sheet:ANTARES_ACTIONS, height:ANTARES_HEIGHT, select:antaresTile},
};
function unionBounds(a, b) {
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top };
}

function createSurface() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  return canvas.getContext('2d');
}

export class ChampionSprite {
  constructor() {
    this.states = new WeakMap();
    this.scratch = createSurface();
    this.blendContext = this.scratch;
    this.blendCanvas = this.scratch.canvas;
  }

  draw(ctx, world, unit) {
    const dissolving = !unit.alive && unit.visualEvent?.voidwalker;
    if (dissolving && world.elapsedTime - unit.visualEvent.time >= .5) return;
    const previous = this.states.get(unit);
    const distance = previous ? Math.hypot(unit.x - previous.x, unit.y - previous.y) : 0;
    const stepX=previous ? unit.x-previous.x : 0, stepY=previous ? unit.y-previous.y : 0;
    const tempo=unit.championId==='lesley' && unit.effects.some(e=>e.type==='tempoSpeed');
    const moving = distance > 0.05 && !unit.activeLeap;
    // Barnard's planted foot travels about 84 world units over each half-cycle.
    const strideLength = {butch:158, meiko:164, arin:168, antares:176, annalita:168, slayther:168, verosa:158, reeva:164, ciara:148, lesley:168, freya:168, barnard:168, lucius:164}[unit.championId] ?? 138;
    const shadowTravel = unit.championId === 'arin' && previous?.travel !== unit.visualEvent &&
      (unit.visualEvent?.swap || unit.visualEvent?.dashOrigin);
    const propelled = unit.reeling || shadowTravel || unit.templeLeap || unit.spearLink || unit.ritualMotion || unit.fencingDash || (tempo && world.elapsedTime-unit.tempoDash?.start<.16);
    const stride = (previous?.stride ?? 0) + (propelled ? 0 : distance / strideLength * COLUMNS);
    const event = unit.visualEvent;
    const age = event ? world.elapsedTime - event.time : Infinity;
    const active = event && age < event.duration;
    let direction = active && Number.isFinite(event.shotFacing)
      ? (Math.cos(event.shotFacing) < 0 ? -1 : 1)
      : resolveSpriteFacing(unit.facing, previous?.direction ?? (unit.team === 'blue' ? 1 : -1));
    // Face the actual exit even when the host moved across the caster.
    if (unit.championId === 'azzann' && event?.emerging && event.origin && (active || !moving)) {
      const dx = unit.x - event.origin.x;
      if (Math.abs(dx) > 1) direction = Math.sign(dx);
    }
    const state = previous ?? {};
    Object.assign(state, { x: unit.x, y: unit.y, stride, direction });
    this.states.set(unit, state);
    let row = moving ? 1 : 0;
    let phase = moving ? stride % COLUMNS : 0;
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

    const parry = unit.championId === 'ciara' && unit.alive && unit.effects.find(e=>e.type==='retorquere');
    if (parry && row !== ACTION_ROWS.stun && (!active || event.type === 'hit')) {
      row = CAST_ROWS.W;
      looping = false;
    }
    if (row === ACTION_ROWS.idle) {
      if (state.row !== ACTION_ROWS.idle) state.idleSince = world.elapsedTime;
      phase = (world.elapsedTime - state.idleSince) / IDLE_BREATH_PERIOD * COLUMNS % COLUMNS;
      lift = 0;
    }
    let frameBounds, neutralHeight;
    const pig=unit.alive && hasStatus(unit,'polymorph');
    const fullBody = FULL_BODY_CLIPS[unit.championId];
    // Retain one tile per actor. Polymorph uses scratch space so that
    // returning to the same pose cannot leave a pig in the cached frame.
    const usesTiles = fullBody || unit.championId === 'annalita';
    this.blendContext = usesTiles && !pig ? (state.surface ??= createSurface()) : this.scratch;
    this.blendCanvas = this.blendContext.canvas;
    if (pig) {
      const position = row === ACTION_ROWS.run ? stride / COLUMNS * 7 % 5 : 0;
      const frame = Math.floor(position);
      const next = (frame + 1) % 5;
      const ctx = this.blendContext;
      const width = 256, height = 256;
      const left = SIZE / 2 - width/2, top = CHAMPION_FOOT_Y - height;
      ctx.clearRect(0,0,SIZE,SIZE);
      ctx.save();
      for (const [index, alpha] of [[frame,1-position+frame],[next,position-frame]]) {
        ctx.globalAlpha = Math.min(1,Math.max(0,(alpha-.31)/.38));
        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(LUCIUS_POLYMORPH.image,
          index*width, 0, width, height, left, top, width, height);
      }
      ctx.restore();
      frameBounds = {left,top,width,height};
      neutralHeight = getChampionDrawHeight(unit.championId)*2.65;
      lift = 0;
    } else if (fullBody) {
      const tile = fullBody.select(state, unit, row, world.elapsedTime, stride / COLUMNS, world);
      if (unit.championId === 'verosa') state.verosaTile = tile;
      if (unit.championId === 'meiko') state.meikoTile = tile;
      if (unit.championId === 'lucius') state.luciusTile = tile;
      if (unit.championId === 'reeva') state.reevaTile = tile;
      if (unit.championId === 'lesley') state.lesleyTile = tile;
      if (unit.championId === 'freya') state.freyaTile = tile;
      if (unit.championId === 'ciara') trackRapier(state, tile, getChampionDrawHeight('ciara'));
      const image = fullBody.sheet.image;
      if (unit.championId === 'arin') state.arinTile = tile;
      if (unit.championId === 'barnard') state.ritualTile = tile;
      if (unit.championId === 'azzann') state.voidTile = tile;
      if (shadowTravel) state.travel = event;
      const width = image.width / fullBody.sheet.density / 10;
      const height = image.height / fullBody.sheet.density / (fullBody.rows ?? 17);
      const charged = unit.championId === 'reeva' && unit.alive && unit.effects.some(e => e.type === 'reevaE');
      const buff = unit.championId === 'slayther' && unit.alive && unit.effects.find(e => e.type === 'slaytherW');
      const animated = charged || buff || dissolving;
      if (animated || state.sheet !== image || state.cachedTile !== tile) {
        this.blendContext.clearRect(0, 0, SIZE, SIZE);
        fullBody.sheet.draw(this.blendContext, tile % 10 * width, Math.floor(tile / 10) * height,
          width, height, 0, CHAMPION_FOOT_Y - (fullBody.foot ?? 192), width, height);
        state.sheet = image;
        state.cachedTile = animated ? null : tile;
      }
      if (charged) drawReevaCharge(this.blendContext, tile, CHAMPION_FOOT_Y);
      frameBounds = {left:0, top:CHAMPION_FOOT_Y - (fullBody.foot ?? 192), width, height};
      neutralHeight = fullBody.height;
      if (unit.championId === 'slayther') {
        state.slaytherTile = tile;
        if (buff) {
          const [x,y] = axeGrip(tile);
          drawIronGrip(this.blendContext, x, CHAMPION_FOOT_Y + y, unit.def.abilities.W.buffDuration - buff.remaining);
        }
      }
      if (dissolving) dissolveSpectre(this.blendContext, CHAMPION_FOOT_Y, age);
      if (!unit.activeLeap) lift = 0;
    } else if (unit.championId === 'annalita') {
      frameBounds = drawAnnalitaClip(this.blendContext, state, row, world.elapsedTime, event, stride / COLUMNS);
      neutralHeight = 192;
      lift = 0;
    } else {
      const frame = Math.floor(phase);
      const next = looping ? (frame + 1) % COLUMNS : Math.min(frame + 1, 9);
      const mix = phase - frame;
      const image = SHEETS[unit.championId].image;
      const frames = prepareChampionFrames(image, unit.championId);
      frameBounds = this.blendFrames(frames, row, frame, next, mix);
      neutralHeight = frames.neutralBounds.height;
    }
    // Polymorph switches between unrelated sprite scales. Never stretch one
    // silhouette into the other's transition buffer.
    if (Boolean(state.pig)!==pig) {
      state.pose=null;
      state.changedAt=undefined;
      state.pig=pig;
      state.idleSince=world.elapsedTime;
    }
    // A crossfade would draw two hands and two staffs during the braking poses.
    const bounds = unit.championId === 'annalita' && !pig
      ? frameBounds
      : this.blendTransition(state, pig ? 14 : row, world.elapsedTime, frameBounds, !fullBody);
    if (!pig && row === ACTION_ROWS.idle && state.transitionMix < 1) lift = state.fromLift * (1 - state.transitionMix);
    if (unit.ritualMotion?.slot==='W') {
      const t=Math.min(1,(world.elapsedTime-unit.ritualMotion.start)/unit.ritualMotion.duration);
      lift+=Math.sin(Math.PI*t)*34;
    }
    if (!pig && unit.championId === 'azzann') {
      const hover = 9 + 2 * Math.sin(world.elapsedTime * 2.5);
      lift = unit.alive ? hover : hover * Math.max(0, 1 - age / .65);
    }
    if (!pig && unit.championId === 'lucius' && unit.alive) {
      lift = ascensionLift(unit.ascension, world.elapsedTime);
    }
    state.poseLift = lift;
    const scale = getChampionDrawHeight(unit.championId) / neutralHeight;
    ctx.save();
    ctx.translate(unit.x, unit.y - lift);
    if (row === CAST_ROWS.R && event?.dashOrigin && !pig && unit.championId === 'arin') {
      const remaining = Math.max(0, 1 - age / .08) ** 2;
      ctx.translate((event.dashOrigin.x - unit.x) * remaining,
        (event.dashOrigin.y - unit.y) * GROUND_Y_SCALE * remaining);
    }
    if(unit.controllerId && moving){
      const jerk=Math.max(0,Math.sin(world.elapsedTime*12))**8;
      ctx.translate(direction*jerk*1.6,-jerk);ctx.rotate(direction*jerk*.018);
    }
    if(!pig && unit.championId==='azzann' && unit.alive){
      const rise=Math.min(1,(world.elapsedTime-(unit.reformedAt ?? -Infinity))/REFORM_DURATION);
      if (rise < 1 && row === ACTION_ROWS.idle) ctx.globalAlpha *= .25 + .75 * rise;
      if(active && event.emerging && event.origin){
        const remain=(1-Math.min(1,age/event.duration))**2;
        ctx.translate((event.origin.x-unit.x)*remain,((event.origin.y-unit.y)*GROUND_Y_SCALE-18)*remain);
        ctx.globalAlpha*=1-remain*.8;
      }
      if(unit.pendingAction?.slot==='Q')ctx.globalAlpha*=1-.78*Math.min(1,age/unit.def.abilities.Q.castTime);
    }
    if(unit.possession){
      const t=Math.min(1,(world.elapsedTime-unit.possession.start)/.2);
      ctx.translate((unit.possession.entry.x-unit.x)*(1-t),(unit.possession.entry.y-unit.y)*(1-t)*GROUND_Y_SCALE);
      ctx.globalAlpha*=1-t*t;
    }
    ctx.scale(direction, 1);
    if (!unit.alive) ctx.globalAlpha = Math.max(0, 1 - Math.max(0, age - 1.4));
    if(unit.championId==='lesley'){
      const dash=unit.tempoDash;
      const age=dash ? world.elapsedTime-dash.start : Infinity;
      if(age<.16){
        const remain=(1-age/.16)**2;
        ctx.translate((dash.x-unit.x)*remain*direction,(dash.y-unit.y)*GROUND_Y_SCALE*remain);
      }
      if(tempo && moving){
        ctx.save();ctx.filter='sepia(.9) saturate(.7)';ctx.globalAlpha=.19;
        ctx.drawImage(this.blendCanvas,bounds.left,bounds.top,bounds.width,bounds.height,
          (bounds.left-SIZE/2)*scale-12*stepX/distance*direction,
          (bounds.top-CHAMPION_FOOT_Y)*scale-12*stepY/distance*GROUND_Y_SCALE,
          bounds.width*scale,bounds.height*scale);
        ctx.restore();
      }
    }
    if (unit.fencingDash) {
      const drift = Math.min(1,Math.hypot(unit.x-unit.fencingDash.fromX,unit.y-unit.fencingDash.fromY)/60);
      ctx.save();
      ctx.globalAlpha=.18*drift;
      ctx.filter='sepia(1) saturate(5) hue-rotate(305deg)';
      ctx.drawImage(this.blendCanvas,bounds.left,bounds.top,bounds.width,bounds.height,
        (bounds.left-SIZE/2)*scale-19*Math.cos(unit.facing)*direction,
        (bounds.top-CHAMPION_FOOT_Y)*scale-12*Math.sin(unit.facing),
        bounds.width*scale,bounds.height*scale);
      ctx.restore();
    }
    // Crop to actual artwork; atlas padding never determines the champion size.
    ctx.drawImage(this.blendCanvas, bounds.left, bounds.top, bounds.width, bounds.height,
      (bounds.left - SIZE / 2) * scale, (bounds.top - CHAMPION_FOOT_Y) * scale,
      bounds.width * scale, bounds.height * scale);
    if (!pig && unit.alive && unit.championId === 'butch') {
      ctx.scale(scale,scale);
      drawButchBody(ctx,unit,state.cachedTile,world.elapsedTime);
    }
    if (!pig && unit.alive && unit.championId === 'barnard') {
      ctx.save();
      ctx.scale(scale,scale);
      drawRitualFist(ctx, unit, world.elapsedTime, state.ritualTile);
      ctx.restore();
    }
    if(!pig && unit.alive && unit.championId==='freya') drawFreya(ctx,unit,state,world.elapsedTime,this.blendCanvas,scale,CHAMPION_FOOT_Y);
    if(!pig && unit.alive && unit.championId==='lesley' && row!==CAST_ROWS.E){
      ctx.scale(scale,scale);
      drawRifleCharge(ctx,state.lesleyTile,world.elapsedTime,
        unit.tempoShot || world.elapsedTime>=(unit.bolsterReadyAt ?? 0),tempo);
    }
    ctx.restore();
    if (hasStatus(unit, 'stun')) this.drawStun(ctx, unit, world.elapsedTime);
  }

  blendFrames(frames, row, frame, next, mix) {
    const ctx = this.blendContext;
    const eased = mix * mix * (3 - 2 * mix);
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1 - eased;
    ctx.drawImage(frames[row * COLUMNS + frame], 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = eased;
    ctx.drawImage(frames[row * COLUMNS + next], 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return unionBounds(frames[row * COLUMNS + frame].spriteBounds, frames[row * COLUMNS + next].spriteBounds);
  }

  blendTransition(state, row, time, bounds, blend = true) {
    // Full-body clips already include their transitions. Keep the action
    // clock in sync without copying a 320x320 surface per actor per frame.
    if (!blend) {
      state.row = row;
      state.transitionMix = 1;
      return bounds;
    }
    if (!state.pose) {
      state.pose = document.createElement('canvas');
      state.from = document.createElement('canvas');
      state.pose.width = state.pose.height = state.from.width = state.from.height = SIZE;
    } else if (state.row !== row) {
      const from = state.from.getContext('2d');
      from.clearRect(0, 0, SIZE, SIZE);
      from.drawImage(state.pose, 0, 0);
      state.changedAt = time;
      state.fromBounds = state.poseBounds;
      state.fromLift = state.poseLift ?? 0;
    }
    const transition = Math.min(1, (time - (state.changedAt ?? -Infinity)) / (row === ACTION_ROWS.idle ? 0.2 : 0.08));
    state.transitionMix = transition;
    if (transition < 1) {
      const ctx = this.blendContext;
      ctx.globalCompositeOperation = 'destination-in';
      ctx.globalAlpha = transition;
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1 - transition;
      ctx.drawImage(state.from, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    const pose = state.pose.getContext('2d');
    pose.clearRect(0, 0, SIZE, SIZE);
    pose.drawImage(this.blendCanvas, 0, 0);
    state.row = row;
    state.poseBounds = transition < 1 ? unionBounds(bounds, state.fromBounds) : bounds;
    return state.poseBounds;
  }

  drawStun(ctx, unit, time) {
    ctx.save();
    ctx.fillStyle = '#ffe3a1';
    ctx.shadowColor = '#ffc756';
    ctx.shadowBlur = 8;
    for (let i = 0; i < 3; i++) {
      const angle = time * 3 + i * Math.PI * 2 / 3;
      ctx.beginPath();
      ctx.arc(unit.x + Math.cos(angle) * 19, unit.y - getChampionDrawHeight(unit.championId) - 6 + Math.sin(angle) * 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
