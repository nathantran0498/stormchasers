import { ANTARES_HEIGHT } from './antares-motion.js';
import { GROUND_Y_SCALE } from './projection.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

import { TEMPLE_FX } from '../../assets/sprites/visual-assets.js';

const tau=2*Math.PI;
export function spearTipPosition(p) {
  // Spearhook release tile 62. Blade at (226,107), ground at (160,192).
  const scale=getChampionDrawHeight('antares')/ANTARES_HEIGHT;
  const t=Math.min(1,p.traveled/p.maxRange);
  return {x:p.x+(p.vx<0?-1:1)*66*scale*(1-t),
    y:p.y-((85*scale)*(1-t)+48*t)/GROUND_Y_SCALE};
}

// Four isolated textures share an atlas, with generous transparent gutters.
function stamp(ctx,col,row,x,y,width,height) {
  const image=TEMPLE_FX.image, cell=image.naturalWidth/2;
  ctx.drawImage(image,col*cell,row*cell,cell,cell,x-width/2,y-height/2,width,height);
}

function halo(ctx,x,y,r,opacity) {
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,'#efffff');
  light.addColorStop(.24,'#74ffe6');
  light.addColorStop(.55,'#08bca9ad');
  light.addColorStop(1,'#00899800');
  ctx.save();
  ctx.globalAlpha*=opacity;
  ctx.fillStyle=light;
  ctx.fillRect(x-r,y-r,2*r,2*r);
  ctx.restore();
}

// Work in upright sprite coordinates so diagonal links retain their thickness.
function chain(ctx,from,to,time,slack) {
  const dx=to.x-from.x, dy=(to.y-from.y)*GROUND_Y_SCALE;
  const length=Math.hypot(dx,dy);
  if(length<5) return;
  ctx.save();
  ctx.translate(from.x,from.y);
  ctx.scale(1,1/GROUND_Y_SCALE);
  const count=Math.ceil(length/12);
  const point=t=>[dx*t,dy*t+4*slack*t*(1-t)];
  ctx.beginPath();
  ctx.moveTo(0,0);
  ctx.quadraticCurveTo(dx/2,dy/2+2*slack,dx,dy);
  ctx.strokeStyle='#19e4d448';
  ctx.shadowColor='#00ffd0';
  ctx.shadowBlur=7;
  ctx.lineWidth=10;
  ctx.stroke();
  ctx.shadowBlur=0;
  for(let i=0;i<count;i++) {
    const [x,y]=point(i/count), [u,v]=point((i+1)/count);
    const w=Math.hypot(u-x,v-y)/2+1.8, h=i%2?1.45:4.1;
    ctx.save();
    ctx.translate((x+u)/2,(y+v)/2);
    ctx.rotate(Math.atan2(v-y,u-x));
    ctx.beginPath();
    ctx.roundRect(-w,-h,2*w,2*h,h);
    ctx.lineWidth=4.3;
    ctx.strokeStyle='#043e48';
    ctx.stroke();
    const edge=ctx.createLinearGradient(0,-h,0,h);
    edge.addColorStop(0,'#ecfff8');
    edge.addColorStop(.52,'#4fffe3');
    edge.addColorStop(1,'#15b097');
    ctx.strokeStyle=edge;
    ctx.lineWidth=2.25;
    ctx.stroke();
    ctx.restore();
  }
  for(let i=0;i<3;i++) halo(ctx,...point((time*1.9+i/3)%1),12,.68);
  ctx.restore();
}

function hook(ctx,x,y,angle) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(1,1/GROUND_Y_SCALE);
  ctx.rotate(angle);
  halo(ctx,-12,0,29,.65);
  const steel=ctx.createLinearGradient(0,-18,0,16);
  for(const [t,c] of [[0,'#ecffff'],[.25,'#65fdeb'],[.53,'#096467'],[.8,'#3ceccc'],[1,'#ecfffa']])
    steel.addColorStop(t,c);
  ctx.beginPath();
  ctx.moveTo(-35,-3);
  ctx.lineTo(-25,-6);
  ctx.quadraticCurveTo(-25,-14,-33,-18);
  ctx.bezierCurveTo(-15,-18,0,-10,0,1);
  ctx.bezierCurveTo(0,14,-16,22,-30,14);
  ctx.bezierCurveTo(-16,15,-8,6,-15,2);
  ctx.lineTo(-35,4);
  ctx.closePath();
  ctx.fillStyle=steel;
  ctx.shadowColor='#21e6cb';ctx.shadowBlur=6;
  ctx.fill();
  ctx.lineWidth=1.6;ctx.strokeStyle='#d8fffa';ctx.stroke();
  ctx.restore();
}

export function drawSpearhook(ctx,p,owner,time) {
  const tip=spearTipPosition(p);
  const angle=Math.atan2((p.startY+p.vy*p.maxRange-tip.y)*GROUND_Y_SCALE-48,
    p.startX+p.vx*p.maxRange-tip.x);
  if(owner) {
    const side=p.vx<0?-1:1;
    const extend=Math.max(0,1-(time-p.spawnedAt)/.3);
    const from={x:owner.x+side*(6+24*extend),y:owner.y-(56+29*extend)/GROUND_Y_SCALE};
    chain(ctx,from,{x:tip.x-30*Math.cos(angle),y:tip.y-30*Math.sin(angle)/GROUND_Y_SCALE},time,6);
  }
  hook(ctx,tip.x,tip.y,angle);
}

export function drawReel(ctx,caster,target,time) {
  const side=target.x<caster.x?-1:1;
  const from={x:caster.x+side*8,y:caster.y-58/GROUND_Y_SCALE};
  const to={x:target.x,y:target.y-(target.kind==='champion'?52:23)/GROUND_Y_SCALE};
  const angle=Math.atan2((to.y-from.y)*GROUND_Y_SCALE,to.x-from.x);
  chain(ctx,from,to,time,10*Math.max(0,1-(time-caster.spearLink.start)*10));
  hook(ctx,to.x,to.y,angle);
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
  if (!unit.alive) {
    if(unit.visualEvent?.type==='death') drawDepartingSoul(ctx,unit,world.elapsedTime-unit.visualEvent.time);
    return;
  }
  const plate=unit.effects.find(e=>e.type==='spellproof');
  const shield=unit.effects.find(e=>e.type==='magicShield');
  const pose=sprite.states.get(unit);
  if(!pose?.pose || (!plate && !shield)) return;
  const scale=getChampionDrawHeight('antares')/ANTARES_HEIGHT;
  const flash=Math.max(0,1-(world.elapsedTime-(unit.runeFlashAt??-10))/.5);
  ctx.save();ctx.translate(unit.x,unit.y);ctx.scale(pose.direction*scale,scale);
  if(shield) {
    const strength=Math.min(1,shield.remaining*4);
    const age = Math.max(0,unit.def.abilities.E.duration-shield.remaining);
    drawArmorWisps(ctx,age,strength,flash);
    ctx.save();ctx.scale(1.035,1.015);ctx.globalAlpha*=.17*strength;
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

// A bright core gives way to uneven splinters and a fading pressure ring.
function burst(ctx,r,t,count) {
  const spread=1-(1-t)**3;
  halo(ctx,0,0,r*(.45+.55*spread),1-t);
  ctx.save();
  ctx.globalAlpha*=1-t;
  ctx.strokeStyle='#8dfff0';
  ctx.lineWidth=1.8*(1-t);
  ctx.beginPath();
  ctx.arc(0,0,r*.72*spread,0,tau);
  ctx.stroke();
  for(let i=0;i<count;i++) {
    const reach=r*(.63+.32*Math.sin(i*7.81+1))*spread;
    ctx.rotate(2.4);
    ctx.fillStyle=i%2?'#d9fff9':'#2afbd8';
    ctx.beginPath();
    ctx.moveTo(reach,0);
    ctx.lineTo(reach*.63,1.8*(1-t));
    ctx.lineTo(reach*spread*.44,0);
    ctx.lineTo(reach*.63,-1.4*(1-t));
    ctx.fill();
  }
  ctx.restore();
}

export function drawHookStrike(ctx,angle,radius,progress) {
  ctx.rotate(angle);
  burst(ctx,radius*.86,progress,11);
}

export function drawHookContact(ctx,v,t,world) {
  const collision=v.slot==='Q';
  const match=u=>u.id===v.targetId;
  const target=!collision && (world.champions.find(match) ?? world.minions.find(match));
  const h=v.kind==='minion'?23:52;
  ctx.save();
  ctx.translate(v.centerX ?? target?.x ?? v.x,v.centerY ?? target?.y ?? v.y);
  ctx.scale(1,1/GROUND_Y_SCALE);
  ctx.translate(0,-h);
  if(collision) {
    ctx.strokeStyle='#b3fff4';
    ctx.shadowColor='#10bda8';ctx.shadowBlur=6;
    ctx.lineWidth=3*(1-t);
    ctx.beginPath();ctx.ellipse(0,0,8+51*t,4+24*t,-.2,0,tau);ctx.stroke();
  }
  burst(ctx,collision?55:v.radius,t,collision?21:13);
  ctx.restore();
}

// Draw a tapered ribbon along a sampled path. Both ends fade to a point.
function wisp(ctx,path,width,color) {
  ctx.beginPath();
  for(const side of [1,-1]) {
    for(let i=0;i<=22;i++) {
      const t=side===1?i/22:1-i/22;
      const [x,y]=path(t), [u,v]=path(t+.001);
      const a=side*width*Math.sin(Math.PI*t)/Math.max(.0001,Math.hypot(u-x,v-y));
      ctx.lineTo(x+(v-y)*a,y-(u-x)*a);
    }
  }
  ctx.fillStyle=color;ctx.fill();
}

// Soft, uneven density rather than a sharp particle outline. Bake once, then
// advect the same mist through the vents with different scales and rotations.
let mistTexture;
function armorMist() {
  if (mistTexture) return mistTexture;
  const tile = document.createElement('canvas');
  tile.width = tile.height = 96;
  const c = tile.getContext('2d');
  for (let i=0; i<68; i++) {
    const angle = 2.4*i, d = 29*Math.sqrt(i/68);
    const x = 48+d*Math.cos(angle), y = 48+d*Math.sin(angle);
    const r = 9+8*Math.sin(i*1.71)**2;
    const g = c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,'#adfff1a6');
    g.addColorStop(.48,'#47f4ce57');
    g.addColorStop(1,'#16cbb900');
    c.fillStyle = g;
    c.fillRect(x-r,y-r,r*2,r*2);
  }
  mistTexture = tile;
  return tile;
}

function drawArmorWisps(ctx,age,strength,flash) {
  const mist = armorMist();
  const surge = Math.exp(-age*4) + flash*.5;
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha *= strength;
  const opacity = ctx.globalAlpha;
  // Shoulder, rib and hip seams. Each plume moves away from its source
  // before curling upwards. A fresh cast starts with no detached smoke.
  for (let i=0; i<8; i++) {
    const side = i%2 ? 1 : -1;
    const vent = Math.floor(i/2);
    const x = side*(vent===0 ? 22 : 15);
    const y = -94+vent*20+side*3;
    const phase = i*2.39;
    const life = .78+.16*Math.cos(phase);
    const front = Math.min(1,age/life);
    const flow = u => {
      const wave = phase+age*4.6-u*6;
      const drift = (37+10*Math.sin(phase)+surge*22)*u;
      return [x+side*(drift+u*8*Math.sin(wave)),
        y-(24+vent*5)*u*u + (6+u*5)*Math.cos(wave)*u - 8*u];
    };
    for(let j=0;j<6;j++) {
      const u = (age/life+j/6+i*.371)%1;
      if (u>front) continue;
      const [px,py] = flow(u);
      const size = (23+40*u)*(1+.17*Math.sin(phase+j*4));
      ctx.save();
      ctx.globalAlpha *= Math.sin(Math.PI*u)**.7*(1-u)*(.34+.16*surge);
      ctx.translate(px,py);
      ctx.rotate(phase+j*2+side*u*2);
      ctx.drawImage(mist,-size*.5,-size*.35,size,size*.7);
      ctx.restore();
    }
    ctx.globalAlpha = opacity*(.18+.09*Math.sin(age*5+phase)+surge*.14);
    wisp(ctx,t=>flow(t*front),1.3+surge,'#8fffe7');
    ctx.globalAlpha = opacity;
    halo(ctx,x,y,14+surge*10,.26+.14*Math.sin(phase+age*6)+surge*.23);
  }
  ctx.restore();
}

function drawDepartingSoul(ctx,unit,age) {
  const t=(age-.36)/1.86;
  if(t<=0 || t>=1) return;
  const rise=Math.min(1,t*1.35);
  const fall=Math.min(1,(age-.36)/.57);
  const sourceX=5+17*fall, sourceY=-65+46*fall;
  ctx.save();
  ctx.translate(unit.x,unit.y);
  ctx.scale(Math.cos(unit.facing)<0?-1:1,1);
  ctx.globalAlpha*=Math.min(1,t*7,(1-t)*3);
  const headY=-64-108*rise*rise;
  const headX=13+16*Math.sin(7*t);
  const detach=Math.max(0,(t-.54)/.46);
  halo(ctx,sourceX,sourceY,39,Math.max(0,1-t*1.8));
  for(let i=0;i<8;i++) {
    const path=s=>{
      const u=detach+(1-detach)*s;
      const sway=Math.sin(Math.PI*u);
      return [sourceX+(headX-sourceX)*u+sway*(13*Math.sin(u*7-t*11)+13*Math.sin(i*2.4+u*4)),
        sourceY+(headY-sourceY)*u+6*sway*Math.cos(i+u*9)];
    };
    wisp(ctx,path,4+i%3,i%2?'#2ff7c642':'#55cfff40');
    wisp(ctx,path,.85,'#c3fff587');
  }
  halo(ctx,headX,headY,32,.85);
  for(let i=0;i<18;i++) {
    const p=(t*1.6+i*.618)%1;
    halo(ctx,sourceX+Math.sin(i*5+p*3)*(8+p*31),
      sourceY+(headY-sourceY-22)*p,2+i%3,Math.sin(p*Math.PI)*(1-detach));
  }
  ctx.restore();
}
