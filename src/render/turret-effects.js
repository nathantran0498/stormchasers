import { FOUNTAIN_LASER, TURRET_LOCK_SECONDS } from '../data/constants.js';
import { isUntargetable } from '../engine/status-effects.js';
import { getChampionDrawHeight, TURRET_DRAW_HEIGHT } from '../../assets/sprites/unit-sizes.js';
import { GROUND_Y_SCALE, keepArtworkUpright } from './projection.js';

const crystalX=TURRET_DRAW_HEIGHT*.15, crystalHeight=TURRET_DRAW_HEIGHT*.915;
const TAU=Math.PI*2;
const blue={edge:'#237aff',light:'#61deff',hot:'#e9fdff'};
const red={edge:'#f4224c',light:'#ff805c',hot:'#fffacc'};

function corona(ctx,palette,radius) {
  const gradient=ctx.createRadialGradient(0,0,0,0,0,radius);
  gradient.addColorStop(0,'white');
  gradient.addColorStop(.23,palette.hot);
  gradient.addColorStop(.38,palette.light);
  gradient.addColorStop(.54,palette.edge+'a8');
  gradient.addColorStop(1,palette.edge+'00');
  ctx.fillStyle=gradient;
  ctx.fillRect(-radius,-radius,radius*2,radius*2);
}

export function drawTurretShot(ctx,shot,target,height,time) {
  const palette=shot.team==='blue'?blue:red;
  // The simulation stops at first circle contact. Close the visual gap to the
  // torso over that same flight, tracking the remaining distance as units move.
  const moved=Math.hypot(shot.x-shot.startX,shot.y-shot.startY);
  const dx=target.x-shot.x, dy=target.y-shot.y;
  const distance=Math.hypot(dx,dy);
  const contact=target.radius+shot.radius;
  const progress=moved/Math.max(1,moved+Math.max(0,distance-contact));
  const offset=progress*Math.min(1,contact/Math.max(1,distance));
  // Both turret sprites hold the crystal above and to the right of the base.
  const socketX=crystalX*(1-progress);
  const drop=crystalHeight-height;
  const x=shot.x+dx*offset, y=shot.y+dy*offset;
  ctx.save();
  keepArtworkUpright(ctx,x,y);
  ctx.translate(x+socketX,y-height-drop*(1-progress));
  ctx.rotate(Math.atan2(dy*(1-offset)*GROUND_Y_SCALE+drop*(1-progress),dx*(1-offset)-socketX));

  const length=Math.min(61,progress*drop+moved);
  const trail=ctx.createLinearGradient(-length,0,4,0);
  trail.addColorStop(0,palette.edge+'00');
  trail.addColorStop(.52,palette.edge+'a0');
  trail.addColorStop(.9,palette.light);
  trail.addColorStop(1,palette.hot);
  ctx.fillStyle=trail;
  ctx.beginPath();
  ctx.moveTo(-length,0);
  ctx.quadraticCurveTo(-12,-4,0,-10);
  ctx.lineTo(0,10);
  ctx.quadraticCurveTo(-12,4,-length,0);
  ctx.fill();
  ctx.strokeStyle=trail;
  for(const side of [-1,1]) {
    const bend=side*(12+Math.sin(time*25)*2);
    ctx.lineWidth=1.6;
    ctx.beginPath();
    ctx.moveTo(-length,side*2);
    ctx.bezierCurveTo(-length*.55,bend,-length*.3,-bend,0,side*7);
    ctx.stroke();
  }
  ctx.scale(1.35,.94);
  corona(ctx,palette,20);
  ctx.strokeStyle=palette.hot;
  ctx.lineWidth=1.3;
  ctx.beginPath();
  ctx.arc(0,0,8,-1.6,1.6);
  ctx.stroke();
  ctx.fillStyle='#fff';
  ctx.beginPath();
  ctx.moveTo(-length*.6,0);
  ctx.lineTo(0,-3);
  ctx.lineTo(7,0);
  ctx.lineTo(0,3);
  ctx.fill();
  ctx.restore();
}

// One flash, a broken shock front and short crystal fragments. All positions
// are derived from age so the effect is stable across different frame rates.
export function drawTurretImpact(ctx,team,t,radius) {
  const palette=team==='blue'?blue:red;
  const spread=1-(1-t)**3;
  const ring=radius*(.12+.64*spread);
  ctx.globalAlpha*=1-t;
  corona(ctx,palette,radius*(.73-.52*t));
  ctx.strokeStyle=palette.light;
  ctx.lineWidth=3.2*(1-t);
  for(let i=0;i<3;i++) {
    const a=i*TAU/3+.5*t;
    ctx.beginPath();
    ctx.arc(0,0,ring,a,a+1.95-t);
    ctx.stroke();
  }
  for(let i=0;i<13;i++) {
    const a=i*TAU/13+.12*Math.sin(i*8);
    const distance=radius*(.18+spread*(.54+.19*Math.cos(i*4)));
    const size=(1-t)*(6+i%5);
    ctx.save();
    ctx.translate(0,5*t*t);
    ctx.rotate(a);
    ctx.fillStyle=i%3?palette.light:palette.hot;
    ctx.beginPath();
    ctx.moveTo(distance+size*.3,0);
    ctx.lineTo(distance,size*.19);
    ctx.lineTo(distance-size*1.5,0);
    ctx.lineTo(distance,-size*.19);
    ctx.fill();
    ctx.restore();
  }
}

function lockBeam(ctx,source,target,now,readyAt) {
  const turret=source.structureKind==='turret';
  if (!target?.alive || isUntargetable(target) || target.team===source.team ||
      Math.hypot(target.x-source.x,target.y-source.y)>(turret?source.attackRange:source.radius)) return;
  const color=source.team==='red'?red:blue;
  const charge=Math.max(0,Math.min(1,1-(readyAt-now)/(turret?TURRET_LOCK_SECONDS:FOUNTAIN_LASER.lockSeconds)));
  const firing=!turret && charge>=1;
  const beat=Math.sin(24*now);
  const height=target.kind==='champion'?getChampionDrawHeight(target.championId)*.47:30;
  const dx=source.x-target.x+(turret?crystalX:0);
  const dy=(source.y-target.y)*GROUND_Y_SCALE+height-(turret?crystalHeight:150);
  ctx.save();
  keepArtworkUpright(ctx,target.x,target.y);
  ctx.translate(target.x,target.y-height);
  ctx.lineCap='round';
  ctx.beginPath();
  ctx.moveTo(dx,dy);
  ctx.lineTo(0,0);
  ctx.lineWidth=firing?15+beat*2:4;
  ctx.strokeStyle=color.edge+(firing?'65':'48');
  ctx.stroke();
  if(charge<1) {
    ctx.setLineDash([8,5]);
    ctx.lineDashOffset=-now*46;
  }
  ctx.lineWidth=firing?7:1.5;
  ctx.strokeStyle=color.light;
  ctx.stroke();
  if (firing) {
    ctx.lineWidth=2.6+beat*.7;
    ctx.strokeStyle='#fffff4';
    ctx.stroke();
    corona(ctx,color,21+beat*3);
  }
  ctx.setLineDash([]);
  ctx.save();
  ctx.translate(dx,dy);
  corona(ctx,color,firing?30:10+charge*5);
  if(!turret) {
    ctx.rotate(now*1.5);
    ctx.strokeStyle=color.light;
    ctx.lineWidth=2;
    ctx.strokeRect(-11,-11,22,22);
  }
  ctx.restore();
  const r=(target.kind==='champion'?23:14)+11*(1-charge)+beat;
  ctx.strokeStyle=color.light;
  ctx.lineWidth=1.6;
  ctx.beginPath();ctx.arc(0,0,r,-Math.PI/2,TAU*charge-Math.PI/2);ctx.stroke();
  ctx.rotate(.65*(1-charge));
  for(let i=0;i<4;i++) {
    ctx.rotate(Math.PI/2);
    ctx.beginPath();
    ctx.moveTo(r+7,-4);ctx.lineTo(r-5,0);ctx.lineTo(r+7,4);ctx.closePath();
    ctx.fillStyle=charge===1?color.hot:color.light;
    ctx.strokeStyle=color.edge;
    ctx.stroke();ctx.fill();
  }
  ctx.restore();
}

// Match only units already filtered by fog of war, never resolve hidden IDs.
export function drawDefenseLocks(ctx,world) {
  for(const s of world.structures) {
    if (!s.alive || !s.lockChampionId || s.attackTargetId!==s.lockChampionId) continue;
    lockBeam(ctx,s,world.champions.find(c=>c.id===s.lockChampionId),world.elapsedTime,s.lockReadyAt);
  }
  for(const f of world.fountainDefenses ?? []) {
    if (!f.locks.size) continue;
    for(const units of [world.champions,world.minions,world.voidStones]) for(const u of units) {
      const lock=f.locks.get(u.id);
      if(lock) lockBeam(ctx,f,u,world.elapsedTime,lock.readyAt);
    }
  }
}
