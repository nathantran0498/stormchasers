let me,pointer,recall,flash,messageUntil=0;
const homePad=u=>u.team==='blue'?pad:turn(pad);
const atShop=u=>u.hp>0&&length(u.p,homePad(u))<=220;
const allCamps=[...habitats.values()];
function refresh(u){
 const next=levelStats(u);
 u.hp=Math.max(1,u.hp+next.maxHp-u.stats.maxHp);
 u.stats=next
}
function reward(u,gold,xp){
 u.gold+=gold;
 u.earned+=xp;
 u.xp+=xp;
 while(u.level<18&&u.xp>=getXpForNextLevel(u.level)){
  u.xp-=getXpForNextLevel(u.level++);
  refresh(u)
 }
}
function laneReward(a,v){
 if(v.kind)return;
 for(const h of battle.heroes){
  if(!h.hp||h.team===v.team)continue;
  const kill=h===a;
  if(!kill&&(v.id||length(h.p,v.p)>500))continue;
  const amount=kill?1:.3;
  reward(h,amount*(v.id?300:v.type==='caster'?13:v.type==='melee'?21:60),amount*(v.id?220:v.stats.xpReward??90))
 }
}
function purchase(u,key){
 if(battle.winner||!hunt.buyJungle(u,key,homePad(u)))return false;
 refresh(u);
 return true
}
function upgradeBot(u){
 for(let i=1;i<=3;i++)purchase(u,u.build+i)
}
function damageMob(u,b,slot){
 const h=b.camp;
 if(battle.winner||!u.hp||!battle.vision.sees(u.team,b)||h.state==='Returning'||h.deadUntil)return false;
 if(slot!==undefined){
  if(!hunt.useSmite(u,slot,b,battle.time))return false;
  flash={p:b.p,at:battle.time,damage:hunt.smiteDamage(u.level)}
 }else{
  const bonus=hunt.jungleItem(u)?.monsterBonus??0;
  b.hp=Math.max(0,b.hp-(u.stats.attackDamage+.45*u.stats.abilityPower)*(1+bonus)/b.maxHp)
 }
 battle.vision.reveal(u);
 h.focus=u;
 if(h.state==='Ready')h.state='Pursuing';
 if(h.bodies.every(body=>body.hp<=0)){
  if(!u.human)u.checked.set(h,battle.time+75);
  h.deadUntil=battle.time+(h.site.color?180:75);
  h.state='Dead';
  const xp=hunt.campXp(u,battle.heroes,!!h.site.color);
  reward(u,h.site.color?180:82,xp);
  if(u.human)notice('Camp cleared  +'+xp+' XP')
 }
 return true
}
function jungleTick(time,dt){
 for(const h of battle.heroes)if(time>40)h.gold+=3*Math.min(time-40,dt);
 for(const h of allCamps){
  if(h.deadUntil){
   if(time>=h.deadUntil){
    for(const b of h.bodies){b.hp=1;b.p=b.home}
    h.deadUntil=null;h.state='Ready';h.focus=null;h.cycle=0
   }
   continue
  }
  if(h.state==='Ready')continue;
  const u=h.focus;
  updateHabitat(h,dt,u?.hp?u.p:[Infinity,Infinity]);
  if(h.state==='Attacking'&&time>=(h.hitAt??0)){
   h.hitAt=time+(h.site.color?2.2:1.68);
   const dmg=(h.site.color?105:15)*100/(100+u.stats.armor);
   u.hp=Math.max(0,u.hp-dmg);
   if(!u.hp){u.respawnAt=time+6+u.level;u.pending=null;u.target=null}
  }
 }
 if(me.prey&&!inSight(me.prey))me.prey=null;
 if(me.hp&&me.prey?.hp&&destination&&length(heroP,me.prey.p)<=me.stats.attackRange+25)stopTravel();
 if(recall){
  if(!me.hp||me.hp<recall.hp||walking)recall=null;
  else if(time>=recall.end){me.p=heroP=pad;stopTravel();centerHero();recall=null}
  else recall.hp=me.hp
 }
}
// Reuse one path grid per team. Enemy turrets are exclusion circles
// for jungle rotations, while laners and minions use normal navigation.
function jungleGrid(team){
 battle.grids??={};
 return battle.grids[team]??=new TerrainNavigation(S,walls,forts.map(f=>
  f.kind==='tower'&&f.team!==team?{p:f.p,r:towerRange,get down(){return f.down}}:f
 ),navigation.inside)
}
function autopilot(u,goal,dt){
 const grid=jungleGrid(u.team);
 if(!u.path?.length||u.goal!==goal){
  if(u.goal===goal&&!u.path?.length&&battle.time<u.retryAt)return false;
  u.path=grid.path(u.p,goal,u.stats.radius);
  u.goal=goal;
  u.retryAt=battle.time+.5
 }
 if(!u.path.length)return false;
 const next=toward(u.p,u.path[0],dt*u.stats.moveSpeed);
 if(next===u.path[0])u.path.shift();
 moveMinion(u,next);u.moving=true;
 return true
}
function joinGank(u,dt){
 const call=u.gank,target=call.target;
 if(length(u.p,target.p)<=u.stats.attackRange)return false;
 // Follow a snapshot between replans, never build a route every frame.
 if(!call.goal||battle.time>=call.repath){
  if(!call.goal||length(call.goal,target.p)>48||!u.path?.length)call.goal=target.p.slice();
  call.repath=battle.time+.35
 }
 if(!autopilot(u,call.goal,dt)){
  u.gank=null;u.reviewAt=battle.time+5
 }
 return true
}
function laneSupport(u,dt){
 const focus=teamFocus(battle,u);
 if(focus){
  const d=length(u.p,focus.p);
  if(d<=u.stats.attackRange)return false;
  const next=toward(u.p,focus.p,dt*u.stats.moveSpeed);
  if(laneAllowed(u,next)&&navigation.clear(u.p,next,u.stats.radius)){
   moveMinion(u,next);u.moving=true;return true
  }
 }
 // Stage under the outer turret until the first wave catches up.
 if(!u.released){
  const front=nextTower(u.lane,u.team==='red'?'blue':'red');
  if(!front||battle.units.some(m=>!m.id&&m.team===u.team&&m.lane===u.lane&&u.dir*(m.s-u.s)>=0)){
   u.released=true
  }else if(length(u.p,front.p)<230){
   return !battle.heroes.some(v=>v.team!==u.team&&battle.vision.sees(u.team,v)&&length(u.p,v.p)<=u.stats.attackRange)
  }
 }
 return false
}
function controlHero(u,dt){
 if(!u.id)return false;
 if(u.human){
  u.p=heroP;u.face=face;u.moving=walking;u.step=walk/16%10;
  if(walking||recall){u.pending=null;return true}
 }else if(u.pending)return false;
 else if(u.position!=='Jungle')return laneSupport(u,dt);
 else{
  const tier=hunt.jungleItem(u)?.tier;
  if(u.hp<u.stats.maxHp*.33||!u.gank&&tier<3&&u.gold>=(tier===1?700:1500))u.returning=true;
  if(u.returning){
   if(!atShop(u)){autopilot(u,homePad(u),dt);return true}
   upgradeBot(u);
   if(u.hp<u.stats.maxHp*.95)return true;
   u.returning=false
  }
  if(u.gank)return joinGank(u,dt);
  if(u.stage){
   if(length(u.p,u.stage.goal)>45&&!autopilot(u,u.stage.goal,dt))u.stage=null;
   return true
  }
  // Scout known camp locations. Never route using an unseen camp's live state.
  u.checked??=new Map();
  if(!u.camp){
   u.camp=allCamps.filter(h=>!h.site.color&&(u.checked.get(h)??0)<=battle.time)
    .sort((a,b)=>length(a.site.p,u.p)-length(b.site.p,u.p))[0];
  }
  if(!u.camp)return true;
  u.prey=u.camp.bodies.find(b=>battle.vision.sees(u.team,b));
  if(!u.prey){
   if(length(u.p,u.camp.site.p)<=100||!autopilot(u,u.camp.site.p,dt)){
    u.checked.set(u.camp,battle.time+30);
    u.camp=null
   }
   return true
  }
 }
 const b=u.prey;
 if(b?.hp&&battle.vision.sees(u.team,b)&&b.camp.state!=='Returning'){
  const d=length(b.p,u.p);
  if(!u.human&&d<=hunt.SMITE.range&&b===b.camp.bodies[0]&&battle.time>=(u.smiteReady??0)){
   const damage=hunt.smiteDamage(u.level);
   if(b.hp*b.maxHp<=damage||b.hp===1)damageMob(u,b,u.inventory.findIndex(k=>hunt.jungleItems[k]));
   if(!b.hp)return true
  }
  if(d>u.stats.attackRange+25){
   if(!u.human)autopilot(u,b.home,dt);
   return true
  }
  u.face=Math.sign(b.p[0]-u.p[0])||u.face;
  if(battle.time>=u.ready){
   u.ready=battle.time+1/u.stats.attackSpeed;
   damageMob(u,b)
  }
  return true
 }
 u.prey=null;
 return !u.human
}
function underPointer(){
 if(!pointer)return;
 let nearest,dist=Infinity;
 for(const h of allCamps)for(const b of h.bodies){
  if(!inSight(b))continue;
  const [x,y]=screen(b.p),size=(h.site.color?150:65)*zoom;
  const d=Math.hypot(pointer[0]-x,pointer[1]-y+size*.65);
  if(b.hp&&d<size&&d<dist){dist=d;nearest=b}
 }
 return nearest
}
function drawHunt(){
 const b=underPointer();
 if(b){
  const [x,y]=screen(b.p);
  circle(c,x,y,45*zoom,length(me.p,b.p)<=400?'#ffcd74':'#b79e97',2);
  label(Math.ceil(b.hp*b.maxHp)+' HP',x,y+26,12)
 }
 if(flash&&visibleHere(flash.p)&&battle.time-flash.at<.48){
  const [x,y]=screen(flash.p),age=(battle.time-flash.at)/.48;
  c.save();c.globalAlpha=1-age;
  line(c,[[x-22,y-230],[x+8,y-154],[x-14,y-111],[x,y]],'#ffdb86',6);
  circle(c,x,y,8+age*55,'#ffe19f',3);
  label(String(flash.damage),x,y-94-30*age,18);
  c.restore()
 }
}
const statsText=item=>Object.entries(item.stats).map(([k,v])=>'+'+v+' '+k.toUpperCase()).join(' · ');
let shop;
function notice(text){$('hint').textContent=text;messageUntil=now+2}
function openStore(){
 if(me.position!=='Jungle')return notice('Jungle position required');
 if(!atShop(me))return notice('Return to your fountain to shop');
 if($('equipment-shop').open)return $('equipment-shop').close();
 shop.open({player:me})
}
function updateBelt(){
 const item=hunt.jungleItem(me),cd=Math.max(0,Math.ceil((me.smiteReady??0)-now));
 const damage=hunt.smiteDamage(me.level);
 const gold=Math.floor(me.gold);
 $('time').textContent=battle.winner?battle.winner.toUpperCase()+' VICTORY':Math.floor(now/60)+':'+String(Math.floor(now%60)).padStart(2,'0');
 $('progress').textContent='Lv '+me.level+' · '+Math.floor(me.xp)+' XP · '+gold+' G';
 if(!atShop(me)&&me.undoSlots?.length)shop.clearReceipts();
 if(shop?.dialog.open){
  if(!atShop(me)||battle.winner)shop.dialog.close();
  else if(me.lastLevel!==me.level)shop.render();
  else if(gold!==me.lastGold)shop.updateGold()
 }
 me.lastLevel=me.level;
 me.lastGold=gold;
 if(now>messageUntil)$('hint').textContent=me.hp?(recall?'Recalling · '+Math.ceil(recall.end-now):item?`Smite · Aim at monster · ${damage} true damage · ${hunt.SMITE.range} range`:'Right-click to move or hunt · WASD to move'):'Respawning · '+Math.ceil(me.respawnAt-now);
 const key=me.inventory.join('|')+':'+cd+':'+damage;
 if(me.belt===key)return;
 me.belt=key;
 Array.from($('inventory').children).forEach((btn,i)=>{
  const it=hunt.itemFor(me.inventory[i]);
  btn.draggable=!!it;btn.title=it?it.name+' · '+statsText(it)+(it.monsterBonus?` · Smite · ${damage} true damage`:''):'Empty slot';
  btn.innerHTML='<small>'+(i+1)+'</small>'+(it?beltArt(it.key):'')+(it?.monsterBonus?'<b>'+(cd?cd+'s':String(damage))+'</b>':'')
 })
}
function initHunt(){
 for(const h of allCamps)h.bodies.forEach((b,i)=>Object.assign(b,{kind:'monster',camp:h,maxHp:h.site.color?4800:i?220:800}));
 hero=draft.playerChampionId;overview=false;now=0;battle=true;resetMarch();
 document.body.classList.add('local');
 $('role').textContent=P[hero].name+' · '+me.position;
 $('shopKey').hidden=me.position!=='Jungle';
 $('shopKey').onclick=openStore;
 if(me.position==='Jungle')shop=createJungleShop($('equipment-shop'),me,()=>atShop(me)&&!battle.winner,purchase,refresh);
 $('leave').onclick=()=>window.frameElement.dispatchEvent(new Event('leave-match'));
 $('recall').onclick=()=>{
  if(!me.hp||battle.winner)return;
  stopTravel();me.prey=null;
  recall=recall?null:{end:now+8,hp:me.hp}
 };
 for(let i=0;i<6;i++){
  const btn=document.createElement('button');
  btn.ondragstart=e=>e.dataTransfer.setData('text/plain',String(i));
  btn.ondragover=e=>e.preventDefault();
  btn.ondrop=e=>{e.preventDefault();swapInventorySlots(me,Number(e.dataTransfer.getData('text/plain')),i)};
  $('inventory').append(btn)
 }
 board.onpointermove=e=>pointer=[e.clientX,e.clientY];
 board.onpointerleave=()=>pointer=null;
 board.onpointerdown=e=>{
  if(!me.hp||battle.winner||e.button!==2)return;
  pointer=[e.clientX,e.clientY];recall=null;
  me.prey=underPointer();
  if(me.prey&&length(me.p,me.prey.p)<=me.stats.attackRange+25)stopTravel();
  else walkTo(me.prey?.p??world(...pointer))
 };
 $('mini').oncontextmenu=e=>{
  e.preventDefault();
  if(!me.hp||battle.winner)return;
  const box=$('mini').getBoundingClientRect();
  me.prey=null;walkTo([(e.clientX-box.left)/box.width*S,(e.clientY-box.top)/box.height*S])
 };
 window.onkeydown=e=>{
  if(e.repeat||battle.winner)return;
  const k=e.key.toLowerCase();
  if(k==='p')return openStore();
  if($('equipment-shop').open)return;
  if(k==='b')return $('recall').click();
  if(/^[1-6]$/.test(k)){
   const slot=Number(k)-1;
   if(!hunt.jungleItems[me.inventory[slot]])return;
   const b=underPointer();
   if(!b||!damageMob(me,b,slot))notice('Smite requires a ready item and a monster within 400')
   else recall=null;
   return
  }
  if('wasd'.includes(k)){keys.add(k);me.prey=null}
 }
}
