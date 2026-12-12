import { ascensionLift, drainChest } from './lucius-motion.js';
import { LUCIUS_FX } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { GROUND_Y_SCALE as sy, keepArtworkUpright } from './projection.js';

const TAU=Math.PI*2;
const sat=x=>Math.max(0,Math.min(1,x));
const ease=x=>1-(1-sat(x))**3;
// Independent gutters keep adjacent sparks out of the black-backed atlas.
const tiles=[
  [10,16,396,377],[430,8,390,387],[844,5,405,394],
  [0,420,416,367],[425,402,403,397],[855,420,388,367],
  [10,802,397,397],[419,884,413,216],[862,802,369,397]
];
function art(ctx,index,x,y,width,height=width,alpha=1,angle=0){
  if(alpha<=0 || width<=0 || height<=0)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.globalAlpha*=sat(alpha);
  ctx.globalCompositeOperation='screen';
  ctx.drawImage(LUCIUS_FX.image,...tiles[index],-width/2,-height/2,width,height);
  ctx.restore();
}

function sparks(ctx,t,r,count){
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.fillStyle='#ffb432';
  ctx.globalAlpha*=1-t;
  for(let i=0;i<count;i++){
    const a=i*2.4, d=r*(.42+.52*(i%5)/4)*ease(t);
    ctx.save();
    ctx.translate(Math.cos(a)*d,Math.sin(a)*d-16*t);
    ctx.rotate(a);
    ctx.fillRect(0,0,2+6*(1-t),1+i%2);
    ctx.restore();
  }
  ctx.restore();
}

// Draw in ground coordinates, before champions and health plates.
export function drawHellishField(ctx,c,time){
  const form=c.ascension, age=time-form.start;
  const radius=c.def.abilities.R.radius;
  const beat=(time-form.next+c.def.abilities.R.interval)/c.def.abilities.R.interval;
  ctx.save();
  ctx.translate(c.x,c.y);
  ctx.globalAlpha=sat((form.end-time)/.35);
  const wash=ctx.createRadialGradient(0,0,0,0,0,radius);
  wash.addColorStop(0,'#60201208');
  wash.addColorStop(.86,'#70110517');
  wash.addColorStop(1,'#ffa31e32');
  ctx.beginPath();ctx.arc(0,0,radius,0,TAU);
  ctx.fillStyle=wash;ctx.fill();
  ctx.strokeStyle='#673106ba';ctx.lineWidth=4;ctx.stroke();
  ctx.strokeStyle='#ffd879';ctx.lineWidth=1.5;ctx.stroke();
  ctx.clip();
  const span=2*radius*ease(age/.32);
  art(ctx,6,0,0,span,span,.62+.18*Math.cos(TAU*beat),age*.09);
  art(ctx,8,0,0,155,155,.35);
  for(let i=0;i<8;i++){
    ctx.rotate(TAU/8);
    art(ctx,5,radius-5,0,24,22,.6);
  }
  ctx.restore();
}

export function drawGaze(ctx,v){
  const t=v.elapsed/v.duration, r=v.range, a=v.halfAngle;
  ctx.save();ctx.translate(v.x,v.y);ctx.rotate(v.angle);
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-a,a);ctx.closePath();ctx.clip();
  const front=r*(.12+.88*ease(t*1.65));
  ctx.globalAlpha=sat((1-t)*1.55);
  const wash=ctx.createRadialGradient(0,0,0,0,0,front);
  wash.addColorStop(0,'#ffb81700');wash.addColorStop(.8,'#ffa30042');wash.addColorStop(1,'#ffe38708');
  ctx.fillStyle=wash;ctx.fill();
  art(ctx,1,front*.36,0,front*1.33,front*1.68,1);
  for(let i=0;i<23;i++){
    const theta=(i/22-.5)*a*1.94;
    ctx.save();ctx.rotate(theta);
    const d=front*(.78+(i%5)*.05);
    art(ctx,7,d*.72,0,d*.56,9+i%4*3,.68);
    ctx.restore();
  }
  ctx.beginPath();ctx.arc(0,0,front-1,-a,a);
  ctx.strokeStyle='#fff3b0';ctx.lineWidth=2;ctx.stroke();
  ctx.restore();
}

export function drawHex(ctx,world,c){
  const target=world.champions.find(u=>u.id===c.pendingAction.payload.targetId);
  if(!target)return;
  const t=sat(1-(c.pendingAction.releaseAt-world.elapsedTime)/c.def.abilities.W.castTime);
  ctx.save();
  ctx.translate(target.x,target.y);
  art(ctx,6,0,0,122*ease(t),122*ease(t),t,t*1.4);
  ctx.scale(1,1/sy);
  for(let i=0;i<3;i++){
    const a=t*5+i*TAU/3;
    art(ctx,5,Math.cos(a)*34,-15-64*t+Math.sin(a)*9,21,21,t);
  }
  art(ctx,8,0,-65,67*t,80*t,t);
  ctx.restore();
}

export function drawGoldClaw(ctx,p,owner){
  const lift = ascensionLift(owner?.ascension, p.spawnedAt);
  const reach=sat(1-p.traveled/125);
  const angle=Math.atan2(p.vy*sy,p.vx);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,1/sy);
  ctx.translate((p.vx<0?-1:1)*56*reach,-51-(45+lift)*reach);
  ctx.rotate(angle);
  const trail=Math.min(103,p.traveled);
  art(ctx,7,-trail/2-14,0,trail,48,.92);
  const width=p.radius*2;
  art(ctx,3,0,0,width*1.22,width,1,Math.sin(p.traveled*.03)*.06);
  art(ctx,3,0,0,width*1.22,width,.45);
  ctx.restore();
}

function drain(ctx,v,t,from,to,states){
  const burst=sat(t*1.75);
  art(ctx,5,0,0,64+52*burst,64+52*burst,1-burst**2);
  sparks(ctx,burst,39,9);
  // Drain is emitted on damage even when no HP is missing.
  if (!to?.alive) return;
  const chest = drainChest(states.get(to));
  const dx = to.x - from.x + chest.x;
  const dy = (to.y - from.y) * sy + from.height - chest.height;
  const u = sat(t / .74);
  const arc = Math.min(32, Math.hypot(dx,dy) * .16);
  const point = (f, side) => [
    dx*f,
    dy*f + Math.sin(Math.PI*f) * (arc + side*7*Math.sin(f*TAU*1.5 - t*4))
  ];
  ctx.save();
  ctx.globalAlpha = sat((1-t)*5);
  ctx.lineCap = 'round';
  const start = Math.max(0, u - .83, (t-.74)/.26);
  for (const side of [-1,1]) {
    ctx.beginPath();
    for (let i=0;i<=24;i++) ctx.lineTo(...point(start+(u-start)*i/24,side));
    const gold = ctx.createLinearGradient(...point(start,side),...point(u,side));
    gold.addColorStop(0,'#ff930000');
    gold.addColorStop(.55,'#ffb410');
    gold.addColorStop(1,'#ffed80');
    ctx.strokeStyle = gold;
    ctx.lineWidth = 4.6;
    ctx.shadowColor = '#ff8300';
    ctx.shadowBlur = 9;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff9cf';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
  const [x,y] = point(u,0);
  const [px,py] = point(Math.max(0,u-.2),0);
  art(ctx,7,(x+px)/2,(y+py)/2,Math.hypot(x-px,y-py),25,1,Math.atan2(y-py,x-px));
  art(ctx,5,x,y,48,48,1);
  if (v.healed > 0 && t >= .74) {
    const pulse = sat((t-.74)/.26);
    art(ctx,5,dx,dy,96,96,1-pulse);
    ctx.beginPath();
    ctx.arc(dx,dy,5+21*ease(pulse),0,TAU);
    ctx.lineWidth = 2*(1-pulse);
    ctx.strokeStyle = '#fff1a8';
    ctx.stroke();
  }
  ctx.restore();
}

export function drawLuciusEvent(ctx,world,v,t,states){
  if(v.style==='gaze')return;
  const unit=world.champions.find(c=>c.id===v.anchor);
  const anchor=unit??v;
  const height=unit ? getChampionDrawHeight(unit.championId)*.48 : 26;
  keepArtworkUpright(ctx,anchor.x,anchor.y);
  ctx.translate(anchor.x,anchor.y-height);
  ctx.globalAlpha=sat((1-t)*3);
  switch(v.style){
    case 'cut':{
      ctx.scale(v.side,1);
      const span=(v.empowered?113:92)*(.64+.36*ease(t*3));
      art(ctx,0,12-25*t,-9+20*t,span,span,1);
      art(ctx,5,20-42*t,-18+40*t,68,68,1-t);
      sparks(ctx,t,54,10);
      break;
    }
    case 'transform':
    case 'restore':{
      const size=70+80*ease(t);
      art(ctx,2,0,16-t*28,size,size*.86,1-t*t,t*.6);
      art(ctx,5,0,10,95,95,1-t*2);
      sparks(ctx,t,70,16);
      break;
    }
    case 'grip':
      ctx.scale(v.side,1);
      art(ctx,3,-8,0,110-60*t,85-45*t,1,t*.45);
      art(ctx,5,6,0,71,72,1-t);
      break;
    case 'ascend':
      art(ctx,4,0,-15-33*t,113+92*ease(t),102+73*ease(t),.95*(1-t*t));
      sparks(ctx,t,96,27);
      art(ctx,5,0,-12,150,151,1-t*3);
      break;
    case 'drain':
      drain(ctx,v,t,{x:anchor.x,y:anchor.y,height},world.champions.find(c=>c.id===v.recipient),states);
      break;
    case 'extend':
      if(!unit?.ascension)break;
      art(ctx,8,0,-22,142+42*t,150+43*t,1-t);
      ctx.translate(62,-48-19*ease(t));
      art(ctx,5,0,0,88,70,1-t);
      ctx.font='bold 17px "Be Vietnam Pro", sans-serif';
      ctx.textAlign='center';ctx.lineWidth=4;ctx.lineJoin='round';
      ctx.strokeStyle='#421a0e';ctx.fillStyle='#fff199';
      ctx.strokeText('+'+v.seconds+'s',0,0);ctx.fillText('+'+v.seconds+'s',0,0);
      break;
  }
}
