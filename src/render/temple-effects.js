import { GROUND_Y_SCALE } from './projection.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

import { TEMPLE_FX } from '../../assets/sprites/visual-assets.js';

const tau=2*Math.PI;
export function spearTipPosition(p) {
  // Column 3 of the registered release pose: tip (174,59), foot (100,180).
  const scale=getChampionDrawHeight('antares')/124;
  const t=Math.min(1,p.traveled/p.maxRange);
  return {x:p.x+(p.vx<0?-1:1)*74*scale*(1-t),
    y:p.y-((121*scale)*(1-t)+48*t)/GROUND_Y_SCALE};
}

// Four isolated textures share an atlas, with generous transparent gutters.
function stamp(ctx,col,row,x,y,width,height) {
  const image=TEMPLE_FX.image, cell=image.naturalWidth/2;
  ctx.drawImage(image,col*cell,row*cell,cell,cell,x-width/2,y-height/2,width,height);
}

export function drawSpearhook(ctx,p) {
  const tip=spearTipPosition(p);
  const end={x:p.startX+p.vx*p.maxRange,y:p.startY+p.vy*p.maxRange-48/GROUND_Y_SCALE};
  const angle=Math.atan2((end.y-tip.y)*GROUND_Y_SCALE,end.x-tip.x);
  ctx.save();ctx.translate(tip.x,tip.y);ctx.scale(1,1/GROUND_Y_SCALE);ctx.rotate(angle);
  const length=47+Math.min(48,p.traveled*.48);
  ctx.globalAlpha *= .88;
  stamp(ctx,0,1,-length*.48,0,length,length*.8);
  ctx.restore();
}

function disk(ctx,v) {
  ctx.translate(v.x,v.y);ctx.beginPath();ctx.arc(0,0,v.radius,0,tau);ctx.clip();
}

function vortex(ctx,r,t) {
  ctx.rotate(t*2.8);
  const diameter=r*(1.46+.54*Math.sin(Math.min(1,t*3)*Math.PI/2));
  stamp(ctx,1,0,0,0,diameter,diameter);
}

export function drawTempleGround(ctx,v) {
  if (v.slot==='Q') return;
  const t=Math.min(1,v.elapsed/v.duration),r=v.radius;
  ctx.save();disk(ctx,v);
  if (v.slot==='W') {
    // Spread from a fixed impact point, then let the fracture linger beneath the dust.
    const reach=r*Math.min(1,.22+5*t);
    ctx.beginPath();ctx.arc(0,0,reach,0,tau);ctx.clip();
    ctx.globalAlpha*=.53*Math.min(1,(1-t)*2);
    stamp(ctx,0,0,0,0,r*1.92,r*1.92);
  } else {
    ctx.globalAlpha*=.40*Math.min(1,t*12,(1-t)*4);
    vortex(ctx,r,t);
  }
  ctx.restore();
}

export function drawTempleImpact(ctx,v,t) {
  const r=v.radius, storm=v.slot==='R', hook=v.slot==='Q';
  ctx.save();disk(ctx,v);
  if (storm) {
    // Wind at the front passes in front of the units, while the far wall stays behind.
    ctx.save();ctx.beginPath();ctx.rect(-r,0,2*r,r);ctx.clip();
    ctx.translate(0,-r*.09*Math.sin(Math.PI*t));ctx.globalAlpha*=.24*Math.min(1,t*12);
    vortex(ctx,r,t);ctx.restore();
  }
  const count=hook?5:storm?17:23;
  for (let i=0;i<count;i++) {
    const seed=Math.sin(i*12.17+4)*.5+.5;
    const u=Math.min(1,Math.max(0,(t-seed*.12)/(storm?.86:.68)));
    if(u<=0 || u>=1) continue;
    const a=i*2.399963+(storm?u*(1.2+seed):seed*.26);
    const reach=r*(storm?.32+.53*seed:(.14+.75*seed)*(1-(1-u)**2));
    const x=Math.cos(a)*reach,y=Math.sin(a)*reach;
    const lift=r*(hook?.20:.10+.16*seed)*4*u*(1-u);
    ctx.save();ctx.globalAlpha *= .70;ctx.translate(x,y);
    ctx.fillStyle='rgba(14,18,16,.27)';ctx.beginPath();ctx.ellipse(2,3,5+5*seed,2.6,0,0,tau);ctx.fill();
    ctx.translate(0,-lift);ctx.rotate(a+u*4);ctx.scale(1+seed,1+seed);
    ctx.fillStyle='#3d443d';ctx.beginPath();ctx.moveTo(-4,-2);ctx.lineTo(2,-4);ctx.lineTo(5,0);ctx.lineTo(1,4);ctx.lineTo(-4,2);ctx.fill();
    ctx.fillStyle='#aaa798';ctx.beginPath();ctx.moveTo(-4,-2);ctx.lineTo(2,-4);ctx.lineTo(3,-1);ctx.lineTo(-2,0);ctx.fill();ctx.restore();
    if(i%3===0) {
      ctx.save();ctx.translate(x,y-lift*.42);ctx.rotate(a);
      ctx.globalAlpha*=Math.sin(Math.PI*u)*(storm?.15:.32);
      const size=r*(.12+.36*u);
      stamp(ctx,1,1,0,0,size,size);ctx.restore();
    }
  }
  ctx.restore();
}

export function drawTempleArmor(ctx,world,unit,sprite) {
  const plate=unit.effects.find(e=>e.type==='spellproof');
  const shield=unit.effects.find(e=>e.type==='magicShield');
  const pose=sprite.states.get(unit);
  if(!unit.alive || !pose?.pose || (!plate && !shield)) return;
  const scale=getChampionDrawHeight('antares')/124;
  const flash=Math.max(0,1-(world.elapsedTime-(unit.runeFlashAt??-10))/.5);
  ctx.save();ctx.translate(unit.x,unit.y);ctx.scale(pose.direction*scale,scale);
  if(shield) {
    const strength=Math.min(1,shield.remaining*4);
    ctx.save();ctx.scale(1.075,1.035);ctx.globalAlpha*=.29*strength;
    ctx.globalCompositeOperation='screen';
    ctx.filter='contrast(1.6) brightness(1.3) sepia(.9) hue-rotate(101deg) saturate(1.7)';
    ctx.shadowColor='#7fe8c6';ctx.shadowBlur=4+flash*6;
    ctx.drawImage(pose.pose,-160,-288);ctx.restore();
  }
  if(plate) {
    // Engraved strokes brighten outward along the breastplate on magic contact.
    ctx.translate(0,-87);ctx.rotate(-.24);ctx.lineJoin='bevel';ctx.lineCap='round';
    ctx.shadowColor='#70f4cf';ctx.shadowBlur=2+flash*6;
    for(let i=-1;i<=1;i++) {
      ctx.save();ctx.translate(i*7,Math.abs(i)*3);
      ctx.strokeStyle=`rgba(178,255,226,${.30+flash*.45})`;ctx.lineWidth=.9+flash*.6;
      ctx.beginPath();ctx.moveTo(-2,-5);ctx.lineTo(1,-2);ctx.lineTo(-1,1);ctx.lineTo(0,6);
      ctx.moveTo(-1,1);ctx.lineTo(3,0);ctx.lineTo(3,-3);ctx.stroke();ctx.restore();
    }
    if(flash>0){
      const light=ctx.createRadialGradient(0,0,0,0,0,23);
      light.addColorStop(0,`rgba(133,255,213,${flash*.23})`);light.addColorStop(1,'#60db9c00');
      ctx.fillStyle=light;ctx.fillRect(-23,-23,46,46);
    }
  }
  ctx.restore();
}
