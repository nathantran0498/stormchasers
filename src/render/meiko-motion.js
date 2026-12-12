import { drawBladeWake } from './meiko-effects.js';
import { GROUND_Y_SCALE as ground } from './projection.js';
import { CHAMPION_ACTION_ROWS as rows } from './champion-animation.js';

export const MEIKO_HEIGHT = 144;
const frame = (t,count) => Math.min(count-1,Math.floor(Math.max(0,t)*count+1e-7));

export function meikoTile(state,unit,row,time,stride) {
  if (state.row!==row) state.actionStart=time;
  const elapsed=time-(state.actionStart ?? time);
  const event=unit.visualEvent;
  const age=time-(event?.time ?? time);
  if (row===rows.death) return 190+frame(age/1.05,20);
  if (row===rows.stun) return 170+frame(elapsed%1.2/1.2,20);
  if (unit.spiritGuard) {
    const {start,end}=unit.spiritGuard;
    if (end-time<.32) return 82+frame(1-(end-time)/.32,8);
    if (time-start<.32) return 70+frame((time-start)/.32,8);
    return 78+Math.round(3*(1-Math.cos((time-start-.32)*5))/2);
  }
  if (row===rows.idle) return frame(elapsed%2.4/2.4,8);
  if (row===rows.run) return 10+frame(stride%1,20);
  if (row===rows.hit) return 170+frame(Math.sin(Math.PI*age/event.duration),5);
  const start=event.sweep ? 130 : event.reel ? 110 :
    row===rows.attack ? 30 : row===rows.Q ? 50 : row===rows.E ? 90 : row===rows.R ? 150 : 70;
  const release=start===110 ? 6 : start===90 ? 10 : 9;
  return event.phase==='windup'
    ? start+frame(age/event.windup,release)
    : start+release+frame(age/event.duration,20-release);
}

// The actual thrown sword remains on the ground as the recast destination.
export function drawSecondBlade(ctx,c) {
  const blade=c.thrownBlade ?? c.reeling?.blade;
  if (!blade) return;
  ctx.save();
  ctx.translate(blade.x,blade.y);
  ctx.scale(1,1/ground);
  if (blade.anchored) ctx.rotate(1.29);
  else {
    const remaining=Math.min(1,Math.hypot(blade.x-blade.toX,blade.y-blade.toY)/Math.max(1,blade.length));
    ctx.translate(40*Math.cos(blade.angle)*remaining,-67*remaining);
    ctx.rotate(Math.atan2(Math.sin(blade.angle)*blade.length*ground+67,
      Math.cos(blade.angle)*(blade.length-40)));
  }
  drawBladeWake(ctx,blade);
  ctx.beginPath();
  ctx.moveTo(0,0); ctx.quadraticCurveTo(-7,4,-49,3);
  ctx.lineTo(-49,-1); ctx.quadraticCurveTo(-14,1,0,0);
  const steel=ctx.createLinearGradient(-49,0,0,0);
  steel.addColorStop(0,'#617197');
  steel.addColorStop(.44,'#d7edff');
  steel.addColorStop(.8,'#8daddb');
  steel.addColorStop(1,'#ffffff');
  ctx.fillStyle=steel;ctx.fill();ctx.strokeStyle='#182646';ctx.lineWidth=.8;ctx.stroke();
  ctx.beginPath();ctx.moveTo(-48,2.6);ctx.quadraticCurveTo(-8,3,0,0);
  ctx.strokeStyle='#ffffff';ctx.stroke();
  ctx.fillStyle='#283e73';ctx.fillRect(-47,.4,27,.7);
  ctx.fillStyle='#25213c';ctx.fillRect(-64,-1,15,4);
  ctx.fillStyle='#f4cb76';
  ctx.beginPath();ctx.ellipse(-50,1,2,6,.03,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#412c1f';ctx.stroke();
  ctx.fillRect(-66,-1,2,4);
  for(let x=-64;x<-51;x+=4)ctx.fillRect(x,-1,1,4);
  ctx.restore();
}
