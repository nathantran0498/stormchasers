// Only natural states can enter the pit objective animation graph.
// The preview has no spell engine. Reject any control transition before
// touching the attack clock, including frames between wind-up and release.
const bossActions=new Set(['','all','idle','attack','death']);
let idleSeconds=0;
function bossPhase(s){
 if(s!==demoCamp){const h=habitats.get(s);return h.state==='Attacking'?['attack',h.cycle]:['idle',idleSeconds]}
}
function objectiveBody(s){
 const [mode,t]=bossPhase(s),dead=mode==='death',attack=mode==='attack';
 const frame=dead?(t<.21?12:t<.4?13:t<.68?14:15):attack?
 [0,4,5,6,7,8,9,10,11,0][[0,.09,.27,.46,.65,.9,1.08,1.28,1.48,1.68].findLastIndex(v=>v<=t)]:
 [0,1,2,3,2,1][Math.floor(t*3)%6];
 const h=habitats.get(s),body=h.bodies[0];
 const gait=s!==demoCamp&&body.running?body:null;
 return {...s,target:inSight(h.focus)?h.focus.p:null,p:s===demoCamp?s.p:body.p,frame,gait,t,mode,d:362,health:dead?0:s.health??body.hp,
  alpha:dead?1-smooth((t-1.68)/.76):1,age:attack?t-.9:-2}
}
function drawObjective(s){
 if(!s.alpha)return;
 const [x,y,w,h]=registeredFrames[s.cell][s.frame];
 const k=362/270;
 c.save();c.translate(...screen(s.p));c.scale(zoom,zoom);c.globalAlpha=s.alpha;
 disk(c,0,0,154,'#02112198',.36);
 if(s.gait){drawStride(s.cell,s.gait,s.d);c.restore();return}
 c.drawImage(img['camp'+s.cell],x-2,y-2,w+4,h+4,-(w/2+2)*k,37-(h+2)*k,(w+4)*k,(h+4)*k);
 if(s.mode==='death'){
  const u=clamp((s.t-.4)/1.45,0,1);
  c.globalAlpha*=Math.sin(u*Math.PI);
  for(let j=0;j<38;j++){
   const a=j*2.4,r=(65+103*u)*Math.sin(j*1.8);
   const px=Math.cos(a)*r,py=Math.sin(a)*r*.35-180*u*(.3+j%9/10);
   halo(c,px,py,11,s.color+'aa');disk(c,px,py,1.7,'#fff4cb')
  }
 }
 c.restore()
}
function bossGround(s){
 if(s.cell!==7||s.age<0||s.age>.78)return;
 const [tx,ty]=screen(s.target),[x,y]=screen(s.p);
 if(s.age<.48){
  c.save();c.globalAlpha=1-smooth((s.age-.16)/.32);
  for(const side of [-1,1]){
   const start=[x+side*121*zoom,y+18*zoom];
   const reach=smooth(s.age/.13);
   halo(c,...start,64*zoom,'#ff7e19ee');
   const pts=Array.from({length:15},(_,j)=>{
    const v=j/14*reach,pt=mix(start,[tx,ty],v);
    pt[1]+=Math.sin(Math.PI*v)*(Math.sin(j*23)*8+side*15)*zoom;
    return pt
   });
   line(c,pts,'#351610',10*zoom);line(c,pts,'#ff5215',6*zoom);line(c,pts,'#ffdc75',2*zoom)
  }
  c.restore()
 }
 if(s.age<.13)return;
 const u=(s.age-.13)/.65,r=158*(1-(1-u)**3);
 c.save();c.translate(...screen(s.target));c.scale(zoom,zoom*pack.sy);
 c.globalAlpha=1-smooth((u-.38)/.62);
 halo(c,0,0,r+40,'#fe5c0be0');
 for(let j=0;j<14;j++){
  c.rotate(T/14);
  const d=r*(.78+.21*Math.sin(j*5));
  const path=[[0,0],[.38*d,-6],[.63*d,9],[.71*d,3],[d,11]];
  line(c,path,'#2a1413',10);line(c,path,'#ff5814',5);line(c,path,'#ffdf74',2);
  line(c,[[.63*d,9],[.73*d,24],[d*.8,25]],'#ffa631',2)
 }
 circle(c,0,0,r+3,'#ff721b66',11);circle(c,0,0,r+3,'#ffeb9e',2);
 c.restore()
}
function bossHit(s){
 const a=s.age;
 if(a<-.27||a>.69)return;
 const [sx,sy]=screen(s.p),[tx,ty]=screen(s.target);
 if(s.cell===6){
  const origin=[sx+zoom*(s.frame===7?20:9),sy-zoom*(s.frame===7?245:s.frame===8?110:123)],target=[tx,ty-zoom*65];
  c.save();c.globalCompositeOperation='lighter';
  halo(c,...origin,zoom*54*smooth((a+.27)/.27)*(1-smooth(a/.26))+.01,'#9953fffa');
  if(a>=0&&a<.42){
   c.globalAlpha=1-smooth((a-.16)/.26);
   for(let j=0;j<3;j++){
    const pts=Array.from({length:17},(_,i)=>{
     const t=i/16,p=mix(origin,target,t);
     const shift=Math.sin(t*Math.PI)*(14*Math.sin(94*i+j+Math.floor(a*24)*8)+26*(j-1))*zoom;
     return [p[0]+shift,p[1]+shift*.62]
    });
    line(c,pts,'#7138f07e',16*zoom);line(c,pts,'#ac6dff',5*zoom);line(c,pts,'#eefeff',1.8*zoom)
   }
   c.translate(...target);c.scale(zoom,zoom);halo(c,0,0,56,'#b271ffdf');flares(18,a/.42,78,'#dfcaff')
  }
  c.restore()
 }else if(a>=.13){
  const u=(a-.13)/.56;
  c.save();c.translate(tx,ty);c.scale(zoom,zoom);c.globalAlpha=1-smooth((u-.42)/.58);
  halo(c,0,-8,84*(1-u),'#ffb245ef');
  for(let i=0;i<36;i++){
   const angle=i*2.4,r=(50+i%10*11)*Math.sqrt(u);
   const x=r*Math.cos(angle),y=r*.42*Math.sin(angle)-4*u*(1-u)*(26+i%7*13);
   c.save();c.translate(x,y);c.rotate(angle+u*6);
   if(i%3===0){
    line(c,[[-6,2],[-4,-6],[5,-3],[6,5]],'#fb6923',2,true);c.fillStyle='#321d1a';c.fill()
   }else{
    halo(c,0,0,13,'#ff6400cc');line(c,[[0,0],[2,7]],'#ffed8b',2)
   }
   c.restore()
  }
  c.restore()
 }
}
for(const id of [6,7]){
 const rows=id===6?[2,298,622,940,1252]:[2,283,610,931,1252];
 const bottom=id===6?[295,295,295,295,607,607,607,607,920,920,920,920,1234,1222,1216,1205]:
 [277,277,274,277,592,579,576,579,920,920,904,904,1226,1223,1225,1236];
 registeredFrames[id]=bottom.map((base,i)=>{
  const top=rows[i>>2],x=[2,316,625,939][i%4];
  return [x,top,[308,306,309,311][i%4],base-top]
 })
}
