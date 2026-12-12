// Lesley's copper optics share a palette; silhouette distinguishes acquisition from detection.
import { hasSeekingMark } from "../engine/lesley.js";
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';
import { lesleyMuzzle, lockTip } from './lesley-rifle.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
const tau=2*Math.PI;
function stroke(ctx,points,color,width=1) {
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
}
function glow(ctx,x,y,r) {
  const g=ctx.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff5d9');g.addColorStop(.18,'#ffbf71');g.addColorStop(.46,'#ec822296');g.addColorStop(1,'#dc682300');
  ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function reticle(ctx,r,t) {
  for(let i=0;i<4;i++) {
    ctx.save();ctx.rotate(i*Math.PI/2);
    ctx.beginPath();ctx.strokeStyle='#74432f';ctx.lineWidth=3.2;
    ctx.arc(0,0,r,-.49,.49);ctx.stroke();ctx.lineWidth=1.25;ctx.strokeStyle='#ffbd79';ctx.stroke();
    stroke(ctx,[[r+3,0],[r-5,0]],'#fff0c4',1.6);
    ctx.restore();
  }
  ctx.beginPath();ctx.arc(0,0,r+3,t,t+.68);ctx.strokeStyle='#f8deaa';ctx.lineWidth=1;ctx.stroke();
}
export function drawSurveyMarker(ctx,unit,world) {
  if (!unit.alive) return;
  const marked=unit.kind==='champion' && world.champions.some(c=>c.alive && c.championId==='lesley' && hasSeekingMark(world,c,unit)) || unit.kind==='champion' && world.projectiles.some(p=>p.alive && p.markedShot && p.targetId===unit.id);
  const detected=unit.effects?.some(e=>e.type==='revealed' && e.tag===world.player.team) && !unit.effects.some(e=>e.type==='invisible');
  if (!marked && !detected) return;
  const height=unit.kind==='champion'?getChampionDrawHeight(unit.championId):42;
  ctx.save();ctx.translate(unit.x,unit.y-height*.46);
  if(marked) reticle(ctx,21+Math.sin(world.elapsedTime*4),world.elapsedTime*2);
  if(detected) {
    ctx.translate(0,-height*.38);
    ctx.strokeStyle='#513e31';ctx.lineWidth=3;ctx.strokeRect(-5,-5,10,10);
    ctx.strokeStyle='#e3c59b';ctx.lineWidth=1.4;ctx.strokeRect(-5,-5,10,10);
    ctx.fillStyle='#f4d9b2';ctx.fillRect(-1,-1,2,2);
  }
  ctx.restore();
}

export function drawFrontierRound(ctx,p,time,traveled) {
  if (p.abilityKey==='lesley_E') {
    const tail=Math.min(traveled,105);
    const trail=ctx.createLinearGradient(-tail-1,0,0,0);
    trail.addColorStop(0,'#ee381000');trail.addColorStop(.68,'#ff521caa');trail.addColorStop(1,'#fff8ce');
    for(const side of [-1,1]) stroke(ctx,[[-tail,0],[-tail*.4,side*4],[-7,0]],trail,3);
    glow(ctx,-3,0,17);
    ctx.beginPath();ctx.moveTo(11,0);ctx.lineTo(-8,-6);ctx.lineTo(-23,0);ctx.lineTo(-8,6);
    ctx.closePath();ctx.fillStyle='#fff6c7';ctx.fill();ctx.strokeStyle='#b93510';ctx.lineWidth=1.6;ctx.stroke();
    stroke(ctx,[[-12,-5],[-12,5]],'#ff6b20',3);
    return;
  }
  const seeking=p.abilityKey==='lesley_Q';
  const length=Math.min(traveled,seeking?36:p.bolsterLevel?44:26);
  const fade=ctx.createLinearGradient(-length-1,0,5,0);
  fade.addColorStop(0,'#bb653300');fade.addColorStop(.72,'#e88f4b');fade.addColorStop(1,'#ffefd0');
  stroke(ctx,[[-length,0],[4,0]],fade,p.bolsterLevel?4.3:2.3);
  if(seeking) {
    // A white spearhead inside rotating copper fins distinguishes Q even in a still frame.
    const span=Math.min(traveled,54);
    for(const offset of [0,Math.PI]){
      const line=[];
      for(let i=0;i<=22;i++){
        const f=i/22;
        line.push([-span+span*f,7*Math.sin(7*f+offset-time*20)*Math.sin(Math.PI*f)]);
      }
      stroke(ctx,line,'#613c31',3.8);stroke(ctx,line,'#ffa759',2.1);
    }
    glow(ctx,0,0,12);
    ctx.beginPath();ctx.moveTo(13,0);ctx.lineTo(-3,-4.5);ctx.lineTo(-8,0);ctx.lineTo(-3,4.5);
    ctx.closePath();ctx.fillStyle='#fffbe4';ctx.fill();ctx.strokeStyle='#aa693d';ctx.lineWidth=1;ctx.stroke();
    for (const x of [-10,-17]){
      ctx.beginPath();ctx.ellipse(x,0,2.3,7+.8*Math.sin(time*19),-.18,0,tau);
      ctx.strokeStyle='#ffd19a';ctx.lineWidth=1.45;ctx.stroke();
    }
    return;
  }

  if(p.bolsterLevel) glow(ctx,-1,0,9);
  ctx.fillStyle='#fff8df';ctx.beginPath();ctx.ellipse(1,0,5,1.6,0,0,tau);ctx.fill();
}
export function drawSeekingTrail(ctx,p) {
  const samples=p.trail;
  if(!samples?.length)return;
  const tip=lesleyMuzzle('lesley_Q',p.launchFacing);
  const points=[...samples,p].map(v=>{
    const f=Math.min(1,v.traveled/p.maxRange);
    return [v.x+tip.x*(1-f),v.y+(tip.y*(1-f)-40*f)/GROUND_Y_SCALE];
  });
  ctx.save();
  for(let i=1;i<points.length;i++){
    ctx.globalAlpha=.65*i/points.length;
    stroke(ctx,[points[i-1],points[i]],'#e9a566',1.9);
  }
  ctx.restore();
}

export function drawFrontierEvent(ctx,v,t) {
  if(v.style==='survey'){
    ctx.save();ctx.translate(v.x,v.y);
    const radius=v.radius*Math.min(1,t*6);
    ctx.globalAlpha=Math.min(1,t*14,(1-t)*7);
    // Sweep over a fixed polar grid, with successively dimmer phosphor behind the arm.
    for(const fraction of [.33,.66,1]){
      ctx.beginPath();ctx.arc(0,0,radius*fraction,0,tau);
      ctx.strokeStyle=fraction===1?'#cfac8299':'#c5a58256';ctx.lineWidth=fraction===1?1.8:1;ctx.stroke();
    }
    for(let i=0;i<32;i++){
      const a=i*tau/32,dx=Math.cos(a),dy=Math.sin(a),inner=i%8===0?.16:i%4===0?.92:.975;
      stroke(ctx,[[radius*inner*dx,radius*inner*dy],[radius*dx,radius*dy]],'#d0b28a77');
    }
    const head=v.angle+t*tau*1.55;
    for(let i=0;i<20;i++){
      const end=head-i*.043;
      ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,radius,end-.045,end);ctx.closePath();
      ctx.fillStyle='rgba(246,177,95,'+(.27*(1-i/20)**1.5)+')';ctx.fill();
    }
    const arm=[[0,0],[radius*Math.cos(head),radius*Math.sin(head)]];
    stroke(ctx,arm,'#493824ae',4.5);
    stroke(ctx,arm,'#ffe0a9',2.4);
    ctx.beginPath();ctx.arc(arm[1][0],arm[1][1],3.8,0,tau);ctx.fillStyle='#fff2cb';ctx.fill();
    ctx.restore();return;
  }
  keepArtworkUpright(ctx,v.x,v.y);ctx.translate(v.x,v.y);
  if(v.style==='impact'){
    ctx.translate(0,-v.height);
    if(v.marked)reticle(ctx,Math.max(2,22*(1-Math.min(1,t*2))),0);
    glow(ctx,0,0,16*(1-t)+1);
    for(let i=0;i<6;i++){
      ctx.rotate(1.047);stroke(ctx,[[3+t*8,0],[5+17*t,0]],'#ffce95',1.35);
    }
    return;
  }
  const tip=lesleyMuzzle(v.key,v.angle);
  ctx.translate(tip.x,tip.y);
  const side=Math.cos(v.angle)<0?-1:1;
  ctx.scale(side,1);
  if(t<.27){
    const f=1-t/.27;
    glow(ctx,3,0,11*f);
    for(const dy of [-3,0,3])stroke(ctx,[[0,0],[(dy?14:23)*f,dy*f]],'#fff1c4',1.7*f);
  }
  for(let i=0;i<3;i++){
    ctx.beginPath();ctx.strokeStyle='rgba(193,182,162,'+(.32*(1-t))+')';ctx.lineWidth=2;
    ctx.arc(4+i*3+8*t,-2-15*t-i*2,1+i+4*t,.35,4.8);ctx.stroke();
  }
  ctx.translate(-28-24*t,-4-14*Math.sin(Math.PI*t)+12*t*t);
  ctx.rotate(-.3+t*5);ctx.fillStyle='#c99b59';ctx.fillRect(-2,-1,4.5,2);ctx.fillStyle='#ffda90';ctx.fillRect(-2,-1,1,2);
}

export function drawTempoPlate(ctx,world,c,right,y) {
  const time=world.elapsedTime;
  const windowOpen=time<c.dashUntil, ready=windowOpen && time>=c.dashAfter;
  const charges=windowOpen?1:c.cooldowns.R<=0?2:0;
  ctx.save();ctx.translate(right+6,y);
  for(let i=0;i<2;i++){
    const lit=i<charges && (!windowOpen || ready);
    ctx.beginPath();ctx.moveTo(i*8,0);ctx.lineTo(i*8+5,0);ctx.lineTo(i*8+7,4);
    ctx.lineTo(i*8+2,10);ctx.lineTo(i*8-2,10);ctx.closePath();
    ctx.fillStyle=lit?'#ffe2a8':'#4b4238';ctx.fill();
    ctx.lineWidth=1;ctx.strokeStyle=lit?'#90532c':'#99836b';ctx.stroke();
  }
  ctx.restore();
}

export function drawTempoBuff(ctx,unit,time) {
  const buff=unit.effects.find(e=>e.type==='tempoSpeed');
  if(!buff || !unit.alive)return;
  ctx.save();ctx.translate(unit.x,unit.y-3);ctx.scale(1,.36);
  ctx.globalAlpha=.68*Math.min(1,buff.remaining*3);
  const rotation=time*2.5;
  for(let i=0;i<3;i++){
    const a=rotation+i*tau/3;
    ctx.beginPath();ctx.arc(0,0,28,a,a+1.05);ctx.strokeStyle='#916244';ctx.lineWidth=4;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,28,a+.45,a+1.05);ctx.strokeStyle='#ffcc86';ctx.lineWidth=2;ctx.stroke();
    ctx.save();ctx.rotate(a+1.05);stroke(ctx,[[25,-4],[28,2],[31,-4]],'#ffdb9f',2);ctx.restore();
  }
  ctx.restore();
}

// Only connect visible endpoints. The warning does not expose an unseen caster.
export function drawLockOn(ctx,world,states,casters) {
  for(const caster of casters) {
    const action=caster.pendingAction;
    if(caster.championId!=='lesley' || action?.kind!=='ability' || action.slot!=='E') continue;
    const target=world.champions.find(c=>c.id===action.payload.targetId);
    if(!target?.alive) continue;
    const progress=Math.max(0,Math.min(1,1-(action.releaseAt-world.elapsedTime)/caster.def.abilities.E.castTime));
    const h=getChampionDrawHeight(target.championId);
    ctx.save();
    keepArtworkUpright(ctx,target.x,target.y);
    ctx.translate(target.x,target.y);
    const pose=states.get(caster);
    if(world.champions.includes(caster) && pose) {
      const tip=lockTip(pose.lesleyTile,pose.direction);
      const x=caster.x-target.x+tip.x,y=(caster.y-target.y)*GROUND_Y_SCALE+tip.y;
      const line=[[x,y],[0,-h*.46]];
      stroke(ctx,line,'#7a1106aa',3.6);stroke(ctx,line,'#ff5027',2);
      stroke(ctx,line,'#fff0b6',.4+progress*.8);
      glow(ctx,x,y,4+6*progress);
      glow(ctx,0,-h*.46,7);
    }
    ctx.translate(0,-h-62);
    const radius=13+6*(1-progress);
    ctx.shadowColor='#370600';ctx.shadowBlur=3;
    ctx.beginPath();ctx.arc(0,0,radius,0,tau);
    ctx.fillStyle='#43121388';ctx.fill();ctx.strokeStyle='#ff563e';ctx.lineWidth=2.5;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,radius+3,-Math.PI/2,tau*progress-Math.PI/2);
    ctx.strokeStyle='#ffdc9d';ctx.lineWidth=1.8;ctx.stroke();
    for(let i=0;i<4;i++){
      stroke(ctx,[[0,5],[0,radius+4]],'#fff4d6',1.7);
      ctx.rotate(Math.PI/2);
    }
    glow(ctx,0,0,5);
    ctx.restore();
  }
}
