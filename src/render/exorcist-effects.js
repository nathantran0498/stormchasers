import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { GROUND_Y_SCALE } from './projection.js';
import { RITUAL_FX } from '../../assets/sprites/visual-assets.js';

const TAU = 2 * Math.PI;
const [PAPER, LOTUS, CIRCLE, SMOKE] = [0, 1, 2, 3];

function paint(ctx, cell, x, y, width, height, angle = 0, opacity = 1) {
  const image = RITUAL_FX.image, side = image.naturalWidth / 2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= opacity;
  ctx.drawImage(image, (cell % 2) * side, Math.floor(cell / 2) * side, side, side,
    -width / 2, -height / 2, width, height);
  ctx.restore();
}

function paper(ctx,x,y,size,turn,tilt,opacity=1) {
  paint(ctx,PAPER,x,y,size*(.25+.75*Math.abs(Math.cos(turn))),size,tilt,opacity);
}

export function drawAmulet(ctx,p) {
  const travel=p.traveled, release=Math.max(0,1-travel/105);
  const x=p.x+(p.vx<0?-1:1)*42*release, y=p.y-(47+45*release)/GROUND_Y_SCALE;
  const angle=Math.atan2(p.vy*GROUND_Y_SCALE,p.vx);
  ctx.save();ctx.translate(x,y);ctx.scale(1,1/GROUND_Y_SCALE);ctx.rotate(angle);
  const tail=Math.min(72,travel*.7);
  const ink=ctx.createLinearGradient(-tail,0,1,0);
  ink.addColorStop(0,'#ac291b00');ink.addColorStop(.65,'#d84429a0');ink.addColorStop(1,'#ffd89d');
  ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(0,-3.8);
  ctx.quadraticCurveTo(-tail*.55,Math.sin(travel*.12)*5,-tail,0);
  ctx.quadraticCurveTo(-tail*.4,4,0,2);ctx.fill();
  halo(ctx,26,'#ff7a2080');
  paint(ctx,PAPER,0,0,40+10*Math.cos(travel*.04),51,Math.PI/2+.24*Math.sin(travel*.055));
  ctx.restore();
}

export function drawRitualStatus(ctx,c,height,time) {
  if (!c.alive) return;
  if (c.effects.some(e=>e.type==='wardArmor' || e.type==='ccImmune')) {
    paint(ctx,CIRCLE,c.x,c.y-5,c.radius*2.6,19,0,.48);
    for(let i=0;i<3;i++) {
      const a=time*2+i*TAU/3;
      paper(ctx,c.x+Math.cos(a)*(c.radius+3),c.y-height*.30+Math.sin(a)*7,17,a,.28*Math.sin(a),.85);
    }
  }
  const mark=c.effects.find(e=>e.type==='blight');
  if(mark) paper(ctx,c.x+10,c.y-height*.5,32+4*heartbeat(mark.remaining),.2,-.18);
}

function halo(ctx,r,color) {
  const glow=ctx.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0,color);
  glow.addColorStop(1,'transparent');
  ctx.fillStyle=glow;
  ctx.fillRect(-r,-r,r*2,r*2);
}

function heartbeat(remaining) {
  const phase=(3-remaining)*1.4;
  const f=phase-Math.floor(phase);
  return Math.exp(-80*f*f)+.65*Math.exp(-120*(f-.29)**2);
}

// A vermilion seal with a forked crown, a central diamond and a hooked stem.
function inscription(ctx,color) {
  ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;
  ctx.beginPath();
  ctx.moveTo(-6,-9);ctx.lineTo(0,-6);ctx.lineTo(6,-9);
  ctx.moveTo(-8,-4);ctx.lineTo(8,-4);
  ctx.moveTo(0,-11);ctx.lineTo(0,10);ctx.lineTo(-3,8);
  ctx.moveTo(0,-4);ctx.lineTo(6,1);ctx.lineTo(0,5);ctx.lineTo(-6,1);ctx.closePath();
  for(const side of [-1,1]){
    ctx.moveTo(side*4,4);ctx.lineTo(side*8,7);ctx.lineTo(side*8,3);
  }
  ctx.stroke();
}

export function drawBlightMark(ctx,x,y,remaining) {
  const beat=heartbeat(remaining);
  ctx.save();ctx.translate(x,y);ctx.scale(.86+.22*beat,.86+.22*beat);
  halo(ctx,20,'#f20e06');
  ctx.shadowBlur=4+6*beat;ctx.shadowColor='#ff1400';
  ctx.lineWidth=4;inscription(ctx,'#79100c');
  ctx.shadowBlur=0;ctx.lineWidth=2;inscription(ctx,beat>.55?'#fff6a5':'#ff7752');
  ctx.restore();
}

// Knuckles in the 200 x 180 atlas, before facing, lift and pose blending.
const fists=[
  [[84,116],[86,115],[83,113],[83,113],[81,116],[81,116]],
  [[82,107],[94,104],[100,100],[156,63],[152,66],[148,76],[138,86],[71,99]],
  [[95,84],[91,83],[165,69],[177,60],[159,64],[96,84]],
  [[93,98],[114,70],[147,56],[157,54],[133,78],[89,108]],
  [[74,125],[67,105],[65,79],[76,55],[73,101],[111,138]],
  [[83,107],[75,102],[87,95],[104,87],[118,122],[89,107]],
  [[110,94],[42,75],[45,69],[31,58],[53,87],[117,92]],
  [[116,73],[106,47],[93,27],[103,103],[88,127],[83,103]],
  [[85,108],[71,99],[81,91],[83,122],[85,148],[83,136]],
];

export function drawRitualFist(ctx,c,time,left,top,row,frame,next,mix) {
  const charges=c.fortifiedHits??0;
  const buff=c.effects.find(e=>e.type==='reciprocate');
  const priming=row===3 && c.pendingAction?.slot==='Q';
  if ((!charges && !buff && !priming) || !fists[row]) return;
  const a=fists[row][frame], b=fists[row][next];
  ctx.save();
  ctx.translate(left+a[0]+mix*(b[0]-a[0]),top+a[1]+mix*(b[1]-a[1]));
  if(priming) {
    const progress=1-(c.pendingAction.releaseAt-time)/c.def.abilities.Q.castTime;
    halo(ctx,12+progress*19,'#ff902ea8');
    for(let i=0;i<5;i++){
      const angle=i*TAU/5+progress*2;
      const radius=27-20*progress;
      paint(ctx,LOTUS,Math.cos(angle)*radius,Math.sin(angle)*radius,6,6,angle);
    }
  }
  for(let i=0;i<charges;i++) paint(ctx,LOTUS,-8-i*5,-6+i*2,9,9,i*.5);
  if(buff) {
    const ignite=Math.max(0,1-(3-buff.remaining)/.45);
    const pulse=Math.sin(time*8);
    const r=26+3*pulse+ignite*9;
    halo(ctx,r,'#00f8cb');
    ctx.globalCompositeOperation='lighter';
    halo(ctx,r*.55,'#ffffaa');
    for(let i=0;i<3;i++){
      const angle=time*5+i*TAU/3;
      ctx.beginPath();ctx.ellipse(0,0,16,11,-.6,angle,angle+1.4);
      ctx.strokeStyle='#7effea';ctx.lineWidth=2;ctx.stroke();
      paper(ctx,Math.cos(angle)*17,Math.sin(angle)*11,14,angle,.6*Math.sin(angle));
    }
  }
  ctx.restore();
}

function drawStrike(ctx,v,t) {
  const height=v.targetKind==='champion'?getChampionDrawHeight(v.targetChampion)*.46:
    v.targetKind==='structure'?66:26;
  ctx.scale(1,1/GROUND_Y_SCALE);ctx.translate(0,-height);
  const stunHit=v.slot==='E', spread=1-(1-t)**3;
  const radius=v.radius*(.38+.62*spread);
  halo(ctx,radius,stunHit?'#23ffda':'#ff9c32');
  if(stunHit){
    ctx.save();ctx.rotate(-t*.7);
    ctx.beginPath();ctx.arc(0,0,radius,0,TAU);
    ctx.strokeStyle='#61ffdf';ctx.lineWidth=4*(1-t);ctx.stroke();
    paint(ctx,CIRCLE,0,0,radius*2,radius*2,.3,.9);
    ctx.restore();
  }
  if(v.fortified){
    const size=36+40*spread;
    paint(ctx,LOTUS,0,0,size,size,t*.55);
    ctx.save();ctx.scale(1.4,1.4);ctx.lineWidth=2.4;inscription(ctx,'#8d270d');ctx.restore();
  }
  for(let i=0;i<10;i++){
    ctx.rotate(TAU/10);
    const d=radius*(i%2?.65:1);
    ctx.fillStyle=i%2?'#fff9d6':stunHit?'#51ffde':'#ffb74c';
    ctx.beginPath();ctx.moveTo(d,0);ctx.lineTo(d*.38,2);ctx.lineTo(d*.53,-1.7);ctx.fill();
  }
  if(!v.fortified) halo(ctx,14,'#fffadd');
}

export function drawWardStream(ctx,v,t) {
  const reach=1-(1-t)**3;
  for(const side of [-1,1]) {
    const dx=(v.endX-v.x)*side,dy=(v.endY-v.y)*side;
    const point=u=>({x:v.x+dx*u+side*Math.sin(u*Math.PI)*10,
      y:v.y-52+dy*u-Math.sin(Math.PI*u)*(28+side*7)});
    const head=point(reach);
    for(let i=0;i<14;i++) {
      const u=Math.max(0,reach-(14-i)*.042);
      const a=point(u),b=point(Math.min(reach,u+.05));
      ctx.strokeStyle='rgba(255,212,139,'+(.12+i*.05)+')';
      ctx.lineWidth=.5+i*.20;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
    paper(ctx,head.x,head.y,17,reach*5,side*(.5+reach));
  }
}

export function drawCleanseGround(ctx,v) {
  const t=Math.min(1,v.elapsed/v.duration), grow=1-(1-Math.min(1,t/.56))**3;
  const size=v.radius*1.96;
  ctx.save();ctx.translate(v.x,v.y);
  ctx.beginPath();ctx.arc(0,0,v.radius*grow,0,TAU);ctx.clip();
  paint(ctx,CIRCLE,0,0,size,size,.16*t,.50*Math.min(1,(1-t)*2.8));
  ctx.restore();
}

export function drawExorcism(ctx,v,t) {
  ctx.translate(v.x,v.y);
  const r=v.radius, spread=1-(1-t)**2;
  if (v.slot==='AA' || v.slot==='P' || v.slot==='E') {
    drawStrike(ctx,v,t);
    return;
  }
  if(v.slot==='smoke') {
    for(let i=0;i<3;i++) {
      const u=Math.max(0,(t-i*.08)/(1-i*.08));
      paint(ctx,SMOKE,Math.sin(u*4+i*2)*14,-38-u*48,18+u*27,24+u*37,
        (i-1)*.44+u*.32,Math.min(1,u*12)*.7);
    }
    return;
  }
  if(v.slot==='R') {
    for(let i=0;i<14;i++) {
      const a=i*TAU/14+.18*spread, u=Math.max(0,(t-(i%3)*.035)/(1-(i%3)*.035));
      const d=r*.91*(1-(1-u)**3);
      paper(ctx,Math.cos(a)*d,Math.sin(a)*d-14*Math.sin(Math.PI*u),
        13+8*Math.sin(Math.PI*u),i+u*6,a+u*1.5,.86);
    }
    return;
  }
  if (v.slot==='Q') ctx.scale(1,1/GROUND_Y_SCALE);
  ctx.translate(0,-40);
  const size=r*(.8+spread);
  if(v.slot==='W') {
    paint(ctx,CIRCLE,0,0,size,size,.25*spread,.62);
    return;
  }
  if(v.slot==='Q') {
    for(let i=0;i<8;i++) {
      const a=i*2.4,d=spread*r*.78;
      paper(ctx,Math.cos(a)*d,Math.sin(a)*d,14*(1-.35*t),a+5*t,a+3*t);
    }
  }
  paint(ctx,LOTUS,0,0,size,size,.28*spread);
}
