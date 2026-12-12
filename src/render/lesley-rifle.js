import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';
import { LESLEY_HEIGHT, LESLEY_RELEASE } from './lesley-motion.js';
import { LESLEY_TIPS } from '../../assets/sprites/lesley-tips.js';

function socket(tile) {
  const start = tile < 10 ? 0 : 10 + 20 * Math.floor((tile - 10) / 20);
  return LESLEY_TIPS[start]?.[tile - start];
}

export function lockTip(tile, side) {
  const [x,y] = socket(tile) ?? socket(LESLEY_RELEASE.lesley_E);
  const scale = getChampionDrawHeight('lesley') / LESLEY_HEIGHT;
  return {x:side * x * scale, y:y * scale};
}

export function lesleyMuzzle(abilityKey, facing) {
  return lockTip(LESLEY_RELEASE[abilityKey] ?? LESLEY_RELEASE.basic, Math.cos(facing)<0 ? -1 : 1);
}

export function drawRifleCharge(ctx,tile,clock,ready,tempo) {
  const tip = socket(tile);
  const survey = tile >= 74 && tile <= 85;
  const seeking = tile >= 54 && tile < LESLEY_RELEASE.lesley_Q;
  if (!tip || !(ready || tempo || survey || seeking)) return;
  const [x,y,degrees] = tip;
  const angle = degrees * Math.PI / 180;
  const dx = 38 * Math.cos(angle), dy = 38 * Math.sin(angle);
  ctx.save();ctx.lineCap='round';
  if(ready || tempo){
    ctx.save();ctx.translate(x-dx,y-dy);ctx.rotate(angle);
    const length=Math.hypot(dx,dy);
    // Brass breech with a recessed amber cartridge and two retaining bands.
    const brass=ctx.createLinearGradient(0,-3.7,0,3.7);
    brass.addColorStop(0,'#ffe0a0');brass.addColorStop(.36,'#a36c3f');
    brass.addColorStop(.55,'#e9b478');brass.addColorStop(1,'#50331e');
    ctx.fillStyle=brass;ctx.beginPath();ctx.roundRect(-7,-3.7,19,7.4,2.4);ctx.fill();
    ctx.fillStyle='#493324';ctx.fillRect(-4,-2,13,4);
    ctx.shadowColor='#ff9135';ctx.shadowBlur=ready?5:2;ctx.fillStyle=ready?'#ffd18a':'#ca9463';
    ctx.fillRect(-3,-1.3,10,2.6);ctx.shadowBlur=0;
    ctx.fillStyle='#ecc797';ctx.fillRect(-5,-3.2,1.5,6.4);ctx.fillRect(8,-3.2,1.5,6.4);
    const rail=ctx.createLinearGradient(10,0,length,0);
    rail.addColorStop(0,'#e7ab70a0');rail.addColorStop(1,'#e7ab7010');
    ctx.fillStyle=rail;ctx.fillRect(10,-1,length-10,2);
    if(ready){
      const travel=Math.min(1,(clock%1.8)/.8);
      ctx.globalAlpha=1-travel;
      ctx.fillStyle='#fff3c6';ctx.fillRect(10+travel*(length-12),-1.1,3.5,2.2);
    }
    ctx.restore();
  }
  if (survey || seeking) {
    const mix = clock * 8;
    const opticX = survey ? 6 : x - 49*Math.cos(angle);
    const opticY = survey ? -127 : y - 49*Math.sin(angle) - 7;
    ctx.strokeStyle='#eed6a4';ctx.lineWidth=1.3;
    for(let i=0;i<3;i++){
      ctx.beginPath();ctx.arc(opticX,opticY,3.5+Math.sin(mix*Math.PI),i*2.094+mix*.4,i*2.094+1.4+mix*.4);ctx.stroke();
    }
    ctx.fillStyle='#ffc875';ctx.fillRect(opticX-1,opticY-1,2,2);
  }
  ctx.restore();
}
