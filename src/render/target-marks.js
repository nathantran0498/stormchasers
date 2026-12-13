import { BUTCH_AXE } from '../../assets/sprites/visual-assets.js';
import { drawArmorbreaker } from './butch-effects.js';
import { drawJudgmentEmblem } from './meiko-effects.js';
import { drawToxinSkull } from './chemical-effects.js';
import { drawFlourishEmblem } from './fencing-effects.js';
import { drawKunaiMark } from './shadow-effects.js';
import { drawBlightMark } from './exorcist-effects.js';
import { drawSurveyMarker } from './frontier-effects.js';

const runeCells={rapid:[0,0,2],wayfarer:[2,0,3],echo:[0,0,3],bloodPact:[1,1,3]};
const sheets=new Map();
function rune(ctx,cell) {
  const [col,row,cols]=cell;
  if(!sheets.has(cols)) {
    const img=new Image();
    img.src=new URL(cols===2?'../../assets/icons/runes.webp':'../../assets/icons/runes-extra.webp',import.meta.url).href;
    sheets.set(cols,img);
  }
  const image=sheets.get(cols);
  if(!image.naturalWidth)return;
  const w=image.naturalWidth/cols,h=image.naturalHeight/2;
  ctx.save();
  ctx.beginPath();ctx.arc(0,0,11,0,2*Math.PI);ctx.clip();
  ctx.drawImage(image,col*w,row*h,w,h,-11,-11,22,22);
  ctx.restore();
}

function medallion(ctx,color) {
  ctx.beginPath();
  ctx.arc(0,0,11.5,0,2*Math.PI);
  ctx.fillStyle='#101422ee';ctx.fill();
  ctx.lineWidth=1.4;ctx.strokeStyle=color;ctx.stroke();
}

function count(ctx,n) {
  ctx.font='bold 13px "Be Vietnam Pro", sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.lineWidth=3;ctx.strokeStyle='#080d18';
  ctx.strokeText(n,8,7);ctx.fillStyle='#fff9db';ctx.fillText(n,8,7);
}

function icon(ctx,mark,time) {
  switch(mark.type) {
    case 'armorShred':
      ctx.scale(.84,.84);
      drawArmorbreaker(ctx,mark,time);
      return;
    case 'flourish':
      ctx.scale(.73,.73);
      drawFlourishEmblem(ctx,mark.stacks,Math.max(0,time-(mark.fullSince ?? time)));
      return;
    case 'conviction':
      drawJudgmentEmblem(ctx,mark.end,time);
      return;
    case 'toxin':
      medallion(ctx,'#b0e74d');
      drawToxinSkull(ctx,-2,-1,8);
      count(ctx,mark.stacks);
      return;
    case 'blight':
      medallion(ctx,'#db3927');
      drawBlightMark(ctx,0,0,mark.remaining);
      return;
    case 'kunaiMark':
      ctx.scale(.53,.53);
      drawKunaiMark(ctx,mark,time);
      return;
    case 'seeking':
    case 'revealed':
      medallion(ctx,'#986535');
      if(mark.type==='seeking') ctx.scale(.48,.48);
      drawSurveyMarker(ctx,mark.type==='seeking',time);
      return;
    case 'impaled':
      medallion(ctx,'#ff7040');
      ctx.rotate(-.8);
      ctx.drawImage(BUTCH_AXE.image,-11,-6,23,12);
      return;
    case 'frostbite':
      medallion(ctx,mark.isUnstable?'#fff':'#5ccaff');
      ctx.strokeStyle=mark.isUnstable?'#fff':'#5ccaff';
      ctx.lineWidth=mark.isUnstable?2.5:1.6;
      for(let i=0;i<6;i++){
        ctx.rotate(Math.PI/3);
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-9);
        ctx.moveTo(-3,-5);ctx.lineTo(0,-7);ctx.lineTo(3,-5);ctx.stroke();
      }
      return;
    case 'infernalBlaze':
      medallion(ctx,'#ff7422');
      ctx.fillStyle='#ff7721';
      ctx.beginPath();ctx.moveTo(-6,-3);ctx.quadraticCurveTo(-3,2,0,-10);
      ctx.bezierCurveTo(0,-7,12,2,3,8);ctx.bezierCurveTo(-2,11,-9,6,-6,-3);ctx.fill();
      ctx.fillStyle='#fff19b';ctx.beginPath();ctx.ellipse(0,4,2.7,4,0,0,2*Math.PI);ctx.fill();
      return;
    default:
      medallion(ctx,'#d3b16e');
      if(runeCells[mark.type]) rune(ctx,runeCells[mark.type]);
      if(mark.stacks) count(ctx,mark.stacks);
  }
}

export function drawMarks(ctx,placed,time,density) {
  ctx.save();
  ctx.setTransform(density,0,0,density,0,0);
  for(const box of placed) {
    const {size,mark}=box;
    ctx.save();
    ctx.translate(box.left+size/2,box.top+size/2);
    // Contain glints and animated pulses inside the reserved slot.
    ctx.beginPath();ctx.rect(-size/2,-size/2,size,size);ctx.clip();
    ctx.scale(size/29,size/29);
    icon(ctx,mark,time);
    ctx.restore();
  }
  ctx.restore();
}
