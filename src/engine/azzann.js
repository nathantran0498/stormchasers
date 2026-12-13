import { computeUnitStats } from './stats.js';
import { getAbilityValues } from './ability-values.js';
import { canTargetUnit, dealDamage } from './combat.js';
import { applyTimedEffect, cancelPendingAction, hasMagicShield, hasStatus } from './status-effects.js';
import { getMovementDestination } from './collision.js';
import { dist } from './math.js';

function stopAura(unit) {
  unit.auraNext=null;
  unit.auraDrainAt=null;
}

export function leaveStone(world,unit) {
  stopAura(unit);
  if(world.elapsedTime<(unit.voidReadyAt ?? 0))return false;
  const passive=unit.def.abilities.P;
  const hp=computeUnitStats(unit).maxHp*passive.fraction;
  unit.voidReadyAt=world.elapsedTime+passive.cooldown[0];
  world.voidStones.push({id:'stone-'+unit.id,kind:'voidStone',name:'Void Stone',team:unit.team,ownerId:unit.id,
    hp,maxHp:hp,radius:19,x:unit.x,y:unit.y,alive:true,effects:[],armor:0,magicResist:0,
    attackCooldown:0,attackDamage:0,attackSpeed:0,attackRange:0,start:world.elapsedTime,hatch:world.elapsedTime+passive.hatchTime});
  return true;
}

function areaTargets(world,c,range){
  return world.getEnemiesOf(c.team).filter(e=>e.kind!=='structure' && canTargetUnit(world,c,e) && dist(c,e)<=range);
}

export function castAzzann(world,c,slot,rank,aim){
  const ab=c.def.abilities[slot];
  if(slot==='W'){
    c.auraNext=c.auraNext?null:world.elapsedTime+1;
    c.auraDrainAt=c.auraNext ? world.elapsedTime+ab.drainInterval : null;
    return;
  }
  if(slot==='R'){
    const host=world.findUnitById(aim.targetId);
    if(!host?.alive || host.controllerId || host.possession || hasMagicShield(host) || hasStatus(host,'ccImmune'))return;
    cancelPendingAction(host);
    host.moveTarget=null; host.attackTargetId=null; host.recallEnd=null;
    host.controllerId=c.id;
    if (c.runes?.active.iron) c.runes.hardControl=true;
    world.pushVfx({type:'void',style:'enter',x:c.x,y:c.y,toX:host.x,toY:host.y,targetId:host.id,duration:.38});
    c.possession={hostId:host.id,entry:{x:c.x,y:c.y},start:world.elapsedTime,until:world.elapsedTime+3,rank,exit:{x:host.x,y:host.y}};
    c.attackTargetId=null;c.moveTarget=null;
    c.x=host.x;c.y=host.y;
    return;
  }
  if(slot==='Q'){
    const origin={x:c.x,y:c.y};
    Object.assign(c,getMovementDestination(world,c,aim.x,aim.y));
    world.pushVfx({type:'void',style:'shift',...origin,toX:c.x,toY:c.y,radius:ab.radius,duration:.64});
  }else if(slot==='E'){
    world.pushVfx({type:'void',style:'cone',x:c.x,y:c.y,angle:c.facing,radius:ab.range,halfAngle:ab.halfAngle,duration:.42});
  }
  const damage=getAbilityValues(c,slot,rank).damage;
  for(const enemy of areaTargets(world,c,ab.radius ?? ab.range)){
    if(slot==='E' && Math.cos(Math.atan2(enemy.y-c.y,enemy.x-c.x)-c.facing)+1e-9<Math.cos(ab.halfAngle))continue;
    const shield=hasMagicShield(enemy);
    const dealt=dealDamage(world,c,enemy,damage,'magic',{area:true,slot,hinders:slot==='E'});
    if(slot==='E' && dealt>0)voidWound(world,enemy,'fracture');
    if(slot==='E' && !shield)applyTimedEffect(enemy,{type:'slow',pct:ab.slowPct,remaining:1.5},c);
  }
}

export function updateVoid(world){
  for(const stone of world.voidStones){
    if(!stone.alive || world.elapsedTime+1e-9<stone.hatch)continue;
    const c=world.findUnitById(stone.ownerId);
    if(!c.alive){
      world.pushVfx({type:'void',style:'hatch',x:stone.x,y:stone.y,duration:.78});
      c.reformedAt=world.elapsedTime;
      Object.assign(c,{alive:true,respawnTimer:0,hp:computeUnitStats(c).maxHp*c.def.abilities.P.fraction,
        x:stone.x,y:stone.y,visualEvent:null,pendingAction:null,moveTarget:null,attackTargetId:null});
    }
    stone.alive=false;
  }
  world.voidStones=world.voidStones.filter(s=>s.alive);
  for(const c of world.champions){
    if(c.championId!=='azzann')continue;
    const link=c.possession;
    if(link){
      const host=world.findUnitById(link.hostId);
      if(host){c.x=host.x;c.y=host.y;}
      if(!host?.alive || !c.alive || world.elapsedTime+1e-9>=link.until){
        if(host){host.controllerId=null;host.moveTarget=null;host.attackTargetId=null;cancelPendingAction(host);}
        c.possession=null;
        if(c.alive){
          Object.assign(c,getMovementDestination(world,c,link.exit.x,link.exit.y));
          world.pushVfx({type:'void',style:'exit',x:host?.x ?? c.x,y:host?.y ?? c.y,toX:c.x,toY:c.y,duration:.58});
          if(host)voidWound(world,host,'soulTear');
          c.visualEvent={type:'cast',slot:'R',phase:'release',emerging:true,origin:{x:host?.x ?? c.x,y:host?.y ?? c.y},time:world.elapsedTime,duration:.28};
          if(host?.alive){
            const missing=computeUnitStats(host).maxHp-host.hp;
            dealDamage(world,c,host,getAbilityValues(c,'R',link.rank).damage+c.def.abilities.R.missingRatio[link.rank-1]*missing,'magic',{slot:'R'});
          }
        }
      }else if(!c.isPlayer){
        const targets=world.getEnemiesOf(c.team).filter(t=>t!==host && canTargetUnit(world,host,t));
        targets.sort((a,b)=>dist(host,a)-dist(host,b));
        host.attackTargetId=targets[0]?.id;link.exit={x:host.x,y:host.y};
      }
    }
    if(!c.auraNext)continue;
    const stats=computeUnitStats(c);
    if(!c.alive || c.hp<stats.maxHp*.15){stopAura(c);continue;}
    if(world.elapsedTime+1e-9<c.auraNext)continue;
    c.auraNext+=1;
    const rank=c.ranks.W,ab=c.def.abilities.W;
    if (world.elapsedTime+1e-9 >= c.auraDrainAt) {
      c.hp-=stats.maxHp*ab.drainRatio;
      c.auraDrainAt+=ab.drainInterval;
    }
    for(const enemy of areaTargets(world,c,ab.radius)){
      const ratio=ab.healthRatio[rank-1]+stats.abilityPower*.00005;
      const dealt=dealDamage(world,c,enemy,ab.baseDamage[rank-1]+ratio*computeUnitStats(enemy).maxHp,'magic',{area:true,isDoT:true,slot:'W'});
      if(dealt>0)voidWound(world,enemy,'fracture');
    }
    if(c.hp<stats.maxHp*.15)stopAura(c);
  }
}

export function voidWound(world,target,style){
  world.pushVfx({type:'void',style,targetId:target.id,x:target.x,y:target.y,
    targetKind:target.kind,championId:target.championId,duration:style==='soulTear'?.8:.32});
}
