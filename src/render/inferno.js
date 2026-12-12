import { FREYA_FX } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight, MINION_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { keepArtworkUpright, GROUND_Y_SCALE } from './projection.js';

const tau = 2*Math.PI;
const {sin,cos,min,max} = Math;
const clamp = t => min(1,max(0,t));
const noise = i => (sin(i*437.27+13)*1467.1 % 1 + 1)%1;
const height = u => u?.kind==='champion' ? getChampionDrawHeight(u.championId) : MINION_DRAW_HEIGHT;
const cells = [[0,0,418,397],[418,0,418,397],[836,0,418,397],
  [0,397,418,403],[418,397,418,403],[836,397,418,403],
  [0,810,418,410],[418,810,418,410],[836,810,418,410]];

function texture(c,id,x,y,w,h,alpha=1,angle=0) {
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  c.globalAlpha*=clamp(alpha);
  c.drawImage(FREYA_FX.image,...cells[id],-w/2,-h/2,w,h);
  c.restore();
}

function light(c,x,y,r,alpha=1) {
  if (r<=0) return;
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#ffffda');
  g.addColorStop(.2,'#ffcd49');
  g.addColorStop(.52,'#ff600077');
  g.addColorStop(1,'#ff300000');
  c.save();
  c.globalCompositeOperation='lighter';
  c.globalAlpha*=clamp(alpha);
  c.fillStyle=g;
  c.fillRect(x-r,y-r,r*2,r*2);
  c.restore();
}

function arc(c,x,y,rx,ry,angle,length,color,width,tilt=0) {
  c.beginPath();
  c.ellipse(x,y,rx,ry,tilt,angle,angle+length);
  c.strokeStyle=color;
  c.lineWidth=width;
  c.stroke();
}

function sparks(c,x,y,t,r,n,up=0) {
  c.save();
  c.globalAlpha*=1-clamp(t);
  for(let i=0;i<n;i++){
    const a=i*2.4, d=r*(.2+.8*noise(i))*(1-(1-t)**2);
    c.fillStyle=i%3?'#ffb539':'#fff6bd';
    c.fillRect(x+cos(a)*d,y+sin(a)*d*.68-up*t,1.1+noise(i),1+noise(i+1)*3);
  }
  c.restore();
}

function flame(c,x,y,r,time) {
  const f=time*9, id=Math.floor(f)%3, mix=f%1;
  light(c,x,y-r*.4,r*2,.42);
  for (const [tile,alpha] of [[id,1-mix],[(id+1)%3,mix]]) {
    texture(c,tile,x,y-r*.77,r*3,r*(2.5+.35*sin(f)),alpha,.13*sin(f*.8));
  }
}

function orb(c,x,y,r,time) {
  light(c,x,y,3*r,.54);
  flame(c,x,y,r*1.3,time);
  texture(c,3,x,y,r*2.7,r*2.7,1,time*3);
  light(c,x,y,r*1.18,.94);
}

// Palm centers measured from the foot anchor in each 200 x 180 pose.
const hands = [
  [[26,-72],[24,-72],[23,-72],[21,-72],[19,-72],[19,-72]],
  [[35,-79],[45,-102],[49,-99],[46,-94],[34,-78],[33,-77]],
  [[42,-69],[44,-95],[57,-119],[60,-119],[43,-95],[35,-68]],
  [[43,-79],[54,-102],[63,-104],[64,-108],[48,-95],[35,-68]],
  [[38,-68],[47,-18],[47,-10],[56,-76],[56,-139],[41,-71]],
  [[41,-72],[28,-94],[25,-116],[24,-116],[44,-94],[42,-72]],
  [[48,-94],[49,-142],[41,-149],[51,-116],[53,-60],[44,-55]]
];

let mask;
function mantle(c,sprite,scale,time) {
  if (!mask) {
    mask=document.createElement('canvas');
    mask.width=sprite.width; mask.height=sprite.height;
  }
  const m=mask.getContext('2d'), size=mask.width;
  m.clearRect(0,0,size,size);
  m.drawImage(sprite,0,0);
  m.globalCompositeOperation='source-in';
  m.fillStyle='#ffa326';
  m.fillRect(0,0,size,size);
  m.globalCompositeOperation='source-atop';
  for(let i=0;i<7;i++){
    const y=size-((time*90+i*35)%245);
    arc(m,size/2,y,74,29,0,Math.PI,'#fff9ba',3,sin(time+i)*.45);
  }
  m.globalCompositeOperation='source-over';
  c.save();
  c.globalCompositeOperation='lighter';
  c.scale(scale,scale);
  c.globalAlpha*=.16;
  c.shadowColor='#ff8000'; c.shadowBlur=8;
  c.drawImage(mask,-size/2,0);
  c.restore();
}

// Already in mirrored sprite coordinates.
export function drawFreya(c,unit,state,time,sprite,scale,foot) {
  const row=state.row, poses=hands[row], frame=state.arinFrame;
  if(poses && (row<2 || unit.pendingAction)){
    const i=Math.floor(frame), a=poses[i], b=poses[(i+1)%6];
    const x=(a[0]+(b[0]-a[0])*(frame-i))*scale;
    const y=(a[1]+(b[1]-a[1])*(frame-i))*scale;
    const size=row===3?8+10*clamp(frame/3):8;
    orb(c,x,y,size,time);
    if(row===5) {
      const p=clamp(frame/3);
      arc(c,0,-65,32,24,-1.5,tau*p,'#ffb540',1.7,-.48);
      flame(c,x-18*p,y+11*p,8,time);
    }
  }
  const guard=unit.effects.find(e=>e.type==='moltenShield');
  if (guard) {
    c.save();
    c.translate(0,-foot*scale);
    mantle(c,sprite,scale,time);
    c.restore();
    for(let j=0;j<3;j++){
      const a=time*5+j*tau/3;
      const y=-52+20*sin(a);
      arc(c,2,y,25,9,a,2.6,'#ffb130d9',1.6,.35);
      light(c,2+24*cos(a),y+9*sin(a),10,.65);
    }
  }
  if(unit.effects.some(e=>e.type==='fieldShield')){
    const g=c.createRadialGradient(0,0,.6,0,0,1);
    g.addColorStop(0,'#ffba3800');g.addColorStop(.92,'#ffa82435');g.addColorStop(1,'#ffe59888');
    c.save();c.translate(0,-59);c.scale(43,64);c.fillStyle=g;c.beginPath();c.arc(0,0,1,0,tau);c.fill();c.restore();
    arc(c,0,-59,43,64,0,tau,'#ffbc48',1.8);
    for(let i=0;i<3;i++)arc(c,0,-59,43,64,time*2+i*tau/3,.72,'#fff3be',2.35);
  }
}

const trails=new WeakMap();
export function drawBlaze(c,u,state,time) {
  const burn=u.effects?.find(e=>e.type==='infernalBlaze');
  const slow=u.effects?.find(e=>e.type==='slow' && e.tag==='volcanic_rupture');
  if(!burn&&!slow)return;
  const h=height(u), side=state?.direction ?? (cos(u.facing)<0?-1:1);
  c.save();c.translate(u.x,u.y);
  if (burn) {
    c.save();
    const strength=clamp(burn.remaining/.65);
    c.globalAlpha*=strength;
    c.translate(0,-(state?.poseLift||0));
    const pulse=clamp(1-burn.tickAccum*5);
    for(let j=0;j<3;j++){
      const x=side*h*[-.15,.14,-.19][j], y=-h*[.66,.64,.34][j];
      flame(c,x,y,h*.099*(.6+.4*strength+.36*pulse),time+j*.28);
      if(pulse>0)sparks(c,x,y,1-pulse,16,6,13);
      for(let i=0;i<3;i++){
        const p=(time*1.6+noise(i+3*j))%1;
        light(c,x+5*sin(i+time*7),y-h*.25*p,2.7,1-p);
      }
    }
    c.restore();
  }
  if(slow){
    const path=(trails.get(u)??[]).filter(p=>time-p.t<.35);
    const last=path.at(-1);
    if(!last||Math.hypot(u.x-last.x,u.y-last.y)>7)path.push({x:u.x,y:u.y,t:time});
    trails.set(u,path);
    c.globalAlpha*=clamp(slow.remaining*5);
    for(const p of path)light(c,p.x-u.x,(p.y-u.y)*GROUND_Y_SCALE,15,.55*(1-(time-p.t)/.35));
    for(let j=0;j<3;j++){
      const a=time*6+j*tau/3;
      arc(c,0,-6-j*3,26,8,a,1.9,'#ff8e38',1.5);
      texture(c,8,24*cos(a),-11+8*sin(a),26,27,.78);
      light(c,26*cos(a),-6-j*3+8*sin(a),7);
    }
  }
  c.restore();
}

// Refract narrow strips of the already drawn lane behind the projectile.
function shimmer(c,x,y,time) {
  const m=c.getTransform();
  const X=m.a*x+m.c*y+m.e, Y=m.b*x+m.d*y+m.f;
  c.save();c.resetTransform();c.globalAlpha=.42;
  for(let i=-12;i<12;i++){
    const d=sin(time*42+i*.8)*3*(1-Math.abs(i)/12);
    c.drawImage(c.canvas,X-22,Y+i*2,44,2,X-22+d,Y+i*2,44,2);
  }
  c.restore();
}

function comet(c,x,y,a,r,time) {
  c.save();c.translate(x,y);c.rotate(a);
  texture(c,6,-1.58*r,0,5.8*r,6*r,1,.04*sin(time*42));
  texture(c,3,0,0,2.4*r,2.4*r,1,time*6);
  light(c,0,0,2.25*r,.8);
  light(c,0,0,r*.88);
  c.restore();
}

export function drawFireball(c,world,p,target) {
  const big=p.abilityKey==='freya_Q', time=world.elapsedTime;
  const length=target?Math.hypot(target.x-p.startX,target.y-p.startY):p.maxRange;
  const t=clamp(Math.hypot(p.x-p.startX,p.y-p.startY)/max(1,length));
  const dx=(cos(p.launchFacing)<0?-1:1)*(big?48:45), dy=big?-81:-89;
  const end=target?-height(target)*.48:-56;
  const x=p.x+dx*(1-t), y=p.y+dy*(1-t)+end*t;
  const a=Math.atan2(((target?.y??p.startY+p.vy*length)-p.startY)*GROUND_Y_SCALE+end-dy,
    (target?.x??p.startX+p.vx*length)-p.startX-dx);
  c.save();keepArtworkUpright(c,p.x,p.y);
  if(big)shimmer(c,x-48*cos(a),y-48*sin(a),time);
  comet(c,x,y,a,big?19:8,time);
  c.restore();
}

function cracks(c,r,t) {
  for(let i=0;i<11;i++){
    const a=(i+.6*noise(i+5))*tau/11;
    c.beginPath();c.moveTo(0,0);
    for(let j=1;j<=8;j++){
      const d=r*(.61+.29*noise(i))*min(t,j/8);
      const b=a+.39*(noise(i*10+j)-.5);
      const x=d*cos(b), y=d*sin(b);
      c.lineTo(x,y);
      if(j%3===0 && j/8<t){
        c.lineTo(x+.17*r*cos(b+1),y+.17*r*sin(b+1));c.moveTo(x,y);
      }
      if(j/8>=t)break;
    }
    for(const [width,color] of [[5,'#300e09b0'],[3,'#df320ad9'],[1.3,'#ffba46']]){
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
  }
}

function landing(i,pulse,r) {
  const angle=pulse*2.4+i*tau/3, d=r*(.36+.28*noise(pulse+i));
  return [cos(angle)*d,sin(angle)*d];
}

function boundary(c,r,time) {
  c.fillStyle='#a3220d1f';c.beginPath();c.arc(0,0,r,0,tau);c.fill();
  arc(c,0,0,r-3,r-3,0,tau,'#ae230cbb',6);
  arc(c,0,0,r-2,r-2,0,tau,'#ffb34e',1.8);
  texture(c,7,0,0,2.14*r,2.14*r,.46,time*.32);
}

export function drawInfernoGround(c,world) {
  for(const u of world.champions){
    const action=u.pendingAction;
    if(u.championId!=='freya'||!['W','R'].includes(action?.slot))continue;
    const ab=u.def.abilities[action.slot], t=clamp(1-(action.releaseAt-world.elapsedTime)/ab.castTime);
    c.save();c.translate(action.payload.x,action.payload.y);
    boundary(c,ab.radius,world.elapsedTime);
    if(action.slot==='W')cracks(c,ab.radius,t);
    else for(let i=0;i<3;i++)light(c,...landing(i,1,ab.radius),32,t*.8);
    c.restore();
  }
  for(const z of world.zones){
    if(z.kind!=='pyromanic_field')continue;
    c.save();c.translate(z.x,z.y);
    boundary(c,z.radius,world.elapsedTime);
    for(let i=0;i<3;i++){
      const [x,y]=landing(i,Math.floor(z.elapsed)+1,z.radius);
      const t=clamp((z.tickAccum-.53)/.47);
      light(c,x,y,54,t);
      arc(c,x,y,30-21*t,30-21*t,0,tau,'#ff9f48aa',2);
      if(t>0){
        c.save();c.translate(x,y);c.scale(1,1/GROUND_Y_SCALE);
        c.globalAlpha*=min(1,t*5);
        const d=(1-t*t)*(240+40*i);
        comet(c,d*.4,-d,1.95,17+i*2,world.elapsedTime);
        c.restore();
      }
    }
    c.restore();
  }
  for(const v of world.vfx){
    if(v.type!=='inferno'||!v.radius)continue;
    const t=v.elapsed/v.duration, r=v.radius;
    c.save();c.translate(v.x,v.y);
    c.beginPath();c.arc(0,0,r,0,tau);c.clip();
    if(v.style==='rupture'){
      c.globalAlpha=clamp(2-2*t);
      cracks(c,r,1);
    }
    if(v.style==='salvo'){
      for(let i=0;i<3;i++){
        const [x,y]=landing(i,v.pulse,r);
        c.globalAlpha=1-t;
        texture(c,7,x,y,145*t,145*t,.86,t);
        texture(c,4,x,y-22,115,123,1-t);
        sparks(c,x,y,t,76,24,30);
      }
    } else {
      const d=r*min(1,.18+2*t);
      c.globalAlpha=clamp(1.45-1.5*t);
      texture(c,7,0,0,2.21*d,2.21*d,1,t*.8);
      arc(c,0,0,d-2,d-2,0,tau,'#ffca76',2);
      light(c,0,0,r,1-t);
    }
    c.restore();
  }
}

export function drawInfernoEvent(c,world,v,t) {
  const u=v.targetId && (world.champions.find(o=>o.id===v.targetId) ||
    world.minions.find(o=>o.id===v.targetId) || world.voidStones.find(o=>o.id===v.targetId));
  if(v.targetId&&!u)return;
  const x=u?.x??v.x,y=u?.y??v.y;
  keepArtworkUpright(c,x,y);c.translate(x,y);
  const h=u?height(u):v.targetKind==='minion'?MINION_DRAW_HEIGHT:116;
  const time=world.elapsedTime;
  switch(v.style){
    case 'rupture':
      c.globalAlpha=clamp((1-t)*1.8);
      for(let i=0;i<11;i++){
        const a=(i+.6*noise(i+5))*tau/11, d=v.radius*(.25+.53*noise(i));
        const size=(.7+.4*noise(i+7))*sin(Math.PI*t**.58)*106;
        const X=d*cos(a),Y=d*sin(a)*GROUND_Y_SCALE;
        texture(c,5,X,Y-size*.44,size*.66,size,.78,.12*sin(a));
        flame(c,X,Y,size*.17,time+i);
      }
      for(let i=0;i<34;i++){
        const d=v.radius*t*(.42+.52*noise(i));
        c.save();c.translate(cos(i*2.4)*d,sin(i*2.4)*d*GROUND_Y_SCALE-4*t*(1-t)*(32+86*noise(i+3)));
        c.rotate(i+t*11);c.fillStyle='#361d16';c.strokeStyle='#ff9131';
        c.beginPath();c.moveTo(-3,3);c.lineTo(-4,-2);c.lineTo(2,-5);c.lineTo(4,1);c.fill();c.stroke();c.restore();
      }
      break;
    case 'blast':
      texture(c,4,0,-42,120+115*t,110+100*t,.98);
      sparks(c,0,-46,t,130,46,20);
      break;
    case 'ignite': case 'scorch': case 'bolt': case 'freya':
      c.translate(0,-h*.5);
      texture(c,4,0,0,38+56*t,38+56*t,.8);
      light(c,0,0,37);
      sparks(c,0,0,t,53,17,21);
      break;
    case 'smoke':
      texture(c,8,0,-h*(.67+.32*t),64,66+t*26);
      break;
    case 'scatter':
      c.translate(v.side*18,-66);
      light(c,0,0,29);
      arc(c,0,0,4+19*t,6+24*t,0,tau,'#ffe693',1.6);
      sparks(c,0,0,t,46,19,16);
      break;
    case 'unravel':
      for(let i=0;i<4;i++)arc(c,0,-40-10*i-30*t,26+34*t,11,i+t*3,2,'#ffcb78',2,.4*sin(i));
      break;
    case 'absorb':
      c.translate(0,-59);
      if (t<.2) {
        const d=1-t/.2;
        comet(c,38*d,-46-91*d,1.96,14,time);
      }
      t=clamp((t-.16)/.84);
      for(const side of [-1,1]){
        const a=min(1,t*1.6)*Math.PI;
        const X=side*43*sin(a),Y=-64*cos(a);
        arc(c,0,0,43,64,-Math.PI/2-(side<0?a:0),a,'#ffe5a0',3);
        if(t>0 && t<.62)flame(c,X,Y,14,time);
        light(c,X,Y,27);
      }
      texture(c,7,0,0,99+24*t,145+31*t,.85,t*.5);
      break;
  }
}
