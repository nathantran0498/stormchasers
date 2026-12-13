import { BUTCH_AXE } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight, MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { BUTCH } from '../data/champions/butch.js';
import { butchPose } from './butch-motion.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

const tau = Math.PI*2;
const clamp = x => Math.max(0,Math.min(1,x));
const heat = '#ff450c';
const gold = '#ffb53e';
const white = '#fff4c4';

function glow(ctx,x,y,r,color,opacity) {
  const a=ctx.globalAlpha;
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(.38,color+'95');
  g.addColorStop(1,color+'00');
  ctx.globalAlpha=a*clamp(opacity);
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,r*2,r*2);
  ctx.globalAlpha=a;
}

function stroke(ctx,path,color,width) {
  ctx.lineWidth=width;
  ctx.strokeStyle=color;
  ctx.stroke(path);
}

function line(ctx,x,y,x2,y2,color,width) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x2,y2);
  ctx.lineWidth=width;
  ctx.strokeStyle=color;
  ctx.stroke();
}

// Deterministic trajectories, independent of frame rate.
function sparks(ctx,t,r,count) {
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha*=1-t;
  const d=Math.sqrt(t);
  for(let i=0;i<count;i++){
    const a=i*2.4, distance=r*(.46+.54*Math.cos(i*56)**2);
    const x=Math.cos(a)*distance, y=Math.sin(a)*distance*.84;
    const len=(1-t)*(.04+.12*(i%3));
    const drop=t*t*r*.35;
    line(ctx,x*d,y*d+drop,x*(d+len),y*(d+len)+drop,i%3?heat:gold,i%4*.56+.65);
  }
  ctx.restore();
}

// Five separately lit pieces, with a broken seam across the face at full shred.
let shield;
function shieldArt() {
  const rim='M0 -14 Q6 -10 13 -10 L12 1 Q11 9 0 15 Q-11 9 -12 1 L-13 -10 Q-6 -10 0 -14Z';
  return {
    rim:new Path2D(rim),
    pieces:[
      'M-10 -8 L0 -1 L-7 6 Q-11 2 -10 -8Z',
      'M-10 -8 L0 -11 V-1Z',
      'M0 -1 V-11 L10 -8Z',
      'M10 -8 Q11 2 7 6 L0 -1Z',
      'M0 -1 L7 6 L0 12 L-7 6Z'
    ].map(d=>new Path2D(d)),
    crack:new Path2D('M9 -13 L1 -3 L5 -3 L-4 5 L0 4 L-9 13 L-5 6 L-9 7 L-2 0 L-6 0 Z')
  };
}

export function drawArmorbreaker(ctx,unit,mark,time) {
  const champion=unit.kind==='champion';
  const zoom=ctx.getTransform().a;
  const scale=champion ? .81+clamp(zoom*.42)*.46 : .44+clamp(zoom*.66)*.23;
  const gap=unit.championId==='lucius'?32:['butch','freya'].includes(unit.championId)?24:12;
  const y=champion?getChampionDrawHeight(unit.championId)+gap-7:MINION_DRAW_HEIGHT-2;
  ctx.save();
  ctx.translate(unit.x-(champion?61:18)-(16*scale+2)/zoom,unit.y-y);
  ctx.scale(scale/zoom,scale/zoom);
  ctx.globalAlpha*=clamp(mark.remaining*5);
  const {pieces,rim,crack}=shield??=shieldArt();
  const full=mark.stacks===BUTCH.abilities.P.maxStacks;
  const flash=clamp(1-(BUTCH.abilities.P.duration-mark.remaining)*4);
  if(full || flash) glow(ctx,0,0,22,heat,flash+(full ? .68+.25*Math.sin(time*8) : 0));
  ctx.lineJoin='round';
  stroke(ctx,rim,'#130d11',3.4);
  const steel=ctx.createLinearGradient(-6,-12,5,11);
  steel.addColorStop(0,full?'#fff6ad':'#ffdfac');
  steel.addColorStop(.45,full?'#ff831c':'#996147');
  steel.addColorStop(1,'#ffe1ac');
  ctx.fillStyle=steel;
  ctx.fill(rim);
  for (let i=0;i<5;i++) {
    ctx.fillStyle=i>=mark.stacks?'#242430':flash>.54 && i===mark.stacks-1?white:
      full?'#ff4a12':i%2?'#ff9028':'#ffc04d';
    ctx.fill(pieces[i]);
    stroke(ctx,pieces[i],'#160e18',1.3);
  }
  if(full) {
    ctx.fillStyle='#160912';
    stroke(ctx,crack,'#ffec8b',2.6);
    ctx.fill(crack);
    line(ctx,-3,1,-12,-4,'#290c0e',2);
    line(ctx,2,0,11,4,'#290c0e',2);
  }
  ctx.restore();
}

// A tapered, curved steel edge with a broad translucent wake and a hot core.
function edge(ctx,length,bend,width,t,hot=false) {
  ctx.save();
  const sweep=clamp(.37+t*3.8);
  const from=clamp((t-.24)*1.38);
  const y=u=>4*bend*u*(1-u)-bend;
  const x=u=>length*(u-.5);
  const grad=ctx.createLinearGradient(-length/2,0,length/2,0);
  grad.addColorStop(0,'#b7000000');
  grad.addColorStop(.28,'#df1708ad');
  grad.addColorStop(.66,hot?'#ffbd29':'#ff5412');
  grad.addColorStop(1,'#ff7b2300');
  ctx.globalAlpha*=clamp((1-t)*1.7);
  ctx.beginPath();
  for(let j=0;j<=20;j++){
    const u=from+(sweep-from)*j/20;
    ctx.lineTo(x(u),y(u));
  }
  for(let j=20;j>=0;j--){
    const u=from+(sweep-from)*j/20;
    ctx.lineTo(x(u),y(u)+width*Math.sin(Math.PI*j/20)*(1-t));
  }
  ctx.fillStyle=grad;
  ctx.fill();
  ctx.globalCompositeOperation='lighter';
  for(const [offset,w,col] of [[1,5,'#ff460b90'],[0,1.65,white],[5,1,'#ff933d'],[-4,.7,'#ff6524']]){
    ctx.beginPath();
    for(let j=0;j<=16;j++){
      const u=from+(sweep-from)*j/16;
      ctx.lineTo(x(u),y(u)+offset*Math.sin(Math.PI*u));
    }
    ctx.lineWidth=w*(1-t*.8);
    ctx.strokeStyle=col;
    ctx.stroke();
  }
  ctx.restore();
}

function teeth(ctx,r,color) {
  ctx.save();
  for(let i=0;i<4;i++) {
    ctx.rotate(Math.PI/2);
    ctx.beginPath();
    ctx.moveTo(r-5,0);
    ctx.lineTo(r+3,-4);
    ctx.lineTo(r+1,0);
    ctx.lineTo(r+3,4);
    ctx.closePath();
    ctx.fillStyle=color;
    ctx.strokeStyle='#581318';
    ctx.lineWidth=1.5;
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

export function drawThrownAxe(ctx,p) {
  const {vx,vy,traveled}=p;
  const side=vx<0?-1:1;
  const hand=clamp(1-traveled/145);
  ctx.save();
  keepArtworkUpright(ctx,p.x,p.y);
  ctx.translate(p.x+side*40*hand,p.y-65-38*hand);
  const len=Math.min(128,traveled);
  if (len>0) {
    // Sample the same projected hand-to-chest path as the head of the axe.
    const tail=Math.max(0,1-(traveled-len)/145)-hand;
    const dx=len*vx-40*side*tail, dy=len*vy*GROUND_Y_SCALE+38*tail;
    ctx.save();
    ctx.rotate(Math.atan2(dy,dx));
    const distance=Math.hypot(dx,dy);
    const g=ctx.createLinearGradient(-distance,0,0,0);
    g.addColorStop(0,'#b11c0800');
    g.addColorStop(.65,'#ed300992');
    g.addColorStop(1,'#ffb533ed');
    ctx.fillStyle=g;
    ctx.beginPath();
    ctx.moveTo(-distance,0);
    ctx.quadraticCurveTo(-distance*.3,-6,0,-14);
    ctx.lineTo(0,14);
    ctx.quadraticCurveTo(-distance*.3,6,-distance,0);
    ctx.fill();
    ctx.globalCompositeOperation='lighter';
    for (const sign of [-1,1]){
      ctx.beginPath();
      for(let i=0;i<=28;i++){
        const u=i/28;
        ctx.lineTo((u-1)*distance,sign*(5+8*u)*Math.cos((traveled-len*(1-u))*.038));
      }
      ctx.strokeStyle=g;
      ctx.lineWidth=2.6;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.scale(side,1);
  ctx.rotate(traveled*.032);
  glow(ctx,11,0,29,heat,.8);
  ctx.drawImage(BUTCH_AXE.image,-28,-14,56,28);
  ctx.rotate(Math.PI/2);
  ctx.translate(-8,-24);
  edge(ctx,36,7,6,.2);
  ctx.restore();
}

// The brief impact is fixed in space. The slow follows the affected unit.
export function drawAxeSlow(ctx,unit,slow,time) {
  ctx.save();
  ctx.translate(unit.x,unit.y);
  if(unit.kind==='minion') ctx.scale(.78,.78);
  ctx.globalAlpha*=clamp(slow.remaining*5);
  const wave=Math.sin(time*10);
  for(const side of [-1,1]){
    ctx.beginPath();
    const angle=side<0 ? Math.PI : 0;
    ctx.ellipse(0,-2,24+wave*2,9,0,angle-.63,angle+.63);
    ctx.strokeStyle='#ff651acc';
    ctx.lineWidth=1.8;
    ctx.stroke();
  }
  ctx.translate(0,3+wave*2);
  glow(ctx,0,2,15,heat,.64);
  ctx.lineJoin='round';
  for(const y of [-5,1]){
    ctx.beginPath();
    ctx.moveTo(-8,y);
    ctx.lineTo(0,y+4);
    ctx.lineTo(8,y);
    ctx.lineWidth=4.5;
    ctx.strokeStyle='#511116';
    ctx.stroke();
    ctx.lineWidth=2.4;
    ctx.strokeStyle=y<0 ? '#ff7424' : '#ffda79';
    ctx.stroke();
  }
  ctx.restore();
}

export function drawImpaled(ctx,c,axe,height) {
  const pulse=.5+.5*Math.cos(axe.remaining*11);
  ctx.save();
  ctx.translate(c.x,c.y-height*.55);
  ctx.scale(axe.side,1);
  ctx.globalAlpha*=clamp(axe.remaining*6);
  glow(ctx,-5,0,32,'#ff2308',.62+.32*pulse);
  teeth(ctx,24+3*pulse,'#ffd077');
  ctx.rotate(.42);
  ctx.drawImage(BUTCH_AXE.image,-50,-14,56,28);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,-2,0,11,heat,.65+pulse*.3);
  ctx.restore();
}

// Both hands and the eyes share the sprite's mirrored, fixed-size transform.
function frenzy(ctx,x,y,time,side) {
  const beat=time*12+side;
  glow(ctx,x,y,23,'#ff220a',.82);
  ctx.save();
  ctx.translate(x,y);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,0,0,14,'#ff7310',.77+.2*Math.sin(beat));
  for(let j=0;j<3;j++){
    ctx.save();
    ctx.rotate(beat*.45+j*tau/3);
    ctx.beginPath();
    ctx.ellipse(0,0,11+Math.sin(beat+j)*2,8,.4,-1,.6);
    ctx.strokeStyle=j===0?'#ffe89a':'#ff630c';
    ctx.lineWidth=1.55;
    ctx.stroke();
    ctx.restore();
  }
  for(let j=0;j<8;j++){
    const u=(time*2.1+j*.37)%1;
    const dx=10*Math.cos(j*4.6+u*2);
    line(ctx,dx,-u*25,dx+Math.sin(j+beat)*2,-u*25-4,heat,2*(1-u));
  }
  ctx.restore();
}

function pulse(time) {
  const phase=(time*1.63)%1;
  return Math.exp(-180*(phase-.18)**2)+.58*Math.exp(-220*(phase-.43)**2);
}

export function drawButchBody(ctx,c,tile,time) {
  const pose=butchPose(tile);
  if(!pose) return;
  const [x,y,x1,y1,x2,y2]=pose;
  const berserk=c.effects.find(e=>e.type==='berserk');
  const rage=c.effects.find(e=>e.type==='rage');
  ctx.translate(-80,-160);
  if(berserk) {
    ctx.save();
    ctx.globalAlpha*=clamp(berserk.remaining*5);
    frenzy(ctx,x1,y1,time,1);
    frenzy(ctx,x2,y2,time,-1);
    ctx.restore();
  }
  if(!rage && !c.lastStand) return;
  const beat=pulse(time);
  ctx.globalCompositeOperation='lighter';
  const chestX=x*.71+10;
  glow(ctx,chestX,y+32,24+beat*15,'#fa1004',.38+.5*beat);
  for(let i=0;i<8;i++){
    const u=(time*1.5+i*.34)%1;
    const px=chestX+28*Math.cos(6*u+i*3.5),py=y+69-u*53;
    glow(ctx,px,py,2+Math.sin(u*Math.PI)*3,heat,.66*Math.sin(u*Math.PI));
  }
  if(!c.lastStand) return;
  // A double glint and thin lens flare stay visible after the six-second buff.
  const end=1-clamp(c.lastStand.end-time);
  glow(ctx,x,y,14+end*5,'#ff1609',.82);
  glow(ctx,x,y,8,'#ff8c20',.7+.25*beat);
  for(const dx of [-3,3]) {
    ctx.fillStyle=white;
    ctx.beginPath();
    ctx.ellipse(x+dx,y,2.55,1.45,-dx*.08,0,tau);
    ctx.fill();
  }
  const length=15+beat*8+end*8;
  const flare=ctx.createLinearGradient(x-length,y,x+length,y);
  flare.addColorStop(0,'#ff1a0000');
  flare.addColorStop(.5,'#ff9900ee');
  flare.addColorStop(1,'#ff1a0000');
  line(ctx,x-length,y,x+length,y,flare,1.35);
}

// Blood-red heat boils upward behind the silhouette. Leave the face clear.
export function drawRage(ctx,c,time) {
  const rage=c.effects.find(e=>e.type==='rage');
  if ((!rage && !c.lastStand) || c.effects.some(e=>e.type==='polymorph')) return;
  const beat=pulse(time);
  const last=c.lastStand;
  const power=last?1:clamp(rage.remaining*4);
  ctx.save();
  ctx.translate(c.x,c.y);
  ctx.globalAlpha*=power;
  glow(ctx,0,-52,77+beat*9,'#bb020c',.8);
  const plume=ctx.createLinearGradient(0,0,0,-125);
  plume.addColorStop(0,'#92000c00');
  plume.addColorStop(.25,'#78000f95');
  plume.addColorStop(.65,last ? '#ff251292' : '#ee150869');
  plume.addColorStop(1,'#ff190000');
  ctx.fillStyle=plume;
  for(let i=0;i<8;i++){
    const sign=i%2 ? -1 : 1;
    const a=time*5+i*2.4;
    const base=sign*(12+i*3.8);
    const peak=-87-22*Math.sin(a*.75)-14*beat;
    const x=base+sign*(12+10*Math.cos(a));
    ctx.beginPath();
    ctx.moveTo(base,0);
    ctx.bezierCurveTo(base-sign*28,-43,x+sign*18,-54,x,peak);
    ctx.bezierCurveTo(x+sign*29,-50,base-sign*4,-41,base+sign*14,0);
    ctx.fill();
  }
  for(let i=0;i<20;i++){
    const u=(time*(.82+.12*(i%4))+i*.618)%1;
    const x=(i%2?1:-1)*(19+23*Math.sin(i*1.7)**2+8*Math.sin(i+u*7));
    const y=-10-u*(76+i%6*8);
    const size=(i%5+2)*Math.sin(u*Math.PI);
    ctx.beginPath();
    ctx.moveTo(x-size,y);
    ctx.quadraticCurveTo(x+size*.3,y+size*2,x+size,y);
    ctx.quadraticCurveTo(x+size,y-8,x+size*Math.sin(i+u*5),y-size*(1+u*4));
    ctx.closePath();
    ctx.fillStyle=last?'#dd041baf':'#a90011b8';
    ctx.fill();
    glow(ctx,x,y,size*2+.01,'#ff1705',.8);
    if(i%3===0) glow(ctx,x,y,size*.75+.01,'#ffb93f',.94);
  }
  ctx.scale(1,GROUND_Y_SCALE);
  glow(ctx,0,0,63,'#cb0317',.6);
  ctx.beginPath();
  ctx.arc(0,0,40+beat*12,0,tau);
  ctx.lineWidth=1.5+beat;
  ctx.strokeStyle=last?'#ff6143bd':'#ff2e106c';
  ctx.stroke();
  ctx.restore();
}

export function drawChopGround(ctx,v) {
  const t=clamp(v.elapsed/v.duration);
  const extent=clamp(.16+t*6);
  ctx.save();
  ctx.translate(v.x,v.y);
  ctx.globalAlpha*=clamp(1.8-t*1.8);
  glow(ctx,0,0,81*extent,'#270f0a',.9);
  glow(ctx,0,0,69*extent,heat,.8*(1-t));
  for(let i=0;i<11;i++){
    const a=2.4*i;
    const length=extent*(46+36*Math.sin(31*i)**2);
    ctx.save();
    ctx.rotate(a);
    const p=new Path2D();
    const bend=8*Math.sin(i*4);
    p.moveTo(0,0);
    p.lineTo(length*.36,bend);
    p.lineTo(length*.57,-bend*.6);
    p.lineTo(length*.78,bend*.32);
    p.lineTo(length,0);
    p.moveTo(length*.57,-bend*.6);
    p.lineTo(length*.62,-bend-6*extent);
    p.lineTo(length*.77,-bend-12*extent);
    ctx.lineJoin='bevel';
    stroke(ctx,p,'#dec18b77',6*(1-t));
    stroke(ctx,p,'#271719',4*(1-t));
    if (t<.58) stroke(ctx,p,v.empowered?'#fff1ac':'#ff760c',2.6*(.58-t));
    ctx.restore();
  }
  ctx.restore();
}

function rubble(ctx,t) {
  for(let i=0;i<19;i++) {
    const u=clamp(t*(1.32+(i%5)*.26));
    if(u===1) continue;
    const d=(19+52*Math.sin(7*i)**2)*Math.sqrt(u);
    const lift=(25+11*(i%4))*4*u*(1-u);
    const size=(2+i%5)*(1-u*u);
    ctx.save();
    ctx.translate(d*Math.cos(i*2.4),d*Math.sin(i*2.4)*GROUND_Y_SCALE);
    ctx.fillStyle='#26180f75';
    ctx.fillRect(-size,-1,2*size,2);
    ctx.translate(0,-lift);
    ctx.rotate(i+u*8);
    ctx.scale(size,size);
    ctx.fillStyle='#3c2d2a';
    ctx.beginPath();
    ctx.moveTo(-1,.32);ctx.lineTo(-.7,-1);ctx.lineTo(1,-.4);ctx.lineTo(.65,.8);ctx.fill();
    ctx.fillStyle=i%3?'#c79464':'#ff8124';
    ctx.beginPath();
    ctx.moveTo(-1,.32);ctx.lineTo(-.7,-1);ctx.lineTo(.9,-.4);ctx.fill();
    ctx.restore();
  }
}

export function drawButchImpact(ctx,v) {
  const t=clamp(v.elapsed/v.duration);
  const small=v.targetKind==='minion';
  const height=small?MINION_DRAW_HEIGHT:v.champion?getChampionDrawHeight(v.champion):100;
  ctx.save();
  keepArtworkUpright(ctx,v.x,v.y);
  ctx.translate(v.x,v.y);
  ctx.scale(v.side,1);
  if(v.style==='chop'){
    const strike=clamp(t*2.15);
    if(strike<1) {
      for(const side of [-1,1]){
        ctx.save();
        ctx.translate(-18+side*8,-height*.56);
        ctx.rotate(1.12+side*.16);
        edge(ctx,height*1.37,20,32,strike,v.empowered);
        ctx.restore();
      }
      glow(ctx,0,-6,57,heat,1-strike);
      sparks(ctx,strike,59,18);
    }
    rubble(ctx,t);
  }else{
    ctx.translate(0,-height*.55);
    if(small) ctx.scale(.72,.72);
    if(v.style==='slash') {
      ctx.save();
      ctx.translate(-14,2);
      ctx.rotate(.79);
      edge(ctx,114,12,24,t);
      ctx.restore();
    } else if(v.style==='hit') {
      ctx.save();
      ctx.globalAlpha*=clamp(1.6-t*1.6);
      ctx.rotate(.78-t*.78);
      teeth(ctx,16+20*Math.abs(t-.32),v.empowered?gold:white);
      ctx.restore();
    } else if(v.style==='rip') {
      ctx.save();
      ctx.rotate(-.87);
      edge(ctx,119,10,23,t,true);
      ctx.restore();
      const u=clamp(t*1.9);
      if (u<1) {
        ctx.save();
        ctx.translate(-64*u,-32*4*u*(1-u));
        ctx.rotate(.42-u*3);
        ctx.globalAlpha*=clamp(2*(1-u));
        ctx.drawImage(BUTCH_AXE.image,-50,-14,56,28);
        ctx.restore();
      }
      glow(ctx,0,0,48,heat,1-t);
    }
    sparks(ctx,t,v.style==='rip'?66:43,v.style==='rip'?23:11);
    ctx.globalCompositeOperation='lighter';
    glow(ctx,0,0,30,heat,1-t);
    glow(ctx,0,0,15,white,clamp(1-t*2.2));
  }
  ctx.restore();
}
