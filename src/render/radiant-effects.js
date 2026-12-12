import { VEROSA_HEIGHT, shieldCenter } from './verosa-motion.js';
// Ground geometry uses world units. Body-attached plates use upright sprite space.
import { GLORY_GLASS } from '../../assets/sprites/visual-assets.js';
import { GROUND_Y_SCALE } from './projection.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

const tau=2*Math.PI, gold='#efbd62', ivory='#fff3cf', teal='#9ae9d6';
const clamp=n=>Math.max(0,Math.min(1,n));

function polygon(ctx,points,fill,stroke,width=1) {
  ctx.beginPath();
  for (const [i,[x,y]] of points.entries()) i ? ctx.lineTo(x,y) : ctx.moveTo(x,y);
  ctx.closePath();
  if (fill) { ctx.fillStyle=fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle=stroke; ctx.lineWidth=width; ctx.stroke(); }
}
function ring(ctx,r,width,color,start=0,end=tau) {
  ctx.beginPath(); ctx.arc(0,0,r,start,end); ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
}
function sun(ctx,size) {
  const points=Array.from({length:32},(_,i)=>{
    const a=i*tau/32, r=i%2 ? size*.37 : size*(i%4?.72:1);
    return [r*Math.cos(a),r*Math.sin(a)];
  });
  polygon(ctx,points,'#c29a4e88',ivory,1.8);
  ring(ctx,size*.29,2,gold);
}
// A bevel and a central ridge catch light independently as each plate turns.
function plate(ctx,x,y,w,h,opacity) {
  ctx.save();ctx.translate(x,y);ctx.scale(w,h);ctx.globalAlpha*=opacity;
  const enamel=ctx.createLinearGradient(-1,0,1,.4);
  enamel.addColorStop(0,'#244d65bb');enamel.addColorStop(.44,'#9de4df88');
  enamel.addColorStop(.5,'#f6e6aa');enamel.addColorStop(.57,'#447e8299');enamel.addColorStop(1,'#14394b99');
  polygon(ctx,[[-1,-.43],[0,-.62],[1,-.43],[.83,.12],[0,.64],[-.83,.12]],enamel,'#eecb83',.09);
  polygon(ctx,[[-.83,-.35],[0,-.51],[.83,-.35],[0,-.38]],ivory);
  polygon(ctx,[[0,-.25],[.2,-.06],[0,.31],[-.2,-.06]],'#ffebb7');
  ctx.restore();
}

function flare(ctx,r,color) {
  const light=ctx.createRadialGradient(0,0,0,0,0,r);
  light.addColorStop(0,ivory);light.addColorStop(.13,color);light.addColorStop(1,'transparent');
  ctx.fillStyle=light;ctx.fillRect(-r,-r,r*2,r*2);
}
// Contiguous glass panes use the same artwork during assembly and fracture.
const panes=[
  [[-32,-52],[0,-52],[0,-23],[-22,-6],[-32,-12]],
  [[0,-52],[32,-52],[32,-15],[17,-4],[0,-23]],
  [[-32,-12],[-22,-6],[0,-23],[5,3],[-12,21],[-32,12]],
  [[0,-23],[17,-4],[32,-15],[32,15],[14,23],[5,3]],
  [[-32,12],[-12,21],[5,3],[14,23],[0,52],[-32,52]],
  [[14,23],[32,15],[32,52],[0,52]]
];
function drawGlass(ctx,build,burst) {
  const draw=()=>ctx.drawImage(GLORY_GLASS.image,-32,-52,64,104);
  if(build===1 && burst===0){draw();return;}
  panes.forEach((points,i)=>{
    const cx=points.reduce((n,p)=>n+p[0],0)/points.length;
    const cy=points.reduce((n,p)=>n+p[1],0)/points.length;
    const settle=1-clamp((build-i*.045)/.77);
    ctx.save();
    ctx.translate(cx*(1+burst*1.8-settle*.68),cy*(1+burst-settle*.75)+burst*burst*18);
    ctx.rotate((i%2?1:-1)*(.28*settle+burst*.94));
    ctx.scale(1-settle*.55,1-settle*.68);ctx.translate(-cx,-cy);
    polygon(ctx,points);ctx.clip();draw();ctx.restore();
  });
}

export function drawSolarSeal(ctx,c,time) {
  const duration=c.def.abilities.R.castTime;
  const age=clamp(1-(c.pendingAction.releaseAt-time)/duration)*duration;
  const expand=clamp((age-.5)/.5), finish=clamp((age-1)/.5);
  const r=26+(c.def.abilities.R.radius-28)*expand;
  ctx.save();ctx.translate(c.x,c.y);
  ctx.globalAlpha=.24+.45*clamp(age/duration);
  if (age>.5) {
    const annulus=ctx.createRadialGradient(0,0,r*.78,0,0,r);
    annulus.addColorStop(0,'#a8792600');annulus.addColorStop(.84,'#d5a14514');annulus.addColorStop(1,'#ffe0a050');
    ctx.fillStyle=annulus;ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
    ring(ctx,r,2.5,gold);ring(ctx,r*.94,1,ivory);
    for(let i=0;i<16;i++){
      ctx.save();ctx.rotate(i*tau/16);
      polygon(ctx,[[r*.94,-3],[r*.94,3],[r*(.87-.36*finish),0]],'#f8cf838c');
      ctx.restore();
    }
  }
  ctx.rotate(-Math.PI/2);sun(ctx,14+finish*r*.50);ctx.restore();
}

export function drawRadiantStatus(ctx,c,time,direction,tile) {
  const active=type=>c.effects.find(e=>e.type===type);
  const shell=active('gloryShield'), guard=active('vanguardGuard'), aura=active('fervor');
  const slot=c.pendingAction?.slot;
  ctx.save();ctx.translate(c.x,c.y-61);
  if (aura) {
    for(let i=0;i<4;i++){
      const a=time*.95+i*tau/4, depth=(1+Math.sin(a))/2;
      ctx.save();ctx.translate(35*Math.cos(a),4+17*Math.sin(a));
      ctx.rotate(.22*Math.cos(a));
      plate(ctx,0,0,3+4*depth,12+5*depth,.45+.48*depth);
      ctx.restore();
    }
  }
  if (shell) {
    const elapsed=3.5-shell.remaining;
    ctx.save();
    ctx.translate(direction*25,1);ctx.scale(direction,1);
    ctx.globalAlpha*=.32*clamp(shell.remaining/.24);
    drawGlass(ctx,clamp(elapsed/.38),0);
    ctx.restore();
  }
  if (guard) {
    ctx.save();ctx.scale(direction,1);
    ctx.globalAlpha*=Math.min(1,guard.remaining/.24);
    // Overlapping pauldrons and a central breastplate keep the head and weapon readable.
    for (const side of [-1,1]) {
      polygon(ctx,[[side*4,-27],[side*18,-28],[side*30,-17],[side*22,-10],[side*8,-18]],
        '#e2b65e79',gold,1.8);
      polygon(ctx,[[side*4,-18],[side*19,-14],[side*12,4],[side*2,13]],
        '#fff0b85e',ivory,1.2);
    }
    sun(ctx,7);ctx.restore();
  }
  if(slot==='Q'||slot==='R'){
    const t=clamp(1-(c.pendingAction.releaseAt-time)/c.def.abilities[slot].castTime);
    const [x,y]=shieldCenter(slot,tile);
    const scale=getChampionDrawHeight(c.championId)/VEROSA_HEIGHT;
    ctx.translate(x*scale*direction,61+y*scale);ctx.globalAlpha=.45+.55*t;
    ctx.shadowColor=gold;ctx.shadowBlur=7;sun(ctx,5+9*t);
  }
  ctx.restore();
}
export function drawRadiantMark(ctx,u,height) {
  const taunted=u.effects.some(e=>e.type==='taunt');
  ctx.save();ctx.translate(u.x+14,u.y-height+5);
  if(taunted){ring(ctx,6,1.5,gold);sun(ctx,9);}
  else polygon(ctx,[[0,-8],[6,0],[0,8],[-6,0]],'#a85d1f',ivory,1.5);
  ctx.restore();
}
function fragments(ctx,count,r,t,spread=tau) {
  for(let i=0;i<count;i++){
    const a=(i+.5)*spread/count-spread/2;
    ctx.save();ctx.rotate(a);
    const x=r*(.40+.54*t)*(.85+.15*Math.cos(i*4));
    polygon(ctx,[[x,-2],[x+6*(1-t),0],[x,3],[x-3,0]],i%3?gold:'#fff6df');
    ctx.restore();
  }
}
function chest(unit,fallback) {
  const height=unit?.kind==='champion'?getChampionDrawHeight(unit.championId):60;
  return {x:unit?.x??fallback.x,y:(unit?.y??fallback.y)-height*.51/GROUND_Y_SCALE};
}
export function drawRadiantEvent(ctx,world,v,t) {
  const target=world.findUnitById(v.targetId);
  if(v.style==='return'||v.style==='deflect'){
    if(!target)return;
    const from=chest(world.findUnitById(v.sourceId),v), to=chest(target,v);
    const reflect=v.style==='deflect', dx=to.x-from.x,dy=to.y-from.y, d=Math.hypot(dx,dy)||1;
    if(reflect){
      from.x+=dx/d*28;from.y+=dy/d*28;
      ctx.save();ctx.translate(from.x,from.y);ctx.rotate(Math.atan2(dy,dx));
      flare(ctx,24*(1-t)+3,'#f9b354');
      polygon(ctx,[[0,-13],[5,0],[0,13],[-4,0]],'#ffe3a5');ctx.restore();
    }
    const point=u=>[from.x+(to.x-from.x)*u,from.y+(to.y-from.y)*u-(reflect?0:28*Math.sin(u*Math.PI))];
    const head=clamp(t*1.3), tail=Math.max(0,head-.42);
    ctx.beginPath();ctx.moveTo(...point(tail));
    for(let i=1;i<=8;i++)ctx.lineTo(...point(tail+(head-tail)*i/8));
    ctx.strokeStyle=reflect?gold:teal;ctx.lineWidth=reflect?5:3;ctx.stroke();
    ctx.strokeStyle=ivory;ctx.lineWidth=1.4;ctx.stroke();
    ctx.save();ctx.translate(...point(head));if(reflect){
      ctx.rotate(Math.atan2(dy,dx));polygon(ctx,[[8,0],[-8,-4],[-18,0],[-8,4]],'#ffe9a7','#d39848',1);
    }else sun(ctx,4);ctx.restore();
    if(reflect && t<.45){ctx.translate(from.x,from.y);sun(ctx,10*(1-t));}
    return;
  }
  ctx.translate(v.x,v.y);
  if(v.style==='R'){
    const r=v.radius*(1-(1-t)**3);
    if (r>5) {
      const front=ctx.createRadialGradient(0,0,r*.70,0,0,r);
      front.addColorStop(0,'#ad894300');front.addColorStop(.8,'#dab46e38');front.addColorStop(1,'#fff0bcb0');
      ctx.fillStyle=front;ctx.beginPath();ctx.arc(0,0,r,0,tau);ctx.fill();
    }
    ring(ctx,Math.max(2,r-4),6*(1-t)+1,ivory);ring(ctx,Math.max(2,r-13),3,gold);
    fragments(ctx,36,v.radius,t);
    for(let i=0;i<18;i++){
      const a=i*tau/18;ctx.beginPath();ctx.arc(Math.cos(a)*r*.91,Math.sin(a)*r*.91,2+5*t,0,tau);
      ctx.fillStyle='#c4ae8670';ctx.fill();
    }
  } else if(v.style==='bash'){
    ctx.translate(0,-55/GROUND_Y_SCALE);ctx.rotate(v.angle);
    ctx.save();ctx.scale(1,1.35);
    flare(ctx,32*(1-t)+3,'#ffb35c');
    for (let i=0;i<3;i++){
      const r=11+(27+6*i)*Math.sin(t*Math.PI/2);
      ctx.beginPath();ctx.arc(0,0,r,-1.28,1.28);
      ctx.arc(-5,0,r,1.16,-1.16,true);ctx.closePath();
      ctx.fillStyle=i===0?'#fff1c9':'#f5ae5660';ctx.fill();
    }
    ctx.restore();
    ring(ctx,9+28*t,4*(1-t)+1,ivory,-Math.PI/2,Math.PI/2);
    fragments(ctx,9,50,t,Math.PI);
  } else {
    if(target) ctx.translate(target.x-v.x,target.y-v.y);
    ctx.translate(0,-60/GROUND_Y_SCALE);ctx.scale(1,1/GROUND_Y_SCALE);
    const facing=v.direction ?? 1;
    ctx.translate(25*facing,0);ctx.scale(facing,1);
    ctx.globalAlpha*=.48;
    if(v.style==='break'){
      drawGlass(ctx,1,t);
    } else {
      const x=15*Math.cos(v.angle)*facing, y=17*Math.sin(v.angle);
      ctx.translate(x,y);
      flare(ctx,19*(1-t)+2,'#adeee0');
      ctx.lineWidth=1.3;ctx.lineJoin='bevel';
      for(let i=0;i<5;i++){
        ctx.save();ctx.rotate(i*tau/5+v.angle);
        const reach=(1-t*t)*(12+i%3*3);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(reach*.38,-2);
        ctx.lineTo(reach*.57,1);ctx.lineTo(reach,-3);
        ctx.moveTo(reach*.38,-2);ctx.lineTo(reach*.49,-5);
        ctx.strokeStyle=ivory;ctx.stroke();ctx.restore();
      }
    }
  }
}

export function drawSweepGround(ctx,v) {
  const t=clamp(v.elapsed/v.duration), half=v.arc/2, r=v.radius;
  ctx.save();ctx.translate(v.x,v.y);ctx.rotate(v.angle);
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,-half,half);ctx.closePath();ctx.clip();
  ctx.globalAlpha=1-t*t;
  const fill=ctx.createRadialGradient(0,0,0,0,0,r);
  fill.addColorStop(0,'#f9d38e27');fill.addColorStop(.55,'#cda25249');
  fill.addColorStop(.94,'#f1c26866');fill.addColorStop(1,'#fff2cdbb');
  ctx.fillStyle=fill;ctx.fillRect(0,-r,r,r*2);
  ctx.strokeStyle='#ffe1a7bc';ctx.lineWidth=2;ctx.stroke();
  const head=-half+v.arc*Math.min(1,t*1.8), tail=Math.max(-half,head-v.arc*.42);
  const edge=ctx.createConicGradient(tail,0,0);
  edge.addColorStop(0,'#fff0ca00');edge.addColorStop(Math.max(.001,(head-tail)/tau),'#fff2c7aa');
  ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,r,tail,head);ctx.closePath();ctx.fillStyle=edge;ctx.fill();
  ring(ctx,r-3,5,ivory,tail,head);ring(ctx,r*.91,2,'#fbd998',tail,head);
  ctx.restore();
}
