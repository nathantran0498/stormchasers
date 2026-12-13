import { canTargetUnit, dealDamage, dealMeleeHit } from './combat.js';
import { getAbilityValues } from './ability-values.js';
import { empowerBasicAttacks, applyTimedEffect, isImmobilized, parriesFrom } from './status-effects.js';
import { getMovementDestination } from './collision.js';
import { angleBetween, dist } from './math.js';

export function fencingHit(world, c, target, style, beat = 0) {
  const normal = style==='thrust' && !beat;
  const contact = normal || style==='pierce' || style==='riposte';
  if (contact && parriesFrom(target,c)) return;
  const duration = normal ? .32 : style==='pierce' || style==='riposte' ? .38 :
    style==='refund' || style==='block' || style==='guardRing' ? .32 : .23;
  world.pushVfx({type:'fencing', style, beat, x:c.x, y:c.y, endX:target.x, endY:target.y,
    sourceId:c.id, targetId:target.id, variant:c.visualEvent?.variant ?? 0,
    targetKind:target.kind, direction:c.facing, duration});
  if (['block','guardRing','riposte'].includes(style)) {
    const recent = world.vfx.find(v=>v.type==='parryResult' && v.sourceId===c.id);
    if (recent && recent.elapsed<.1 && recent.style==='riposte') return;
    if (recent) {
      Object.assign(recent,{style,x:c.x,y:c.y,elapsed:0,startedAt:world.elapsedTime});
      return;
    }
    world.pushVfx({type:'parryResult',sourceId:c.id,x:c.x,y:c.y,style,duration:.72});
  }
}

function addFlourish(world,c,target) {
  const passive=c.def.abilities.P;
  let buff=c.effects.find(e=>e.type==='flourish');
  if (!buff) {buff={type:'flourish',stacks:0};c.effects.push(buff);}
  buff.remaining=passive.duration;
  if (buff.stacks === passive.maxStacks - 1) buff.fullSince = world.elapsedTime;
  buff.stacks=Math.min(passive.maxStacks,buff.stacks+1);
  if (target) buff.targetId=target.id;
}

export function ciaraBasicHit(world,c,target) {
  const stacks=c.effects.find(e=>e.type==='flourish')?.stacks ?? 0;
  if (stacks && target.alive) {
    const tier=1+Math.min(3,Math.floor((c.level-1)/5));
    dealDamage(world,c,target,2+2*tier+(stacks-1)*tier,'true',{slot:'P'});
  }
  addFlourish(world,c,target);
  const frenzy=c.effects.find(e=>e.type==='frenzy');
  if (!frenzy) return;
  frenzy.charges--;
  if(target.alive) dealDamage(world,c,target,frenzy.damage,'physical',{slot:'E',hinders:!frenzy.charges});
  if (!frenzy.charges) {
    c.effects=c.effects.filter(e=>e!==frenzy);
    applyTimedEffect(target,{type:'slow',crescendo:true,tag:c.id,pct:c.def.abilities.E.slowPct,remaining:1.5},c);
  }
}

export function releaseCiara(world,c,slot,rank,point) {
  const ab=c.def.abilities[slot],values=getAbilityValues(c,slot,rank);
  if(slot==='Q'){
    if(isImmobilized(c)) return;
    const goal=getMovementDestination(world,c,point.x,point.y);
    c.fencingDash={fromX:c.x,fromY:c.y,x:goal.x,y:goal.y,cursorX:point.x,cursorY:point.y,start:world.elapsedTime,damage:values.damage,rank,castCooldown:point.castCooldown};
  }else if(slot==='W') {
    c.effects.push({type:'retorquere',angle:c.facing,remaining:ab.duration});
  }else if(slot==='E'){
    empowerBasicAttacks(c,{type:'frenzy',charges:3,pct:ab.asBonus[rank-1],damage:values.damage,remaining:ab.duration});
  }else {
    const duration = ab.duration[rank - 1];
    world.pushVfx({type:'ballroom', ownerId:c.id, x:c.x, y:c.y, radius:ab.radius, lifetime:duration, duration:duration+.38});
    c.effects.push({type:'duet',radius:ab.radius,inside:ab.inside[rank-1],outside:ab.outside[rank-1],remaining:duration});
  }
}

export function updateFencing(world) {
  for (const c of world.champions) {
    if (c.championId !== 'ciara') continue;
    if (c.parriedControl) {
      fencingHit(world,c,c.parriedControl,'guardRing');
      delete c.parriedControl;
    }
    if(c.riposteTarget){
      const target=world.findUnitById(c.riposteTarget);
      delete c.riposteTarget;
      if(c.alive && canTargetUnit(world,c,target)){
        c.facing=angleBetween(c,target);
        c.visualEvent={type:'cast',slot:'W',phase:'release',time:world.elapsedTime,duration:.25};
        fencingHit(world,c,target,'riposte');
        c.visualEvent.retort = true;
        dealDamage(world,c,target,getAbilityValues(c,'W').damage,'physical',{slot:'W'});
      }
    }
    const dash=c.fencingDash;
    if(!dash)continue;
    if(!c.alive || isImmobilized(c)){delete c.fencingDash;continue;}
    const t=Math.min(1,(world.elapsedTime-dash.start)/.18);
    Object.assign(c,getMovementDestination(world,c,dash.fromX+(dash.x-dash.fromX)*t,dash.fromY+(dash.y-dash.fromY)*t));
    if(t<1)continue;
    delete c.fencingDash;
    const cursor={x:dash.cursorX,y:dash.cursorY};
    const enemies=world.getEnemiesOf(c.team).filter(e=>e.kind!=='structure' && canTargetUnit(world,c,e) &&
      dist(e,cursor)<=c.def.abilities.Q.radius && dist(c,e)<=c.def.stats.attackRange);
    enemies.sort((a,b)=>Number(b.kind==='champion')-Number(a.kind==='champion') || a.hp-b.hp || dist(a,cursor)-dist(b,cursor));
    const target=enemies[0];
    if (!target) { addFlourish(world,c); continue; }
    c.facing=angleBetween(c,target);
    fencingHit(world,c,target,'pierce');
    if (target.kind === 'champion') fencingHit(world,c,target,'refund');
    dealMeleeHit(world,c,target,dash.damage,{slot:'Q',onHit:true});
    if(target.kind==='champion')c.cooldowns.Q=Math.max(0,c.cooldowns.Q-(dash.castCooldown ?? c.def.abilities.Q.cooldown[dash.rank-1])*.5);
  }
}

// Sample after movement so a dash across a stationary enemy also ripples the rim.
export function updateDuetBoundaries(world) {
  for (const c of world.champions) {
    if (!c.alive || c.championId !== 'ciara') continue;
    const duet = c.effects.find(effect => effect.type === 'duet');
    if (duet) {
      const inside = new Set();
      for (const enemy of world.getEnemiesOf(c.team)) {
        if (!enemy.alive || enemy.kind === 'structure' || dist(enemy,c) > duet.radius) continue;
        inside.add(enemy.id);
        if (duet.insideIds && !duet.insideIds.has(enemy.id)) {
          world.pushVfx({type:'duetCrossing', ownerId:c.id, x:c.x, y:c.y, radius:duet.radius,
            angle:angleBetween(c,enemy), duration:.35});
        }
      }
      duet.insideIds = inside;
    }
  }
}
