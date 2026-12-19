import { sightRadius } from '../engine/vision.js';

const layers = new WeakMap();
const softness = 42;

// Reuse the silhouette on the minimap and between short steps. Combat
// always checks the exact segment, independent of this soft visual mask.
const silhouettes = new WeakMap();
function traceSight(mask, unit, radius, walls) {
  const {x,y}=unit;
  let shape=silhouettes.get(unit);
  if(!shape || (shape.x-x)**2+(shape.y-y)**2>16**2){
    const points=[], origin=[x,y];
    for(let i=0;i<64;i++){
      const theta=i*Math.PI/32, dx=Math.cos(theta), dy=Math.sin(theta);
      const end=[x+radius*dx,y+radius*dy];
      let lo=0,hi=radius;
      if(walls.clear(origin,end))lo=radius;
      else for(let j=0;j<6;j++){
        const mid=(lo+hi)/2;
        end[0]=x+mid*dx;end[1]=y+mid*dy;
        if(walls.clear(origin,end))lo=mid;
        else hi=mid;
      }
      points.push([x+lo*dx,y+lo*dy]);
    }
    shape={x,y,points};
    silhouettes.set(unit,shape);
  }
  mask.moveTo(...shape.points[0]);
  for(const p of shape.points)mask.lineTo(...p);
  mask.closePath();
}

export function drawFog(ctx, sources, vision) {
  let mask = layers.get(ctx);
  if (!mask) {
    mask = document.createElement('canvas').getContext('2d');
    layers.set(ctx, mask);
  }

  // Blur the union once so overlapping allies don't leave individual halos.
  // Pad the viewport to keep the blur continuous while the camera pans.
  const { a, d, e, f } = ctx.getTransform();
  const step = Math.max(7, 1 / Math.min(a, d));
  const blur = softness / step;
  const pad = Math.ceil(blur * 4);
  const width = Math.ceil(ctx.canvas.width / (a * step)) + 2 * pad;
  const height = Math.ceil(ctx.canvas.height / (d * step)) + 2 * pad;
  if (mask.canvas.width !== width || mask.canvas.height !== height) {
    mask.canvas.width = width;
    mask.canvas.height = height;
  }

  // Keep the blur kernel clear of the viewport edge. Distant allies
  // still grant vision on the minimap and in the simulation.
  const left = -e / a - pad * step, top = -f / d - pad * step;
  const right = left + width * step, bottom = top + height * step;
  mask.fillStyle = '#2d3036';
  mask.fillRect(0, 0, width, height);
  mask.save();
  mask.setTransform(1 / step, 0, 0, 1 / step, pad + e / (a * step), pad + f / (d * step));
  mask.globalCompositeOperation = 'destination-out';
  mask.filter = `blur(${blur}px)`;
  mask.beginPath();
  for (const unit of sources) {
    const radius = sightRadius(unit);
    if (unit.x + radius < left || unit.x - radius > right ||
        unit.y + radius < top || unit.y - radius > bottom) continue;
    if(vision?.walls){
      if(unit.active)traceSight(mask,unit,radius,vision.walls);
      continue;
    }
    mask.moveTo(unit.x + radius, unit.y);
    mask.arc(unit.x, unit.y, radius, 0, 2 * Math.PI);
  }
  mask.fill();
  if(vision?.brushes){
    const open=new Set();
    for(const s of sources)if(s.active)open.add(vision.brushAt(s.unit.p));
    mask.globalCompositeOperation='source-over';
    mask.filter=`blur(${blur*.4}px)`;
    mask.beginPath();
    for(const b of vision.brushes){
      if(open.has(b)||b.x+b.rx<left||b.x-b.rx>right||b.y+b.ry<top||b.y-b.ry>bottom)continue;
      mask.moveTo(b.x+b.rx,b.y);
      mask.ellipse(b.x,b.y,b.rx,b.ry,0,0,Math.PI*2);
    }
    mask.fill();
  }
  mask.restore();

  ctx.save();
  ctx.resetTransform();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = .79;
  ctx.drawImage(mask.canvas, -pad * a * step, -pad * d * step, width * a * step, height * d * step);
  ctx.restore();
}
