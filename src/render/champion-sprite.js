import { AZZANN_HEIGHT, azzannTile, dissolveSpectre, REFORM_DURATION } from './azzann-motion.js';
import { ARIN_HEIGHT, arinTile } from './arin-motion.js';
import { ANTARES_HEIGHT, antaresTile } from './antares-motion.js';
import { LUCIUS_ACTIONS, LUCIUS_MOTION } from '../../assets/sprites/visual-assets.js';
import { clausePose } from './lucius-motion.js';
import { drawRitualFist } from './exorcist-effects.js';
import { drawFreya } from './inferno.js';
import { drawRifleCharge } from './lesley-rifle.js';
import { GROUND_Y_SCALE } from './projection.js';
import { CIARA_BLADE } from '../../assets/sprites/ciara-blade.js';
import { chargedRifleFrames } from './reeva-rifle.js';
import { drawSlaytherClip } from './slayther-clips.js';
import { drawAnnalitaClip } from './annalita-clips.js';
import { FREYA_ACTIONS, AZZANN_ACTIONS, LESLEY_LOCK, LESLEY_ACTIONS, CIARA_RUN, CIARA_THRUSTS, CIARA_CASTS, CIARA_ACTIONS, VEROSA_ACTIONS, BARNARD_ACTIONS, BARNARD_RUN, ANTARES_ACTIONS, ARIN_ACTIONS, ANNALITA_SHEET, SLAYTHER_SHEET, REEVA_SHEET } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { resolveSpriteFacing } from './sprite-direction.js';
import { hasStatus } from '../engine/status-effects.js';

import { CHAMPION_ACTION_ROWS as ACTION_ROWS, CHAMPION_FRAME_COUNT as COLUMNS, championActionPhase } from './champion-animation.js';
import { prepareChampionFrames, CHAMPION_SPRITE_SIZE as SIZE, CHAMPION_FOOT_Y } from './champion-frames.js';
import { IDLE_BREATH_PERIOD } from './idle-breathing.js';
const SHEETS = { annalita: ANNALITA_SHEET, slayther: SLAYTHER_SHEET, reeva: REEVA_SHEET };
const CAST_ROWS = ACTION_ROWS;
const FULL_BODY_CLIPS = {
  azzann: {sheet:AZZANN_ACTIONS, height:AZZANN_HEIGHT, select:azzannTile},
  arin: {sheet:ARIN_ACTIONS, height:ARIN_HEIGHT, select:arinTile},
  antares: {sheet:ANTARES_ACTIONS, height:ANTARES_HEIGHT, select:antaresTile},
};
const SIX_FRAME_CLIPS = {
  lucius:{sheet:LUCIUS_ACTIONS,height:234},
  freya: {sheet:FREYA_ACTIONS,height:155},
  lesley: {sheet:LESLEY_ACTIONS, height:144},
  barnard: {sheet:BARNARD_ACTIONS, height:164},
  ciara: {sheet:CIARA_ACTIONS, height:144},
  verosa: {sheet:VEROSA_ACTIONS, height:144}
};

function unionBounds(a, b) {
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top };
}

export class ChampionSprite {
  constructor() {
    this.states = new WeakMap();
    this.blendCanvas = document.createElement('canvas');
    this.blendCanvas.width = this.blendCanvas.height = SIZE;
    this.coatCanvas=document.createElement('canvas');
    this.coatCanvas.width=80;this.coatCanvas.height=72;
    this.blendContext = this.blendCanvas.getContext('2d');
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
    const strideLength = {arin:168, antares:176, annalita:168, reeva:90, ciara:148, barnard:168, lucius:164}[unit.championId] ?? 138;
    const shadowTravel = unit.championId === 'arin' && previous?.travel !== unit.visualEvent &&
      (unit.visualEvent?.swap || unit.visualEvent?.dashOrigin);
    const propelled = shadowTravel || unit.templeLeap || unit.spearLink || unit.ritualMotion || unit.fencingDash || (tempo && world.elapsedTime-unit.tempoDash?.start<.16);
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
    if(unit.championId==='lesley' && active && event.slot==='R' && age>.19 && unit.alive && row===CAST_ROWS.R){
      row=ACTION_ROWS.attack;
      phase=0;
    }
    if (unit.activeLeap) {
      row = 6;
      phase = championActionPhase('release', unit.activeLeap.elapsed, unit.activeLeap.duration);
      looping = false;
      lift += Math.sin(Math.PI * unit.activeLeap.elapsed / unit.activeLeap.duration) * 70;
    }

    const parry = unit.championId === 'ciara' && unit.alive && unit.effects.find(e=>e.type==='retorquere');
    if (parry && (!active || event.type === 'hit')) {
      row = CAST_ROWS.W;
      looping = false;
    }
    if (row === ACTION_ROWS.idle) {
      if (state.row !== ACTION_ROWS.idle) state.idleSince = world.elapsedTime;
      phase = (world.elapsedTime - state.idleSince) / IDLE_BREATH_PERIOD * COLUMNS % COLUMNS;
      lift = 0;
    }
    let frameBounds, neutralHeight;
    let advance = 0;
    const pig=unit.alive && hasStatus(unit,'polymorph');
    const fullBody = FULL_BODY_CLIPS[unit.championId];
    const clip = SIX_FRAME_CLIPS[pig?'lucius':unit.championId];
    const clause=clip?.sheet===LUCIUS_ACTIONS ? clausePose(unit,world.elapsedTime,row,event,age,stride,pig) : null;
    if (clip) {
      let sheet = clip.sheet;
      let sheetRow = row;
      let position = looping ? phase / COLUMNS * 6 : Math.min(5, phase * 5 / 9);
      if (unit.championId==='freya' && active && row >= ACTION_ROWS.attack && row <= CAST_ROWS.R) {
        const release = row === CAST_ROWS.W || row === CAST_ROWS.R ? 4 : 3;
        position = event.phase === 'windup' ? release * Math.min(1,age/event.windup)
          : release + (5-release) * Math.min(1,age/event.duration);
      }
      if (unit.championId==='lesley' && (row===ACTION_ROWS.attack || row===CAST_ROWS.Q) && active) {
        position=event.slot==='R' ? 0 : event.phase==='windup' ? 3*Math.min(1,age/event.windup) : 3+2*Math.min(1,age/event.duration);
      }
      const runningCiara = unit.championId === 'ciara' && row === ACTION_ROWS.run;
      const runningBarnard = unit.championId === 'barnard' && row === ACTION_ROWS.run;
      const longRun = runningBarnard || runningCiara;
      if (longRun) {
        sheet = runningBarnard ? BARNARD_RUN : CIARA_RUN;
        sheetRow = 0;
        position = phase / COLUMNS * 8;
      }
      if (longRun || (unit.championId==='lesley' && row===ACTION_ROWS.run)) {
        // Ease through foot contact while keeping cadence tied to ground distance.
        const f = position % 1;
        position = (Math.floor(position) + f*f*(3-2*f)) % (longRun ? 8 : 6);
      }
      if (unit.championId==='barnard' && active) {
        const winding=event.phase==='windup';
        const t=Math.min(1,age/(winding ? event.windup : event.duration));
        if (row===ACTION_ROWS.attack || row===CAST_ROWS.Q) {
          position=winding ? 3*t*t : 3+2*t*t*(3-2*t);
        } else if (row===CAST_ROWS.W || row===CAST_ROWS.E) {
          const motion=unit.ritualMotion;
          if (winding) position=t;
          else if (motion) {
            state.landing=motion.start+motion.duration;
            position=1+3*Math.min(1,(world.elapsedTime-motion.start)/motion.duration);
          } else {
            const landing=Math.max(event.time,state.landing ?? event.time);
            position=4+Math.min(1,Math.max(0,world.elapsedTime-landing)/Math.max(.01,event.time+event.duration-landing));
          }
        } else if (row===CAST_ROWS.R) position=5*t;
      }
      if (unit.championId === 'ciara' && row >= ACTION_ROWS.attack && row <= CAST_ROWS.R) {
        if (row === ACTION_ROWS.attack) {
          sheet = CIARA_THRUSTS;
          sheetRow = event.variant ?? 0;
          const progress = Math.min(1,age/(event.phase==='windup' ? event.windup : event.duration));
          if (event.beat) {
            position = event.phase==='windup' ? 3*progress : 3+2*progress;
          } else {
            // Anticipation, fast extension, brief contact hold and recovery.
            const reach = [14,12,14,21][sheetRow];
            if (event.phase==='windup') {
              const push = Math.max(0,(progress-.56)/.44);
              position = Math.min(1,progress/.56)+2*push*push;
              advance = -5*Math.sin(Math.PI*progress)+reach*push*push;
            } else {
              const recover = Math.max(0,(progress-.29)/.71);
              const ease = recover*recover*(3-2*recover);
              position = 3+2*ease;
              advance = reach*(1-ease);
            }
          }
        } else {
          sheet = CIARA_CASTS;
          sheetRow = row - CAST_ROWS.Q;
          if (row === CAST_ROWS.Q) {
            position = event.phase==='windup' ? 1.5*Math.min(1,age/event.windup)
              : age<.18 ? 1.5+1.5*age/.18 : 3+2*Math.min(1,(age-.18)/.12);
          }
          if (row === CAST_ROWS.E || row === CAST_ROWS.R) {
            // Hold the upright salute until the field appears, then lower the blade.
            const release=row===CAST_ROWS.R ? 3 : 1;
            position=event.phase==='windup' ? release*Math.min(1,age/event.windup)
              : release+(5-release)*Math.min(1,age/event.duration);
          }
          if (row === CAST_ROWS.W) {
            const sinceBlock = world.elapsedTime - (unit.parryBeatAt ?? -Infinity);
            if (active && event.retort) {
              const t=Math.min(1,age/event.duration);
              position=3+Math.min(1,t*5)+Math.max(0,(t-.55)/.45);
              advance=16*Math.sin(Math.PI*Math.sqrt(t));
            }
            else if (sinceBlock < .18) position = 2+Math.sin(Math.PI*sinceBlock/.18);
            else position = 2*Math.min(1, (.75-(parry?.remaining ?? 0))/.13);
          }
        }
      }
      if(unit.championId==='lesley' && row===CAST_ROWS.W) position=Math.min(5,5*age/event.duration);
      if(unit.championId==='lesley' && row===CAST_ROWS.E){
        sheet=LESLEY_LOCK;
        sheetRow=0;
        if (event.phase==='windup') {
          const progress=Math.min(1,age/event.windup);
          position=progress<.32 ? 3*progress/.32 : 3+(progress-.32)/.68;
        } else {
          // Kick, settle, then stand up through the same poses in reverse.
          position=age<.065 ? 4+age/.065 : 5*(1-Math.min(1,(age-.065)/(event.duration-.065)));
        }
      }
      if(unit.championId==='lesley' && row===CAST_ROWS.R && active)position=Math.min(5,age/event.duration*5);
      state.arinFrame = position;
      if (clause) {
        sheet = clause.motion ? LUCIUS_MOTION : LUCIUS_ACTIONS;
        position = clause.position;
        sheetRow = clause.row;
        advance=clause.advance;
      }
      const frame = Math.floor(position);
      const next = clause ? (frame+1)%clause.count : looping ? (frame + 1) % (longRun ? 8 : 6) : Math.min(5,frame + 1);
      if (!pig && unit.championId === 'ciara') {
        const offsets = sheet === CIARA_THRUSTS ? CIARA_BLADE.thrusts : sheet === CIARA_CASTS ? CIARA_BLADE.casts : null;
        const ratio = getChampionDrawHeight('ciara') / clip.height;
        const mix = position-frame;
        const before = offsets?.[sheetRow][frame], after = offsets?.[sheetRow][next];
        state.blade = before ? {
          x:direction*advance+direction*ratio*(before[0]+(after[0]-before[0])*mix),
          y:ratio*(before[1]+(after[1]-before[1])*mix)
        } : null;
        if (!before) state.lastTip=null;
        state.thrustTrail = sheet === CIARA_THRUSTS && position >= 1.5 && position <= 3.65;
      }
      const ctx = this.blendContext;
      const left = SIZE / 2 - 100, top = CHAMPION_FOOT_Y - 180;
      ctx.clearRect(0,0,SIZE,SIZE);
      ctx.save();
      for (const [index, alpha] of [[frame,1-position+frame],[next,position-frame]]) {
        ctx.globalAlpha = clause ? Math.min(1,Math.max(0,(alpha-.31)/.38)) : alpha;
        ctx.globalCompositeOperation = 'lighter';
        if(clause){
          if(!ctx.globalAlpha) continue;
          const col=clause.motion ? index%4 : index;
          const line=sheetRow+(clause.motion ? Math.floor(index/4) : 0);
          ctx.drawImage(sheet.image,col*256,line*256,256,256,SIZE/2-128,CHAMPION_FOOT_Y-256,256,256);
          continue;
        }
        // The Q atlas already contains a detached paper in the release poses.
        const thrownPaper = sheet===BARNARD_ACTIONS && row===CAST_ROWS.Q && event.phase==='release';
        const width = thrownPaper ? [200,200,154,164,147,200][index] : 200;
        // The end of the flying paper also overlaps the next cell's left gutter.
        const inset = thrownPaper && index===5 ? 13 : 0;
        ctx.drawImage(sheet.image,index*200+inset,sheetRow*180,width-inset,180,left+inset,top,width-inset,180);
      }
      ctx.restore();
      if (!pig && unit.championId==='barnard' && unit.alive) {
        drawRitualFist(ctx,unit,world.elapsedTime,left,top,row,frame,next,position-frame);
      }
      if(!pig && tempo && moving && row===ACTION_ROWS.run){
        const cloth=this.coatCanvas.getContext('2d');
        const x=SIZE/2-90,y=CHAMPION_FOOT_Y-92;
        cloth.clearRect(0,0,80,72);
        cloth.drawImage(this.blendCanvas,x,y,72,72,0,0,72,72);
        ctx.clearRect(x,y,72,72);
        for(let j=0;j<72;j+=2){
          const pull=(3+2*Math.sin(world.elapsedTime*15-j*.065))*Math.sin(Math.PI*j/72);
          ctx.drawImage(this.coatCanvas,0,j,72,2,x-pull,y+j,72+pull,2);
        }
      }
      frameBounds = {left,top,width:200,height:180};
      neutralHeight = runningCiara ? 146 : clip.height;
      lift = runningCiara ? 2*Math.sin(position*Math.PI/2)**2 : 0;
      if (runningBarnard) lift = 3 * Math.max(0, -Math.sin(phase / COLUMNS * 4*Math.PI));
    } else if (fullBody) {
      const tile = fullBody.select(state, unit, row, world.elapsedTime, stride / COLUMNS, world);
      const image = fullBody.sheet.image;
      if (unit.championId === 'arin') state.arinTile = tile;
      if (unit.championId === 'azzann') state.voidTile = tile;
      if (shadowTravel) state.travel = event;
      const width = image.naturalWidth / 10, height = image.naturalHeight / 17;
      this.blendContext.clearRect(0, 0, SIZE, SIZE);
      this.blendContext.drawImage(image, tile % 10 * width, Math.floor(tile / 10) * height,
        width, height, 0, CHAMPION_FOOT_Y - 192, width, height);
      frameBounds = {left:0, top:CHAMPION_FOOT_Y - 192, width, height};
      neutralHeight = fullBody.height;
      if (dissolving) dissolveSpectre(this.blendContext, CHAMPION_FOOT_Y, age);
      lift = 0;
    } else if (unit.championId === 'annalita') {
      frameBounds = drawAnnalitaClip(this.blendContext, state, row, world.elapsedTime, event, stride / COLUMNS);
      neutralHeight = 192;
      lift = 0;
    } else if (unit.championId === 'slayther') {
      frameBounds = drawSlaytherClip(this.blendContext, state, row, world.elapsedTime, unit, stride / COLUMNS);
      neutralHeight = 193;
      if (!unit.activeLeap) lift = 0;
    } else {
      const frame = Math.floor(phase);
      const next = looping ? (frame + 1) % COLUMNS : Math.min(frame + 1, 9);
      const mix = phase - frame;
      const image = SHEETS[unit.championId].image;
      const frames = prepareChampionFrames(image, unit.championId);
      const charged = unit.championId === 'reeva' && unit.alive && unit.effects.some(e => e.type === 'reevaE');
      frameBounds = this.blendFrames(charged ? chargedRifleFrames(frames) : frames, row, frame, next, mix);
      neutralHeight = frames.neutralBounds.height;
    }
    if(clause){
      frameBounds={left:SIZE/2-128,top:CHAMPION_FOOT_Y-256,width:256,height:256};
      neutralHeight=pig ? getChampionDrawHeight(unit.championId)*2.65 : 234;
      lift=clause.lift;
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
    if (!clause && row === ACTION_ROWS.idle && state.transitionMix < 1) lift = state.fromLift * (1 - state.transitionMix);
    if (unit.ritualMotion?.slot==='W') {
      const t=Math.min(1,(world.elapsedTime-unit.ritualMotion.start)/unit.ritualMotion.duration);
      lift+=Math.sin(Math.PI*t)*34;
    }
    if (!pig && unit.championId === 'azzann') {
      const hover = 9 + 2 * Math.sin(world.elapsedTime * 2.5);
      lift = unit.alive ? hover : hover * Math.max(0, 1 - age / .65);
    }
    state.poseLift = lift;
    const scale = getChampionDrawHeight(unit.championId) / neutralHeight;
    ctx.save();
    ctx.translate(unit.x + direction*advance, unit.y - lift);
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
    if(!pig && unit.alive && unit.championId==='freya') drawFreya(ctx,unit,state,world.elapsedTime,this.blendCanvas,scale,CHAMPION_FOOT_Y);
    if(!pig && unit.alive && unit.championId==='lesley' && row!==CAST_ROWS.E){
      const pos=state.arinFrame,frame=Math.floor(pos);
      ctx.scale(scale,scale);
      drawRifleCharge(ctx,row,frame,looping?(frame+1)%6:Math.min(5,frame+1),pos-frame,world.elapsedTime,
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
    if (!state.pose) {
      state.pose = document.createElement('canvas');
      state.from = document.createElement('canvas');
      state.pose.width = state.pose.height = state.from.width = state.from.height = SIZE;
    } else if (blend && state.row !== row) {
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
