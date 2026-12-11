import { ARIN_ACTIONS } from '../../assets/sprites/visual-assets.js';
import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

function line(ctx, x, y, endX, endY, color, width) {
  ctx.strokeStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(endX,endY); ctx.stroke();
}

// Wrist positions in atlas pixels, relative to the foot anchor of each pose.
const kamaHands = [[35,65],[52,75],[35,96],[30,91],[23,94],[41,83]];
function kamaHand(frame) {
  const i = Math.min(5, Math.max(0, frame));
  const a = kamaHands[Math.floor(i)], b = kamaHands[Math.ceil(i)];
  const mix = i - Math.floor(i);
  return a.map((value,index) => value + (b[index]-value)*mix);
}

export function drawShadowProjectile(ctx,world,p,pose) {
  const chain = p.abilityKey === 'arin_W';
  const owner = world.findUnitById(p.ownerId);
  const side = Math.cos(p.launchFacing ?? Math.atan2(p.vy,p.vx)) < 0 ? -1 : 1;
  const scale = getChampionDrawHeight('arin') / 138;
  const [reach,height] = chain ? kamaHand(25/9) : [36,97];
  const progress = Math.min(1,p.traveled / p.maxRange);
  const launchX = side * reach * scale;
  const launchY = -height * scale / GROUND_Y_SCALE;
  const endY = -46 / GROUND_Y_SCALE;
  const x = p.x + launchX * (1-progress);
  const y = p.y + launchY * (1-progress) + endY * progress;
  const angle = Math.atan2(p.vy*p.maxRange + endY-launchY, p.vx*p.maxRange-launchX);
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(angle);
  if (chain && owner && owner.alive) {
    ctx.save();
    const [handX,handY] = pose?.row === 4 ? kamaHand(pose.arinFrame) : [35,65];
    const dx = owner.x + (pose?.direction ?? side)*handX*scale - x;
    const dy = owner.y - handY*scale/GROUND_Y_SCALE - y;
    ctx.rotate(Math.atan2(dy,dx)-angle);
    const length = Math.hypot(dx,dy);
    ctx.strokeStyle = '#d0b6e9'; ctx.lineWidth = 1.6;
    for (let x=4;x<length;x+=9) {
      ctx.beginPath(); ctx.ellipse(x,3*Math.sin(Math.PI*x/length),5.4,2,0,0,2*Math.PI); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.fillStyle = '#ece4ff'; ctx.shadowColor = '#be75ff'; ctx.shadowBlur = 7;
  ctx.beginPath(); ctx.moveTo(-10,-3);
  if (chain) { ctx.quadraticCurveTo(16,-20,15,6); ctx.quadraticCurveTo(10,-3,-7,4); }
  else { ctx.lineTo(15,0); ctx.lineTo(-10,4); ctx.lineTo(-6,0); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

export function drawShadowStatus(ctx,world,u,height) {
  if (!u.alive) return;
  const mark = u.effects?.some(e => e.type === 'kunaiMark');
  const ready = u.championId === 'arin' && world.elapsedTime >= (u.embraceReadyAt ?? 0);
  if (!mark && !ready) return;
  ctx.save(); ctx.translate(u.x,u.y-height*(mark ? .74 : .47));
  ctx.shadowColor='#b87dff'; ctx.shadowBlur=7;
  if (mark) {
    ctx.rotate(Math.PI/4); ctx.strokeStyle='#e6c5ff'; ctx.lineWidth=2;
    ctx.strokeRect(-5,-5,10,10); ctx.fillStyle='#8c41bb'; ctx.fillRect(-2,-2,4,4);
  } else {
    ctx.translate(Math.cos(u.facing)<0 ? -15 : 15,0);
    ctx.rotate(world.elapsedTime*1.4); ctx.strokeStyle='#dbc2ff'; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.arc(0,0,7,.3,4.6); ctx.stroke();
  }
  ctx.restore();
}

export function drawPhantom(ctx,u) {
  const p=u.phantom;
  ctx.save(); keepArtworkUpright(ctx,p.x,p.y); ctx.translate(p.x,p.y);
  ctx.scale(p.toX<p.fromX ? -1 : 1,1); ctx.globalAlpha=.55;
  ctx.shadowColor='#9b5af5'; ctx.shadowBlur=9;
  ctx.drawImage(ARIN_ACTIONS.image,600,900,200,180,-82,-148,164,148); ctx.restore();
}

export function drawShadowSlash(ctx,v,t) {
  ctx.save(); ctx.shadowColor='#aa60ff';ctx.shadowBlur=10;ctx.lineCap='round';
  if (v.style==='finish' || v.style==='mark') {
    ctx.translate(v.x,v.y-30);
    const count=v.style==='finish' ? 12 : 4;
    for(let i=0;i<count;i++) {
      ctx.rotate(2*Math.PI/count);
      const r=(v.style==='finish' ? 45 : 19)*t;
      line(ctx,r,0,r+12*(1-t),-5,'#e8bdff',2.4);
    }
  } else {
    line(ctx,v.x,v.y-30,v.endX,v.endY-30,'#8648b8',10*(1-t)+1);
    line(ctx,v.x,v.y-35,v.endX,v.endY-27,'#f1d5ff',2.6*(1-t)+.3);
  }
  ctx.restore();
}
