// Live map study. Keep spawn coordinates immutable for the minimap and reset.
const habitats=new Map(neutrals.map(site=>{
 const offsets=site.color?[]:species[site.cell].partners;
 const bodies=[[0,0],...offsets].map(([x,y])=>{
  const home=[site.p[0]+x,site.p[1]+y];
  return {home,p:home,hp:1}
 });
 return [site,{site,bodies,radius:site.color?600:450,range:site.cell===6?600:site.color?260:185,
  state:'Ready',cycle:0}];
}));
let selected=null;
function clearWalk(a,b,r){
 const steps=Math.ceil(length(a,b)/18);
 for(let i=1;i<=steps;i++)if(blocked(mix(a,b,i/steps),r))return false;
 return true
}
function toward(a,b,d){
 const dist=length(a,b);
 return dist<=d?b:mix(a,b,d/dist)
}
// Stance anchors in sheet pixels, shared scale across every pose. Each pair
// of rows is one complete stride, first approaching, then moving away.
const gaits={
 3:{stride:142,width:261,feet:[282,596,905,1222]},
 4:{stride:162,width:252,feet:[289,603,911,1226]},
 5:{stride:118,width:272,feet:[296,604,916,1230]},
 7:{stride:202,width:284,feet:[292,605,911,1220]}
};
function trackSteps(body,cell,index){
 const g=gaits[cell],a=body.previous,b=body.p;
 body.previous=b;
 body.running=false;
 if(!g||!a)return;
 const dist=length(a,b);
 if(dist<.001)return;
 const dx=(b[0]-a[0])/dist,dy=(b[1]-a[1])/dist;
 // Retain the old quadrant near the axis, avoiding rapid sprite flips.
 if(!body.side||Math.abs(dx)>.16)body.side=dx>0?-1:1;
 if(body.away===undefined||Math.abs(dy)>.15)body.away=dy<0;
 body.phase=((body.phase??index*.29)+dist/(g.stride*(index ? .72 : 1)))%1;
 body.running=true;
}
function drawStride(k,body,d){
 const g=gaits[k],n=Math.floor(8*body.phase),row=(body.away?2:0)+(n>>2);
 const col=n%4,left=[0,316,628,941][col],top=[0,299,618,930][row];
 const w=[315,310,310,313][col],h=[299,618,930,1254][row]-top;
 const scale=d/g.width;
 c.save();c.scale(body.side*scale,scale);
 c.drawImage(img['run'+k],left,top,w,h,-w/2,top-g.feet[row]+g.width*.103,w,h);
 c.restore()
}
function updateHabitat(h,dt,player){
 if(h.state==='Ready')return;
 for(const b of h.bodies)b.previous=b.p;
 stepHabitat(h,dt,player);
 if(h.state==="Ready"){for(const b of h.bodies)b.running=false;return}
 h.bodies.forEach((b,i)=>trackSteps(b,h.site.cell,i))
}
function stepHabitat(h,dt,player){
 const {site,bodies,radius,range}=h;
 if(h.state==='Ready')return;
 if(length(player,site.p)>radius)h.state='Returning';
 if(h.state==='Returning'){
  let arrived=true;
  for(const b of bodies){
   b.p=toward(b.p,b.home,dt*410);
   if(b.p!==b.home)arrived=false
  }
  if(arrived){
   for(const b of bodies)b.hp=1;
   h.state='Ready'
  }
  h.cycle=0;return
 }
 const dist=length(bodies[0].p,player);
 if(dist<=range){
  h.state='Attacking';h.cycle=(h.cycle+dt)%(site.color?2.2:1.68);
  return
 }
 h.state='Pursuing';h.cycle=0;
 if(site.cell===6)return;
 const leader=bodies[0],next=toward(leader.p,player,Math.min(dist-range+1,dt*(site.color?165:238)));
 const offset=[next[0]-site.p[0],next[1]-site.p[1]];
 for(const [i,b] of bodies.entries()){
  const q=i?b.home.map((v,j)=>v+offset[j]):next;
  const p=toward(b.p,q,dt*245);
  // Only enter positions with a clear straight route back to spawn.
  const r=site.color?79:i?17:29;
  if(length(p,site.p)<=radius&&clearWalk(b.p,p,r)&&clearWalk(b.home,p,r))b.p=p
 }
}
const baseDefense=new BaseDefenses(forts);
function defenses(lane,team){
 lane.enemyTowers??={};return lane.enemyTowers[team]??=towers.filter(s=>s.team!==team&&s.lane===lane.name)
}
function held(lane,team){return defenses(lane,team).some(t=>!t.down)}
function nextStructure(lane,team,p){
 const tower=nextTower(lane,team);
 if(tower)return tower;
 const hall=baseDefense.opposingHall(lane.name,team);
 if(!hall.down)return hall;
 let nearest=null;
 for(const g of baseDefense.guards){
  if(g.team===team||g.down)continue;
  if(!nearest||length(g.p,p)<length(nearest.p,p))nearest=g
 }
 return nearest
}
function nextTower(lane,team){
 return defenses(lane,team).filter(t=>!t.down).at(-1)
}
function laneAllowed(u,p){
 if(!held(u.lane,u.team))return true;
 const d=pathDist(p,u.lane.points);
 return d<=laneWidth/2-u.stats.radius&&routes.every(l=>l===u.lane||pathDist(p,l.points)>=d)
}
let battle=null,army=[],clockAt=0;
function resetMarch(){
 army=[];clockAt=0;
 baseDefense.reset();
 if(battle)startBattle();
 if(typeof navigation!=='undefined')navigation.revision++;
 need=true
}
function spawnBetween(a,b){
 const cfg=pack.waves;
 if(b<cfg.initialDelay)return;
 const start=Math.max(0,Math.floor((a-cfg.initialDelay)/cfg.spawnInterval));
 for(let w=start;w*cfg.spawnInterval+cfg.initialDelay<=b;w++){
  const waveTime=cfg.initialDelay+w*cfg.spawnInterval;
  for(let i=0;i<5;i++){
   if(i===4&&(w+1)%cfg.siegeEvery)continue;
   const at=waveTime+i*cfg.spawnStaggerSeconds;
   if(at<=a||at>b)continue;
   for(const lane of routes)for(const team of teams){
    const dir=team==='blue'?1:-1;
    function spawn(type,offset){
     let stats=type==='super'?SUPER_MINION:pack.units[type];
     if(battle&&type!=='super'){
      const tpl=fightMinions[type];
      stats={...tpl,maxHp:Math.round(tpl.maxHp+tpl.hpGrowthPerMinute*waveTime/60),attackDamage:Math.round(tpl.attackDamage+tpl.adGrowthPerMinute*waveTime/60)}
     }
     const s=dir===1?offset:lane.march.total-offset;
     army.push({type,team,lane,route:lane.name,wave:w+1,stats,hp:stats.maxHp,s,dir,p:lane.march.at(s),face:dir,cd:0,step:0,aggro:0})
    }
    if(i===0&&baseDefense.reinforce(lane.name,team,waveTime))spawn('super',262);
    spawn(i===0?'melee':i===4?'siege':'caster',150)
   }
  }
 }
}
function moveMinion(u,p){
 const d=length(u.p,p);
 if(d>.001){u.face=Math.sign(p[0]-u.p[0])||u.face;u.step=(u.step+d/14)%10;u.p=p}
}
function advanceMarch(t){
 if(t+1e-9<clockAt)resetMarch();

 while(clockAt<t&&!battle?.winner){
  const end=battle?(Math.round(clockAt*30)+1)/30:Math.min(clockAt+.1,t);
  if(end>t+1e-9)break;
  spawnBetween(clockAt,end);
  if(baseDefense.restore(end)){
   if(typeof navigation!=='undefined')navigation.revision++;
   need=true
  }
  battleTick(end);
  clockAt=end;
 }
 return army
}
