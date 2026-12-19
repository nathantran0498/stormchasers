const registeredFrames={
3:[
  [ 35, 37, 257, 254],
  [ 348, 52, 267, 239],
  [ 659, 75, 263, 216],
  [ 965, 68, 266, 223],
  [ 16, 367, 285, 235],
  [ 317, 351, 297, 219],
  [ 631, 370, 298, 218],
  [ 975, 360, 263, 241],
  [ 29, 654, 270, 261],
  [ 341, 661, 265, 254],
  [ 657, 664, 267, 252],
  [ 966, 667, 273, 249],
  [ 28, 991, 273, 238],
  [ 333, 1023, 280, 192],
  [ 637, 1046, 292, 170],
  [ 945, 1060, 298, 151]
],
4:[
  [ 49, 49, 238, 228],
  [ 363, 45, 218, 229],
  [ 661, 37, 242, 237],
  [ 987, 13, 224, 259],
  [ 69, 300, 205, 285],
  [ 346, 359, 245, 234],
  [ 660, 377, 248, 215],
  [ 978, 358, 244, 226],
  [ 44, 657, 233, 234],
  [ 364, 659, 238, 233],
  [ 673, 671, 242, 225],
  [ 990, 658, 224, 234],
  [ 40, 978, 238, 227],
  [ 350, 1002, 249, 200],
  [ 641, 1046, 281, 166],
  [ 950, 1066, 296, 150]
],
5:[
  [ 31, 21, 263, 267],
  [ 346, 30, 259, 250],
  [ 656, 40, 248, 238],
  [ 974, 46, 233, 231],
  [ 12, 362, 285, 228],
  [ 342, 346, 263, 217],
  [ 669, 321, 247, 264],
  [ 974, 339, 242, 238],
  [ 31, 660, 259, 255],
  [ 369, 661, 230, 251],
  [ 677, 660, 235, 250],
  [ 1003, 656, 225, 251],
  [ 52, 974, 243, 243],
  [ 339, 1004, 269, 216],
  [ 637, 1029, 280, 193],
  [ 948, 1047, 294, 179]
],
}
// Seconds on a separate preview clock. The lane time slider does not drive combat.
const species={
 3:{d:158,partners:[[-120,-96],[136,48]],wind:[0,.08,.16,.27,.35,.43,.51,.71,.85],hit:.46,leap:21,reach:96},
 4:{d:219,partners:[],wind:[0,.12,.26,.38,.51,.71,.79,.99,1.14],hit:.79,leap:0,reach:45},
 5:{d:158,partners:[[135,46]],wind:[0,.08,.17,.34,.44,.52,.61,.79,.99],hit:.54,leap:7,reach:104}
};
// Open the unobstructed side of each camp from the menu. Map clicks retain the chosen location.
const neutrals=camps.concat(pits);
const demoCamp=null;
function actionAt(mode,t){
 if(t<0||!mode)return ['idle',0];
 if(mode!=='all')return [mode,t];
 if(t<.28)return ['idle',0];
 if(t<3.05)return ['attack',(t-.28)%1.4];
 if(t<5.05)return ['stun',t-3.05];
 return ['death',t-5.05];
}
const smooth=u=>(u=clamp(u,0,1),u*u*(3-2*u));
function campBodies(s){
 const cfg=species[s.cell],h=habitats.get(s),live=s!==demoCamp,active=!live||h.state==='Attacking';
 const party=[[0,0],...cfg.partners];
 return party.map(([dx,dy],i)=>{
  const d=i?89:cfg.d,origin=live?h.bodies[i].p:[s.p[0]+dx,s.p[1]+dy];
  const [action,t]=actionAt(active?'attack':'',h.cycle-i*.107);
  const target=inSight(h.focus)?h.focus.p:origin,dist=length(origin,target);
  const flipX=active&&target[0]>origin[0]?-1:1;
  let frame=0,p=origin,lift=0,alpha=1,stun=0,impact=-1;
  if(action==='attack'&&t<cfg.wind[8]){
   frame=cfg.wind.findLastIndex(v=>v<=t);
   const u=t/cfg.hit;
   const spring=smooth((u-.51)/.5),returning=smooth((t-cfg.hit-.042)/(cfg.wind[8]-cfg.hit-.042));
   const reach=Math.max(0,Math.min(i?186:cfg.reach,dist-d*.48));
   const travel=reach*spring*(1-returning)-10*Math.sin(Math.PI*clamp(u/.62,0,1));
   p=mix(origin,target,travel/Math.max(1,dist));
   lift=cfg.leap*Math.sin(Math.PI*clamp((u-.51)/.64,0,1))*(i?.6:1);
  }
  if(action==='attack'&&target!==origin&&dist<(i?304:249)){
   const dt=t-cfg.hit;
   if(dt>=[-.06,0,-.12][s.cell-3]&&dt<[.37,.52,.4][s.cell-3])impact=dt;
  }else if(action==='stun'&&t<1.76){
   frame=[8,9,10,9,11,9,10,9,11,9,10,9,1][Math.floor(t/1.76*13)];
   stun=Math.min(smooth(t/.08),smooth((1.76-t)/.18));
   p=[origin[0]+flipX*(Math.sin(t*9)*3+10*Math.sin(Math.PI*clamp(t/.29,0,1)))*stun,origin[1]];
  }else if(action==='death'){
   frame=t<.095?8:t<.23?12:t<.39?13:t<.54?14:15;
   alpha=1-smooth((t-1.34)/.66);
   p=[origin[0]+flipX*11*smooth(t/.4),origin[1]];
  }
  if(live){
   if(length(p,s.p)>h.radius||!clearWalk(origin,p,15))p=origin;
  }
  const gait=live&&h.bodies[i].running?h.bodies[i]:null;
  const health=action==='death'?0:(s.health?.[i]??h.bodies[i].hp);
  return {p,target,gait,monster:s.cell,health,name:i?'':s.name,d,frame,flipX,alpha,lift,stun,impact,t,action};
 });
}
function beastShadow(s){
 if(!s.alpha)return;
 const [x,y]=screen(s.p);c.save();c.globalAlpha=s.alpha*(1-s.lift/50);
 disk(c,x,y,s.d*zoom*.42,'#04111593',.32);c.restore();
}
function drawBeast(s){
 if(!s.alpha)return;
 const {monster:k,d,frame:f,t}=s;
 if(s.gait){
  c.save();c.translate(...screen(s.p));c.scale(zoom,zoom);
  drawStride(k,s.gait,d);c.restore();return
 }
 const [l,top,w,h]=registeredFrames[k][f];
 const scale=d/registeredFrames[k][0][2];
 c.save();c.translate(...screen(s.p));c.scale(zoom*s.flipX,zoom);c.globalAlpha=s.alpha;
 const baseline=d*.105-s.lift;
 c.drawImage(img['camp'+k],l-3,top-3,w+6,h+6,-(w/2+3)*scale,baseline-(h+3)*scale,(w+6)*scale,(h+6)*scale);
 if(s.stun){
  c.save();c.globalAlpha*=s.stun;c.translate(-d*(k===4?.03:.19),-d*(k===4?1:.97));
  const r=d*.185;
  circleOrbit(r);
  for(let i=0;i<3;i++){
   const a=t*5+i*T/3;
   c.save();c.translate(Math.cos(a)*r,Math.sin(a)*r*.26);c.rotate(a*.44);
   const sz=d*(.049+.008*Math.sin(a));
   halo(c,0,0,sz*1.8,'#ffae1b99');
   c.beginPath();for(let j=0;j<10;j++){
    const b=T*j/10,radius=j%2?sz*.46:sz;c.lineTo(Math.sin(b)*radius,-Math.cos(b)*radius)
   }
   c.closePath();c.lineWidth=1.4;c.strokeStyle='#723811';c.stroke();c.fillStyle='#ffed99';c.fill();c.restore()
  }
  c.restore()
 }
 if(s.action==='death'&&t>.36&&t<.81){
  const u=(t-.36)/.45;
  c.globalAlpha*=.47*(1-u);
  for(let i=0;i<12;i++){
   const a=i*2.4;
   halo(c,Math.cos(a)*d*(.33+u*.27),d*(.09*Math.sin(a)-.16*u),d*(.06+u*.12),'#d4bf97c0')
  }
 }
 c.restore()
}
function circleOrbit(r){
 c.strokeStyle='#ffe199bb';c.lineWidth=1.3;c.beginPath();c.ellipse(0,0,r,r*.26,0,0,T);c.stroke()
}

// All small labels share one screen-space layout. Reserve the champion
// silhouettes and their fixed HUD before placing any secondary bars.
function healthLayout(actors){
 const taken=[];
 for(const a of actors)if(a.id){
  const [x,y]=screen(a.p);
  taken.push({x,y,w:92*zoom,above:(P[a.id].height+48)*zoom,below:14*zoom})
 }
 return box=>{
  for(let tries=0;tries<taken.length;tries++){
   const hit=taken.find(b=>Math.abs(b.x-box.x)<b.w+box.w+2&&
     box.y-box.above<b.y+b.below+3&&box.y+box.below>b.y-b.above-3);
   if(!hit)break;
   box.y=Math.floor(hit.y-hit.above-box.below-4)
  }
  taken.push(box);
  return box.y
 }
}
function neutralBars(list,actors,place=healthLayout(actors)){
 const bars=[];
 for(const a of list){
  if(!a.monster&&!a.color)continue;
  const health=a.health??1;
  if(health<=0)continue;
  const [x,y]=screen(a.p),boss=!!a.color,small=!a.name;
  const width=Math.round((boss?96:small?35:58)*clamp(zoom,.72,1.24));
  const height=boss?7:small?4:5;
  const offset=boss?380:a.d*1.115+a.lift;
  const box={x:Math.round(x),y:Math.round(y-offset*zoom)-5,w:width/2+3,above:height+3,below:2};
  const title=a.name&&(boss||zoom>.68);
  if(title){box.above+=17;box.w=Math.max(box.w,51)}
  place(box);
  const left=box.x-Math.floor(width/2),top=box.y-height;
  if(title)label(a.name,box.x,top-12,13,a.color||'#ffe1aa');
  c.fillStyle='#080e16';c.fillRect(left-2,top-2,width+4,height+4);
  c.fillStyle=small?'#584335':'#86603d';c.fillRect(left-1,top-1,width+2,height+2);
  c.fillStyle='#33171e';c.fillRect(left,top,width,height);
  const fill=Math.ceil(width*clamp(health,0,1));
  c.fillStyle='#cb3932';c.fillRect(left,top,fill,height);
  c.fillStyle='#f25945';c.fillRect(left,top,fill,Math.ceil(height*.6));
  c.fillStyle='#ffaf80';c.fillRect(left,top,fill,1);
  bars.push({...box,fill,width})
 }
 return bars;
}
