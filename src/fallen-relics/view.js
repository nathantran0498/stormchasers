const $=id=>document.getElementById(id), board=$('map'),c=board.getContext('2d'),mc=$('mini').getContext('2d');
const P=pack.heroes, teamTint=t=>colors[t], center=[mid,mid];
let W,H,now=114,playing=true,hero='slayther',heroP=[4800,5150],cam=center.slice(),face=1,walk=0,walking=false,overview=true,zoom=pack.zoom,follow=true,ranges=true,showHits=false,measure=false,spot='Mid',keys=new Set(),drag,need=true,ready=false;
const cells=forts.concat(camps,pits);
const towers=forts.filter(s=>s.lane);
const dim=()=>Math.min(H-164,(W>1100&&H>700?W*.524:W*.95)),wide=()=>dim()/S;
const sy=()=>overview?1:pack.sy;
const Z=()=>overview?wide():zoom;
const screen=p=>[W/2+(p[0]-cam[0])*Z(),H/2+(p[1]-cam[1])*Z()*sy()];
const world=(x,y)=>[cam[0]+(x-W/2)/Z(),cam[1]+(y-H/2)/Z()/sy()];
const mapCache=canvas(1);
function label(txt,x,y,size=12,color='#ffe9b9',align='center'){
 c.save();c.font='600 '+size+'px Be, sans-serif';c.textAlign=align;c.textBaseline='middle';c.lineWidth=3;c.lineJoin='round';c.strokeStyle='#061321df';c.strokeText(txt,x,y);c.fillStyle=color;c.fillText(txt,x,y);c.restore()
}
// Keep collision overlays, tower ranges and depth-sorted scenery live.
function paintGround(a,l,t,r,b){
 a.fillStyle=backdrop;a.fillRect(l-3,t-3,r-l+6,b-t+6);
 a.fillStyle='#0a1e3f64';a.fillRect(l-3,t-3,r-l+6,b-t+6);
 a.drawImage(ground,-extra,-extra,extent,extent);
}
const landscape=new TerrainTiles(paintGround);
function groundLayer(a){
 a.fillStyle='#061627';a.fillRect(0,0,W,H);
 if(overview) {
  const d=dim(),x=(W-d)/2,y=(H-d)/2;
  let g=a.createRadialGradient(W*.48,H*.47,1,W*.48,H*.47,W*.76);
  g.addColorStop(0,'#173842');g.addColorStop(1,'#050e18');
  a.fillStyle=g;a.fillRect(0,0,W,H);
  a.strokeStyle='#99805a';a.lineWidth=1;a.strokeRect(x-6,y-6,d+12,d+12);
  for(const i of [0,1])for(const j of [0,1]){
   let u=x+i*d+(2*i-1)*6,v=y+j*d+(2*j-1)*6;
   line(a,[[u+(1-i*2)*49,v],[u,v],[u,v+(1-j*2)*49]],'#e8d199',3)
  }
  a.save();a.beginPath();a.rect(x,y,d,d);a.clip()
 }
 a.save();a.translate(W/2,H/2);a.scale(Z(),Z()*sy());a.translate(-cam[0],-cam[1]);
 const [l,t]=world(0,0),[r,b]=world(W,H);
 if(overview)paintGround(a,l,t,r,b);
 else landscape.draw(a);
 for(const {x,y,rx,ry} of brushes){
  if(x+rx*1.2<l||x-rx*1.2>r||y+ry*1.2<t||y-ry*1.5>b)continue;
  a.drawImage(grass,x-rx*192/166,y-ry*234/166,rx*384/166,ry*432/166)
 }
 if(showHits){
  for(const wall of walls)line(a,wall.pts,'#ff965aa6',wall.r*2);
  for(const obj of forts)if(obj.r){
   disk(a,...obj.p,obj.r,'#ffad56bf')
  }
 }
 if(overview)for(const route of routes){
  line(a,route.march.points,'#10232a70',66);line(a,route.march.points,'#ffebae9c',24);
 }
 a.restore();
 if(overview&&!showHits)for(const s of scenery)drawScenery(a,s);
 if(overview||showHits){
  for(const gate of passes){
   const [x,y]=screen(gate.p);
   if(x<0||y<0||x>W||y>H)continue;
   const span=overview?Math.max(5,wide()*100):Math.min(84,zoom*118);
   a.save();a.translate(x,y);a.rotate(Math.atan2(gate.normal[1]*sy(),gate.normal[0]));
   const color=gate.river?'#8bf5f5':'#ffdf90';
   for(const sign of [1,-1]){
    const chevron=[[sign*span*.44,-span*.54],[sign*span,0],[sign*span*.44,span*.54]];
    line(a,chevron,'#0c1a1de6',overview?4.8:6);line(a,chevron,color,overview?1.9:3)
   }
   a.restore()
  }
 }
 if(overview){
  a.fillStyle='#08192425';a.fillRect(0,0,W,H);a.restore()
 }
}
function medallion(x,y,r,col){
 halo(c,x,y,r*1.8,'#000712bb');disk(c,x,y,r+1,'#061523');circle(c,x,y,r,col,1.4)
}
function groundDecal(a,s){
 const [x,y]=screen(s.p),z=zoom;
 if(x<-490||y<-420||x>W+490||y>H+530)return;
 a.save();a.translate(x,y);a.scale(z,z);
 const {kind,team,cell}=s;
 if(kind==='pad'){
  a.scale(1,pack.sy);halo(a,0,0,220,colors[team]+'70');circle(a,0,0,174,colors[team],2);a.restore();return;
 }
 if(!kind){
  disk(a,0,0,152,'#06161484',.34);art(a,cell,0,0,362,.89);
  a.restore();return
 }
 if(kind==='core')a.drawImage(img[team+'core'],-160,-240,320,320);
 if(kind==='hall'){art(a,8,0,0,246,.84);halo(a,0,-75,60,colors[team]+'bd')}
 if(kind==='tower')a.drawImage(img[team+'tower'],-120,-290,240,300);
 a.restore()
}
function drawObjectUI(s,place){
 const a=c,[x,y]=screen(s.p),{kind,team,cell}=s;
 a.save();a.translate(x,y);a.scale(zoom,zoom);
 if(measure&&kind==='tower'){
  line(a,[[-130,-285],[-130,0]],'#ffeaaa',1.6);
  for(const y of [-285,0])line(a,[[-138,y],[-122,y]],'#ffeaaa',2);
  label('285 u',-144,-142,16,'#ffebae','right')
 }
 const h=kind==='core'?248:kind==='tower'?285:236;
 const anchor=y-h*zoom;
 a.translate(0,(place({x,y:anchor,w:51*zoom,above:32*zoom,below:3*zoom})-anchor)/zoom);
 if(baseDefense.guards.includes(s)&&!baseDefense.exposed(team,clockAt)){
  label('PROTECTED',0,-h-22,12,'#ffde92');
  a.strokeStyle='#ffde92';a.lineWidth=2;a.strokeRect(-50,-h-11,100,13)
 }
 a.fillStyle='#0b121a';a.fillRect(-48,-h-9,96,9);a.fillStyle=colors[team];a.fillRect(-46,-h-7,92*(s.hp??1200)/(s.maxHp??1200),5);
 a.restore()
}
function drawActorBase(s){
 const [x,y]=screen(s.p),isHero=!!s.id,main=s===me,tm=colors[s.team];
 c.save();c.translate(x,y);c.scale(zoom,zoom);
 disk(c,0,0,isHero?37:s.type==='super'?40:24,'#090e16a1',.37);
 if(isHero){
  c.save();c.scale(1,pack.sy);circle(c,0,0,32,main?'#ffda81':tm,3);
  if(main)circle(c,0,0,39,'#ffeb9077',2);c.restore();
 }
 c.restore()
}
// One shared atlas. Use a single world scale and register each planted
// foot to the same baseline, including the forward punch and recovery.
function drawSuper(u){
 const age=1/u.stats.attackSpeed-(battle?Math.max(0,(u.ready||0)-clockAt):u.cd);
 const attack=age<.56;
 const phase=attack?Math.floor(age/.14):Math.floor(u.step*.4);
 const row=(u.team==='blue'?0:2)+(attack?1:0);
 const left=[0,314,628,942,1254],top=[0,314,627,941,1254];
 const base=attack?[610,609,610,607]:[299,290,293,288];
 const pivot=attack?[155,455,763,1100]:[154,470,786,1100];
 const x=left[phase],y=top[row],w=left[phase+1]-x,h=top[row+1]-y;
 c.scale(.39,.39);
 c.drawImage(img.super,x,y,w,h,x-pivot[phase],y-base[phase]-(row>1?627:0),w,h)
}
function drawActor(s){
 const [x,y]=screen(s.p),id=s.id,main=s===me,isHero=!!id;
 c.save();c.translate(x,y);c.scale(zoom,zoom);
 c.scale(s.face??(s.team==='red'?-1:1),1);
 if(isHero && battle.vision.brushAt(s.p))c.globalAlpha*=.56;
 if(isHero)c.drawImage(img[id],s.moving?(1+Math.floor(s.step))*300:main&&walking?(Math.floor(walk/16)%10+1)*300:0,0,300,236,-150,-200,300,236);
 else if(s.type==='super')drawSuper(s);
 else c.drawImage(img[s.team+s.type],Math.floor(s.step)*160,0,160,140,-80,-110,160,140);
 c.restore();
}
function drawActorUI(s,place){
 const [x,y]=screen(s.p),id=s.id,main=s===me,isHero=!!id;
 const tm=colors[s.team],size=isHero?P[id].height:s.type==='super'?128:85.4;
 c.save();c.translate(x,y);c.scale(zoom,zoom);
 const h=size+(isHero?20:0),w=isHero?84:s.type==='super'?58:36;
 if(!isHero){
  const anchor=y-h*zoom;
  c.translate(0,(place({x,y:anchor,w:(w/2+4)*zoom,above:4*zoom,below:7*zoom})-anchor)/zoom)
 }
 if(s.type==='super'){
  c.strokeStyle='#fbd085';c.lineWidth=1.5;c.strokeRect(-w/2-3,-h-3,w+6,9)
 }
 c.fillStyle='#06111a';c.fillRect(-w/2-2,-h-2,w+4,isHero?16:7);
 c.fillStyle=main?'#3cdd9f':tm;c.fillRect(-w/2,-h,w*(s.stats?s.hp/s.stats.maxHp:1),isHero?9:4);
 if(isHero){
  if(!['meiko','lucius','azzann'].includes(id)){c.fillStyle='#4089de';c.fillRect(-42,-h+10,84,3)}
  medallion(-49,-h+6,10,'#d3b87d');label(String(s.level),-49,-h+6,10);
  label(P[id].name,0,-h-11,12,main?'#fff0c8':'#fff')
 }
 if(main&&measure){
  const x1=94;
  line(c,[[x1,-size],[x1,0]],'#ffeaaa',1.6);
  for(const y1 of [-size,0])line(c,[[x1-6,y1],[x1+10,y1]],'#ffeaaa',2);
  label(size+' u',x1+15,-size*.5,16,'#ffebae','left')
 }
 c.restore();
}
// Only the terrain is cached in the close-up view. All upright objects
// are ordered by the ground anchor, independent of scale or animation.
function drawScenery(a,s){
 const [x,y]=screen(s.p),sz=s.w*Z()*(overview?1.12:1);
 if(x<-sz*.5||x>W+sz*.5||y<-sz*.2||y>H+sz)return;
 a.save();a.translate(x,y);if(s.mirror)a.scale(-1,1);
 disk(a,0,0,sz*.42,'#07161057',.26);
 art(a,s.cell,0,0,sz);
 a.restore()
}
function visionOverlay(a){
 a.save();
 a.translate(W/2,H/2);a.scale(Z(),Z()*sy());a.translate(-cam[0],-cam[1]);
 drawFog(a,battle.vision.sources[me.team],battle.vision);
 a.restore();
}
function towerRanges(a){
 if(ranges){
  a.save();a.translate(W/2,H/2);a.scale(Z(),Z()*sy());a.translate(-cam[0],-cam[1]);
 for(const f of forts.filter(o=>o.kind==='tower'&&!o.down)){
  const col=colors[f.team],p=f.p;
  if(overview&&!f.lane)continue;
  a.save();a.translate(...p);

  circle(a,0,0,towerRange,'#06111fc0',overview?33:6);
  circle(a,0,0,towerRange,col,overview?17:3);
  a.restore()
 }
  a.restore()
 }
}
function drawWorld(main,members,extras=[]){
 const [x0,y0]=world(0,0),[x1,y1]=world(W,H);
 const actors=members.concat(extras,main||[]).filter(s=>
   s.p[0]>=x0-160&&s.p[0]<=x1+160&&s.p[1]>=y0-90&&s.p[1]<=y1+330&&inSight(s));
 const objects=cells.filter(s=>!s.down&&s.p[0]>=x0-850&&s.p[0]<=x1+850&&s.p[1]>=y0-840&&s.p[1]<=y1+1250);
 const list=actors.slice();
 for(const s of objects){
  const camp=habitats.get(s);
  if(camp && (camp.deadUntil || !camp.bodies.some(inSight)))continue;
  if(s.color)list.push(objectiveBody(s));
  else if(!s.kind)list.push(...campBodies(s).filter((b,i)=>b.health>0&&inSight(camp.bodies[i])));
  else if(s.kind!=='pad')list.push(s);
 }
 list.sort((a,b)=>a.p[1]-b.p[1]);
 for(const s of objects)if(s.kind==='pad')groundDecal(c,s);
 for(const boss of list)if(boss.color)bossGround(boss);
 const attacks=list.filter(s=>s.monster&&s.impact!==-1&&visibleHere(s.target));
 for(const s of attacks)strikeFX(s,true);
 for(const s of list)if(s.monster)beastShadow(s);
 for(const s of actors)drawActorBase(s);

 // Merge the already sorted forest with the small moving list, skipping
 // rows above the viewport. The atlas is transparent between branches.
 let i=0,end=showHits?0:scenery.length,hi=end;
 while(i<hi){
  const j=(i+hi)>>1;
  if(scenery[j].p[1]<y0-150)i=j+1;else hi=j;
 }
 function until(y){
  while(i<end&&scenery[i].p[1]<=y){
   const s=scenery[i++];
   if(s.p[0]>=x0-s.w/2&&s.p[0]<=x1+s.w/2)drawScenery(c,s)
  }
 }
 for(const s of list){
  until(s.p[1]);
  if(s.color)drawObjective(s);
  else if(s.monster)drawBeast(s);
  else if(s.id||s.step!==undefined)drawActor(s);else groundDecal(c,s);
  if(s===me)for(const boss of list)if(boss.color&&boss.target)bossHit(boss);
  if(s===me)for(const hit of attacks)strikeFX(hit,false);
 }
 until(y1+680);
 visionOverlay(c);
 const place=healthLayout(actors);
 for(const s of objects)if(s.kind&&s.kind!=='pad')drawObjectUI(s,place);
 neutralBars(list,actors,place);
 for(const s of actors)if(!s.id)drawActorUI(s,place);
 // HUD above every structure, ordered by the same foot depth as the sprites.
 for(const s of list)if(s.id)drawActorUI(s)
}

let miniGround;
function mini(){
 const k=332/S;
 if(!miniGround){
  miniGround=canvas(332);
  const layer=miniGround.getContext('2d');
  layer.drawImage(ground,extra*groundScale,extra*groundScale,S*groundScale,S*groundScale,0,0,332,332);
  layer.fillStyle='#08152144';layer.fillRect(0,0,332,332);
 }
 mc.clearRect(0,0,332,332);
 mc.drawImage(miniGround,0,0);
 mc.save();mc.scale(k,k);
 drawFog(mc,battle.vision.sources[me.team],battle.vision);
 mc.restore();
 for(const a of cells)if(!a.down)disk(mc,a.p[0]*k,a.p[1]*k,a.color?7:a.kind==='core'?6:3,colors[a.team]||a.color||'#dfba7b');
 for(const u of army)if((u.id||u.type==='super')&&inSight(u)){
  disk(mc,u.p[0]*k,u.p[1]*k,5,u.id?'#fff':'#ffe09e');
  disk(mc,u.p[0]*k,u.p[1]*k,3.5,colors[u.team])
 }
 const w=W/zoom*k,h=H/zoom/pack.sy*k;
 mc.lineWidth=2;mc.strokeStyle='white';mc.strokeRect(cam[0]*k-w/2,cam[1]*k-h/2,w,h);
 if(me.hp)disk(mc,heroP[0]*k,heroP[1]*k,6,'#fff4ae')
}
function draw(){
 const members=advanceMarch(now);
 battle.vision.update(members,forts);
 updateBelt();
 groundLayer(c);
 towerRanges(c);
 drawWorld(null,members);
  for(const hall of baseDefense.halls)if(hall.down){
   const [x,y]=screen(hall.p);
   medallion(x,y,20,colors[hall.team]);label(Math.ceil(hall.restoreAt-clockAt)+'s',x,y,12)
  }
 drawBattle();
 travelOverlay();
 drawHunt();
 mini()
}
function resize(){
 W=board.width=innerWidth;H=board.height=innerHeight;need=true
}
function info(){need=true}
function centerHero(){overview=false;follow=true;cam=heroP.slice();info()}
function tick(t){
 const dt=Math.min(.09,(t-last)/1000);
 if(dt<.027){requestAnimationFrame(tick);return}
 last=t;
 if(playing&&!battle?.winner)now+=dt;
 let dx=+keys.has('d')-keys.has('a'),dy=+keys.has('s')-keys.has('w');
 walking=false;
 if(me.hp&&playing)travelTick(dt,dx||dy);
 if(me.hp&&playing&&!overview&&(dx||dy)){
  const sp=dt*P[hero].speed/Math.hypot(dx,dy);
  const start=heroP.slice();
  for(const [axis,v] of [dx,dy].entries()){
   const q=heroP.slice();q[axis]+=v*sp;
   if(navigation.clear(heroP,q,P[hero].radius))heroP=q;
  }
  let d=length(start,heroP);walk+=d;walking=d>.01;
  if(dx)face=Math.sign(dx);
  if(follow){cam=heroP.slice();need=true}
 }
 idleSeconds+=dt;
 const animating=false;
 if(playing||walking||need||wasWalking||animating)draw();wasWalking=walking;
 requestAnimationFrame(tick)
}
let last=0,wasWalking=false;
async function init(){
 await Promise.all(Object.entries(pack.images).map(async ([key,val])=>{let a=new Image();a.src=val;await a.decode();img[key]=a}));
 const ff=new FontFace('Be','url('+pack.font+')');await ff.load();document.fonts.add(ff);

 initHunt();
 board.oncontextmenu=e=>e.preventDefault();
 board.onwheel=e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.001),.35,1.6);need=true};
 window.onkeyup=e=>keys.delete(e.key.toLowerCase());window.onblur=()=>keys.clear();window.onresize=resize;
 scenery=[];bake();scenery.sort((a,b)=>a.p[1]-b.p[1]);
 resize();info();draw();$('start').remove();ready=true;requestAnimationFrame(tick)
}
init().catch(e=>{$('start').textContent=e.message;console.error(e)});
