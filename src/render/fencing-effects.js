import { CIARA_BLADE } from '../../assets/sprites/ciara-blade.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { CIARA_ORNAMENTS, CIARA_BALLROOM } from '../../assets/sprites/visual-assets.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

const silver = '#fff5ea', crimson = '#d74667', rose = '#ff96a9', tau = Math.PI * 2;

function stroke(ctx, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}
function arc(ctx, x, y, r, a, b, color, width) {
  ctx.beginPath();
  ctx.arc(x,y,r,a,b);
  stroke(ctx,color,width);
}
function ornament(ctx, cell, x, y, w, h = w) {
  ctx.drawImage(CIARA_ORNAMENTS.image,cell*192,0,192,192,x-w/2,y-h/2,w,h);
}

function glint(ctx,x,y,r) {
  if (r <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation='screen';
  ornament(ctx,5,x,y,r*3.6,r*2.6);
  ctx.restore();
}

export function drawFlourishEmblem(ctx, stacks, age) {
  const full = stacks === 4;
  const bloom = full ? Math.max(0,1-age/.32) : 0;
  const pulse = full ? .5-.5*Math.cos(tau*age/.9) : 0;
  ctx.scale(1+.1*pulse+.12*bloom,1+.1*pulse+.12*bloom);
  ctx.shadowBlur=2;ctx.shadowColor='#240719';
  ornament(ctx,stacks-1,0,0,32);
  ctx.shadowBlur=0;
  if (bloom) glint(ctx,0,0,15*bloom);
  if (full) glint(ctx,6,-6,2.3+2*pulse);
}

// Taper each stroke to zero width at both ends, with a reflected silver edge.
function foil(ctx,from,to,bend,width,accent) {
  const mid=(from+to)/2;
  const ink=ctx.createLinearGradient(from,0,to+.001,0);
  ink.addColorStop(0,'#82163800');ink.addColorStop(.35,accent);
  ink.addColorStop(.78,'#fff3eb');ink.addColorStop(1,'#fffaffaa');
  ctx.beginPath();ctx.moveTo(from,0);
  ctx.quadraticCurveTo(mid,bend-width,to,0);
  ctx.quadraticCurveTo(mid,bend+width,from,0);
  ctx.fillStyle=ink;ctx.fill();
}

// Keep the cut at the point of contact, independent of Ciara's recovery.
function drawCut(ctx,e,t,x,y) {
  const dash=e.style==='pierce', counter=e.style==='riposte';
  const side=Math.cos(e.direction)<0?-1:1;
  const tilt=dash?-.83:counter?-.58:[-.55,.75,-.96,.42][e.variant];
  const radius=(dash?67:counter?61:49)*(e.targetKind==='minion'?.7:1);
  const sweep=1-Math.pow(1-Math.min(1,t/.28),3);
  const left=radius*(-1+.68*t*t), right=radius*(.18+.82*sweep);
  const color=dash?'#86d9ff':counter?'#ff174b':'#ff6681';
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(side,1);
  ctx.rotate(tilt);
  ctx.shadowBlur=9;ctx.shadowColor=color;
  const bend=dash?0:8;
  foil(ctx,left,right,bend,12*(1-t),'#391528c9');
  foil(ctx,left,right,bend,8*(1-t),color);
  ctx.shadowBlur=0;
  foil(ctx,left,right,bend,4.5*(1-t),'#ffffff');
  if (dash || counter) {
    ctx.save();
    ctx.translate(0,6);
    foil(ctx,left*.78,right*.9,-2,1.9,color);
    ctx.restore();
  }
  glint(ctx,0,0,(dash?29:20)*(1-t));
  for(let i=0;i<10;i++){
    const a=i*2.4, d=(16+7*(i%4))*Math.sqrt(t);
    ctx.save();ctx.rotate(a);
    foil(ctx,d,d+11*(1-t),0,2,i%2?color:silver);
    ctx.restore();
  }
  ctx.restore();
}

function drawParryResult(ctx,world,c) {
  if (world.player.id!==c.id) return;
  const result=world.vfx.find(e=>e.type==='parryResult' && e.sourceId===c.id && e.elapsed<e.duration);
  if (!result) return;
  const t=result.elapsed/result.duration;
  const counter=result.style==='riposte';
  const label=counter?'RIPOSTE!':result.style==='guardRing'?'CC BLOCKED':'BLOCKED';
  ctx.save();
  ctx.translate(c.x,c.y+26-5*t);
  ctx.globalAlpha=Math.min(1,(1-t)*4);
  ctx.font='bold 12px "Be Vietnam Pro", sans-serif';
  ctx.textAlign='center';
  ctx.lineJoin='round';
  const w=ctx.measureText(label).width/2+8;
  const ink=ctx.createLinearGradient(-w-10,0,w+10,0);
  const base=counter?'#720b2cee':'#10223dee';
  ink.addColorStop(0,'transparent');ink.addColorStop(.18,base);
  ink.addColorStop(.82,base);ink.addColorStop(1,'transparent');
  ctx.fillStyle=ink;ctx.fillRect(-w-10,-14,2*w+20,20);
  ctx.fillStyle=counter?'#ffe6b6':'#e5fbff';
  ctx.fillText(label,0,0);
  foil(ctx,-w,w,8,1.4,counter?rose:'#abdfff');
  ctx.restore();
}

export function drawFencingEvent(ctx,e,t) {
  const dx=e.endX-e.x, dy=(e.endY-e.y)*GROUND_Y_SCALE;
  const angle=Math.atan2(dy,dx);
  const height=e.targetKind==='minion'?28:55;
  keepArtworkUpright(ctx,e.x,e.y);
  ctx.translate(e.x,e.y-57);
  ctx.lineCap='round';
  const contact=['thrust','riposte','pierce'].includes(e.style);
  if (contact) {
    const ey=dy+57-height, length=Math.hypot(dx,ey);
    if (!e.beat) {
      drawCut(ctx,e,t,dx,ey);
      ctx.shadowColor=e.style==='riposte'?'#ec1246':'#bbdaff';
      ctx.shadowBlur=6;
    }
    if (e.style==='thrust' && !e.beat) {
      const [bx,by]=CIARA_BLADE.thrusts[e.variant][3];
      const scale=getChampionDrawHeight('ciara')/144;
      const side=Math.cos(e.direction)<0?-1:1;
      const x=side*Math.min(Math.abs(dx)*.62,bx*scale);
      const y=57+by*scale;
      ctx.translate(x,y);
      ctx.rotate(Math.atan2(ey-y,dx-x));
      const reach=Math.hypot(dx-x,ey-y);
      foil(ctx,-18+t*reach*.6,reach+8,0,4,'#c3e6ff');
      return;
    }
    ctx.rotate(Math.atan2(ey,dx));
    const from=Math.min(length*.55,52)+t*length*.28;
    const bend=e.beat===2?10:0;
    for(let i=0;i<(e.beat===2?2:1);i++) {
      foil(ctx,from,length,(i?-1:1)*bend,e.beat || e.style==='riposte'?4:4.6,
        e.beat || e.style==='riposte'?'#c42b59':'#c6ccde');

    }
    if (e.beat===3) {
      ctx.beginPath();
      for(let i=0;i<=28;i++){
        const u=i/28;
        ctx.lineTo(from+(length-from)*u,Math.sin(u*tau*1.7+t*3)*Math.sin(u*Math.PI)*7);
      }
      stroke(ctx,rose,1.7);
    }
    glint(ctx,length,0,(e.style==='pierce'?18:11)*(1-t));
    if (e.style==='riposte' || e.beat===3) {
      for(let i=0;i<3;i++){
        const a=(i-1)*.82;
        ctx.save();ctx.translate(length+t*17*Math.cos(a),t*19*Math.sin(a));ctx.rotate(a+t*2);
        ornament(ctx,4,0,0,7*(1-t),4*(1-t));ctx.restore();
      }
    }
    return;
  }
  ctx.rotate(angle);
  if (e.style==='refund') {
    glint(ctx,75-49*t,0,5*(1-t));return;
  }
  if (e.style==='guardRing') {
    arc(ctx,30,0,6+19*t,0,tau,'#87d8ff',4);
    arc(ctx,30,0,4+19*t,0,tau,silver,2);
    glint(ctx,30,0,20*(1-t));return;
  }
  if (e.style==='block') {
    ctx.shadowBlur=7;ctx.shadowColor='#7acaef';
    arc(ctx,0,0,48+10*t,-1.08,1.08,'#98d7ff',7*(1-t));
    arc(ctx,0,0,49+10*t,-1.03,1.03,'#fff',3*(1-t));
    glint(ctx,48,0,30*(1-t));
    for(let i=0;i<7;i++){
      const a=(i-3)*.46+.15*Math.sin(i*9), r=3+(27+i%3*10)*t;
      ctx.beginPath();ctx.moveTo(43+r*Math.cos(a),r*Math.sin(a));
      ctx.lineTo(43+(r+6)*Math.cos(a),(r+6)*Math.sin(a));stroke(ctx,silver,1.4);
    }
  } else if (e.style==='outside') {
    ctx.beginPath();ctx.moveTo(19,-21+5*t);ctx.lineTo(31,18-5*t);
    stroke(ctx,crimson,4);stroke(ctx,silver,1.3);glint(ctx,25,0,6*(1-t));
  } else if (e.style==='inside') {
    arc(ctx,6,0,20+5*t,-.8,.8,rose,2);glint(ctx,27,0,4*(1-t));
  }
}

export function drawFencingStance(ctx,world,c,pose) {
  if (!c.alive) return;
  drawParryResult(ctx,world,c);
  const guard=c.effects.find(e=>e.type==='retorquere');
  const dash=c.fencingDash;
  const action=c.pendingAction;
  const angle=dash ? Math.atan2(dash.y-dash.fromY,dash.x-dash.fromX) : guard?.angle ?? c.facing;
  ctx.save();ctx.translate(c.x,c.y-57);
  ctx.rotate(Math.atan2(Math.sin(angle)*GROUND_Y_SCALE,Math.cos(angle)));
  if (guard) {
    const sheen=ctx.createLinearGradient(0,-49,0,49);
    sheen.addColorStop(0,'#cab3c000');sheen.addColorStop(.32,'#9e647eb0');
    sheen.addColorStop(.53,'#fff7ef');sheen.addColorStop(.8,'#e2ccd7aa');sheen.addColorStop(1,'#cab3c000');
    ctx.beginPath();ctx.arc(0,0,49,-1.22,1.22);ctx.arc(0,0,46,1.22,-1.22,true);
    ctx.fillStyle=sheen;ctx.fill();
    const theta=(.5-guard.remaining/c.def.abilities.W.duration)*1.8;
    arc(ctx,0,0,53,-1.09,1.09,'#ccedffb0',1.2);
    arc(ctx,0,0,48,theta-.28,theta+.28,'#fff',3);
    glint(ctx,48*Math.cos(theta),48*Math.sin(theta),6);
  }
  if (dash) {
    const length=Math.min(95,Math.hypot(c.x-dash.fromX,c.y-dash.fromY));
    for(let i=0;i<3;i++){
      const y=10+i*5;
      ctx.beginPath();ctx.moveTo(-length*(1-i*.13),y+3);ctx.quadraticCurveTo(-24,y-3,-9,y);
      const veil=ctx.createLinearGradient(-Math.max(1,length),0,-1,0);
      veil.addColorStop(0,'#ab214700');veil.addColorStop(.65,'#c43256a8');veil.addColorStop(1,'#ffc9c49a');
      ctx.quadraticCurveTo(-length*.52,y-4-i,-length*(1-i*.13),y+3);
      ctx.fillStyle=veil;ctx.fill();
    }
  }
  ctx.restore();
  if (!pose?.blade) return;
  const tip = {x:c.x+pose.blade.x,y:c.y+pose.blade.y};
  const sweep=pose.thrustTrail || dash || c.visualEvent?.slot==='E' || c.visualEvent?.retort;
  const previous=pose.lastTip;
  if (sweep && previous?.direction===pose.direction && world.elapsedTime-previous.time<.12) {
    const ribbon=ctx.createLinearGradient(previous.x,previous.y,tip.x,tip.y);
    ribbon.addColorStop(0,'#b9275000');
    ribbon.addColorStop(.55,'#f7597a95');
    ribbon.addColorStop(1,'#fff6df');
    ctx.beginPath();ctx.moveTo(previous.x,previous.y);ctx.lineTo(tip.x,tip.y);
    stroke(ctx,ribbon,3.2);
    stroke(ctx,silver,1);
    glint(ctx,tip.x,tip.y,dash ? 5 : 3);
  }
  pose.lastTip = {...tip,time:world.elapsedTime,direction:pose.direction};
  if (action?.slot==='R') glint(ctx,tip.x,tip.y,2+5*(1-(action.releaseAt-world.elapsedTime)/c.def.abilities.R.castTime));
  if (action?.slot==='Q') glint(ctx,tip.x,tip.y,2+4*Math.max(0,1-(action.releaseAt-world.elapsedTime)/c.def.abilities.Q.castTime));

}

export function drawFrenzyPetals(ctx, barRight, barBottom, charges) {
  ctx.save();
  ctx.translate(barRight, barBottom);
  const zoom = ctx.getTransform().a;
  ctx.scale(1 / zoom, 1 / zoom);
  ctx.shadowColor = '#290817';
  ctx.shadowBlur = 2;
  for (let slot = 0; slot < charges; slot++) {
    ornament(ctx, 4, -6 - slot * 12, 8, 11);
  }
  ctx.restore();
}

export function drawBallroom(ctx,e) {
  ctx.save();ctx.translate(e.x,e.y);
  if (e.type==='duetCrossing') {
    const t=e.elapsed/e.duration;
    ctx.globalAlpha=1-t;arc(ctx,0,0,e.radius-2,e.angle-.13*t,e.angle+.13*t,silver,3);
    ctx.restore();return;
  }
  const end=Math.max(0,(e.elapsed-e.lifetime)/(e.duration-e.lifetime));
  const open=Math.min(1,e.elapsed/.25);
  const scale=(1-(1-open)**3)*(1-end*.9);
  if(scale<.001){ctx.restore();return;}
  if (end > 0) {
    ctx.save();ctx.globalAlpha=1-end;
    for (let i=0;i<16;i++) {
      const a=tau*i/16+.12, distance=e.radius*(1-end*(.18+.025*(i%4)));
      ctx.save();ctx.rotate(a);ctx.translate(distance,0);ctx.rotate(end+i);
      ctx.fillStyle=i%2?silver:crimson;
      ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(5,0);ctx.lineTo(0,2);ctx.lineTo(-3,0);ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.scale(scale,scale);
  ctx.globalAlpha=(1-end)*(.65+.35*Math.min(1,Math.max(0,e.lifetime-e.elapsed)/.65));
  const r=e.radius;
  arc(ctx,0,0,r,0,tau,'#e39aab',1.8);
  arc(ctx,0,0,r-7,0,tau,'#e9e5de',1);
  const floor=ctx.createRadialGradient(0,0,r*.68,0,0,r);
  floor.addColorStop(0,'#9e204100');floor.addColorStop(1,'#c7355717');ctx.fillStyle=floor;ctx.fill();
  ctx.drawImage(CIARA_BALLROOM.image,-r,-r,2*r,2*r);
  // Moving reflections pick out short sections of the engraved outer edge.
  for(let i=0;i<4;i++){
    const angle=i*tau/4+e.elapsed*.26;
    arc(ctx,0,0,r-2,angle-.06,angle+.06,'#fff0e580',1.6);
    glint(ctx,(r-2)*Math.cos(angle),(r-2)*Math.sin(angle),5);
  }
  for(let i=0;i<10;i++){
    const a=i*2.4+e.elapsed*.13;
    const d=(.48+(i%5)*.095)*r;
    ctx.save();ctx.translate(Math.cos(a)*d,Math.sin(a)*d);
    ctx.rotate(a+e.elapsed);ctx.fillStyle=i%2?'#d767828f':'#ead6d59c';
    ornament(ctx,4,0,0,12+2*Math.sin(a),5+3*Math.abs(Math.cos(a*2)));ctx.restore();
  }
  ctx.restore();
}

// The third E hit slows movement. Two open brushstrokes dissolve at ankle height.
export function drawCrescendoSlow(ctx,unit,effect,time) {
  ctx.save();ctx.translate(unit.x,unit.y-8);
  ctx.globalAlpha=Math.min(1,effect.remaining/.55)*.75;
  for (let i=0;i<2;i++) {
    const a=time*2.7+i*Math.PI;
    ctx.beginPath();ctx.ellipse(0,0,17,4,0,a,a+1.7);stroke(ctx,rose,1.7);
  }
  ctx.restore();
}
