import { FROST_ART } from '../../assets/sprites/visual-assets.js';
// Open palm on the shared basic/E contact drawing, relative to the planted foot.
export function frostSocket(height, side) {
  return { x: side * height * 52 / 192, y: -height * 154 / 192 };
}

export function drawIceFacet(ctx, x, y, length, width, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const blade = ctx.createLinearGradient(-length, 0, 0, 0);
  blade.addColorStop(0, 'rgba(89,113,220,.24)');
  blade.addColorStop(.67, '#74c7fa');
  blade.addColorStop(1, '#efffff');
  ctx.fillStyle = blade;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length * .68, -width);
  ctx.lineTo(-length, 0);
  ctx.lineTo(-length * .73, width);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(236,251,255,.85)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-length * .68, -width);
  ctx.lineTo(-length * .82, -.2);
  ctx.fill();
  ctx.restore();
}

const motifs = {
  crest: [3, 3, 250, 114], pillar: [259, 3, 234, 250], shard: [515, 3, 250, 49],
  prison: [3, 259, 188, 250], flake: [259, 259, 248, 250], shatter: [515, 259, 250, 240],
};

export function frostArt(ctx, key, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.drawImage(FROST_ART.image, ...motifs[key], x, y, w, h);
}

const TAU = Math.PI*2;
const clamp = t => Math.max(0,Math.min(1,t));

function light(ctx,x,y,r,color) {
  if (r<=0) return;
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color);
  g.addColorStop(1,'transparent');
  ctx.fillStyle=g;
  ctx.fillRect(x-r,y-r,2*r,2*r);
}

function glint(ctx,x,y,r) {
  if (r<=0) return;
  light(ctx,x,y,r*1.5,'#61eaff');
  ctx.save();
  ctx.translate(x,y);
  ctx.fillStyle='#f4ffff';
  ctx.beginPath();
  for(let i=0;i<4;i++){
    ctx.lineTo(r,0);
    ctx.quadraticCurveTo(0,0,0,r);
    ctx.rotate(Math.PI/2);
  }
  ctx.fill();
  ctx.restore();
}

function arc(ctx,r,start,end,width,color) {
  ctx.beginPath();
  ctx.arc(0,0,r,start,end);
  ctx.lineWidth=width;
  ctx.strokeStyle=color;
  ctx.stroke();
}

// A single cut crystal with a dark bottom face and a white bevel. Local tip at (0,0).
function crystal(ctx,x,y,length,width,angle) {
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  ctx.scale(length,width);
  const faces=[
    ['#1865b6',0,0,-.63,1,-1,.08],
    ['#69ceff',0,0,-1,.08,-.72,-1],
    ['#f4ffff',0,0,-.72,-1,-.61,-.55],
    ['#97f7ff',0,0,-.79,.14,-.62,.42],
    ['#2a8ce6',-.61,-.55,-1,.08,-.72,-1],
    ['#c9fcff',-.63,1,-1,.08,-.77,.37],
  ];
  for(const [color,x1,y1,x2,y2,x3,y3] of faces){
    ctx.fillStyle=color;
    ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.lineTo(x3,y3);ctx.fill();
  }
  ctx.restore();
}

export function drawRime(ctx,zone) {
  const t=zone.elapsed, r=zone.radius;
  const spread=1-(1-clamp(t/.45))**3;
  ctx.save();
  ctx.translate(zone.x,zone.y);
  const frost=ctx.createRadialGradient(0,0,0,0,0,r);
  frost.addColorStop(0,'#112f75aa');
  frost.addColorStop(.45,'#3179cc44');
  frost.addColorStop(.88,'#7cdfff21');
  frost.addColorStop(1,'#42dfff99');
  ctx.fillStyle=frost;ctx.beginPath();ctx.arc(0,0,r,0,TAU);ctx.fill();
  ctx.save();
  ctx.globalAlpha*=.34*spread;
  frostArt(ctx,'flake',-r*spread,-r*spread,2*r*spread,2*r*spread);
  ctx.restore();
  arc(ctx,r-2,0,TAU,4,'#1069ac');
  arc(ctx,r-1.6,0,TAU,2.4,'#d9ffff');
  arc(ctx,r-7,-Math.PI/2,TAU*(1-t/zone.duration)-Math.PI/2,2,'#9dfbff');
  arc(ctx,zone.coreRadius,0,TAU,3,'#bcefff');
  for(let i=0;i<12;i++){
    ctx.rotate(TAU/12);
    const a=t*.48;
    arc(ctx,r-12,a,a+.23,1.5,'#b8faff');
    drawIceFacet(ctx,r-22,0,16,5,Math.PI);
    glint(ctx,r-11,0,4+2*Math.sin(t*5+i));
    glint(ctx,r*.75*Math.cos(a),r*.75*Math.sin(a),5*Math.max(0,Math.sin(i*4+t*3)));
  }
  ctx.restore();
}

export function drawSolidPillar(ctx,zone) {
  const t=zone.elapsed, thaw=clamp((zone.duration-t)/.32);
  const rise=1-(1-clamp(t/.33))**3;
  const w=zone.coreRadius*2.55,h=w*1.86*rise;
  ctx.save();
  ctx.translate(zone.x,zone.y);
  ctx.scale(1,.48);light(ctx,0,0,w,'#163879');ctx.scale(1,1/.48);
  light(ctx,0,-h*.55,h*.67,'#77ecffb0');
  ctx.save();ctx.globalAlpha*=thaw;
  frostArt(ctx,'pillar',-w/2,-h+w*.12,w,h);
  for(const s of [-1,1]){
    crystal(ctx,s*w*.46,-h*.49,h*.50,8*rise,-Math.PI/2+s*.39);
    glint(ctx,s*w*.46,-h*.49,6);
  }
  glint(ctx,w*.14,-h*.91,10+4*Math.sin(t*4));
  for(let i=0;i<14;i++){
    const f=(i*.37+t*.51)%1;
    glint(ctx,Math.cos(i*13+f*3)*w*.57,-h*f,4*Math.sin(f*Math.PI));
  }
  ctx.restore();
  if(thaw<1) drawShatter(ctx,1-thaw,57,18);
  ctx.restore();
}

export function drawIceBolt(ctx,shard,traveled,time) {
  const length=Math.min(traveled+8,shard?75:29);
  const width=Math.min(length*.25,shard?13:5);
  const tip=shard?28:6;
  ctx.save();
  ctx.translate(Math.min(tip,traveled*.5),0);
  const tail=Math.min(traveled,shard?125:58);
  if(tail>0){
    const gradient=ctx.createLinearGradient(-tail,0,0,0);
    gradient.addColorStop(0,'#389fff00');gradient.addColorStop(.65,'#6ceaffbb');gradient.addColorStop(1,'white');
    ctx.fillStyle=gradient;
    for(const s of [-1,1]){
      ctx.beginPath();ctx.moveTo(-tail,0);
      ctx.quadraticCurveTo(-tail*.62,s*width*2,0,0);
      ctx.lineTo(-tail*.45,s*width*.38);ctx.fill();
    }
  }
  light(ctx,-length*.55,0,width*2.4,'#48deff');
  crystal(ctx,0,0,length,width,0);
  glint(ctx,-length*.65,-width*.55,width*.73);
  for(let i=0;i<(shard?10:4);i++){
    const f=(i*.37+time*3)%1;
    drawIceFacet(ctx,-tail*f,width*1.36*Math.sin(i*4+f*4),9*(1-f),1.9,i*.34);
  }
  ctx.restore();
}

export function drawShatter(ctx,t,r,count) {
  const f=1-(1-t)**3;
  light(ctx,0,0,r*(1-t),'#c4ffff');
  glint(ctx,0,0,r*.65*(1-t)**3);
  for(let i=0;i<count;i++){
    const angle=i*2.4;
    const reach=r*(.16+f*(.32+.34*Math.sin(i*7)**2));
    const x=Math.cos(angle)*reach, y=Math.sin(angle)*reach+r*(.35*t*t-.26*t);
    crystal(ctx,x,y,r*(.14+.17*(i%3)/2)*(1-.6*t),r*.066,angle+t*(i%2?3:-3));
    if(i%3===0)glint(ctx,x,y,4*(1-t));
  }
}

export function drawPrison(ctx,height,remaining,duration) {
  const grow=1-(1-clamp((duration-remaining)/.26))**3;
  const thaw=clamp(remaining/.32);
  const h=height*grow, w=height*.68;
  ctx.save();
  ctx.globalAlpha*=thaw;
  light(ctx,0,-h*.45,w*.85,'#60dcff88');
  ctx.save();ctx.scale(1,.36);
  arc(ctx,w*.57,0,TAU,3,'#beffff');
  arc(ctx,w*.62,-Math.PI/2,TAU*remaining/duration-Math.PI/2,4,'#75dbff');
  ctx.restore();
  ctx.save();ctx.globalAlpha*=.76;
  frostArt(ctx,'prison',-w/2,9-h,w,h);ctx.restore();
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=s*w*(.36+i*.075), y=-h*(.72-i*.23);
      crystal(ctx,x,y,-y,7*grow,-Math.PI/2+s*(.12+i*.16));
      glint(ctx,x,y,5+3*Math.sin(remaining*6+i));
    }
  }
  const size=w*.32*grow;
  glowSeal(ctx,0,-h*.82,size,remaining);
  ctx.restore();
  if(thaw<1) {
    ctx.save();ctx.translate(0,-height*.42);ctx.globalAlpha*=thaw;
    drawShatter(ctx,1-thaw,height*.54,26);ctx.restore();
  }
}

export function glowSeal(ctx,x,y,size,time) {
  ctx.save();ctx.translate(x,y);ctx.rotate(time*.65);
  light(ctx,0,0,size*.8,'#025ca4');
  frostArt(ctx,'flake',-size*.5,-size*.5,size,size);
  glint(ctx,0,0,size*.24);
  ctx.restore();
}

// The clipped strip is already rotated into local space. Anchor the wake to
// distance traveled so each ridge rises and dissolves in place.
export function drawSpikeRidges(ctx,length,r) {
  const wake=ctx.createLinearGradient(-length,0,0,0);
  wake.addColorStop(0,'#b8fcff00');
  wake.addColorStop(.7,'#62dbff47');
  wake.addColorStop(1,'#baf6ff99');
  ctx.fillStyle=wake;
  for(const side of [-1,1]){
    ctx.beginPath();
    ctx.moveTo(-length,side*r*.27);
    ctx.bezierCurveTo(-length*.45,side*r*.55,-length*.2,side*r*1.45,0,0);
    ctx.lineTo(-length,0);
    ctx.fill();
  }
  for(let i=Math.floor(length/23);i>=0;i--){
    const behind=length-i*23;
    if(behind>185) break;
    const life=clamp(behind/185);
    ctx.save();
    ctx.globalAlpha*=Math.sin(Math.PI*life)**.6;
    for(const side of [-1,1]){
      const y=side*r*(.64+.18*Math.sin(i*13));
      drawIceFacet(ctx,-behind,y,34+15*Math.sin(i*5),5,side*.45);
      glint(ctx,-behind,y,5);
    }
    ctx.restore();
  }
  const crest=Math.min(length,r*3.35);
  for (const side of [-1,1]) {
    ctx.save();
    ctx.scale(1,side);
    frostArt(ctx,'crest',-crest,-r,crest,r*1.25);
    ctx.restore();
  }
  for(let i=-2;i<=2;i++){
    const y=i*r*.36, x=-4-Math.abs(i)*12;
    crystal(ctx,x,y,42-5*Math.abs(i),4,i*.18);
    glint(ctx,x,y,7);
  }
}
