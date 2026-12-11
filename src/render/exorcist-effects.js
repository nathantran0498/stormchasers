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
  const x=p.x+(p.vx<0?-1:1)*32*release, y=p.y-(47+27*release)/GROUND_Y_SCALE;
  const angle=Math.atan2(p.vy,p.vx);
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  const tail=Math.min(44,travel*.7);
  const ink=ctx.createLinearGradient(-tail,0,1,0);
  ink.addColorStop(0,'#ac291b00');ink.addColorStop(.65,'#d84429a0');ink.addColorStop(1,'#ffd89d');
  ctx.fillStyle=ink;ctx.beginPath();ctx.moveTo(0,-3.8);
  ctx.quadraticCurveTo(-tail*.55,Math.sin(travel*.12)*5,-tail,0);
  ctx.quadraticCurveTo(-tail*.4,4,0,2);ctx.fill();
  paper(ctx,0,0,28,travel*.048,Math.PI/2+.23*Math.sin(travel*.07));
  ctx.restore();
}

export function drawRitualStatus(ctx,c,height,time) {
  if (!c.alive) return;
  const sign=Math.cos(c.facing)<0?-1:1;
  if (c.championId==='barnard') {
    const x=c.x+sign*24,y=c.y-height*.52;
    for(let i=0;i<(c.fortifiedHits??0);i++) {
      paint(ctx,LOTUS,x+i*3*sign,y-i*2,8,8,i*.5,.88);
    }
    if(c.effects.some(e=>e.type==='reciprocate')) {
      for(let i=0;i<3;i++) {
        const a=time*5+i*TAU/3;
        paper(ctx,x+Math.cos(a)*9,y+Math.sin(a)*5,12,a,.6*Math.sin(a));
      }
    }
  }
  if (c.effects.some(e=>e.type==='wardArmor' || e.type==='ccImmune')) {
    paint(ctx,CIRCLE,c.x,c.y-5,c.radius*2.6,19,0,.48);
    for(let i=0;i<3;i++) {
      const a=time*2+i*TAU/3;
      paper(ctx,c.x+Math.cos(a)*(c.radius+3),c.y-height*.30+Math.sin(a)*7,17,a,.28*Math.sin(a),.85);
    }
  }
  if(c.effects.some(e=>e.type==='blight')) paper(ctx,c.x+9,c.y-height*.5,19,.2,-.18);
}

export function drawBlightMark(ctx,x,y,time) {
  ctx.save();ctx.translate(x,y);ctx.globalAlpha*=.75+.25*Math.cos(time*9);
  ctx.strokeStyle='#ff423a';ctx.shadowColor='#bb1812';ctx.shadowBlur=3;ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-4,-5);ctx.lineTo(3,-4);ctx.lineTo(-2,0);ctx.lineTo(4,1);
  ctx.lineTo(-1,6);ctx.moveTo(0,-7);ctx.lineTo(1,3);ctx.stroke();ctx.restore();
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
  paint(ctx,LOTUS,0,0,size,size,(v.slot==='E'?-.48:.28)*spread);
  if(v.slot==='E') {
    paint(ctx,CIRCLE,0,0,r*1.9*spread,r*1.9*spread,-.32*t,.7);
  }
}
