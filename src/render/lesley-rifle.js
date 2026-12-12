import { getChampionDrawHeight } from '../../assets/sprites/unit-sizes.js';

// Bore centers relative to the feet on release (frame 3 for basic and Q, 4 for E).
const bores = {basic:[48,-122],lesley_Q:[72,-116],lesley_E:[65,-86]};
export function lesleyMuzzle(abilityKey, facing) {
  const [x,y]=bores[abilityKey] ?? bores.basic;
  const scale=getChampionDrawHeight('lesley')/144;
  return {x:(Math.cos(facing)<0?-x:x)*scale,y:y*scale};
}

// Tip positions in the six source poses, measured in half-size atlas pixels.
const tipRows=[
 [[77,51],[77,51],[77,51],[77,51],[77,51],[77,51]],
 [[81,34],[81,34],[81,34],[81,36],[81,34],[81,34]],
 [[78,33],[78,32],[67,31],[74,29],[78,32],[77,33]],
 [[85,32],[85,31],[86,32],[86,32],[84,25],[85,32]],
 [[80,60],[80,60],[80,60],[80,60],[80,60],[80,60]],
 [[85,34],[85,34],[85,34],[85,34],[85,34],[85,34]],
 [[80,57],[80,55],[80,55],[80,52],[80,54],[80,54]]
];
export function drawRifleCharge(ctx,row,frame,next,mix,clock,ready,tempo) {
  if(!tipRows[row] || !(ready || tempo || row===4 || row===3))return;
  const a=tipRows[row][frame],b=tipRows[row][next];
  const x=(a[0]+(b[0]-a[0])*mix-50)*2, y=(a[1]+(b[1]-a[1])*mix-90)*2;
  const slope=row===0?.46:row===4?.48:row===6?.39:0;
  const dx=38/Math.hypot(1,slope),dy=slope*dx;
  ctx.save();ctx.lineCap='round';
  if(ready || tempo){
    ctx.save();ctx.translate(x-dx,y-dy);ctx.rotate(Math.atan(slope));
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
  if(row===4 && frame>=1 && frame<=4 || row===3 && frame<3){
    const opticX=row===4?6:x-49,opticY=row===4?-137:y-7;
    ctx.strokeStyle='#eed6a4';ctx.lineWidth=1.3;
    for(let i=0;i<3;i++){
      ctx.beginPath();ctx.arc(opticX,opticY,3.5+Math.sin(mix*Math.PI),i*2.094+mix*.4,i*2.094+1.4+mix*.4);ctx.stroke();
    }
    ctx.fillStyle='#ffc875';ctx.fillRect(opticX-1,opticY-1,2,2);
  }
  ctx.restore();
}

// Muzzle offsets in the kneeling atlas, relative to each cell's foot anchor.
const lockTips=[[70,-85],[68,-81],[70,-92],[74,-86],bores.lesley_E,[65,-92]];
export function lockTip(frame,side) {
  const a=lockTips[Math.floor(frame)], b=lockTips[Math.ceil(frame)];
  const f=frame%1, scale=getChampionDrawHeight('lesley')/144;
  return {x:side*scale*(a[0]+(b[0]-a[0])*f),y:scale*(a[1]+(b[1]-a[1])*f)};
}
