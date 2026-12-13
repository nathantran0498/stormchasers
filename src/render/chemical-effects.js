import { CHEMICAL_ART } from '../../assets/sprites/visual-assets.js';
import { clipEffectStrip } from './fx-textures.js';
import { GROUND_Y_SCALE } from './projection.js';

function stamp(ctx, tile, x, y, width, height) {
  ctx.drawImage(CHEMICAL_ART.image, tile % 2 * 256, Math.floor(tile / 2) * 256, 256, 256,
    x - width / 2, y - height / 2, width, height);
}

export function drawChemicalRound(ctx, projectile, length, time) {
  const piercing = projectile.reevaEActive;
  ctx.shadowBlur = 0;
  if (piercing && length > 0) {
    const wave = Math.sin(time * 32);
    stamp(ctx, 1, -length / 2, wave, length, 9);
    stamp(ctx, 1, -length * .42, -wave * 2, length * .82, 5);
  }
  stamp(ctx, piercing ? 3 : 2, -1, 0, piercing ? 23 : 16, piercing ? 6 : 5);
}

export function drawChemicalPierce(ctx, effect, t) {
  clipEffectStrip(ctx, effect.x1, effect.y1, effect.x2, effect.y2, effect.width / 2);
  const dx = effect.x2 - effect.x1, dy = effect.y2 - effect.y1;
  ctx.translate(effect.x1, effect.y1);
  ctx.rotate(Math.atan2(dy, dx));
  const reach = Math.hypot(dx, dy) * Math.min(1, t * 3.8 + .08);
  stamp(ctx, 1, reach / 2, 0, reach, effect.width * (.2 + .36 * t));
  stamp(ctx, 3, reach - 6, 0, 22, 6);
}

export function drawGasCloud(ctx, effect, t) {
  const radius = effect.radius;
  const spread = 1 - (1 - t) ** 2;
  ctx.save();
  ctx.globalAlpha *= .5;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4 + spread * .22;
    const reach = radius * (.13 + .67 * spread) * (.55 + .45 * (i % 4) / 3);
    const size = radius * (.19 + spread * (.25 + (i % 3) * .07));
    stamp(ctx, 0, Math.cos(a) * reach, Math.sin(a) * reach, size, size * .85);
  }
  ctx.restore();

  // Endpoints are sampled during hit resolution, including lethal hits.
  const originY = -55 / GROUND_Y_SCALE;
  const front = Math.min(1, t / .28);
  const tail = Math.max(0, (t - .64) / .36);
  for (const hit of effect.hits ?? []) {
    const dx = hit.x - effect.x;
    const dy = hit.y - effect.y - originY - (hit.kind === 'minion' ? 20 : 40) / GROUND_Y_SCALE;
    const distance = Math.hypot(dx, dy);
    ctx.save();
    ctx.translate(0, originY);
    ctx.rotate(Math.atan2(dy, dx));
    const length = distance * (front - tail);
    const center = distance * tail + length / 2;
    const width = 28 + 14 * Math.sin(t * Math.PI);
    ctx.globalAlpha = Math.sqrt(ctx.globalAlpha);
    ctx.shadowColor = '#254719';
    ctx.shadowBlur = 3;
    stamp(ctx, 1, center, 0, length, width);
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'screen';
    stamp(ctx, 1, center, 0, length, width * .65);
    ctx.globalCompositeOperation = 'source-over';
    const size = 18 + 25 * t;
    stamp(ctx, 0, distance * front, 0, size, size);
    ctx.restore();
  }
}

// Local coordinates follow the muzzle-to-contact vector from drawCombatProjectile.
export function drawPoisonousRound(ctx, traveled, time) {
  const length = Math.min(104, traveled);
  ctx.save();
  if (length > 0) {
    const vapor = ctx.createLinearGradient(-length, 0, 0, 0);
    vapor.addColorStop(0,'#71db1900');
    vapor.addColorStop(.62,'#76ed26b0');
    vapor.addColorStop(1,'#f1ff99');
    ctx.fillStyle = vapor;
    for (const side of [-1,1]) {
      ctx.beginPath();
      ctx.moveTo(-length,0);
      ctx.bezierCurveTo(-length*.6,side*14,-length*.4,-side*4,0,side*8);
      ctx.lineTo(0,0);
      ctx.fill();
    }
    ctx.strokeStyle = vapor;
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-length,0); ctx.lineTo(0,0); ctx.stroke();
    for (let i=0;i<9;i++) {
      const f = (i*.38+time*3)%1;
      ctx.beginPath();
      ctx.arc(-length*f,Math.sin(i*4+f*5)*9,2*(1-f),0,Math.PI*2);
      ctx.fill();
    }
  }
  // Brass collar, luminous reagent and a pointed glass nose.
  ctx.scale(Math.min(1,.42+traveled/32),1);
  const glass = ctx.createLinearGradient(0,-7,0,7);
  glass.addColorStop(0,'#98ff35');
  glass.addColorStop(.33,'#faffcf');
  glass.addColorStop(.68,'#b1ff13');
  glass.addColorStop(1,'#348500');
  ctx.fillStyle = glass;
  ctx.strokeStyle='#243409';
  ctx.lineWidth=1.6;
  ctx.shadowColor='#a3ff22'; ctx.shadowBlur=9;
  ctx.beginPath();
  ctx.moveTo(-18,-7);ctx.lineTo(0,-7);
  ctx.quadraticCurveTo(7,-6,12,0);
  ctx.quadraticCurveTo(7,6,0,7);
  ctx.lineTo(-18,7);ctx.closePath();
  ctx.fill();ctx.stroke();
  ctx.shadowBlur=0;
  for (const x of [-18,-4]) {
    ctx.fillStyle='#6b380c';ctx.fillRect(x,-7,4,14);
    ctx.fillStyle='#ffd476';ctx.fillRect(x+1,-7,2,11);
    ctx.fillStyle='#fff9cb';ctx.fillRect(x+1,-5,2,3);
  }
  ctx.restore();
}

export function drawToxinSkull(ctx,x,y,size) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/8,size/8);
  ctx.lineJoin='round';
  ctx.strokeStyle='#152800';
  ctx.lineWidth=1.65;
  const bone=ctx.createLinearGradient(0,-8,0,8);
  bone.addColorStop(0,'#ffffdc');
  bone.addColorStop(.55,'#cdff62');
  bone.addColorStop(1,'#8bdb25');
  ctx.fillStyle=bone;
  ctx.beginPath();
  ctx.moveTo(-4,4);
  ctx.bezierCurveTo(-11,2,-9,-8,0,-8);
  ctx.bezierCurveTo(9,-8,11,2,4,4);
  ctx.lineTo(4,7);ctx.lineTo(-4,7);ctx.closePath();
  ctx.fill();ctx.stroke();
  ctx.fillStyle='#132401';
  for(const side of [-1,1]){
    ctx.beginPath();
    ctx.ellipse(side*3.4,-.5,2.6,2.1,-side*.36,0,Math.PI*2);
    ctx.fill();
    ctx.fillRect(side*1.4-.55,5,1.1,2.4);
  }
  ctx.beginPath();ctx.moveTo(0,1);ctx.lineTo(-1.45,3.8);ctx.lineTo(1.45,3.8);ctx.fill();
  ctx.restore();
}

// Draw each skull whole in the near or far pass so the orbit never clips its face.
export function drawToxinOrbit(ctx, unit, toxin, height, time, front) {
  const radius = Math.max(15,height*.235);
  const depth = radius*.29;
  const size = Math.max(5.6,height*.067);
  ctx.save();
  ctx.translate(unit.x,unit.y-height*.832);
  ctx.globalAlpha *= Math.min(1,toxin.remaining/.35)*(front?1:.83);
  for(let i=0;i<toxin.stacks;i++){
    const angle=time*2.25+i*2*Math.PI/toxin.stacks;
    if((Math.sin(angle)>=0)!==front) continue;
    const x=Math.cos(angle)*radius, y=Math.sin(angle)*depth;
    const trail=ctx.createLinearGradient(Math.cos(angle-.9)*radius,Math.sin(angle-.9)*depth,x,y);
    trail.addColorStop(0,'#9cea2800');
    trail.addColorStop(1,'#dfff6d');
    ctx.strokeStyle=trail;
    ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(0,0,radius,depth,0,angle-.9,angle);ctx.stroke();
    drawToxinSkull(ctx,x,y,size*(1+.10*Math.sin(angle)));
  }
  ctx.restore();
}

export function drawPoisonSplash(ctx,progress,radius) {
  const spread = 1-(1-progress)**3;
  const glow = ctx.createRadialGradient(0,0,0,0,0,radius);
  glow.addColorStop(0,'#f7ffb2');
  glow.addColorStop(.45,'#aaff24aa');
  glow.addColorStop(1,'#71db1900');
  ctx.fillStyle=glow;
  ctx.fillRect(-radius,-radius,radius*2,radius*2);
  for(let i=0;i<12;i++){
    const angle=i*2.4;
    const d=radius*spread*(.5+.34*(i%3)/2);
    ctx.fillStyle=i%2?'#dcff64':'#88dd12';
    ctx.beginPath();
    ctx.ellipse(Math.cos(angle)*d,Math.sin(angle)*d+progress**2*4,
      5-3*progress,2.1,angle,0,Math.PI*2);
    ctx.fill();
  }
}
