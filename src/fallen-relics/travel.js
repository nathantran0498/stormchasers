const navigation=new TerrainNavigation(S,walls,forts,([x,y],r)=>
 Math.min(x,y,S-x,S-y)>=r+125 && Math.min(x+y,2*S-x-y)>=1650+1.42*r);

let destination=null,waypoints=[],plannedAt=-1,plannedRadius=0,ice=null;
function stopTravel(){
 destination=null;waypoints=[];need=true
}
function walkTo(p){
 if(overview)return;
 destination=p;plannedAt=-1;need=true
}
function placeIce(p){
 if(battle||overview||!navigation.clear(p,p,pack.pillar.coreRadius))return;
 ice={...pack.pillar,kind:'pillar_of_ice',alive:true,x:p[0],y:p[1],elapsed:0};
 navigation.setZones([ice]);need=true
}
function travelTick(dt,manual){
 const r=P[hero].radius;
 if(ice){
  ice.elapsed+=dt;
  if(ice.elapsed>=ice.duration){ice=null;navigation.setZones([]);need=true}
 }
 if(overview)return;
 if(!navigation.clear(heroP,heroP,r)){
  heroP=navigation.nearest(heroP,r)??heroP;
  plannedAt=-1;need=true;
  if(follow)cam=heroP.slice()
 }
 if(manual){stopTravel();return}
 if(!destination)return;
 if(plannedAt!==navigation.revision||plannedRadius!==r){
  plannedAt=navigation.revision;plannedRadius=r;
  waypoints=navigation.path(heroP,destination,r)
 }
 let budget=dt*P[hero].speed;
 while(waypoints.length&&budget>0){
  const q=toward(heroP,waypoints[0],budget);
  if(!navigation.clear(heroP,q,r)){stopTravel();return}
  const d=length(heroP,q);
  if(Math.abs(q[0]-heroP[0])>.1)face=Math.sign(q[0]-heroP[0]);
  walk+=d;walking=true;budget-=d;heroP=q;
  if(q===waypoints[0])waypoints.shift();else break
 }
 if(follow&&walking){cam=heroP.slice();need=true}
 if(!waypoints.length)stopTravel()
}
function travelOverlay(){
 if(ice){
  const [x,y]=screen([ice.x,ice.y]),r=ice.coreRadius*zoom;
  disk(c,x,y,r,'#4fbbefc9',pack.sy);
  line(c,[[x-r,y],[x-r*.35,y-r*2.7],[x+r,y],[x,y-r*1.4],[x-r,y]],'#bdf7ff',3)
 }
 if(!waypoints.length)return;
 c.save();c.setLineDash([5,7]);
 line(c,[heroP,...waypoints].map(screen),'#b7f7d4b0',2);c.restore();
 circle(c,...screen(waypoints.at(-1)),10,'#96ffca',2)
}
