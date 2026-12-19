import { ARIN_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { ARIN_HEIGHT } from './arin-motion.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

function line(ctx, x, y, endX, endY, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(endX,endY); ctx.stroke();
}

// Wrist positions in atlas pixels, relative to the foot anchor of each pose.
const kamaHands = [
  [97,87], [94,91], [76,82], [48,86], [34,86], [38,60], [32,56], [24,56],
];
const kunaiHand = [40,101];

const TAU = Math.PI*2;
const scale = getChampionDrawHeight('arin') / ARIN_HEIGHT;

function glow(ctx,x,y,r,color) {
  const light = ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,color);
  light.addColorStop(1,'transparent');
  ctx.fillStyle=light;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}

function flare(ctx,x,y,size,color='#d9acff') {
  ctx.save();
  ctx.translate(x,y);
  glow(ctx,0,0,size*1.35,color);
  ctx.fillStyle='#fffaff';
  ctx.beginPath();
  for(let i=0;i<4;i++) {
    ctx.lineTo(size,0);
    ctx.quadraticCurveTo(0,0,0,size);
    ctx.rotate(Math.PI/2);
  }
  ctx.fill();
  ctx.restore();
}

// Project the displacement once, so the links and blades keep their thickness at all angles.
function chainToHand(ctx,owner,pose,x,y) {
  const [hx,hy] = kamaHands[pose?.arinTile - 82] ?? [23,56];
  const side=pose?.direction ?? (Math.cos(owner.facing)<0?-1:1);
  const dx=owner.x+side*hx*scale-x, dy=(owner.y-y)*GROUND_Y_SCALE-hy*scale;
  const length=Math.hypot(dx,dy);
  ctx.save();
  ctx.rotate(Math.atan2(dy,dx));
  line(ctx,0,0,length,0,'#6325c777',7);
  line(ctx,0,0,length,0,'#dc90ff',1.3);
  ctx.beginPath();
  const count=Math.round(length/10);
  for(let i=0;i<count;i++) {
    const d=(i+.5)*length/count;
    ctx.moveTo(d+6,0);
    ctx.ellipse(d,0,6,i%2?1.35:3,0,0,TAU);
  }
  for(const [color,width] of [['#200f37',3.6],['#dabaff',1.5]]) {
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  }
  for(let d=18;d<length;d+=50) flare(ctx,d,0,4);
  ctx.restore();
}

function kama(ctx) {
  line(ctx,-19,0,10,0,'#251239',7);
  line(ctx,-19,-1,10,-1,'#e1b8ff',2);
  ctx.beginPath();
  ctx.moveTo(-12,-8);
  ctx.bezierCurveTo(12,-23,29,-6,9,21);
  ctx.quadraticCurveTo(15,-4,-4,2);
  ctx.lineTo(0,-5); ctx.closePath();
  ctx.fillStyle='#502395'; ctx.fill();
  ctx.lineWidth=1.7; ctx.strokeStyle='#faf4ff'; ctx.stroke();
  ctx.beginPath();ctx.moveTo(-12,-8);
  ctx.bezierCurveTo(12,-23,29,-6,9,21);
  ctx.quadraticCurveTo(22,-11,-12,-8);
  ctx.fillStyle='#d6baff'; ctx.fill();
  flare(ctx,5,-4,8);
}

export function drawKamaPull(ctx,owner,target,pose) {
  const x=target.x, y=target.y-(target.kind==='champion'?48:27)/GROUND_Y_SCALE;
  ctx.save(); keepArtworkUpright(ctx,x,y); ctx.translate(x,y);
  chainToHand(ctx,owner,pose,x,y);
  ctx.rotate(Math.atan2((target.y-owner.y)*GROUND_Y_SCALE,x-owner.x));
  kama(ctx);
  flare(ctx,10,0,17*target.chainPull.remaining/.16);
  ctx.restore();
}

export function drawShadowProjectile(ctx,world,p,pose) {
  const chain=p.abilityKey==='arin_W';
  const owner=world.champions.find(c=>c.id===p.ownerId);
  const side=Math.cos(p.launchFacing ?? Math.atan2(p.vy,p.vx))<0?-1:1;
  const [reach,height]=chain ? kamaHands[0] : kunaiHand;
  // Homing kunai use the live destination. The chain follows its original ray.
  const target=p.targetId ? world.findUnitById(p.targetId) : null;
  const travel=target ? Math.max(0,world.elapsedTime-p.spawnedAt)*p.speed : p.traveled;
  const toX=target ? target.x-p.x : p.vx*p.maxRange;
  const toY=target ? target.y-p.y : p.vy*p.maxRange;
  const progress=target ? travel/Math.max(1,travel+Math.hypot(toX,toY)) : Math.min(1,travel/p.maxRange);
  const dx=side*reach*scale, dy=-height*scale;
  const impactHeight=target?.kind==='minion' ? 24 : 46;
  const x=p.x+dx*(1-progress), y=p.y+(dy*(1-progress)-impactHeight*progress)/GROUND_Y_SCALE;
  ctx.save(); keepArtworkUpright(ctx,x,y); ctx.translate(x,y);
  if(chain && owner?.alive) chainToHand(ctx,owner,pose,x,y);
  const offset=target ? 1-progress : 1;
  ctx.rotate(Math.atan2(toY*GROUND_Y_SCALE-(impactHeight+dy)*offset,toX-dx*offset));
  const length=Math.min(chain?58:103,travel+1);
  const tail=ctx.createLinearGradient(-length,0,0,0);
  tail.addColorStop(0,'#6612ce00'); tail.addColorStop(.75,'#ae4affaa'); tail.addColorStop(1,'#fbdcff');
  for(const sign of [-1,1]) {
    ctx.beginPath(); ctx.moveTo(-length,0);ctx.quadraticCurveTo(-length*.32,sign*14,6,0);
    ctx.lineTo(0,sign*9);ctx.fillStyle=tail;ctx.fill();
  }
  line(ctx,-length,0,0,0,tail,3);
  glow(ctx,0,0,25,'#b162ff');
  if(chain) kama(ctx);
  else {
    ctx.beginPath();ctx.arc(-17,0,4,0,TAU);ctx.lineWidth=2;ctx.strokeStyle='#f3daff';ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-14,0);ctx.lineTo(-5,-8);ctx.lineTo(24,0);ctx.lineTo(-5,8);
    ctx.closePath();ctx.fillStyle='#341055';ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.moveTo(-14,0);ctx.lineTo(-5,-8);ctx.lineTo(24,0);
    ctx.fillStyle='#e7dcff';ctx.fill();
    flare(ctx,-4,0,7);
  }
  ctx.restore();
}

export function drawShadowStatus(ctx,world,u,height) {
  if (!u.alive) return;
  const time=world.elapsedTime;
  if(u.championId==='arin' && time>=(u.embraceReadyAt??0)) {
    ctx.save();ctx.translate(u.x+(Math.cos(u.facing)<0?-15:15),u.y-height*.47);
    ctx.rotate(time*1.4);glow(ctx,0,0,14,'#ac54ff');
    ctx.strokeStyle='#ecdfff';ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(0,0,7,.3,4.6);ctx.stroke();flare(ctx,7,2,4,'#71ffce');ctx.restore();
  }
}

export function drawKunaiMark(ctx,mark,time) {
  ctx.save();
  const size=1+.06*Math.sin(time*8)+.38*Math.max(0,1-(3-mark.remaining)*6);
  ctx.scale(size,size);
  glow(ctx,0,0,25,'#ae29ff');
  ctx.fillStyle='#190924';ctx.strokeStyle='#fecfff';ctx.lineWidth=1.6;
  ctx.beginPath();ctx.arc(0,0,12,0,TAU);ctx.fill();
  ctx.beginPath();ctx.arc(0,0,13,-Math.PI/2,TAU*mark.remaining/3-Math.PI/2);ctx.stroke();
  for(let i=0;i<4;i++){
    ctx.rotate(Math.PI/2);ctx.beginPath();ctx.moveTo(4,-3);ctx.lineTo(19,0);
    ctx.lineTo(6,3);ctx.lineTo(3,7);ctx.closePath();ctx.fillStyle='#b157ff';ctx.fill();ctx.stroke();
  }
  flare(ctx,0,0,6);
  ctx.restore();
}

// Tint each full-body pose once. The phantom travels through the low
// dash poses, then settles into the same breathing cycle as its owner.
// Each roster can decode the same hero at a different texture density.
const phantomSheets = new WeakMap();
function phantomSprite(ctx, side, tile = 120) {
  const sheet = ARIN_ACTIONS.image;
  let phantoms = phantomSheets.get(sheet);
  if (!phantoms) {
    phantoms = new Map();
    phantomSheets.set(sheet, phantoms);
  }
  if (!phantoms.has(tile)) {
    const image = document.createElement('canvas');
    image.width = 320;
    image.height = 208;
    const ink = image.getContext('2d');
    ARIN_ACTIONS.draw(ink, tile % 10 * 320, Math.floor(tile / 10) * 208,
      320, 208, 0, 0, 320, 208);
    ink.globalCompositeOperation = 'source-atop';
    const tint = ink.createLinearGradient(0, 40, 0, 192);
    tint.addColorStop(0, '#b393ff77');
    tint.addColorStop(.55, '#351775aa');
    tint.addColorStop(1, '#8055fa');
    ink.fillStyle = tint;
    ink.fillRect(0, 0, 320, 208);
    phantoms.set(tile, image);
  }
  ctx.save();
  ctx.scale(side * scale, scale);
  ctx.drawImage(phantoms.get(tile), -160, -192);
  ctx.restore();
}

export function drawPhantom(ctx,u,time) {
  const p=u.phantom, age=time-p.start;
  const side=p.toX<p.fromX?-1:1;
  const tile = age < .85 ? 116 + Math.floor(14 * age / .85) : Math.floor((age - .85) / .3) % 8;
  ctx.save();keepArtworkUpright(ctx,p.x,p.y);ctx.translate(p.x,p.y);
  ctx.globalAlpha*=Math.min(1,(2.85-age)*4);
  glow(ctx,0,-48,66,'#6d22e4bd');
  const trail=Math.max(0,Math.min(1,age*10,(1-age)*7));
  for(let i=3;i>=1 && trail>0;i--){
    ctx.save();ctx.globalAlpha*=.12*(4-i)*trail;
    ctx.translate((p.fromX-p.toX)*i*.044*trail,(p.fromY-p.toY)*i*.044*trail*GROUND_Y_SCALE);
    phantomSprite(ctx,side,tile);ctx.restore();
  }
  ctx.save();ctx.shadowColor='#9973ff';ctx.shadowBlur=9;ctx.globalAlpha*=.78;
  ctx.translate(0,-3+Math.sin(age*5)*2);phantomSprite(ctx,side,tile);ctx.restore();
  for(let i=0;i<3;i++){
    ctx.beginPath();ctx.ellipse(0,-5-i*6,33-i*2,9,0,time*4+i*2,time*4+i*2+3.7);
    ctx.strokeStyle=['#cfbfff','#8653ed','#9f76ff88'][i];ctx.lineWidth=2;ctx.stroke();
  }
  for(let i=0;i<10;i++){
    const f=(i*.31+time*.72)%1;
    flare(ctx,Math.cos(i*7+f*2)*35,-f*94,3*Math.sin(Math.PI*f));
  }
  ctx.restore();
}

function drawTransit(ctx,v,t) {
  const dx=v.endX-v.x, dy=(v.endY-v.y)*GROUND_Y_SCALE;
  const length=Math.hypot(dx,dy), swap=v.style==='swap';
  ctx.translate(0,-49);
  if(swap) {
    ctx.save();ctx.translate(0,49);ctx.globalAlpha*=.52;phantomSprite(ctx,dx<0?-1:1);ctx.restore();
  }
  ctx.rotate(Math.atan2(dy,dx));
  const color=swap?'#8452ff':'#ec298f';
  line(ctx,0,0,length,0,'#25123999',12*(1-t));
  line(ctx,0,0,length,0,color,5*(1-t));
  line(ctx,0,0,length,0,'#fff5ff',1.5);
  for(const sign of [-1,1]) {
    const wave=sign*(swap?38:13)*(1-t);
    ctx.beginPath();ctx.moveTo(0,0);
    ctx.bezierCurveTo(length*.3,wave,length*.7,-wave,length,0);
    ctx.bezierCurveTo(length*.7,-wave*.4,length*.3,wave*.4,0,0);
    ctx.fillStyle=color;ctx.fill();
    ctx.strokeStyle='#eddcff';ctx.lineWidth=1.3;ctx.stroke();
    const f=sign>0?t:1-t;
    flare(ctx,f*length,3*wave*f*(1-f)*(1-2*f),11);
  }
  flare(ctx,0,0,18);flare(ctx,length,0,20);
}

function cut(ctx,angle,r,bend,color) {
  ctx.save();ctx.rotate(angle);
  for(const [width,ink] of [[14,'#28113e99'],[9,color],[3,'#fffaff']]){
    ctx.beginPath();ctx.moveTo(-r,0);ctx.quadraticCurveTo(0,bend-width,r,0);
    ctx.quadraticCurveTo(0,bend+width,-r,0);ctx.fillStyle=ink;ctx.fill();
  }
  ctx.restore();
}

function sparks(ctx,t,count,radius,color) {
  for(let i=0;i<count;i++){
    ctx.rotate(TAU/count);
    const r=radius*(1-(1-t)**3)*(.55+.45*Math.sin(i*23)**2);
    line(ctx,r,0,r+14*(1-t),-5*(1-t),color,2);
    flare(ctx,r,0,3);
  }
}

function drawEmbrace(ctx,t) {
  const pulse=Math.sin(Math.PI*t);
  glow(ctx,0,0,53,'#38ffbc66');
  for(let i=0;i<3;i++) {
    ctx.beginPath();
    for(let j=0;j<=18;j++){
      const f=Math.max(0,t-.012*(18-j));
      const a=i*TAU/3+7*f;
      ctx.lineTo(Math.cos(a)*39*(1-f),40-70*f+Math.sin(a)*11);
    }
    ctx.strokeStyle=i===0?'#dabaff':'#67ffd4'; ctx.lineWidth=2.4; ctx.stroke();
    flare(ctx,Math.cos(i*TAU/3+7*t)*39*(1-t),40-70*t+Math.sin(i*TAU/3+7*t)*11,7,'#46ffc4');
  }
  ctx.translate(0,-18*t);
  for(const [color,width] of [['#0c674c',7],['#9fffd0',4]]) {
    line(ctx,-9*pulse,0,9*pulse,0,color,width);
    line(ctx,0,-9*pulse,0,9*pulse,color,width);
  }
}

export function drawShadowSlash(ctx,v,t,world) {
  const unit=v.unitId==null?null:world.champions.find(c=>c.id===v.unitId) ?? world.minions.find(m=>m.id===v.unitId);
  if(v.unitId!=null && !unit) return;
  ctx.save();ctx.translate(unit?.x??v.x,unit?.y??v.y);ctx.scale(1,1/GROUND_Y_SCALE);
  ctx.lineCap='round';
  if(v.style==='swap'||v.style==='ultimate') {
    drawTransit(ctx,v,t);
    ctx.restore();return;
  }
  ctx.translate(0,-(v.height??(unit?.kind==='minion'?27:49)));
  if(v.style==='embrace') drawEmbrace(ctx,t);
  else if(v.style==='hook') {
    // The opposing hooks snap shut while the target is being pulled, then fragment.
    const close=Math.min(1,t/.38);
    ctx.rotate(.55+t*.9);
    for(let i=0;i<2;i++){
      ctx.rotate(Math.PI);
      ctx.save();ctx.translate(15*(1-close),0);
      cut(ctx,0,31,-49,'#922aff');
      flare(ctx,30,0,8);ctx.restore();
    }
    flare(ctx,0,0,12+10*close);
    sparks(ctx,t,10,47,'#e6cdff');
  } else if(v.style==='claw'||v.style==='strike') {
    const ult=v.style==='strike';
    const size=Math.min(1,.5+t*3)*(1-.24*t);
    ctx.scale((v.side??1)*size,size);
    glow(ctx,0,0,42,ult?'#f72caa':'#8a2aff');
    cut(ctx,-.78+t*.3,ult?91:65,ult?9:34,ult?'#ec1a85':'#aa48ff');
    if(ult) cut(ctx,.83,73,-14,'#9544ff');
    flare(ctx,0,0,ult?27:14);sparks(ctx,t,ult?12:6,ult?70:38,'#ffe1ff');
  } else {
    const finish=v.style==='finish';
    ctx.rotate(t*.9);
    sparks(ctx,t,finish?18:8,finish?84:45,finish?'#ff95cc':'#ebc4ff');
    flare(ctx,0,0,finish?30:17,finish?'#ff228d':'#b045ff');
  }
  ctx.restore();
}
