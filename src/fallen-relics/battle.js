function battleNext(u){
 return nextStructure(u.lane,u.team,u.p)||forts.find(f=>f.kind==='core'&&f.team!==u.team&&!f.down)
}
function battleMove(u,target,step){
 if(u.human)return;
 const path=u.lane.march,r=u.stats.radius;
 const remain=u.dir===1?path.total-u.s:u.s;
 if(!target&&remain<=160){
  target=battleNext(u);
  if(!target||length(target.p,u.p)<=u.stats.attackRange+(u.id?0:.45*target.r))return;
 }
 if(target){
  const q=toward(u.p,target.p,step);
  if((target.lane===u.lane||laneAllowed(u,q))&&navigation.clear(u.p,q,r)){moveMinion(u,q);return}
 }
 // Return to the saved station before advancing around the next plinth.
 const at=path.at(u.s);
 if(length(at,u.p)>step){moveMinion(u,toward(u.p,at,step));return}
 u.s=clamp(u.s+u.dir*step,150,path.total-150);
 moveMinion(u,path.at(u.s))
}
function deploy(h){
 const {team,lane,slot,id}=h;
 const dir=team==='blue'?1:-1,stats=levelStats(h);
 const s=dir===1?160+slot*92:lane.march.total-160-slot*92;
 Object.assign(h,{stats,s,dir,face:dir,hp:stats.maxHp,p:lane.march.at(s),ready:0,step:0,padAt:null,respawnAt:null});
 if(h.human||h.position==='Jungle')h.p=team==='blue'?pad:turn(pad);
 h.stage=h.gank=null;h.path=null;h.camp=null;h.prey=null;h.returning=false;
 if(h.human){recall=null;heroP=h.p;stopTravel();cam=heroP.slice();follow=true}
 army.push(h)
}
function startBattle(){
 battle=new LaneCombat(forts,baseDefense,{
  walls,brushes,plan:planGanks,focus:u=>teamFocus(battle,u),
  next:battleNext,control:controlHero,defeat:laneReward,
  front:(name,team)=>nextTower(routes.find(l=>l.name===name),team==='blue'?'red':'blue'),
  allowed:(u,v)=>u.gank?.target===v||u.lane===v.lane||laneAllowed(u,v.p),
  move:battleMove,
  changed:()=>{navigation.revision++;need=true}
 });
 battle.heroes=[];
 const ids=[draft.playerChampionId,...draft.allies,draft.enemyChampionId,...draft.opponents];
 ids.forEach((id,i)=>{
  const position=draft.lanes[i],team=i<5?'blue':'red';
  const h={mode:'5v5',id,team,position,level:1,xp:0,earned:0,gold:500,inventory:[],human:i===0,
   lane:routes.find(l=>l.name===position)||(position==='Support'?routes[2]:routes[1]),slot:position==='Support'?1:0};
  battle.heroes.push(h);
  deploy(h);
  if(h.human)me=h;
  else if(position==='Jungle'){
   const role=getRole(id);
   h.build=role==='Tank'?'hp':role==='Mage'?'ap':'ad';
   upgradeBot(h)
  }
 })
 battle.vision.update(army,forts);
}
function battleTick(time){
 for(const h of battle.heroes)if(h.respawnAt&&time>=h.respawnAt)deploy(h);
 jungleTick(time,time-battle.time);
 battle.tick(time,army,battle.heroes);
 army=army.filter(u=>u.hp>0);
 if(battle.winner){playing=false;now=time;info()}
}
function visibleHere(p){return battle.vision.covers(me.team,p)}
function inSight(u){return battle.vision.sees(me.team,u)}
function drawBattle(){
 for(const t of battle.towers){
  if(t.down||!t.target?.id||!inSight(t.target))continue;
  const [x,y]=screen(t.p),[tx,ty]=screen(t.target.p);
  const col=colors[t.team];
  line(c,[[x,y-205*zoom],[tx,ty-53*zoom]],col+'99',1.5);
  circle(c,tx,ty-53*zoom,17*zoom,col,2)
 }
 for(const shot of battle.shots){
  if(!visibleHere(shot.p))continue;
  const [x,y]=screen(shot.p),r=(shot.a.kind?9:5)*zoom;
  disk(c,x,y-54*zoom,r+2,colors[shot.a.team]);disk(c,x,y-54*zoom,r*.65,'#fff8dc')
 }
 for(const h of battle.impacts){
  if(!visibleHere(h.p))continue;
  const [x,y]=screen(h.p),p=(clockAt-h.at)/.18;
  circle(c,x,y-50*zoom,(6+p*24)*zoom,colors[h.team],3*(1-p))
 }
}
