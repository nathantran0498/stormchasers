import {TURRET_ATTACK_RANGE} from '../data/constants.js';

const hp=u=>u.hp/u.stats.maxHp;
const distance=(a,b)=>Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1]);
const covered=(battle,u)=>battle.towers.some(t=>!t.down && t.team===u.team &&
  distance(t,u)<=TURRET_ATTACK_RANGE+45);

// Only observations shared by this team may start or sustain a call.
// Use the nearby ally's lane, not the victim's draft assignment.
export function opportunity(battle,j,target,active=false){
  if(!battle.vision.sees(j.team,target)||covered(battle,target))return null;
  const d=distance(j,target);
  if(d>2500)return null;
  let ally=null,pressure=0,support=0;
  for(const h of battle.heroes){
    if(h===j||!h.hp)continue;
    if(h.team!==j.team){
      if(battle.vision.sees(j.team,h)&&distance(h,target)<630)pressure++;
    }else if(h.position!=='Jungle' && hp(h)>.22 && distance(h,target)<(active?620:480)){
      support++;
      if(!ally||distance(h,target)<distance(ally,target))ally=h;
    }
  }
  if(!ally||pressure>support+1||pressure>support&&hp(target)>.45)return null;
  const wave=battle.units.filter(m=>!m.id&&m.team!==j.team&&battle.vision.sees(j.team,m)&&distance(m,target)<380);
  if(wave.length>5&&hp(target)>.4)return null;
  const score=2*(1-hp(target))+(1-hp(ally))+.5*(support+1-pressure)-d/1800-wave.length*.08;
  return {target,lane:ally.lane,score};
}

// Approach an upcoming wave clash using only friendly positions. Wait at
// a river entrance, never at a hidden opponent's actual position.
function stageRotation(battle,j){
  if(j.stage||battle.time<(j.stageReady??0))return;
  let best=2500;
  for(const ally of battle.heroes){
    if(ally.team!==j.team||ally.position==='Jungle'||!ally.released||hp(ally)<.5)continue;
    const path=ally.lane.march,center=path.at(path.total/2);
    const gap=distance(ally,{p:center}),travel=distance(j,{p:center});
    if(gap>1700||travel+gap*.3>=best)continue;
    best=travel+gap*.3;
    const patch=battle.vision.brushes.find(b=>Math.hypot(b.x-center[0],b.y-center[1])<600);
    const goal=patch?[patch.x,patch.y]:center;
    j.stage={ally,goal,until:battle.time+travel/j.stats.moveSpeed+4};
  }
  if(j.stage){
    j.camp=j.prey=j.path=null;
    j.stageReady=battle.time+35;
  }
}

export function planGanks(battle){
  for(const j of battle.heroes){
    if(j.human||j.position!=='Jungle')continue;
    const now=battle.time,call=j.gank;
    if(j.stage&&(now>=j.stage.until||!j.stage.ally.hp||hp(j)<.45||j.returning))j.stage=null;
    if(call){
      if(j.hp && !j.returning && hp(j)>.32 && now<call.until &&
         battle.vision.sees(j.team,call.target)&&!covered(battle,call.target)){
        if(now<j.reviewAt)continue;
        j.reviewAt=now+.3;
        const check=opportunity(battle,j,call.target,true);
        if(check?.lane===call.lane)continue;
      }
      j.gank=null;
      j.path=null;
      j.reviewAt=now+5;
      continue;
    }
    if(!j.hp||j.returning||hp(j)<.55||now<(j.reviewAt??0))continue;
    j.reviewAt=now+.4;
    // Secure a nearly cleared camp. A fresh camp can reset if the
    // adjacent wave is about to clash or a visible fight needs help.
    if(j.camp?.focus===j && ['Attacking','Pursuing'].includes(j.camp.state)){
      const remaining=(j.camp.bodies??[]).reduce((sum,b)=>
        sum+(battle.vision.sees(j.team,b)?b.hp*b.maxHp:0),0);
      if(remaining<=j.stats.attackDamage*4||!remaining)continue;
    }
    let best=null;
    for(const enemy of battle.heroes){
      if(enemy.team===j.team)continue;
      const option=opportunity(battle,j,enemy);
      if(option&&(!best||option.score>best.score))best=option;
    }
    if(!best){stageRotation(battle,j);continue;}
    j.stage=null;
    j.gank={...best,until:now+12};
    j.camp=j.prey=j.path=null;
  }
}

export function teamFocus(battle,u){
  if(!u.id||u.human||hp(u)<=.22)return null;
  for(const j of battle.heroes){
    if(!j.gank||!j.hp||j.team!==u.team||j.returning)continue;
    const {lane,target}=j.gank;
    if(!battle.vision.sees(u.team,target)||covered(battle,target))continue;
    if(j===u || (lane===u.lane && distance(j,target)<650 && distance(u,target)<480))return target;
  }
  return null;
}
