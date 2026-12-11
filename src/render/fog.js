import { sightRadius } from '../engine/vision.js';

// Cut overlapping sight circles out of one translucent layer.
const layers = new WeakMap();
export function drawFog(ctx,sources) {
  let mask = layers.get(ctx);
  if (!mask) {
    mask = document.createElement('canvas').getContext('2d');
    layers.set(ctx,mask);
  }
  const {width,height} = ctx.canvas;
  if (mask.canvas.width !== width || mask.canvas.height !== height) {
    mask.canvas.width=width; mask.canvas.height=height;
  }
  mask.resetTransform();
  mask.clearRect(0,0,width,height);
  mask.fillStyle='rgba(45,48,54,.79)';
  mask.fillRect(0,0,width,height);
  mask.save();
  mask.setTransform(ctx.getTransform());
  mask.globalCompositeOperation='destination-out';
  mask.fillStyle='#000';
  mask.beginPath();
  for (const unit of sources) {
    const r=sightRadius(unit);
    mask.moveTo(unit.x+r,unit.y);
    mask.arc(unit.x,unit.y,r,0,2*Math.PI);
  }
  mask.fill();
  mask.restore();
  ctx.save(); ctx.resetTransform(); ctx.drawImage(mask.canvas,0,0); ctx.restore();
}
