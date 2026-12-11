import { AZZANN_ACTIONS, VOID_FX, VOID_STONE } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { keepArtworkUpright, GROUND_Y_SCALE } from './projection.js';
import { getMovementDestination } from '../engine/collision.js';

const TAU=Math.PI*2;
const [MIST,FACE,CLAW,CRACK,CORE,STREAM]=[0,1,2,3,4,5];
const clamp=t=>Math.min(1,Math.max(0,t));
function art(ctx,tile,x,y,w,h,angle=0,alpha=1){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.globalAlpha*=clamp(alpha);
  ctx.drawImage(VOID_FX.image,tile%3*256,Math.floor(tile/3)*256,256,256,-w/2,-h/2,w,h);
  ctx.restore();
}
function ellipse(ctx,x,y,rx,ry,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,TAU);ctx.stroke();
}
function pool(ctx,r,opacity){
  const g=ctx.createRadialGradient(0,0,0,0,0,r);
  g.addColorStop(0,'rgba(26,10,43,'+opacity+')');
  g.addColorStop(.72,'rgba(45,18,65,'+opacity*.85+')');g.addColorStop(1,'#26123100');
  ctx.fillStyle=g;ctx.fillRect(-r,-r,2*r,2*r);
}
// Sample the already-drawn ground through a clipped lens before drawing units or bars.
function refract(ctx,r,magnification){
  const m=ctx.getTransform(),cx=m.e,cy=m.f;
  const rx=r*Math.hypot(m.a,m.c),ry=r*Math.hypot(m.b,m.d);
  const left=Math.max(0,Math.floor(cx-rx)),top=Math.max(0,Math.floor(cy-ry));
  const w=Math.min(ctx.canvas.width,Math.ceil(cx+rx))-left;
  const h=Math.min(ctx.canvas.height,Math.ceil(cy+ry))-top;
  if(w<=1 || h<=1)return;
  ctx.save();ctx.setTransform(1,0,0,1,0,0);
  ctx.drawImage(ctx.canvas,left,top,w,h,cx+(left-cx)*magnification,cy+(top-cy)*magnification,w*magnification,h*magnification);
  ctx.restore();
}

export function drawVoidGround(ctx,world,c){
  if(!c.alive || c.championId!=='azzann')return;
  const now=world.elapsedTime,action=c.pendingAction;
  ctx.save();ctx.translate(c.x,c.y);
  if(c.auraNext){
    const r=c.def.abilities.W.radius;
    ctx.save();ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.clip();
    pool(ctx,r,.29);
    art(ctx,MIST,0,0,2*r,2*r,now*.13,.68);
    ellipse(ctx,0,0,r*.97,r*.97,'#aa80c145',1.5);
    for(let i=0;i<11;i++){
      const a=now*.29+i*2.4,dist=r*(.65+.24*Math.sin(i*17)**2);
      const x=Math.cos(a)*dist,y=Math.sin(a)*dist;
      ctx.save();ctx.translate(x,y);ctx.rotate(a+.6);
      ctx.fillStyle='#492b60';ctx.strokeStyle='#b390ca99';ctx.lineWidth=.8;
      ctx.beginPath();ctx.moveTo(-4,0);ctx.lineTo(2,-2.5);ctx.lineTo(5,0);ctx.lineTo(0,2);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
      if(i<3){
        const opacity=Math.max(0,Math.cos(now*2.3+i*2.1))**5;
        art(ctx,FACE,x,y,43,54,-.24,.55*opacity);
      }
    }
    ctx.restore();
  }
  if(action?.slot==='Q'){
    const p=clamp(1-(action.releaseAt-now)/c.def.abilities.Q.castTime);
    ctx.save();ctx.beginPath();ctx.arc(0,0,22+p*30,0,TAU);ctx.clip();refract(ctx,56,1+.3*p);ctx.restore();
    art(ctx,CORE,0,0,74,64,now*2,.5+.4*p);
    const goal=getMovementDestination(world,c,action.payload.x,action.payload.y);
    ctx.translate(goal.x-c.x,goal.y-c.y);
    const radius=c.def.abilities.Q.radius;
    ellipse(ctx,0,0,radius,radius,'rgba(180,139,209,'+(.14+.32*p)+')',1.4);
    art(ctx,CORE,0,0,38+18*p,38+18*p,-now*2,.75);
  }
  ctx.restore();
}

export function drawVoidGroundEvent(ctx,v,t){
  ctx.save();
  if(v.style==='shift'){
    ctx.translate(v.toX,v.toY);pool(ctx,v.radius,.48*(1-t));
    const r=v.radius*(1-(1-t)**3);
    ellipse(ctx,0,0,r,r,'rgba(188,145,231,'+(.75*(1-t))+')',2.7);
    art(ctx,MIST,0,0,r*2,r*2,t*.55,.85*(1-t));
  }
  if(v.style==='cone'){
    ctx.translate(v.x,v.y);ctx.rotate(v.angle);
    const a=v.halfAngle,limit=v.radius;
    ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,limit,-a,a);ctx.closePath();ctx.clip();
    const reach=limit*(1-(1-t)**2.4);
    function edge(offset){
      for(let i=0;i<=48;i++){
        const ang=-a+2*a*i/48;
        const ripple=6*Math.sin(ang*19+t*11)+4*Math.cos(ang*33-t*13);
        const r=Math.max(0,Math.min(limit,reach+offset+ripple));
        const x=r*Math.cos(ang),y=r*Math.sin(ang);
        if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
    }
    ctx.save();ctx.beginPath();ctx.arc(0,0,Math.min(limit,reach+11),-a,a);ctx.arc(0,0,Math.max(1,reach-24),a,-a,true);
    ctx.closePath();ctx.clip();refract(ctx,limit,1.075);ctx.restore();
    const gradient=ctx.createRadialGradient(0,0,0,0,0,Math.max(1,reach));
    gradient.addColorStop(0,'#532c8600');gradient.addColorStop(.65,'#532c8650');
    gradient.addColorStop(.94,'#372247ba');gradient.addColorStop(1,'#ba86edc9');
    ctx.globalAlpha*=1-t*.85;ctx.beginPath();edge(0);ctx.lineTo(0,0);ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
    for(const [offset,color,width] of [[-9,'#5b3377',3],[0,'#c79aea',2.7],[2,'#eedcff',.9]]){
      ctx.beginPath();edge(offset);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
    }
    for(let i=-2;i<=2;i++){
      ctx.save();ctx.rotate(a*i*.39);art(ctx,STREAM,reach*.54,0,reach*.86,19,.03*i,.75);ctx.restore();
    }
  }
  ctx.restore();
}

export function drawIncubation(ctx,stone,time){
  const p=clamp((time-stone.start)/(stone.hatch-stone.start));
  const beat=Math.max(0,Math.sin((time-stone.start)*(6+2*p)))**5;
  ctx.save();ctx.translate(stone.x,stone.y);
  art(ctx,MIST,0,-10,76,32,time*.1,.57);
  ctx.scale(1+.036*beat,1+.045*beat);
  ctx.drawImage(VOID_STONE.image,Math.min(5,Math.floor(6*p))*96,0,96,120,-23,-54,46,54);
  art(ctx,CRACK,0,-27,28,37,.07,.12+.62*p+.22*beat);
  ctx.restore();
}

export function drawVoidBody(ctx,c,world,state){
  if(!c.alive)return;
  const now=world.elapsedTime, action=c.pendingAction;
  ctx.save();ctx.translate(c.x,c.y);
  const dir=state?.direction ?? 1;
  if(c.controllerId){
    const h=getChampionDrawHeight(c.championId);
    art(ctx,MIST,0,-h*.42,84,h*1.05,0,.72);
    ctx.save();ctx.globalAlpha*=.18+.07*Math.cos(now*5);ctx.scale(dir,1);
    ctx.drawImage(AZZANN_ACTIONS.image,0,0,200,180,-h*.64,-h*1.12,h*1.24,h*1.12);ctx.restore();
    art(ctx,CRACK,0,-h*.55,33,45,.2*dir,.8);
    ctx.shadowColor='#993aff';ctx.shadowBlur=6;ctx.fillStyle='#e2abff';
    for(const eye of [2,7]){ctx.beginPath();ctx.ellipse(eye*dir,-h*.86,2.2,1.1,-.16*dir,0,TAU);ctx.fill();}
  }
  if(c.championId==='azzann' && (action?.slot==='Q'||action?.slot==='E')){
    const slot=action.slot,p=clamp(1-(action.releaseAt-now)/c.def.abilities[slot].castTime);
    if(slot==='E'){
      art(ctx,STREAM,dir*(12+6*p),-70,34,12,dir===1?-.17:Math.PI+.17,.45+p*.5);
      const size=35-14*p;
      art(ctx,CORE,dir*31,-72,size,size,now*6,.5+p*.5);
    }else{
      for(let i=0;i<3;i++)art(ctx,STREAM,-dir*(10+i*3)*p,-41-i*18,36+50*p,12+i*3,dir===1?-.3:Math.PI+.3,p);
    }
  }
  ctx.restore();
}

function bridge(ctx,startX,startY,endX,endY,t,leaving){
  const dx=endX-startX,dy=(endY-startY)*GROUND_Y_SCALE;
  const len=Math.hypot(dx,dy);
  ctx.rotate(Math.atan2(dy,dx));
  const head=len*clamp(t*3.6),tail=len*clamp((t-.24)*1.6);
  art(ctx,STREAM,(head+tail)/2,0,Math.max(12,head-tail+8),leaving?35:27,0,1);
  art(ctx,CORE,head,0,18,13,t*9,.85);
}

export function drawVoidBurst(ctx,world,v,t){
  const target=v.targetId && world.findUnitById(v.targetId);
  const wound=['claw','vesselStrike','fracture','soulTear'].includes(v.style);
  const x=wound && target?target.x:v.x,y=wound && target?target.y:v.y;
  keepArtworkUpright(ctx,x,y);ctx.translate(x,y);
  if(wound){
    const height=v.targetKind==='champion'?getChampionDrawHeight(v.championId):52;
    const size=v.style==='soulTear'?63:46;
    ctx.translate(0,-height*.49);
    art(ctx,v.style==='fracture'?CRACK:CLAW,0,0,size*(.85+.15*t),size*.85,v.style==='vesselStrike'?.35:0);
    return;
  }
  if(v.style==='hatch'){
    art(ctx,MIST,0,-13-18*t,52+72*t,48,t*.7);
    for(let i=0;i<10;i++){
      const a=i*2.4,d=25+i%4*12;
      ctx.save();ctx.translate(Math.cos(a)*d*t,-22-54*Math.sin(Math.PI*t)*(i%3+1)/3+12*t);
      ctx.rotate(a+t*4);ctx.fillStyle='#33263e';ctx.strokeStyle='#be99e2';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(-5,-3);ctx.lineTo(5,-5);ctx.lineTo(2,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
    }
  }else if(v.style==='shift'||v.style==='enter'||v.style==='exit'){
    const ex=v.style==='enter' && target?target.x:v.toX,ey=v.style==='enter' && target?target.y:v.toY;
    ctx.save();ctx.translate(0,-50);bridge(ctx,x,y,ex,ey,t,v.style==='exit');ctx.restore();
    if(v.style==='shift'){
      ctx.translate(ex-x,(ey-y)*GROUND_Y_SCALE);
      const r=12+42*clamp(t*3);
      const dome=ctx.createRadialGradient(0,0,1,0,0,r);
      dome.addColorStop(0,'#49256512');dome.addColorStop(.78,'#6c399350');dome.addColorStop(1,'#d6acffad');
      ctx.fillStyle=dome;ctx.beginPath();ctx.ellipse(0,-3,r,r*.84,0,Math.PI,TAU);ctx.closePath();ctx.fill();
    }else if(v.style==='exit'){
      art(ctx,MIST,0,-48,32+105*t,28+84*t,-t);
      art(ctx,CORE,0,-52,22+56*t,22+53*t,t*3);
    }
  }
}
