import { getAbilityValues } from './ability-values.js';
import { canTargetUnit, dealDamage, healUnit } from './combat.js';
import { createProjectile } from './entities.js';
import { angleBetween, dist } from './math.js';
import { computeUnitStats } from './stats.js';
import { applyTimedEffect, hasMagicShield } from './status-effects.js';

export function luciusEvent(world,style,unit,duration,details={}) {
  world.pushVfx({type:'lucius',style,x:unit.x,y:unit.y,anchor:unit.id,duration,...details});
}

function strike(world,c,target,damage,slot,control) {
  const shielded=hasMagicShield(target);
  dealDamage(world,c,target,damage,'magic',{slot,area:slot==='Q',hinders:true});
  if(target.alive && !shielded) applyTimedEffect(target,control,c);
}

export function castLucius(world,c,slot,rank,point) {
  const ab=c.def.abilities[slot];
  const {damage}=getAbilityValues(c,slot,rank);
  c.contractReady=true;
  if(slot==='R'){
    luciusEvent(world,'ascend',c,.85);
    c.ascension={start:world.elapsedTime,end:world.elapsedTime+ab.duration,next:world.elapsedTime+ab.interval,rank};
    return;
  }
  if(slot==='W'){
    const target=world.findUnitById(point.targetId);
    if(!hasMagicShield(target)){
      applyTimedEffect(target,{type:'polymorph',remaining:ab.duration,pct:ab.shred},c);
      if(target.effects.some(e=>e.type==='polymorph')) luciusEvent(world,'transform',target,.65);
    }
    return;
  }
  const angle=Number.isFinite(point.x) && Number.isFinite(point.y) ? angleBetween(c,point) : c.facing;
  c.facing=angle;
  if(slot==='E'){
    world.projectiles.push(createProjectile({kind:'skillshot',abilityKey:'lucius_E',ownerId:c.id,team:c.team,
      x:c.x,y:c.y,startX:c.x,startY:c.y,spawnedAt:world.elapsedTime,vx:Math.cos(angle),vy:Math.sin(angle),
      maxRange:ab.range,speed:ab.projectileSpeed,radius:ab.projectileRadius,damage}));
    return;
  }
  luciusEvent(world,'gaze',c,.52,{angle,range:ab.range,halfAngle:ab.halfAngle});
  for(const enemy of world.getEnemiesOf(c.team)){
    if(enemy.kind==='structure'|| !canTargetUnit(world,c,enemy) || dist(c,enemy)>ab.range ||
       Math.cos(angleBetween(c,enemy)-angle)<Math.cos(ab.halfAngle)) continue;
    const faces=Math.cos(angleBetween(enemy,c)-enemy.facing)>0;
    strike(world,c,enemy,damage,'Q',{type:faces?'fear':'slow',remaining:ab.duration,pct:faces?0:ab.slowPct});
  }
}

export function grabHit(world,c,target,damage) {
  luciusEvent(world,'grip',target,.38,{side:target.x<c.x?-1:1});
  strike(world,c,target,damage,'E',{type:'root',remaining:c.def.abilities.E.duration});
}

export function contractDamage(c,target) {
  if(!c.contractReady) return 0;
  c.contractReady=false;
  const p=c.def.abilities.P;
  const fraction=target.hp/computeUnitStats(target).maxHp;
  const empowered=fraction<p.threshold && fraction<c.hp/computeUnitStats(c).maxHp;
  return getAbilityValues(c,'P').damage*(empowered?1+p.bonus:1);
}

export function updateAscension(world,c) {
  const form=c.ascension;
  const ab=c.def.abilities.R;
  while(c.alive && form.next<=world.elapsedTime+1e-9 && form.next<=form.end+1e-9){
    form.next+=ab.interval;
    for(const enemy of world.champions){
      if(!c.alive || !canTargetUnit(world,c,enemy) || dist(c,enemy)>ab.radius) continue;
      const hp=enemy.hp;
      const amount=computeUnitStats(enemy).maxHp*ab.fraction[form.rank-1];
      const dealt=dealDamage(world,c,enemy,amount,'magic',{slot:'R',area:true,isDoT:true});
      if(dealt>0){
        const healed=c.alive ? healUnit(world,c,Math.min(hp,dealt)*ab.healFraction) : 0;
        luciusEvent(world,'drain',enemy,.46,{recipient:c.id,healed});
      }
    }
  }
  if(world.elapsedTime+1e-9>=form.end) delete c.ascension;
}
